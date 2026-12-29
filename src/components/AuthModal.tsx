import React, { useEffect, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff, LogOut, ShieldCheck, X } from 'lucide-react';
import { auth } from '../services/firebase';
import { useHub } from '../context/HubContext';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

const GoogleLogo: React.FC = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="shrink-0">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

function translateAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const message = err instanceof Error ? err.message : '';
  const combined = `${code} ${message}`;

  if (combined.includes('auth/operation-not-allowed')) {
    return "Cette méthode de connexion n'est pas encore activée.";
  }
  if (combined.includes('auth/invalid-email')) {
    return 'Adresse e-mail invalide.';
  }
  if (combined.includes('auth/weak-password')) {
    return 'Le mot de passe doit contenir au moins 6 caractères.';
  }
  if (
    combined.includes('auth/invalid-credential') ||
    combined.includes('auth/wrong-password') ||
    combined.includes('auth/user-not-found')
  ) {
    return 'E-mail ou mot de passe incorrect.';
  }
  if (combined.includes('auth/email-already-in-use')) {
    return 'Cette adresse e-mail est déjà utilisée.';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Trop de tentatives. Réessayez dans quelques minutes.';
  }
  return 'Impossible de vous connecter pour le moment. Réessayez plus tard.';
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const { user, isCloudAvailable, signInGoogle, signInEmail, signUpEmail, signOutUser } = useHub();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  // Close on Escape & lock body scroll
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, loading, onClose]);

  if (!open) return null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setResetSent(false);
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSent(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Veuillez saisir votre adresse e-mail.');
      return;
    }

    if (mode === 'reset') {
      if (!auth) {
        setError("Le service d'authentification est indisponible.");
        return;
      }
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setResetSent(true);
      } catch (err) {
        setError(translateAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setError('Le mot de passe doit contenir au moins 6 caractères.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInEmail(trimmedEmail, password);
      } else {
        await signUpEmail(trimmedEmail, password);
      }
      setPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInGoogle();
      onClose();
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const title = !isCloudAvailable
    ? 'Sauvegarde locale'
    : user
      ? 'Mon compte'
      : mode === 'signin'
        ? 'Se connecter'
        : mode === 'signup'
          ? 'Créer un compte'
          : 'Réinitialiser le mot de passe';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-[420px] rounded-[20px] border border-black/10 bg-white p-6 shadow-2xl animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:p-7"
      >
        {/* Clean Header */}
        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-semibold tracking-tight text-fg-strong">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="shrink-0 rounded-full p-1.5 text-fg-muted transition-colors hover:bg-black/[0.06] hover:text-fg-strong disabled:opacity-40 dark:hover:bg-white/[0.08]"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isCloudAvailable ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-fg-muted">
              Vos données sont enregistrées automatiquement dans votre navigateur. Utilisez les
              boutons Exporter / Importer en bas de page pour conserver une copie de sécurité.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="h-11 w-full rounded-xl bg-brand-blue text-sm font-semibold text-white transition-colors hover:bg-brand-blue-hover"
            >
              Compris
            </button>
          </div>
        ) : user ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-deep p-4">
              <ShieldCheck className="h-5 w-5 shrink-0 text-fg-strong" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-fg-strong">Compte connecté</p>
                <p className="truncate text-xs text-fg-muted">{user.email ?? user.displayName}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="hub-btn-secondary">
                Fermer
              </button>
              <button
                type="button"
                onClick={async () => {
                  await signOutUser();
                  onClose();
                }}
                className="hub-btn-danger"
              >
                <LogOut className="h-4 w-4" />
                Se déconnecter
              </button>
            </div>
          </div>
        ) : mode === 'reset' ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs leading-relaxed text-fg-muted">
              Indiquez votre adresse e-mail pour recevoir un lien de réinitialisation.
            </p>

            <div>
              <label htmlFor="auth-reset-email" className="hub-label">
                E-mail
              </label>
              <input
                id="auth-reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nom@exemple.com"
                className="hub-input"
              />
            </div>

            {error && <p className="text-xs font-medium text-danger">{error}</p>}

            {resetSent && (
              <p className="rounded-xl border border-line bg-surface-deep px-3.5 py-2.5 text-xs leading-relaxed text-fg">
                Si un compte existe pour cette adresse, un e-mail de réinitialisation a été envoyé.
                Vérifiez aussi vos courriers indésirables.
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-xl bg-brand-blue text-sm font-semibold text-white transition-colors hover:bg-brand-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? 'Envoi…' : 'Envoyer le lien'}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-blue hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Retour à la connexion
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            {/* Official Google Sign-In Button */}
            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-black/15 bg-white text-sm font-medium text-fg-strong transition-colors hover:bg-black/[0.03] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-transparent dark:hover:bg-white/[0.06]"
            >
              <GoogleLogo />
              <span>Continuer avec Google</span>
            </button>

            {/* Horizontal Divider */}
            <div className="flex items-center gap-3 text-xs text-fg-muted">
              <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
              <span>ou</span>
              <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
            </div>

            {/* Email / Password Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-email" className="hub-label">
                  E-mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@exemple.com"
                  className="hub-input"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="hub-label">
                  Mot de passe
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="hub-input pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={
                      showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-fg-muted transition-colors hover:text-fg-strong"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {mode === 'signin' && (
                  <div className="mt-1.5 text-right">
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-brand-blue hover:underline"
                    >
                      Mot de passe oublié ?
                    </button>
                  </div>
                )}
              </div>

              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-confirm-password" className="hub-label">
                    Confirmer le mot de passe
                  </label>
                  <div className="relative">
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="hub-input pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={
                        showConfirmPassword
                          ? 'Masquer la confirmation du mot de passe'
                          : 'Afficher la confirmation du mot de passe'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-fg-muted transition-colors hover:text-fg-strong"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {error && <p className="text-xs font-medium text-danger">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-xl bg-brand-blue text-sm font-semibold text-white transition-colors hover:bg-brand-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading
                  ? mode === 'signin'
                    ? 'Connexion…'
                    : 'Création…'
                  : mode === 'signin'
                    ? 'Se connecter'
                    : 'Créer un compte'}
              </button>
            </form>

            <p className="text-center text-xs text-fg-muted">
              {mode === 'signin' ? 'Nouveau sur Hub TechGenie ?' : 'Vous avez déjà un compte ?'}{' '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                className="font-medium text-brand-blue hover:underline"
              >
                {mode === 'signin' ? 'Créer un compte' : 'Se connecter'}
              </button>
            </p>

            <p className="text-center text-[11px] text-fg-subtle">
              En continuant, vous acceptez notre{' '}
              <a
                href="/confidentialite"
                onClick={(e) => {
                  e.preventDefault();
                  onClose();
                  window.history.pushState({}, '', '/confidentialite');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="underline underline-offset-2 transition-colors hover:text-fg-strong"
              >
                politique de confidentialité
              </a>
              .
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
