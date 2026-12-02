import { useState } from 'react';
import { CharacterId, SaveData, t } from '../types/game';
import { SFX } from '../utils/audio';
import { CHARACTERS } from '../utils/storage';
import { CharacterPreviewCanvas } from './CharacterPreviewCanvas';

interface CharacterSelectionScreenProps {
  saveData: SaveData;
  onBack: () => void;
  onSelectCharacter: (id: CharacterId) => void;
  onUnlockCharacter: (id: CharacterId, cost: number) => void;
}

export function CharacterSelectionScreen({
  saveData,
  onBack,
  onSelectCharacter,
  onUnlockCharacter,
}: CharacterSelectionScreenProps) {
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [trickTrigger, setTrickTrigger] = useState(0);
  const lang = saveData.language || 'en';

  const activeCfg =
    CHARACTERS.find((c) => c.id === saveData.selectedCharacter) || CHARACTERS[0];

  const handleSelect = (id: CharacterId) => {
    SFX.click();
    setToastMsg(null);
    onSelectCharacter(id);
    setTrickTrigger((n) => n + 1);
  };

  const handleUnlock = (id: CharacterId, name: string, cost: number) => {
    if (saveData.coins < cost) {
      SFX.click();
      setToastMsg(`Need ${cost - saveData.coins} more coins to unlock ${name}!`);
      return;
    }
    SFX.powerup();
    setToastMsg(null);
    onUnlockCharacter(id, cost);
    setTrickTrigger((n) => n + 1);
  };

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-light-surface text-light-on-surface font-body">
      <div className="animate-screen-enter min-h-screen max-w-md md:max-w-xl mx-auto flex flex-col gap-gutter-md p-gutter-md">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                SFX.click();
                onBack();
              }}
              aria-label="Back to Metro Dash"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant transition-transform duration-150 hover:bg-light-surface-container active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface leading-none">
                {t(lang, 'selectRunner')}
              </h1>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                {t(lang, 'selectRunnerSub')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-gutter-md py-2 rounded-full bg-gold text-on-gold border-b-4 border-warning">
            <span
              className="material-symbols-outlined text-title-md"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              monetization_on
            </span>
            <span className="font-mono text-mono-hud tabular-nums">
              {saveData.coins.toLocaleString()}
            </span>
          </div>
        </header>

        {/* Live 3D Runner Showcase */}
        <section
          onClick={() => setTrickTrigger((n) => n + 1)}
          title="Click to preview jump trick"
          className="relative w-full h-56 md:h-64 rounded-xl bg-dark-surface-container border-2 border-light-primary overflow-hidden cursor-pointer"
        >
          <CharacterPreviewCanvas
            character={activeCfg}
            trickTrigger={trickTrigger}
            skinUrl={saveData.appliedSkinUrl}
          />
          <div className="absolute inset-x-0 bottom-0 p-gutter-md bg-gradient-to-t from-black/75 via-black/45 to-transparent flex items-end justify-between gap-gutter-sm pointer-events-none">
            <div>
              <span className="font-body text-label-sm text-gold uppercase tracking-wide block">
                {activeCfg.role}
              </span>
              <h2 className="font-headline text-headline-lg-mobile text-dark-on-surface leading-none">
                {activeCfg.name}
              </h2>
            </div>
            <span className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap">
              {activeCfg.perk}
            </span>
          </div>
        </section>

        {/* Insufficient Coins / Status Toast */}
        {toastMsg && (
          <div
            className="rounded-lg p-gutter-sm px-gutter-md bg-light-error-container text-light-on-error-container font-body text-label-lg flex items-center gap-gutter-sm"
            role="status"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              error
            </span>
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Character Roster */}
        <main className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm pb-gutter-lg">
          {CHARACTERS.map((char) => {
            const unlocked = saveData.unlockedCharacters.includes(char.id);
            const selected = saveData.selectedCharacter === char.id;
            const canAfford = saveData.coins >= char.cost;
            const badgeText = selected
              ? 'Active'
              : unlocked
              ? 'Owned'
              : `${char.cost} Coins`;
            const badgeClass = selected
              ? 'bg-light-primary text-light-on-primary'
              : unlocked
              ? 'bg-light-surface-container-high text-light-on-surface'
              : 'bg-gold text-on-gold';

            return (
              <article
                key={char.id}
                className={`rounded-lg bg-light-surface-container-lowest p-gutter-md flex flex-col justify-between gap-gutter-sm border-2 ${
                  selected ? 'border-light-primary' : 'border-light-outline-variant'
                }`}
              >
                <div>
                  <header className="flex items-start justify-between gap-gutter-sm mb-1.5">
                    <div>
                      <h3 className="font-body text-title-lg text-light-on-surface">
                        {char.name}
                      </h3>
                      <p className="font-body text-label-sm text-light-on-surface-variant">
                        {char.role} · {char.perk}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full font-body text-label-sm whitespace-nowrap ${badgeClass}`}
                    >
                      {badgeText}
                    </span>
                  </header>
                  <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                    {char.desc}
                  </p>
                </div>

                <footer className="pt-gutter-xs">
                  {selected ? (
                    <button
                      type="button"
                      onClick={() => setTrickTrigger((n) => n + 1)}
                      className="w-full py-2.5 px-gutter-md rounded-full bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer"
                    >
                      Selected
                    </button>
                  ) : unlocked ? (
                    <button
                      type="button"
                      onClick={() => handleSelect(char.id)}
                      className="w-full py-2.5 px-gutter-md rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-lg hover:bg-light-primary hover:text-light-on-primary transition-colors duration-150 cursor-pointer"
                    >
                      Select Runner
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleUnlock(char.id, char.name, char.cost)}
                      className={`w-full py-2.5 px-gutter-md rounded-full font-body text-label-lg cursor-pointer ${
                        canAfford
                          ? 'bg-gold text-on-gold border-b-4 border-warning hover:brightness-105'
                          : 'bg-light-surface-variant text-light-on-surface-variant hover:brightness-95'
                      }`}
                    >
                      Unlock {char.cost} Coins
                    </button>
                  )}
                </footer>
              </article>
            );
          })}
        </main>
      </div>
    </div>
  );
}
