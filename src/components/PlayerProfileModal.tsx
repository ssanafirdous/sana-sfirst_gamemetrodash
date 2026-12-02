import { FormEvent, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { SaveData } from '../types/game';
import { SFX } from '../utils/audio';

interface PlayerProfileModalProps {
  user: User | null;
  saveData: SaveData;
  syncStatus: string | null;
  onClose: () => void;
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled in this Firebase project yet. Enable Email/Password in Firebase Console > Authentication > Sign-in method, or use Google Sign-In.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Incorrect email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
}

export function PlayerProfileModal({
  user,
  saveData,
  syncStatus,
  onClose,
}: PlayerProfileModalProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const handleGoogleSignIn = async () => {
    SFX.click();
    setBusy(true);
    setStatusMsg(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      SFX.powerup();
      setStatusMsg({ text: 'Signed in with Google! Progress synced.', isError: false });
    } catch (err) {
      setStatusMsg({ text: formatAuthError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    SFX.click();
    setBusy(true);
    setStatusMsg(null);
    try {
      if (authMode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setStatusMsg({
          text: 'Password reset link sent! Check your inbox.',
          isError: false,
        });
        setAuthMode('signin');
      } else if (authMode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const nameToSet = displayName.trim() || email.split('@')[0] || 'Metro Runner';
        await updateProfile(cred.user, { displayName: nameToSet });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-blocking verification email
        }
        SFX.powerup();
        setStatusMsg({ text: 'Account created and synced!', isError: false });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        SFX.powerup();
        setStatusMsg({ text: 'Welcome back! Cloud progress loaded.', isError: false });
      }
    } catch (err) {
      setStatusMsg({ text: formatAuthError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    SFX.click();
    setBusy(true);
    try {
      await signOut(auth);
      setStatusMsg({ text: 'Switched to Guest Mode.', isError: false });
    } catch (err) {
      setStatusMsg({ text: formatAuthError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleSendVerify = async () => {
    if (!user) return;
    SFX.click();
    setBusy(true);
    try {
      await sendEmailVerification(user);
      setStatusMsg({ text: 'Verification email sent!', isError: false });
    } catch (err) {
      setStatusMsg({ text: formatAuthError(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const avatarSrc = saveData.appliedIconUrl || user?.photoURL || null;

  return (
    <section
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-scrim/75 p-gutter-md overflow-y-auto"
      aria-modal="true"
      role="dialog"
      aria-labelledby="profile-modal-title"
    >
      <div className="animate-modal-enter w-full max-w-md rounded-xl bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-2xl my-auto">
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Runner avatar"
                className="w-12 h-12 rounded-full object-cover border-2 border-gold"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center border-2 border-gold">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  person
                </span>
              </div>
            )}
            <div>
              <h2
                id="profile-modal-title"
                className="font-headline text-headline-lg-mobile text-light-on-surface leading-none"
              >
                {user ? user.displayName || 'Metro Runner' : 'Guest Runner'}
              </h2>
              <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                {user ? user.email : 'Playing locally · Sign in for cloud sync & ranks'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              SFX.click();
              onClose();
            }}
            aria-label="Close profile"
            className="w-11 h-11 rounded-full bg-light-surface-container text-light-on-surface flex items-center justify-center hover:bg-light-surface-container-high cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {statusMsg && (
          <div
            role="status"
            className={`rounded-lg p-gutter-sm px-gutter-md font-body text-label-lg ${
              statusMsg.isError
                ? 'bg-light-error-container text-light-on-error-container'
                : 'bg-success text-on-success'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Lifetime Stats Summary */}
        <div className="grid grid-cols-3 gap-gutter-xs rounded-lg bg-light-surface-container-low p-gutter-sm border border-light-outline-variant text-center">
          <div>
            <span className="block font-body text-label-sm text-light-on-surface-variant">
              Best Score
            </span>
            <span className="font-mono text-title-md text-light-primary tabular-nums">
              {saveData.highScore.toLocaleString()}
            </span>
          </div>
          <div>
            <span className="block font-body text-label-sm text-light-on-surface-variant">
              Total Runs
            </span>
            <span className="font-mono text-title-md text-light-on-surface tabular-nums">
              {(saveData.totalGames || saveData.runsCompleted || 0).toLocaleString()}
            </span>
          </div>
          <div>
            <span className="block font-body text-label-sm text-light-on-surface-variant">
              Distance
            </span>
            <span className="font-mono text-title-md text-light-on-surface tabular-nums">
              {(saveData.totalDistance || 0).toLocaleString()}m
            </span>
          </div>
        </div>

        {user ? (
          <div className="flex flex-col gap-gutter-sm">
            <div className="rounded-lg bg-light-surface-container p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <span className="block font-body text-title-md text-light-on-surface">
                  Cloud Sync Active
                </span>
                <span className="block font-body text-label-sm text-light-on-surface-variant">
                  {syncStatus || 'Firestore profile & PostgreSQL leaderboard linked'}
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-success text-on-success font-body text-label-sm">
                Synced
              </span>
            </div>

            {user.email && !user.emailVerified && (
              <div className="rounded-lg bg-gold/20 border border-warning p-gutter-sm flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-label-sm text-light-on-surface">
                  Verify your email to secure recovery.
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendVerify}
                  className="px-3 py-1.5 rounded-full bg-gold text-on-gold font-body text-label-sm cursor-pointer shrink-0"
                >
                  Send Link
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                className="py-3 px-gutter-md rounded-full bg-light-error-container text-light-on-error-container font-body text-label-lg hover:brightness-95 cursor-pointer"
              >
                Sign Out
              </button>
              <button
                type="button"
                onClick={() => {
                  SFX.click();
                  onClose();
                }}
                className="py-3 px-gutter-md rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg cursor-pointer"
              >
                Keep Running
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-sm">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-gutter-sm py-3 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg hover:brightness-110 cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                login
              </span>
              <span>Continue with Google</span>
            </button>

            <div className="flex items-center gap-gutter-xs pt-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setStatusMsg(null);
                }}
                className={`flex-1 py-2 rounded-full font-body text-label-sm cursor-pointer ${
                  authMode === 'signin'
                    ? 'bg-dark-surface-container text-dark-on-surface'
                    : 'bg-light-surface-container text-light-on-surface-variant'
                }`}
              >
                Email Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setStatusMsg(null);
                }}
                className={`flex-1 py-2 rounded-full font-body text-label-sm cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-dark-surface-container text-dark-on-surface'
                    : 'bg-light-surface-container text-light-on-surface-variant'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('reset');
                  setStatusMsg(null);
                }}
                className={`flex-1 py-2 rounded-full font-body text-label-sm cursor-pointer ${
                  authMode === 'reset'
                    ? 'bg-dark-surface-container text-dark-on-surface'
                    : 'bg-light-surface-container text-light-on-surface-variant'
                }`}
              >
                Reset
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="flex flex-col gap-gutter-xs">
              {authMode === 'signup' && (
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Runner Name"
                  maxLength={40}
                  className="w-full px-gutter-md py-2.5 rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-body text-body-md"
                />
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full px-gutter-md py-2.5 rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-body text-body-md"
              />
              {authMode !== 'reset' && (
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (6+ chars)"
                  className="w-full px-gutter-md py-2.5 rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-body text-body-md"
                />
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-gutter-md rounded-full bg-gold text-on-gold border-b-4 border-warning font-body text-label-lg hover:brightness-105 cursor-pointer disabled:opacity-60 mt-1"
              >
                {busy
                  ? 'Please wait...'
                  : authMode === 'signup'
                  ? 'Create Runner Account'
                  : authMode === 'reset'
                  ? 'Send Password Reset Email'
                  : 'Sign In with Email'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                SFX.click();
                onClose();
              }}
              className="w-full py-2.5 px-gutter-md rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-lg hover:bg-light-surface-container-high cursor-pointer"
            >
              Continue as Guest
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
