import { User } from 'firebase/auth';
import { SaveData, t } from '../types/game';
import { CHARACTERS } from '../utils/storage';

interface HomeOverlayProps {
  saveData: SaveData;
  user: User | null;
  onPlay: () => void;
  onOpenCharacters: () => void;
  onOpenShop: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenAiHub: () => void;
  onOpenVoiceCoach: () => void;
  onOpenLeaderboard: () => void;
  onToggleSound: () => void;
}

export function HomeOverlay({
  saveData,
  user,
  onPlay,
  onOpenCharacters,
  onOpenShop,
  onOpenSettings,
  onOpenProfile,
  onOpenAiHub,
  onOpenVoiceCoach,
  onOpenLeaderboard,
  onToggleSound,
}: HomeOverlayProps) {
  const activeChar =
    CHARACTERS.find((c) => c.id === saveData.selectedCharacter) || CHARACTERS[0];
  const lang = saveData.language || 'en';
  const avatarSrc = saveData.appliedIconUrl || user?.photoURL || null;
  const playerLabel = user ? user.displayName || user.email?.split('@')[0] || 'Runner' : 'Guest';

  return (
    <main className="animate-screen-enter fixed inset-0 z-30 flex flex-col justify-between p-gutter-md md:p-gutter-lg pointer-events-none">
      {/* Top Cluster: Stats Bar + Title Banner */}
      <div className="w-full flex flex-col items-center gap-gutter-md">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-gutter-sm pointer-events-auto">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open player profile"
              className="inline-flex items-center gap-1.5 pl-1.5 pr-gutter-md py-1.5 min-h-[44px] rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant transition-transform duration-150 hover:bg-light-surface-container active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt="Player avatar"
                  className="w-7 h-7 rounded-full object-cover border border-gold shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    person
                  </span>
                </span>
              )}
              <span className="font-body text-label-lg max-w-[96px] truncate">
                {playerLabel}
              </span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  user ? 'bg-success' : 'bg-light-outline'
                }`}
                aria-hidden="true"
              />
            </button>

            <div className="flex items-center gap-1.5 px-gutter-md py-2 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant">
              <span
                className="material-symbols-outlined text-title-md text-light-primary"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                emoji_events
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                {t(lang, 'best')}
              </span>
              <span className="font-mono text-mono-hud text-light-primary tabular-nums">
                {saveData.highScore.toLocaleString()}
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
                {saveData.coins.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={onOpenVoiceCoach}
              aria-label="Open Dash Voice Coach"
              title="Dash Coach Voice Assistant"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-primary border-2 border-light-outline-variant transition-transform duration-150 hover:bg-light-surface-container active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                mic
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label="Toggle sound"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant transition-transform duration-150 hover:bg-light-surface-container active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {saveData.soundEnabled ? 'volume_up' : 'volume_off'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open settings"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant transition-transform duration-150 hover:bg-light-surface-container active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                settings
              </span>
            </button>
          </div>
        </div>

        {/* Title Banner */}
        <div className="max-w-lg w-full mx-auto text-center pointer-events-none">
          <div className="inline-block px-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container/90 border-2 border-gold shadow-lg">
            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-gold tracking-wide leading-none">
              METRO DASH
            </h1>
            <p className="font-body text-label-sm text-dark-on-surface mt-1">
              {t(lang, 'activeRunner')}:{' '}
              <span className="text-gold">{activeChar.name}</span>
              {saveData.headstarts > 0 && (
                <span className="text-dark-on-surface-variant">
                  {' '}
                  · {saveData.headstarts} Headstart{saveData.headstarts > 1 ? 's' : ''}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Action Dock */}
      <div className="max-w-lg w-full mx-auto flex flex-col gap-gutter-sm pointer-events-auto pb-gutter-sm">
        <button
          type="button"
          onClick={onPlay}
          className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-4 rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-headline-md transition-transform duration-150 hover:brightness-110 active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
        >
          <span
            className="material-symbols-outlined text-headline-md"
            style={{ fontVariationSettings: "'FILL' 1" }}
            aria-hidden="true"
          >
            play_arrow
          </span>
          <span className="whitespace-nowrap shrink-0">{t(lang, 'playRun')}</span>
        </button>

        <div className="grid grid-cols-3 gap-gutter-sm">
          <button
            type="button"
            onClick={onOpenCharacters}
            className="inline-flex items-center justify-center gap-1 px-gutter-sm py-3 min-h-[44px] rounded-full bg-light-surface-container-lowest text-light-on-surface border-b-4 border-light-outline-variant font-body text-label-lg transition-transform duration-150 hover:bg-light-surface-container active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-title-md text-light-primary"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              directions_run
            </span>
            <span className="whitespace-nowrap shrink-0">{t(lang, 'runners')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenShop}
            className="inline-flex items-center justify-center gap-1 px-gutter-sm py-3 min-h-[44px] rounded-full bg-light-surface-container-lowest text-light-on-surface border-b-4 border-light-outline-variant font-body text-label-lg transition-transform duration-150 hover:bg-light-surface-container active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-title-md text-warning"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              storefront
            </span>
            <span className="whitespace-nowrap shrink-0">{t(lang, 'shop')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center justify-center gap-1 px-gutter-sm py-3 min-h-[44px] rounded-full bg-light-surface-container-lowest text-light-on-surface border-b-4 border-light-outline-variant font-body text-label-lg transition-transform duration-150 hover:bg-light-surface-container active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-title-md text-light-secondary"
              aria-hidden="true"
            >
              tune
            </span>
            <span className="whitespace-nowrap shrink-0">{t(lang, 'settings')}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm">
          <button
            type="button"
            onClick={onOpenAiHub}
            className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-3 min-h-[44px] rounded-full bg-dark-surface-container text-gold border-b-4 border-dark-outline-variant font-body text-label-lg transition-transform duration-150 hover:brightness-110 active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-title-md text-gold"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <span className="whitespace-nowrap shrink-0">{t(lang, 'aiHub')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-3 min-h-[44px] rounded-full bg-light-surface-container-lowest text-light-on-surface border-b-4 border-light-outline-variant font-body text-label-lg transition-transform duration-150 hover:bg-light-surface-container active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-title-md text-light-tertiary"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              leaderboard
            </span>
            <span className="whitespace-nowrap shrink-0">{t(lang, 'leaderboard')}</span>
          </button>
        </div>
      </div>
    </main>
  );
}
