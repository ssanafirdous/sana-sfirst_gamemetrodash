import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { fetchLeaderboard, fetchPlayerAnalytics } from '../lib/apiClient';
import { LeaderboardEntry, PlayerAnalyticsData, SaveData } from '../types/game';
import { SFX } from '../utils/audio';

interface LeaderboardScreenProps {
  user: User | null;
  saveData: SaveData;
  onBack: () => void;
  onOpenAuth: () => void;
}

export function LeaderboardScreen({
  user,
  saveData,
  onBack,
  onOpenAuth,
}: LeaderboardScreenProps) {
  const [tab, setTab] = useState<'global' | 'analytics'>('global');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [analytics, setAnalytics] = useState<PlayerAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        if (tab === 'global') {
          const rows = await fetchLeaderboard(25);
          if (!cancelled) setEntries(rows);
        } else if (user) {
          const data = await fetchPlayerAnalytics();
          if (!cancelled) setAnalytics(data);
        } else {
          if (!cancelled) setAnalytics(null);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load records.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tab, user]);

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-light-surface text-light-on-surface font-body">
      <div className="animate-screen-enter min-h-screen max-w-md md:max-w-2xl mx-auto flex flex-col gap-gutter-md p-gutter-md pb-gutter-xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                SFX.click();
                onBack();
              }}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant hover:bg-light-surface-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface leading-none">
                METRO RANKS
              </h1>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                PostgreSQL global leaderboard &amp; match history
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-gutter-md py-2 rounded-full bg-gold text-on-gold border-b-4 border-warning">
            <span
              className="material-symbols-outlined text-title-md"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              emoji_events
            </span>
            <span className="font-mono text-mono-hud tabular-nums">
              {saveData.highScore.toLocaleString()}
            </span>
          </div>
        </header>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              SFX.click();
              setTab('global');
            }}
            className={`py-3 px-gutter-md rounded-full font-body text-label-lg cursor-pointer ${
              tab === 'global'
                ? 'bg-light-primary text-light-on-primary border-b-4 border-light-secondary'
                : 'bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant'
            }`}
          >
            Global Leaderboard
          </button>
          <button
            type="button"
            onClick={() => {
              SFX.click();
              setTab('analytics');
            }}
            className={`py-3 px-gutter-md rounded-full font-body text-label-lg cursor-pointer ${
              tab === 'analytics'
                ? 'bg-light-primary text-light-on-primary border-b-4 border-light-secondary'
                : 'bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant'
            }`}
          >
            My Run Analytics
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg p-gutter-md bg-light-error-container text-light-on-error-container font-body text-body-md">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-xl text-center font-body text-title-md text-light-on-surface-variant">
            Loading track records...
          </div>
        ) : tab === 'global' ? (
          <section className="flex flex-col gap-gutter-sm">
            {entries.length === 0 ? (
              <div className="rounded-xl bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-lg text-center flex flex-col gap-gutter-sm">
                <p className="font-body text-title-md text-light-on-surface">
                  No ranked runs recorded yet.
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Sign in and complete a run to claim the #1 spot on the Metro Dash leaderboard!
                </p>
              </div>
            ) : (
              entries.map((entry, idx) => {
                const isMe = user?.uid === entry.uid;
                return (
                  <article
                    key={entry.uid}
                    className={`rounded-lg p-gutter-md flex items-center justify-between gap-gutter-sm border-2 ${
                      isMe
                        ? 'bg-light-primary-container/10 border-light-primary'
                        : 'bg-light-surface-container-lowest border-light-outline-variant'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span
                        className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center font-mono text-title-md tabular-nums ${
                          idx === 0
                            ? 'bg-gold text-on-gold'
                            : idx === 1
                            ? 'bg-light-surface-container-high text-light-on-surface'
                            : idx === 2
                            ? 'bg-warning/25 text-light-tertiary'
                            : 'bg-light-surface-container text-light-on-surface-variant'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-body text-title-lg text-light-on-surface truncate">
                          {entry.displayName} {isMe ? '(You)' : ''}
                        </h3>
                        <p className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                          {entry.totalRuns} runs · {entry.totalDistance.toLocaleString()}m total
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="block font-mono text-headline-md text-light-primary tabular-nums">
                        {entry.bestScore.toLocaleString()}
                      </span>
                      <span className="block font-mono text-label-sm text-light-tertiary tabular-nums">
                        {entry.totalCoinsCollected.toLocaleString()} coins
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        ) : !user ? (
          <div className="rounded-xl bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-display-lg text-light-primary">
              cloud_sync
            </span>
            <h2 className="font-body text-title-lg text-light-on-surface">
              Sign in for Cloud Analytics
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-sm">
              Guest runs are saved locally. Sign in with Google or Email to unlock relational match history, purchase logs, and global ranking.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="mt-2 py-3 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg cursor-pointer"
            >
              Open Player Profile
            </button>
          </div>
        ) : (
          analytics && (
            <section className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-sm">
                <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md text-center">
                  <span className="block font-body text-label-sm text-light-on-surface-variant">
                    Best Score
                  </span>
                  <span className="font-mono text-title-lg text-light-primary tabular-nums">
                    {analytics.stats.bestScore.toLocaleString()}
                  </span>
                </div>
                <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md text-center">
                  <span className="block font-body text-label-sm text-light-on-surface-variant">
                    Total Runs
                  </span>
                  <span className="font-mono text-title-lg text-light-on-surface tabular-nums">
                    {analytics.stats.totalRuns.toLocaleString()}
                  </span>
                </div>
                <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md text-center">
                  <span className="block font-body text-label-sm text-light-on-surface-variant">
                    Distance
                  </span>
                  <span className="font-mono text-title-lg text-light-on-surface tabular-nums">
                    {analytics.stats.totalDistance.toLocaleString()}m
                  </span>
                </div>
                <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md text-center">
                  <span className="block font-body text-label-sm text-light-on-surface-variant">
                    Coins Earned
                  </span>
                  <span className="font-mono text-title-lg text-light-tertiary tabular-nums">
                    {analytics.stats.totalCoinsCollected.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Achievements */}
              <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <h2 className="font-body text-title-lg text-light-on-surface">
                  Unlocked Achievements ({analytics.achievements.length})
                </h2>
                {analytics.achievements.length === 0 ? (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Complete a run or unlock a new runner to earn achievements.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-gutter-xs">
                    {analytics.achievements.map((a) => (
                      <span
                        key={a.id}
                        className="px-3 py-1 rounded-full bg-gold text-on-gold font-body text-label-sm"
                      >
                        {a.title}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Game Sessions */}
              <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <h2 className="font-body text-title-lg text-light-on-surface">
                  Recent Run Sessions
                </h2>
                {analytics.recentSessions.length === 0 ? (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    No runs logged yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-xs">
                    {analytics.recentSessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between p-gutter-sm rounded-md bg-light-surface-container-low"
                      >
                        <div>
                          <span className="font-body text-title-md text-light-on-surface capitalize">
                            {s.characterId}
                          </span>
                          <span className="block font-body text-label-sm text-light-on-surface-variant tabular-nums">
                            {s.distanceMeters.toLocaleString()}m · {s.durationSeconds}s
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-title-md text-light-primary tabular-nums block">
                            {s.score.toLocaleString()}
                          </span>
                          <span className="font-mono text-label-sm text-light-tertiary tabular-nums">
                            +{s.coinsCollected} coins
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Purchase History */}
              <div className="rounded-lg bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <h2 className="font-body text-title-lg text-light-on-surface">
                  Recent Shop &amp; Runner Purchases
                </h2>
                {analytics.purchases.length === 0 ? (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    No purchases recorded yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-xs">
                    {analytics.purchases.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between p-gutter-sm rounded-md bg-light-surface-container-low"
                      >
                        <span className="font-body text-body-md text-light-on-surface capitalize">
                          {p.itemType}: {p.itemId}
                        </span>
                        <span className="font-mono text-label-lg text-light-tertiary tabular-nums">
                          {p.coinCost > 0 ? `-${p.coinCost} coins` : 'Free Bonus'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )
        )}
      </div>
    </div>
  );
}
