/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterSelectionScreen } from './components/CharacterSelectionScreen';
import { GameOverModal } from './components/GameOverModal';
import { GameplayHUD } from './components/GameplayHUD';
import { HomeOverlay } from './components/HomeOverlay';
import { GameEngineHandle, MetroGameCanvas } from './components/MetroGameCanvas';
import { PauseModal } from './components/PauseModal';
import { SettingsScreen } from './components/SettingsScreen';
import { ShopScreen } from './components/ShopScreen';
import {
  CharacterId,
  GameScreen,
  HudSnapshot,
  RunSummary,
  SaveData,
  UpgradeId,
} from './types/game';
import { setAudioConfig, SFX, startMusic, stopMusic } from './utils/audio';
import { loadSaveData, persistSaveData } from './utils/storage';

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

export default function App() {
  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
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

  // Sync audio settings with Web Audio synthesizer
  useEffect(() => {
    setAudioConfig(saveData.soundEnabled, saveData.musicEnabled);
    if (screen === 'playing' && saveData.musicEnabled) {
      startMusic();
    } else {
      stopMusic();
    }
  }, [saveData.soundEnabled, saveData.musicEnabled, screen]);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSaveData((prev) => {
      const next = updater(prev);
      persistSaveData(next);
      return next;
    });
  }, []);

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
      updateSave((prev) => ({
        ...prev,
        highScore: Math.max(prev.highScore, summary.score),
        coins: prev.coins + summary.coins,
        runsCompleted: (prev.runsCompleted || 0) + 1,
      }));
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
      updateSave((prev) => {
        if (prev.coins < cost || prev.unlockedCharacters.includes(id)) return prev;
        return {
          ...prev,
          coins: prev.coins - cost,
          unlockedCharacters: [...prev.unlockedCharacters, id],
          selectedCharacter: id,
        };
      });
    },
    [updateSave]
  );

  const handleClaimDaily = useCallback(() => {
    updateSave((prev) => {
      if (prev.dailyClaimed) return prev;
      return {
        ...prev,
        dailyClaimed: true,
        coins: prev.coins + 150,
      };
    });
  }, [updateSave]);

  const handleClaimMilestone = useCallback(() => {
    updateSave((prev) => {
      const unlocked = (prev.runsCompleted || 0) >= 1 || prev.highScore >= 300;
      if (prev.milestoneClaimed || !unlocked) return prev;
      return {
        ...prev,
        milestoneClaimed: true,
        coins: prev.coins + 300,
      };
    });
  }, [updateSave]);

  const handleBuyHeadstart = useCallback(() => {
    updateSave((prev) => {
      if (prev.coins < 80) return prev;
      return {
        ...prev,
        coins: prev.coins - 80,
        headstarts: (prev.headstarts || 0) + 3,
      };
    });
  }, [updateSave]);

  const handleBuyTurboBundle = useCallback(() => {
    updateSave((prev) => {
      if (prev.coins < 120) return prev;
      return {
        ...prev,
        coins: prev.coins - 120,
        headstarts: (prev.headstarts || 0) + 5,
      };
    });
  }, [updateSave]);

  const handleBuyUpgrade = useCallback(
    (id: UpgradeId, price: number) => {
      updateSave((prev) => {
        const currentLv = prev.upgrades[id] || 1;
        if (prev.coins < price || currentLv >= 5) return prev;
        return {
          ...prev,
          coins: prev.coins - price,
          upgrades: {
            ...prev.upgrades,
            [id]: currentLv + 1,
          },
        };
      });
    },
    [updateSave]
  );

  const handleResetProgress = useCallback(() => {
    updateSave((prev) => ({
      ...prev,
      highScore: 0,
      coins: 120,
      unlockedCharacters: ['dash'],
      selectedCharacter: 'dash',
      dailyClaimed: false,
      milestoneClaimed: false,
      runsCompleted: 0,
      headstarts: 0,
      upgrades: { jetpack: 1, magnet: 1, sneakers: 1, multiplier: 1 },
    }));
  }, [updateSave]);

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
    </div>
  );
}
