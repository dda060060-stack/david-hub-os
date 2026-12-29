import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Edit3, Link2, Trash2 } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { SpotlightCard } from './SpotlightCard';

function isValidHttpsUrl(raw: string): boolean {
  if (!raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const NotebookModule: React.FC = () => {
  const { data, user, setAuthModalOpen, updatePersonalLinks } = useHub();

  const savedPrimary = user ? (data.personalLinks?.notebookLmUrl?.trim() ?? '') : '';
  const savedSecondary = user ? (data.personalLinks?.channelUrl?.trim() ?? '') : '';

  const [editing, setEditing] = useState(false);
  const [primaryInput, setPrimaryInput] = useState('');
  const [secondaryInput, setSecondaryInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  // Immediately reset form state when user signs out or switches accounts
  useEffect(() => {
    setEditing(false);
    setPrimaryInput(savedPrimary);
    setSecondaryInput(savedSecondary);
    setError(null);
  }, [user?.uid, savedPrimary, savedSecondary]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const p = primaryInput.trim();
    const s = secondaryInput.trim();

    if (!p && !s) {
      setError('Veuillez coller au moins un lien valide (https://...).');
      return;
    }
    if (!isValidHttpsUrl(p) || !isValidHttpsUrl(s)) {
      setError('Le lien doit commencer par https://');
      return;
    }

    setError(null);
    updatePersonalLinks({
      notebookLmUrl: p || undefined,
      channelUrl: s || undefined,
    });
    setEditing(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleDeleteAll = () => {
    updatePersonalLinks({ notebookLmUrl: undefined, channelUrl: undefined });
    setPrimaryInput('');
    setSecondaryInput('');
    setEditing(false);
  };

  const hasSavedLink = Boolean(savedPrimary || savedSecondary);

  return (
    <div className="space-y-8 animate-appear">
      <header className="border-b border-line pb-6">
        <p className="font-mono text-[11px] uppercase tracking-widest text-fg-subtle">
          Espace personnel
        </p>
        <h1 className="font-display mt-2 flex items-center gap-3 text-3xl font-extrabold tracking-[-0.03em] text-fg-strong">
          <Link2 className="h-6 w-6 shrink-0 text-fg-strong" />
          Mon Lien
        </h1>
        <p className="mt-2 max-w-[56ch] text-sm text-fg-muted">
          Enregistrez votre lien personnel (NotebookLM ou autre ressource) pour y accéder en un
          clic depuis votre compte.
        </p>
      </header>

      <SpotlightCard as="section" className="mx-auto max-w-2xl p-6 sm:p-8">
        {!user ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-line bg-[#18181B]">
              <Link2 className="h-5 w-5 text-fg-muted" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-fg-strong">
                Connectez-vous pour enregistrer votre lien personnel
              </h2>
              <p className="mx-auto max-w-md text-sm text-fg-muted">
                Votre lien reste strictement privé et accessible uniquement depuis votre compte.
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="hub-btn-primary"
              >
                Se connecter
              </button>
            </div>
          </div>
        ) : editing || !hasSavedLink ? (
          <form onSubmit={handleSave} className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-fg-strong">
                {hasSavedLink ? 'Modifier mon lien' : 'Ajouter mon lien'}
              </h2>
              <p className="mt-1 text-xs text-fg-muted">
                Collez l’adresse complète commençant par <span className="font-mono">https://</span>.
              </p>
            </div>

            <div>
              <label htmlFor="personal-primary-link" className="hub-label">
                Mon lien principal (NotebookLM ou ressource)
              </label>
              <input
                id="personal-primary-link"
                type="url"
                value={primaryInput}
                onChange={(e) => setPrimaryInput(e.target.value)}
                placeholder="https://..."
                className="hub-input font-mono text-xs"
              />
            </div>

            <div>
              <label htmlFor="personal-secondary-link" className="hub-label">
                Lien secondaire (optionnel)
              </label>
              <input
                id="personal-secondary-link"
                type="url"
                value={secondaryInput}
                onChange={(e) => setSecondaryInput(e.target.value)}
                placeholder="https://..."
                className="hub-input font-mono text-xs"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-line-strong bg-[#18181B] px-3.5 py-2.5 text-xs text-fg">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {hasSavedLink && (
                <button
                  type="button"
                  onClick={() => {
                    setPrimaryInput(savedPrimary);
                    setSecondaryInput(savedSecondary);
                    setError(null);
                    setEditing(false);
                  }}
                  className="hub-btn-secondary"
                >
                  Annuler
                </button>
              )}
              <button type="submit" className="hub-btn-primary">
                Enregistrer
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-5">
              <div>
                <span className="hub-chip-solid">Lien privé</span>
                <h2 className="mt-3 text-xl font-semibold tracking-tight text-fg-strong">
                  Accès rapide à mon lien
                </h2>
                <p className="mt-1 text-xs text-fg-muted">
                  Visible et modifiable uniquement depuis votre session.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPrimaryInput(savedPrimary);
                    setSecondaryInput(savedSecondary);
                    setError(null);
                    setEditing(true);
                  }}
                  className="hub-btn-secondary px-3 py-1.5 text-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAll}
                  className="hub-btn-danger px-3 py-1.5 text-xs"
                  aria-label="Supprimer mon lien"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Supprimer
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {savedPrimary && (
                <a
                  href={savedPrimary}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hub-btn-primary"
                >
                  Ouvrir mon lien
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              )}
              {savedSecondary && (
                <a
                  href={savedSecondary}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hub-btn-secondary"
                >
                  Ouvrir le lien secondaire
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              )}
            </div>

            {savedNotice && (
              <p className="font-mono text-xs text-fg-muted">Lien enregistré.</p>
            )}
          </div>
        )}
      </SpotlightCard>
    </div>
  );
};
