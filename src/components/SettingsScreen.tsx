import { useState } from 'react';
import { GraphicsQuality, LanguageCode, SaveData, t } from '../types/game';
import { SFX } from '../utils/audio';

interface SettingsScreenProps {
  saveData: SaveData;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<SaveData>) => void;
  onResetProgress: () => void;
}

interface SwitchRowProps {
  title: string;
  subtitle: string;
  checked: boolean;
  onToggle: () => void;
}

function SwitchRow({ title, subtitle, checked, onToggle }: SwitchRowProps) {
  return (
    <div className="flex items-center justify-between gap-gutter-md p-gutter-sm rounded-md bg-light-surface-container-low">
      <div>
        <span className="block font-body text-title-md text-light-on-surface">{title}</span>
        <span className="block font-body text-label-sm text-light-on-surface-variant">
          {subtitle}
        </span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={onToggle}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
          checked ? 'bg-light-primary' : 'bg-light-outline'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-light-on-primary transition-transform duration-150 ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsScreen({
  saveData,
  onBack,
  onUpdateSettings,
  onResetProgress,
}: SettingsScreenProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const lang = saveData.language || 'en';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-light-surface text-light-on-surface font-body">
      <div className="animate-screen-enter min-h-screen max-w-md md:max-w-xl mx-auto flex flex-col gap-gutter-lg p-gutter-md">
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
                {t(lang, 'settings')}
              </h1>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Audio, controls &amp; saved data
              </p>
            </div>
          </div>
        </header>

        {/* Audio & Feedback Section */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-body text-title-md text-light-on-surface-variant px-1">
            Audio &amp; Feedback
          </h2>

          <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-sm flex flex-col gap-gutter-xs">
            <SwitchRow
              title="Sound Effects"
              subtitle="Coin chimes, jumps, and train horns"
              checked={saveData.soundEnabled}
              onToggle={() => {
                const next = !saveData.soundEnabled;
                onUpdateSettings({ soundEnabled: next });
                if (next) SFX.click();
              }}
            />

            <SwitchRow
              title="Background Music"
              subtitle="Upbeat arcade synth track"
              checked={saveData.musicEnabled}
              onToggle={() => {
                SFX.click();
                onUpdateSettings({ musicEnabled: !saveData.musicEnabled });
              }}
            />

            <SwitchRow
              title="Vibration"
              subtitle="Haptic feedback on collisions"
              checked={saveData.vibrationEnabled}
              onToggle={() => {
                SFX.click();
                onUpdateSettings({ vibrationEnabled: !saveData.vibrationEnabled });
              }}
            />

            <SwitchRow
              title="Control Hints"
              subtitle="Show swipe guide at run start"
              checked={saveData.hintsEnabled}
              onToggle={() => {
                SFX.click();
                onUpdateSettings({ hintsEnabled: !saveData.hintsEnabled });
              }}
            />
          </div>
        </section>

        {/* Language & Graphics Quality */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-body text-title-md text-light-on-surface-variant px-1">
            Preferences
          </h2>
          <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-md">
              <label
                htmlFor="select-language"
                className="font-body text-title-md text-light-on-surface"
              >
                Language
              </label>
              <select
                id="select-language"
                value={saveData.language}
                onChange={(e) => {
                  SFX.click();
                  onUpdateSettings({ language: e.target.value as LanguageCode });
                }}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-body text-body-md py-1.5 px-3"
              >
                <option value="en">English</option>
                <option value="es">Español</option>
                <option value="fr">Français</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-gutter-md">
              <label
                htmlFor="select-graphics"
                className="font-body text-title-md text-light-on-surface"
              >
                Graphics Quality
              </label>
              <select
                id="select-graphics"
                value={saveData.graphicsQuality}
                onChange={(e) => {
                  SFX.click();
                  onUpdateSettings({ graphicsQuality: e.target.value as GraphicsQuality });
                }}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-body text-body-md py-1.5 px-3"
              >
                <option value="high">High (60 FPS)</option>
                <option value="balanced">Balanced</option>
              </select>
            </div>
          </div>
        </section>

        {/* Controls Guide */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-body text-title-md text-light-on-surface-variant px-1">
            Controls
          </h2>
          <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md grid grid-cols-2 gap-gutter-sm">
            <div className="p-gutter-sm rounded-md bg-light-surface-container-low">
              <span className="font-body text-label-sm text-light-primary block">
                Swipe Left / Right
              </span>
              <span className="font-body text-body-md text-light-on-surface">
                Switch Lanes (A / D)
              </span>
            </div>
            <div className="p-gutter-sm rounded-md bg-light-surface-container-low">
              <span className="font-body text-label-sm text-light-primary block">
                Swipe Up
              </span>
              <span className="font-body text-body-md text-light-on-surface">
                Jump (W / Space)
              </span>
            </div>
            <div className="p-gutter-sm rounded-md bg-light-surface-container-low">
              <span className="font-body text-label-sm text-light-primary block">
                Swipe Down
              </span>
              <span className="font-body text-body-md text-light-on-surface">
                Slide (S / Down)
              </span>
            </div>
            <div className="p-gutter-sm rounded-md bg-light-surface-container-low">
              <span className="font-body text-label-sm text-light-primary block">
                Pause
              </span>
              <span className="font-body text-body-md text-light-on-surface">
                Esc or P Key
              </span>
            </div>
          </div>
        </section>

        {/* Data & Progress */}
        <section className="flex flex-col gap-gutter-sm mt-auto pb-gutter-md">
          <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-md">
              <div>
                <span className="font-body text-title-md text-light-on-surface block">
                  Saved High Score
                </span>
                <span className="font-mono text-mono-hud text-light-primary tabular-nums">
                  {(saveData.highScore || 0).toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  SFX.click();
                  setConfirmingReset(true);
                }}
                className="px-gutter-md py-2 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-lg hover:brightness-95 cursor-pointer"
              >
                Reset Progress
              </button>
            </div>

            {confirmingReset && (
              <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                <span className="font-body text-label-sm text-light-error">
                  Erase high score &amp; coins?
                </span>
                <div className="flex items-center gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => {
                      SFX.click();
                      setConfirmingReset(false);
                    }}
                    className="px-3 py-1.5 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      SFX.click();
                      onResetProgress();
                      setConfirmingReset(false);
                    }}
                    className="px-3 py-1.5 rounded-full bg-light-error text-light-on-error font-body text-label-sm cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              SFX.click();
              onBack();
            }}
            className="w-full inline-flex items-center justify-center py-3.5 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg hover:brightness-110 cursor-pointer"
          >
            {t(lang, 'saveAndReturn')}
          </button>
        </section>
      </div>
    </div>
  );
}
