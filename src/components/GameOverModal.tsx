import { RunSummary, SaveData, t } from '../types/game';
import { CHARACTERS } from '../utils/storage';
import { CharacterPreviewCanvas } from './CharacterPreviewCanvas';

interface GameOverModalProps {
  summary: RunSummary;
  saveData: SaveData;
  onPlayAgain: () => void;
  onOpenCharacters: () => void;
  onHome: () => void;
}

export function GameOverModal({
  summary,
  saveData,
  onPlayAgain,
  onOpenCharacters,
  onHome,
}: GameOverModalProps) {
  const lang = saveData.language || 'en';
  const activeChar =
    CHARACTERS.find((c) => c.id === saveData.selectedCharacter) || CHARACTERS[0];

  return (
    <section
      className="fixed inset-0 z-40 flex items-center justify-center bg-dark-scrim/75 p-gutter-md overflow-y-auto"
      aria-modal="true"
      role="dialog"
      aria-labelledby="gameover-modal-title"
    >
      <div className="animate-modal-enter w-full max-w-sm rounded-xl bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md text-center shadow-2xl my-auto">
        {/* Top Status & Animated 3D Runner Vignette */}
        <header className="flex flex-col items-center gap-gutter-xs">
          <div className="w-full h-32 rounded-lg bg-dark-surface-container border-2 border-light-error/60 overflow-hidden mb-1">
            <CharacterPreviewCanvas
              character={activeChar}
              mode="busted"
              skinUrl={saveData.appliedSkinUrl}
            />
          </div>

          {summary.isNewRecord && (
            <span className="inline-block px-3 py-1 rounded-full bg-gold text-on-gold font-body text-label-sm">
              {t(lang, 'newHighScore')}
            </span>
          )}
          <h2
            id="gameover-modal-title"
            className="font-headline text-display-lg-mobile md:text-display-lg text-light-error leading-none"
          >
            GAME OVER
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {t(lang, 'bustedSub')}{' '}
            <span className="text-light-on-surface font-bold">{activeChar.name}</span>.
          </p>
        </header>

        {/* Primary Score & Coins Grid */}
        <section className="grid grid-cols-2 gap-gutter-sm">
          <article className="rounded-lg bg-light-surface-container-low border-2 border-light-outline-variant p-gutter-md flex flex-col items-center gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              {t(lang, 'finalScore')}
            </span>
            <span className="font-mono text-headline-md text-light-primary tabular-nums">
              {summary.score.toLocaleString()}
            </span>
          </article>

          <article className="rounded-lg bg-light-surface-container-low border-2 border-light-outline-variant p-gutter-md flex flex-col items-center gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              {t(lang, 'coinsCollected')}
            </span>
            <div className="flex items-center gap-1">
              <span
                className="material-symbols-outlined text-title-md text-light-tertiary"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                monetization_on
              </span>
              <span className="font-mono text-headline-md text-light-tertiary tabular-nums">
                +{summary.coins.toLocaleString()}
              </span>
            </div>
          </article>
        </section>

        {/* Secondary Run Summary */}
        <section className="rounded-lg bg-light-surface-container p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              {t(lang, 'allTimeBest')}
            </span>
            <span className="font-mono text-title-md text-light-primary tabular-nums">
              {saveData.highScore.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              {t(lang, 'totalCoinBank')}
            </span>
            <span className="font-mono text-title-md text-light-on-surface tabular-nums">
              {saveData.coins.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              {t(lang, 'distanceCovered')}
            </span>
            <span className="font-mono text-title-md text-light-on-surface tabular-nums">
              {summary.distance.toLocaleString()} m
            </span>
          </div>
        </section>

        {/* Primary Actions */}
        <footer className="flex flex-col gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            onClick={onPlayAgain}
            className="w-full inline-flex items-center justify-center gap-gutter-sm py-3.5 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg transition-transform duration-150 hover:brightness-110 active:translate-y-0.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              replay
            </span>
            <span>{t(lang, 'playAgain')}</span>
          </button>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              onClick={onOpenCharacters}
              className="inline-flex items-center justify-center gap-1.5 py-3 px-gutter-md rounded-full bg-light-surface-container-lowest text-light-on-surface border-b-4 border-light-outline-variant font-body text-label-lg hover:bg-light-surface-container cursor-pointer"
            >
              <span
                className="material-symbols-outlined text-title-md text-light-primary"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                directions_run
              </span>
              <span>{t(lang, 'runners')}</span>
            </button>

            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center justify-center gap-1.5 py-3 px-gutter-md rounded-full bg-light-surface-container-lowest text-light-on-surface border-b-4 border-light-outline-variant font-body text-label-lg hover:bg-light-surface-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                home
              </span>
              <span>{t(lang, 'home')}</span>
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}
