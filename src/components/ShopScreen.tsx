import { useState } from 'react';
import { SaveData, t, UpgradeId } from '../types/game';
import { SFX } from '../utils/audio';
import { UPGRADE_ITEMS } from '../utils/storage';

interface ShopScreenProps {
  saveData: SaveData;
  onBack: () => void;
  onClaimDaily: () => void;
  onClaimMilestone: () => void;
  onBuyHeadstart: () => void;
  onBuyTurboBundle: () => void;
  onBuyUpgrade: (id: UpgradeId, price: number) => void;
}

export function ShopScreen({
  saveData,
  onBack,
  onClaimDaily,
  onClaimMilestone,
  onBuyHeadstart,
  onBuyTurboBundle,
  onBuyUpgrade,
}: ShopScreenProps) {
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);
  const lang = saveData.language || 'en';
  const milestoneUnlocked = (saveData.runsCompleted || 0) >= 1 || saveData.highScore >= 300;

  const handleClaimDaily = () => {
    if (saveData.dailyClaimed) return;
    SFX.powerup();
    onClaimDaily();
    setToast({ message: 'Claimed +150 bonus coins!', isError: false });
  };

  const handleClaimMilestone = () => {
    if (saveData.milestoneClaimed) return;
    if (!milestoneUnlocked) {
      SFX.click();
      setToast({
        message: 'Complete 1 run to unlock the +300 Coins Milestone Chest!',
        isError: true,
      });
      return;
    }
    SFX.powerup();
    onClaimMilestone();
    setToast({ message: 'Opened Metro Chest for +300 coins!', isError: false });
  };

  const handleBuyHeadstart = () => {
    if (saveData.coins < 80) {
      SFX.click();
      setToast({
        message: `Need ${80 - saveData.coins} more coins for Headstart x3!`,
        isError: true,
      });
      return;
    }
    SFX.powerup();
    onBuyHeadstart();
    setToast({ message: 'Purchased Headstart x3 pack!', isError: false });
  };

  const handleBuyTurboBundle = () => {
    if (saveData.coins < 120) {
      SFX.click();
      setToast({
        message: `Need ${120 - saveData.coins} more coins for Turbo Bundle!`,
        isError: true,
      });
      return;
    }
    SFX.powerup();
    onBuyTurboBundle();
    setToast({ message: 'Purchased Turbo Bundle (Headstart x5)!', isError: false });
  };

  const handleBuyUpgrade = (id: UpgradeId, name: string, level: number, price: number) => {
    if (saveData.coins < price) {
      SFX.click();
      setToast({
        message: `Need ${price - saveData.coins} more coins for ${name}!`,
        isError: true,
      });
      return;
    }
    SFX.powerup();
    onBuyUpgrade(id, price);
    setToast({ message: `${name} upgraded to Level ${level + 1}!`, isError: false });
  };

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-light-surface text-light-on-surface font-body">
      <div className="animate-screen-enter min-h-screen max-w-md md:max-w-xl mx-auto flex flex-col gap-gutter-md p-gutter-md pb-gutter-xl">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                SFX.click();
                onBack();
              }}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant transition-transform duration-150 hover:bg-light-surface-container active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface leading-none">
                {t(lang, 'metroShop')}
              </h1>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                {t(lang, 'metroShopSub')}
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

        {/* Feedback Toast */}
        {toast && (
          <div
            className={`rounded-lg p-gutter-sm px-gutter-md font-body text-label-lg flex items-center gap-gutter-sm ${
              toast.isError
                ? 'bg-light-error-container text-light-on-error-container'
                : 'bg-success text-on-success'
            }`}
            role="status"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {toast.isError ? 'error' : 'check_circle'}
            </span>
            <span>{toast.message}</span>
          </div>
        )}

        {/* Coin Packages & Bundles */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-body text-title-md text-light-on-surface-variant px-1">
            Coin Packages &amp; Bundles
          </h2>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <article className="rounded-lg bg-light-surface-container-lowest border-2 border-gold p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-full bg-gold text-on-gold font-body text-label-sm mb-1">
                  FREE BONUS
                </span>
                <h3 className="font-body text-title-lg text-light-on-surface">+150 Coins</h3>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Daily station stash
                </p>
              </div>
              <button
                type="button"
                disabled={saveData.dailyClaimed}
                onClick={handleClaimDaily}
                className={
                  saveData.dailyClaimed
                    ? 'w-full py-2 px-gutter-sm rounded-full bg-light-surface-variant text-light-on-surface-variant cursor-not-allowed font-body text-label-lg'
                    : 'w-full py-2 px-gutter-sm rounded-full bg-gold text-on-gold border-b-4 border-warning font-body text-label-lg hover:brightness-105 cursor-pointer'
                }
              >
                {saveData.dailyClaimed ? 'Claimed' : 'Claim Free'}
              </button>
            </article>

            <article className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-full bg-success text-on-success font-body text-label-sm mb-1">
                  MILESTONE
                </span>
                <h3 className="font-body text-title-lg text-light-on-surface">+300 Coins</h3>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  {milestoneUnlocked ? 'First run chest ready' : 'Complete 1 run to unlock'}
                </p>
              </div>
              <button
                type="button"
                disabled={saveData.milestoneClaimed}
                onClick={handleClaimMilestone}
                className={
                  saveData.milestoneClaimed
                    ? 'w-full py-2 px-gutter-sm rounded-full bg-light-surface-variant text-light-on-surface-variant cursor-not-allowed font-body text-label-lg'
                    : milestoneUnlocked
                    ? 'w-full py-2 px-gutter-sm rounded-full bg-success text-on-success font-body text-label-lg hover:brightness-105 cursor-pointer'
                    : 'w-full py-2 px-gutter-sm rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-lg cursor-pointer'
                }
              >
                {saveData.milestoneClaimed ? 'Opened' : 'Open Chest'}
              </button>
            </article>

            <article className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm mb-1">
                  STARTER
                </span>
                <h3 className="font-body text-title-lg text-light-on-surface">
                  Headstart x3
                </h3>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Instant boost · Owned: {saveData.headstarts || 0}
                </p>
              </div>
              <button
                type="button"
                onClick={handleBuyHeadstart}
                className="w-full py-2 px-gutter-sm rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg hover:brightness-110 cursor-pointer"
              >
                Buy 80
              </button>
            </article>

            <article className="rounded-lg bg-light-surface-container-lowest border-2 border-light-tertiary-container p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-body text-label-sm mb-1">
                  VALUE BUNDLE
                </span>
                <h3 className="font-body text-title-lg text-light-on-surface">
                  Headstart x5
                </h3>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Turbo runner boost pack
                </p>
              </div>
              <button
                type="button"
                onClick={handleBuyTurboBundle}
                className="w-full py-2 px-gutter-sm rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-body text-label-lg hover:brightness-110 cursor-pointer"
              >
                Buy 120
              </button>
            </article>
          </div>
        </section>

        {/* Power-Up Upgrades */}
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-body text-title-md text-light-on-surface-variant px-1">
            Power-Up Upgrades
          </h2>
          <div className="flex flex-col gap-gutter-sm">
            {UPGRADE_ITEMS.map((item) => {
              const level = saveData.upgrades[item.id] || 1;
              const isMax = level >= 5;
              const price = item.baseCost * level;

              return (
                <article
                  key={item.id}
                  className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md"
                >
                  <div className="flex items-start gap-gutter-sm">
                    <div className="w-11 h-11 shrink-0 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-center">
                      <span
                        className="material-symbols-outlined text-title-lg"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-center gap-gutter-xs flex-wrap">
                        <h3 className="font-body text-title-lg text-light-on-surface">
                          {item.name}
                        </h3>
                        <span className="shrink-0 px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface font-mono text-label-sm">
                          Lv {level}/5
                        </span>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  {isMax ? (
                    <button
                      type="button"
                      disabled
                      className="shrink-0 px-gutter-md py-2 rounded-full bg-light-surface-variant text-light-on-surface-variant font-body text-label-lg cursor-not-allowed"
                    >
                      Maxed
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBuyUpgrade(item.id, item.name, level, price)}
                      className="shrink-0 px-gutter-md py-2 rounded-full bg-gold text-on-gold border-b-4 border-warning font-body text-label-lg hover:brightness-105 cursor-pointer"
                    >
                      Buy {price}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
