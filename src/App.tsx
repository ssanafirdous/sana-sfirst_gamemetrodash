/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AiHubScreen } from './components/AiHubScreen';
import { CharacterSelectionScreen } from './components/CharacterSelectionScreen';
import { GameOverModal } from './components/GameOverModal';
import { GameplayHUD } from './components/GameplayHUD';
import { HomeOverlay } from './components/HomeOverlay';
import { LeaderboardScreen } from './components/LeaderboardScreen';
import { GameEngineHandle, MetroGameCanvas } from './components/MetroGameCanvas';
import { PauseModal } from './components/PauseModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { SettingsScreen } from './components/SettingsScreen';
import { ShopScreen } from './components/ShopScreen';
import {
  recordPurchaseToPostgres,
  recordSessionToPostgres,
  syncPlayerWithPostgres,
} from './lib/apiClient';
import { auth } from './lib/firebase';
import {
  compressImageForCloud,
  deleteAiAssetFromFirestore,
  initializeOrMergePlayerDoc,
  listAiAssetsFromFirestore,
  mergeSaveData,
  saveAiAssetToFirestore,
  subscribePlayerState,
  syncPlayerStateToFirestore,
} from './lib/firestoreSync';
import {
  AiAsset,
  CharacterId,
  GameScreen,
  HudSnapshot,
  RunSummary,
  SaveData,
  UpgradeId,
} from './types/game';
import { setAudioConfig, SFX, startMusic, stopMusic } from './utils/audio';
import {
  evaluateAchievements,
  loadLocalAiAssets,
  loadSaveData,
  persistLocalAiAssets,
  persistSaveData,
} from './utils/storage';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  coins: 0,
  distance: 0,
  multiplier: 1,
  activeEffects: {
    magnet: 0,
    jetpack: 0,
    sneakers: 0,
    multiplier: 0,
  },
  headstartWindow: false,
};

function hydrateAssetUrls(data: SaveData, assets: AiAsset[]): SaveData {
  const findUrl = (id?: string) =>
    id ? assets.find((a) => a.id === id)?.dataUrl : undefined;
  return {
    ...data,
    appliedSkinUrl: data.appliedSkinAssetId
      ? findUrl(data.appliedSkinAssetId) ?? data.appliedSkinUrl
      : undefined,
    appliedBackdropUrl: data.appliedBackdropAssetId
      ? findUrl(data.appliedBackdropAssetId) ?? data.appliedBackdropUrl
      : undefined,
    appliedIconUrl: data.appliedIconAssetId
      ? findUrl(data.appliedIconAssetId) ?? data.appliedIconUrl
      : undefined,
  };
}

export default function App() {
  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const [aiAssets, setAiAssets] = useState<AiAsset[]>(() => loadLocalAiAssets());
  const [user, setUser] = useState<User | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [aiHubInitialTab, setAiHubInitialTab] = useState<'image' | 'voice' | 'video'>('image');

  const [screen, setScreen] = useState<GameScreen>('home');
  const [returnScreen, setReturnScreen] = useState<GameScreen>('home');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [runSummary, setRunSummary] = useState<RunSummary>({
    score: 0,
    coins: 0,
    distance: 0,
    isNewRecord: false,
  });
  const [showHint, setShowHint] = useState(false);

  const engineRef = useRef<GameEngineHandle | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const saveDataRef = useRef<SaveData>(saveData);
  saveDataRef.current = saveData;
  const aiAssetsRef = useRef<AiAsset[]>(aiAssets);
  aiAssetsRef.current = aiAssets;
  const syncTimeoutRef = useRef<number | null>(null);

  // Sync audio settings with Web Audio synthesizer
  useEffect(() => {
    setAudioConfig(saveData.soundEnabled, saveData.musicEnabled);
    if (screen === 'playing' && saveData.musicEnabled) {
      startMusic();
    } else {
      stopMusic();
    }
  }, [saveData.soundEnabled, saveData.musicEnabled, screen]);

  // Firebase Auth + Firestore real-time subscription + Cloud SQL sync
  useEffect(() => {
    let unsubFirestore: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }
      setUser(nextUser);

      if (!nextUser) {
        setSyncStatus(null);
        setAiAssets(loadLocalAiAssets());
        return;
      }

      const displayName =
        nextUser.displayName || nextUser.email?.split('@')[0] || 'Metro Runner';
      const email = nextUser.email || '';

      try {
        setSyncStatus('Syncing cloud save...');
        const merged = await initializeOrMergePlayerDoc(
          nextUser.uid,
          email,
          displayName,
          saveDataRef.current
        );
        if (cancelled) return;

        const cloudAssets = await listAiAssetsFromFirestore(nextUser.uid).catch(() => []);
        if (cancelled) return;

        const mergedAssetsMap = new Map<string, AiAsset>();
        for (const a of cloudAssets) mergedAssetsMap.set(a.id, a);
        for (const a of loadLocalAiAssets()) {
          if (!mergedAssetsMap.has(a.id)) mergedAssetsMap.set(a.id, a);
        }
        const combinedAssets = Array.from(mergedAssetsMap.values());
        setAiAssets(combinedAssets);
        persistLocalAiAssets(combinedAssets);

        const hydrated = hydrateAssetUrls(merged, combinedAssets);
        setSaveData(hydrated);
        persistSaveData(hydrated);

        // Ensure player exists in PostgreSQL
        void syncPlayerWithPostgres(displayName, nextUser.photoURL).catch(() => {});

        setSyncStatus('Cloud sync active');

        unsubFirestore = subscribePlayerState(
          nextUser.uid,
          (remote) => {
            setSaveData((prev) => {
              const next = hydrateAssetUrls(mergeSaveData(prev, remote), aiAssetsRef.current);
              persistSaveData(next);
              return next;
            });
          },
          () => {
            setSyncStatus('Offline (saved locally)');
          }
        );
      } catch {
        if (!cancelled) {
          setSyncStatus('Cloud sync paused · Saved locally');
        }
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
      if (syncTimeoutRef.current) window.clearTimeout(syncTimeoutRef.current);
    };
  }, []);

  const scheduleCloudSync = useCallback((nextData: SaveData) => {
    const activeUser = userRef.current;
    if (!activeUser) return;
    if (syncTimeoutRef.current) {
      window.clearTimeout(syncTimeoutRef.current);
    }
    syncTimeoutRef.current = window.setTimeout(() => {
      const displayName =
        activeUser.displayName || activeUser.email?.split('@')[0] || 'Metro Runner';
      void syncPlayerStateToFirestore(activeUser.uid, displayName, nextData).catch(() => {});
    }, 350);
  }, []);

  const updateSave = useCallback(
    (updater: (prev: SaveData) => SaveData) => {
      setSaveData((prev) => {
        const next = updater(prev);
        persistSaveData(next);
        scheduleCloudSync(next);
        return next;
      });
    },
    [scheduleCloudSync]
  );

  const handleStartRun = useCallback(() => {
    if (hintTimerRef.current) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setHud(INITIAL_HUD);
    setScreen('playing');
    engineRef.current?.startRun();

    if (saveData.hintsEnabled) {
      setShowHint(true);
      hintTimerRef.current = window.setTimeout(() => {
        setShowHint(false);
      }, 3500);
    } else {
      setShowHint(false);
    }
  }, [saveData.hintsEnabled]);

  const handlePause = useCallback(() => {
    SFX.click();
    engineRef.current?.pauseRun();
    setScreen('paused');
  }, []);

  const handleResume = useCallback(() => {
    SFX.click();
    engineRef.current?.resumeRun();
    setScreen('playing');
  }, []);

  const handleGoHome = useCallback(() => {
    SFX.click();
    if (hintTimerRef.current) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setShowHint(false);
    engineRef.current?.goHome();
    setScreen('home');
  }, []);

  const handleGameOver = useCallback(
    (summary: RunSummary) => {
      setShowHint(false);
      setRunSummary(summary);
      let newlyComputedAchievements: { code: string; title: string }[] = [];
      let activeChar: CharacterId = 'dash';

      updateSave((prev) => {
        const nextRuns = (prev.runsCompleted || 0) + 1;
        const nextGames = (prev.totalGames || 0) + 1;
        const nextDist = (prev.totalDistance || 0) + Math.max(0, Math.round(summary.distance));
        const nextHigh = Math.max(prev.highScore, summary.score);
        const draft: SaveData = {
          ...prev,
          highScore: nextHigh,
          coins: prev.coins + summary.coins,
          runsCompleted: nextRuns,
          totalGames: nextGames,
          totalDistance: nextDist,
        };
        newlyComputedAchievements = evaluateAchievements(draft, {
          score: summary.score,
          distance: summary.distance,
        });
        const mergedAch = Array.from(
          new Set([
            ...(prev.achievements || []),
            ...newlyComputedAchievements.map((a) => a.code),
          ])
        );
        activeChar = prev.selectedCharacter;
        return {
          ...draft,
          achievements: mergedAch,
        };
      });

      if (userRef.current) {
        void recordSessionToPostgres({
          characterId: activeChar,
          score: Math.round(summary.score),
          coinsCollected: Math.round(summary.coins),
          distanceMeters: Math.round(summary.distance),
          durationSeconds: Math.round(summary.durationSeconds || 0),
          achievements: newlyComputedAchievements,
        }).catch(() => {});
      }

      setScreen('gameover');
    },
    [updateSave]
  );

  const handleConsumeHeadstart = useCallback(() => {
    updateSave((prev) => ({
      ...prev,
      headstarts: Math.max(0, (prev.headstarts || 0) - 1),
    }));
  }, [updateSave]);

  const handleToggleSound = useCallback(() => {
    updateSave((prev) => {
      const nextSound = !prev.soundEnabled;
      if (nextSound) {
        window.setTimeout(() => SFX.click(), 10);
      }
      return { ...prev, soundEnabled: nextSound };
    });
  }, [updateSave]);

  const handleToggleMusic = useCallback(() => {
    SFX.click();
    updateSave((prev) => ({ ...prev, musicEnabled: !prev.musicEnabled }));
  }, [updateSave]);

  const handleSelectCharacter = useCallback(
    (id: CharacterId) => {
      updateSave((prev) => ({ ...prev, selectedCharacter: id }));
    },
    [updateSave]
  );

  const handleUnlockCharacter = useCallback(
    (id: CharacterId, cost: number) => {
      let purchased = false;
      updateSave((prev) => {
        if (prev.coins < cost || prev.unlockedCharacters.includes(id)) return prev;
        purchased = true;
        return {
          ...prev,
          coins: prev.coins - cost,
          unlockedCharacters: [...prev.unlockedCharacters, id],
          selectedCharacter: id,
        };
      });
      if (purchased && userRef.current) {
        void recordPurchaseToPostgres({
          itemType: 'character',
          itemId: id,
          coinCost: cost,
          unlockedCharacterId: id,
        }).catch(() => {});
      }
    },
    [updateSave]
  );

  const handleClaimDaily = useCallback(() => {
    let claimed = false;
    updateSave((prev) => {
      if (prev.dailyClaimed) return prev;
      claimed = true;
      return {
        ...prev,
        dailyClaimed: true,
        coins: prev.coins + 150,
      };
    });
    if (claimed && userRef.current) {
      void recordPurchaseToPostgres({
        itemType: 'bonus',
        itemId: 'daily_bonus_150',
        coinCost: 0,
      }).catch(() => {});
    }
  }, [updateSave]);

  const handleClaimMilestone = useCallback(() => {
    let claimed = false;
    updateSave((prev) => {
      const unlocked = (prev.runsCompleted || 0) >= 1 || prev.highScore >= 300;
      if (prev.milestoneClaimed || !unlocked) return prev;
      claimed = true;
      return {
        ...prev,
        milestoneClaimed: true,
        coins: prev.coins + 300,
      };
    });
    if (claimed && userRef.current) {
      void recordPurchaseToPostgres({
        itemType: 'bonus',
        itemId: 'milestone_bonus_300',
        coinCost: 0,
      }).catch(() => {});
    }
  }, [updateSave]);

  const handleBuyHeadstart = useCallback(() => {
    let purchased = false;
    updateSave((prev) => {
      if (prev.coins < 80) return prev;
      purchased = true;
      return {
        ...prev,
        coins: prev.coins - 80,
        headstarts: (prev.headstarts || 0) + 3,
      };
    });
    if (purchased && userRef.current) {
      void recordPurchaseToPostgres({
        itemType: 'bundle',
        itemId: 'headstart_3pack',
        coinCost: 80,
      }).catch(() => {});
    }
  }, [updateSave]);

  const handleBuyTurboBundle = useCallback(() => {
    let purchased = false;
    updateSave((prev) => {
      if (prev.coins < 120) return prev;
      purchased = true;
      return {
        ...prev,
        coins: prev.coins - 120,
        headstarts: (prev.headstarts || 0) + 5,
      };
    });
    if (purchased && userRef.current) {
      void recordPurchaseToPostgres({
        itemType: 'bundle',
        itemId: 'turbo_bundle_5pack',
        coinCost: 120,
      }).catch(() => {});
    }
  }, [updateSave]);

  const handleBuyUpgrade = useCallback(
    (id: UpgradeId, price: number) => {
      let purchased = false;
      updateSave((prev) => {
        const currentLv = prev.upgrades[id] || 1;
        if (prev.coins < price || currentLv >= 5) return prev;
        purchased = true;
        return {
          ...prev,
          coins: prev.coins - price,
          upgrades: {
            ...prev.upgrades,
            [id]: currentLv + 1,
          },
        };
      });
      if (purchased && userRef.current) {
        void recordPurchaseToPostgres({
          itemType: 'upgrade',
          itemId: id,
          coinCost: price,
        }).catch(() => {});
      }
    },
    [updateSave]
  );

  const handleResetProgress = useCallback(() => {
    updateSave((prev) => ({
      ...prev,
      highScore: 0,
      coins: 120,
      totalGames: 0,
      totalDistance: 0,
      unlockedCharacters: ['dash'],
      selectedCharacter: 'dash',
      achievements: [],
      dailyClaimed: false,
      milestoneClaimed: false,
      runsCompleted: 0,
      headstarts: 0,
      upgrades: { jetpack: 1, magnet: 1, sneakers: 1, multiplier: 1 },
      appliedSkinAssetId: undefined,
      appliedBackdropAssetId: undefined,
      appliedIconAssetId: undefined,
      appliedSkinUrl: undefined,
      appliedBackdropUrl: undefined,
      appliedIconUrl: undefined,
    }));
  }, [updateSave]);

  const handleSaveAiAsset = useCallback(async (asset: AiAsset) => {
    const compressedUrl = await compressImageForCloud(asset.dataUrl);
    const normalized: AiAsset = { ...asset, dataUrl: compressedUrl };
    setAiAssets((prev) => {
      const next = [normalized, ...prev.filter((a) => a.id !== normalized.id)].slice(0, 12);
      persistLocalAiAssets(next);
      return next;
    });
    if (userRef.current) {
      await saveAiAssetToFirestore(userRef.current.uid, normalized).catch(() => {});
    }
  }, []);

  const handleDeleteAiAsset = useCallback(
    async (assetId: string) => {
      setAiAssets((prev) => {
        const next = prev.filter((a) => a.id !== assetId);
        persistLocalAiAssets(next);
        return next;
      });
      updateSave((prev) => ({
        ...prev,
        appliedSkinAssetId:
          prev.appliedSkinAssetId === assetId ? undefined : prev.appliedSkinAssetId,
        appliedSkinUrl: prev.appliedSkinAssetId === assetId ? undefined : prev.appliedSkinUrl,
        appliedBackdropAssetId:
          prev.appliedBackdropAssetId === assetId ? undefined : prev.appliedBackdropAssetId,
        appliedBackdropUrl:
          prev.appliedBackdropAssetId === assetId ? undefined : prev.appliedBackdropUrl,
        appliedIconAssetId:
          prev.appliedIconAssetId === assetId ? undefined : prev.appliedIconAssetId,
        appliedIconUrl: prev.appliedIconAssetId === assetId ? undefined : prev.appliedIconUrl,
      }));
      if (userRef.current) {
        await deleteAiAssetFromFirestore(userRef.current.uid, assetId).catch(() => {});
      }
    },
    [updateSave]
  );

  const handleApplyAiAsset = useCallback(
    (kind: 'skin' | 'backdrop' | 'icon', asset: AiAsset | null) => {
      updateSave((prev) => {
        if (kind === 'skin') {
          return {
            ...prev,
            appliedSkinAssetId: asset?.id,
            appliedSkinUrl: asset?.dataUrl,
          };
        }
        if (kind === 'backdrop') {
          return {
            ...prev,
            appliedBackdropAssetId: asset?.id,
            appliedBackdropUrl: asset?.dataUrl,
          };
        }
        return {
          ...prev,
          appliedIconAssetId: asset?.id,
          appliedIconUrl: asset?.dataUrl,
        };
      });
    },
    [updateSave]
  );

  return (
    <div className="relative min-h-screen w-full overflow-hidden select-none">
      {/* Persistent 3D WebGL Game World */}
      <MetroGameCanvas
        ref={engineRef}
        saveData={saveData}
        onHudUpdate={setHud}
        onGameOver={handleGameOver}
        onRequestPause={handlePause}
        onConsumeHeadstart={handleConsumeHeadstart}
      />

      {/* Home Overlay */}
      {screen === 'home' && (
        <HomeOverlay
          saveData={saveData}
          user={user}
          onPlay={handleStartRun}
          onOpenCharacters={() => {
            SFX.click();
            setReturnScreen('home');
            setScreen('characters');
          }}
          onOpenShop={() => {
            SFX.click();
            setScreen('shop');
          }}
          onOpenSettings={() => {
            SFX.click();
            setReturnScreen('home');
            setScreen('settings');
          }}
          onOpenProfile={() => {
            SFX.click();
            setProfileOpen(true);
          }}
          onOpenAiHub={() => {
            SFX.click();
            setAiHubInitialTab('image');
            setScreen('ai_hub');
          }}
          onOpenVoiceCoach={() => {
            SFX.click();
            setAiHubInitialTab('voice');
            setScreen('ai_hub');
          }}
          onOpenLeaderboard={() => {
            SFX.click();
            setScreen('leaderboard');
          }}
          onToggleSound={handleToggleSound}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen === 'playing' && (
        <GameplayHUD
          hud={hud}
          soundEnabled={saveData.soundEnabled}
          showHint={showHint}
          headstartsOwned={saveData.headstarts || 0}
          language={saveData.language}
          onToggleSound={handleToggleSound}
          onPause={handlePause}
          onUseHeadstart={() => engineRef.current?.activateHeadstart()}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && (
        <PauseModal
          saveData={saveData}
          onToggleMusic={handleToggleMusic}
          onToggleSfx={handleToggleSound}
          onResume={handleResume}
          onRestart={handleStartRun}
          onOpenSettings={() => {
            SFX.click();
            setReturnScreen('paused');
            setScreen('settings');
          }}
          onHome={handleGoHome}
        />
      )}

      {/* Game Over Modal */}
      {screen === 'gameover' && (
        <GameOverModal
          summary={runSummary}
          saveData={saveData}
          onPlayAgain={handleStartRun}
          onOpenCharacters={() => {
            SFX.click();
            setReturnScreen('gameover');
            setScreen('characters');
          }}
          onHome={handleGoHome}
        />
      )}

      {/* Character Selection Screen */}
      {screen === 'characters' && (
        <CharacterSelectionScreen
          saveData={saveData}
          onBack={() => setScreen(returnScreen)}
          onSelectCharacter={handleSelectCharacter}
          onUnlockCharacter={handleUnlockCharacter}
        />
      )}

      {/* Shop Screen */}
      {screen === 'shop' && (
        <ShopScreen
          saveData={saveData}
          onBack={() => setScreen('home')}
          onClaimDaily={handleClaimDaily}
          onClaimMilestone={handleClaimMilestone}
          onBuyHeadstart={handleBuyHeadstart}
          onBuyTurboBundle={handleBuyTurboBundle}
          onBuyUpgrade={handleBuyUpgrade}
        />
      )}

      {/* Settings Screen */}
      {screen === 'settings' && (
        <SettingsScreen
          saveData={saveData}
          onBack={() => setScreen(returnScreen)}
          onUpdateSettings={(patch) => updateSave((prev) => ({ ...prev, ...patch }))}
          onResetProgress={handleResetProgress}
        />
      )}

      {/* AI Hub Screen (Image Studio, Voice Coach, Video Studio) */}
      {screen === 'ai_hub' && (
        <AiHubScreen
          initialTab={aiHubInitialTab}
          saveData={saveData}
          aiAssets={aiAssets}
          onBack={() => setScreen('home')}
          onSaveAsset={handleSaveAiAsset}
          onDeleteAsset={handleDeleteAiAsset}
          onApplyAsset={handleApplyAiAsset}
        />
      )}

      {/* Global Leaderboard & Analytics Screen */}
      {screen === 'leaderboard' && (
        <LeaderboardScreen
          user={user}
          saveData={saveData}
          onBack={() => setScreen('home')}
          onOpenAuth={() => setProfileOpen(true)}
        />
      )}

      {/* Player Profile & Auth Modal */}
      {profileOpen && (
        <PlayerProfileModal
          user={user}
          saveData={saveData}
          syncStatus={syncStatus}
          onClose={() => setProfileOpen(false)}
        />
      )}
    </div>
  );
}
