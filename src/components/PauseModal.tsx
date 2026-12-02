import { SaveData, t } from '../types/game';

interface PauseModalProps {
  saveData: SaveData;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onHome: () => void;
}

export function PauseModal({
  saveData,
  onToggleMusic,
  onToggleSfx,
  onResume,
  onRestart,
  onOpenSettings,
  onHome,
}: PauseModalProps) {
  const lang = saveData.language || 'en';

  return (
    <section
      className="fixed inset-0 z-40 flex items-center justify-center bg-dark-scrim/70 p-gutter-md"
      aria-modal="true"
      role="dialog"
      aria-labelledby="pause-modal-title"
    >
      <div className="animate-modal-enter w-full max-w-sm rounded-xl bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md text-center shadow-2xl">
        <header className="flex flex-col items-center gap-gutter-xs">
          <div className="w-14 h-14 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center mb-1">
            <span className="material-symbols-outlined text-headline-lg-mobile" aria-hidden="true">
              pause
            </span>
          </div>
          <h2
            id="pause-modal-title"
            className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface leading-none"
          >
            {t(lang, 'pausedTitle')}
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            {t(lang, 'pausedSub')}
          </p>
        </header>

        {/* Quick Audio Toggles */}
        <section className="flex flex-col gap-gutter-xs text-left">
          <div className="flex items-center justify-between gap-gutter-md p-gutter-sm rounded-md bg-light-surface-container-low">
            <span className="font-body text-title-md text-light-on-surface">
              Background Music
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={saveData.musicEnabled}
              aria-label="Toggle background music"
              onClick={onToggleMusic}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                saveData.musicEnabled ? 'bg-light-primary' : 'bg-light-outline'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-light-on-primary transition-transform duration-150 ${
                  saveData.musicEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-gutter-md p-gutter-sm rounded-md bg-light-surface-container-low">
            <span className="font-body text-title-md text-light-on-surface">
              Sound Effects
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={saveData.soundEnabled}
              aria-label="Toggle sound effects"
              onClick={onToggleSfx}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                saveData.soundEnabled ? 'bg-light-primary' : 'bg-light-outline'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-light-on-primary transition-transform duration-150 ${
                  saveData.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Navigation Actions */}
        <footer className="flex flex-col gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-gutter-sm py-3.5 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg hover:brightness-110 active:translate-y-0.5 cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-title-lg"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              play_arrow
            </span>
            <span>{t(lang, 'resumeRun')}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full inline-flex items-center justify-center gap-gutter-sm py-3 px-gutter-lg rounded-full bg-light-surface-container-lowest text-light-on-surface border-b-4 border-light-outline-variant font-body text-label-lg hover:bg-light-surface-container active:translate-y-0.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              replay
            </span>
            <span>{t(lang, 'restart')}</span>
          </button>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-gutter-md rounded-full bg-light-surface-container text-light-on-surface font-body text-label-lg hover:bg-light-surface-container-high cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                tune
              </span>
              <span>{t(lang, 'settings')}</span>
            </button>

            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-gutter-md rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-lg hover:bg-light-surface-container-high cursor-pointer"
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
