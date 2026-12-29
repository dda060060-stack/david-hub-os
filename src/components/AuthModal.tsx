import React, { useState } from 'react';
import { Cloud, LogOut, Mail, ShieldCheck } from 'lucide-react';
import { Modal } from './Modal';
import { useHub } from '../context/HubContext';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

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
  return 'Impossible de vous connecter pour le moment. Réessayez plus tard.';
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const { user, isCloudAvailable, signInGoogle, signInEmail, signUpEmail, signOutUser } = useHub();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInEmail(email.trim(), password);
      } else {
        await signUpEmail(email.trim(), password);
      }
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Compte & Sauvegarde"
      subtitle="Gardez votre espace synchronisé sur tous vos appareils."
    >
      {!isCloudAvailable ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-[#18181B] p-4 text-sm text-fg">
            <p className="font-semibold text-fg-strong">Sauvegarde sur cet appareil</p>
            <p className="mt-1.5 leading-relaxed text-fg-muted">
              Vos cours, évaluations, carnets, tâches et notes sont enregistrés automatiquement
              dans votre navigateur. Vous pouvez également utiliser les boutons Exporter / Importer
              en bas de page pour conserver une copie de sécurité.
            </p>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className="hub-btn-primary">
              Compris
            </button>
          </div>
        </div>
      ) : user ? (
        <div className="space-y-5">
          <div className="flex items-center gap-3 rounded-xl border border-line bg-[#18181B] p-4">
            <ShieldCheck className="h-5 w-5 shrink-0 text-fg-strong" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg-strong">Synchronisation active</p>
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
      ) : (
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="hub-btn-secondary w-full"
          >
            <Cloud className="h-4 w-4 text-fg-strong" />
            Continuer avec Google
          </button>

          <div className="relative py-1 text-center text-xs text-fg-subtle">
            <span className="bg-surface px-2">ou par adresse e-mail</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="hub-label">Adresse e-mail</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nom@exemple.com"
                className="hub-input"
              />
            </div>
            <div>
              <label className="hub-label">Mot de passe</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="hub-input"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-line-strong bg-[#18181B] px-3 py-2 text-xs text-fg">
                {error}
              </p>
            )}

            <button type="submit" disabled={loading} className="hub-btn-primary w-full">
              <Mail className="h-4 w-4" />
              {mode === 'signin' ? 'Se connecter' : 'Créer mon compte'}
            </button>
          </form>

          <p className="text-center text-xs text-fg-muted">
            {mode === 'signin' ? 'Pas encore de compte ?' : 'Déjà inscrit ?'}{' '}
            <button
              type="button"
              onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
              className="font-medium text-fg-strong underline-offset-4 hover:underline"
            >
              {mode === 'signin' ? 'Créer un compte' : 'Se connecter'}
            </button>
          </p>
        </div>
      )}
    </Modal>
  );
};
