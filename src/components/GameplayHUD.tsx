import { ActiveEffects, HudSnapshot, LanguageCode, t } from '../types/game';

interface GameplayHUDProps {
  hud: HudSnapshot;
  soundEnabled: boolean;
  showHint: boolean;
  headstartsOwned: number;
  language: LanguageCode;
  onToggleSound: () => void;
  onPause: () => void;
  onUseHeadstart: () => void;
}

const POWERUP_META: { key: keyof ActiveEffects; label: string; colorClass: string }[] = [
  { key: 'magnet', label: 'Magnet', colorClass: 'bg-light-error text-light-on-error' },
  {
    key: 'jetpack',
    label: 'Jetpack',
    colorClass: 'bg-light-tertiary-container text-light-on-tertiary-container',
  },
  { key: 'sneakers', label: 'Sneakers', colorClass: 'bg-success text-on-success' },
  { key: 'multiplier', label: '2x Score', colorClass: 'bg-gold text-on-gold' },
];

export function GameplayHUD({
  hud,
  soundEnabled,
  showHint,
  headstartsOwned,
  language,
  onToggleSound,
  onPause,
  onUseHeadstart,
}: GameplayHUDProps) {
  return (
    <>
      <header className="animate-screen-enter fixed inset-x-0 top-0 z-20 p-gutter-md md:p-gutter-lg pointer-events-none">
        <div className="max-w-5xl mx-auto flex items-start justify-between gap-gutter-sm">
          {/* Score & Coins Cluster */}
          <div className="flex flex-col gap-gutter-sm pointer-events-auto">
            <div className="flex items-center gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm px-gutter-md py-2 rounded-full bg-dark-surface-container/90 text-dark-on-surface border-2 border-dark-outline-variant">
                <span className="font-mono text-mono-hud tabular-nums">
                  {String(hud.score).padStart(6, '0')}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-mono text-label-sm tabular-nums">
                  x{hud.multiplier}
                </span>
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
                  {hud.coins.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Active Power-Up Timers */}
            <div className="flex flex-wrap items-center gap-gutter-xs">
              {POWERUP_META.map((item) => {
                const remaining = hud.activeEffects[item.key];
                if (remaining <= 0) return null;
                return (
                  <div
                    key={item.key}
                    className={`px-2.5 py-1 rounded-full font-mono text-label-sm tabular-nums ${item.colorClass}`}
                  >
                    {item.label} {Math.ceil(remaining)}s
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Controls Cluster */}
          <div className="flex items-center gap-gutter-sm pointer-events-auto">
            <button
              type="button"
              onClick={onToggleSound}
              aria-label="Toggle sound"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant transition-transform duration-150 hover:bg-light-surface-container active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {soundEnabled ? 'volume_up' : 'volume_off'}
              </span>
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause run"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant transition-transform duration-150 hover:bg-light-surface-container active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                pause
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Optional Headstart Boost Trigger at start of run */}
      {hud.headstartWindow && headstartsOwned > 0 && (
        <div className="fixed bottom-20 inset-x-0 z-20 flex justify-center pointer-events-none px-gutter-md">
          <button
            type="button"
            onClick={onUseHeadstart}
            className="pointer-events-auto inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded-full bg-gold text-on-gold border-b-4 border-warning font-body text-label-lg shadow-lg transition-transform duration-150 hover:brightness-105 active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-title-lg"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              rocket_launch
            </span>
            <span className="whitespace-nowrap">Use Headstart ({headstartsOwned})</span>
          </button>
        </div>
      )}

      {/* Subtle Control Hint Toast at start of run */}
      {showHint && (
        <div className="fixed inset-x-0 bottom-8 z-20 flex justify-center pointer-events-none px-gutter-md">
          <div className="px-gutter-md py-2 rounded-full bg-dark-surface-container/90 text-dark-on-surface border border-dark-outline-variant">
            <span className="font-body text-label-sm">{t(language, 'controlHint')}</span>
          </div>
        </div>
      )}
    </>
  );
}
