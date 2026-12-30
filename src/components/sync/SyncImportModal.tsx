import React, { useEffect, useRef, useState } from 'react';
import { Loader2, ScanLine, Upload, X } from 'lucide-react';

interface SyncImportModalProps {
  open: boolean;
  onClose: () => void;
  aiScanning: boolean;
  aiCooldownSec: number;
  aiPreviewUrl: string | null;
  aiError: string | null;
  aiNotes: string | null;
  onProcessFile: (file: File) => void;
  onResetAi: () => void;
  onApplyShortcut: (preset: 'clear' | 'evenings' | 'weekend') => void;
}

export const SyncImportModal: React.FC<SyncImportModalProps> = ({
  open,
  onClose,
  aiScanning,
  aiCooldownSec,
  aiPreviewUrl,
  aiError,
  aiNotes,
  onProcessFile,
  onResetAi,
  onApplyShortcut,
}) => {
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scanBlocked = aiScanning || aiCooldownSec > 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !aiScanning) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, aiScanning, onClose]);

  if (!open) return null;

  const handlePaste = (e: React.ClipboardEvent) => {
    if (aiScanning) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          onProcessFile(file);
          break;
        }
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !aiScanning) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Importer votre emploi du temps ou vos disponibilités"
        onPaste={handlePaste}
        tabIndex={-1}
        className="relative w-full max-w-[680px] rounded-[24px] border border-black/10 bg-[#FBF9F5] p-6 shadow-2xl outline-none animate-slide-up dark:border-white/10 dark:bg-[#161618] sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={aiScanning}
          className="absolute right-4 top-4 rounded-full p-2 text-fg-muted transition-colors hover:bg-black/[0.06] hover:text-fg-strong disabled:opacity-40 dark:hover:bg-white/[0.08]"
          aria-label="Fermer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="space-y-6">
          <div className="mx-auto max-w-md space-y-1.5 pt-1 text-center">
            <h3 className="font-display text-xl font-medium tracking-tight text-fg-strong sm:text-2xl">
              Importez votre emploi du temps ou vos dispos
            </h3>
            <p className="text-xs leading-relaxed text-fg-muted sm:text-sm">
              Choisissez un raccourci rapide ou déposez une photo pour pré-remplir automatiquement
              vos heures libres.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              disabled={scanBlocked}
              onClick={() => fileInputRef.current?.click()}
              className="hub-btn-blue px-4 py-2 text-xs"
            >
              <ScanLine className="h-3.5 w-3.5" />
              {aiCooldownSec > 0
                ? `Patientez (${aiCooldownSec}s)`
                : 'Scanner mon emploi du temps'}
            </button>

            <button
              type="button"
              disabled={aiScanning}
              onClick={() => {
                onApplyShortcut('evenings');
                onClose();
              }}
              className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs font-medium text-fg-strong transition-colors hover:bg-black/[0.09] dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
            >
              Soirées (18h–21h)
            </button>

            <button
              type="button"
              disabled={aiScanning}
              onClick={() => {
                onApplyShortcut('weekend');
                onClose();
              }}
              className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs font-medium text-fg-strong transition-colors hover:bg-black/[0.09] dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
            >
              Week-end (09h–18h)
            </button>

            <button
              type="button"
              disabled={aiScanning}
              onClick={() => {
                onApplyShortcut('clear');
                onResetAi();
                onClose();
              }}
              className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-black/[0.09] hover:text-fg-strong dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
            >
              Tout effacer
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onProcessFile(file);
              e.target.value = '';
            }}
          />

          {!aiPreviewUrl ? (
            <button
              type="button"
              disabled={scanBlocked}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                if (!scanBlocked) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (scanBlocked) return;
                const file = e.dataTransfer.files?.[0];
                if (file) onProcessFile(file);
              }}
              className={`flex w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:p-10 ${
                dragging
                  ? 'border-fg-strong bg-black/[0.05] dark:bg-white/[0.06]'
                  : 'border-black/15 bg-black/[0.02] hover:border-black/30 hover:bg-black/[0.04] dark:border-white/15 dark:bg-white/[0.02] dark:hover:border-white/30 dark:hover:bg-white/[0.04]'
              }`}
            >
              <Upload className="h-6 w-6 text-fg-muted" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-fg-strong">
                  Glissez-déposez votre photo d’emploi du temps ou cliquez pour importer
                </p>
                <p className="font-mono text-[11px] text-fg-subtle">
                  PNG, JPEG, WebP · Compression auto 1400 px · Ctrl+V pris en charge
                </p>
              </div>
            </button>
          ) : (
            <div className="space-y-4 rounded-2xl border border-dashed border-black/15 bg-black/[0.02] p-5 text-center dark:border-white/15 dark:bg-white/[0.02]">
              <div className="mx-auto aspect-video max-w-sm overflow-hidden rounded-xl border border-line bg-surface-deep">
                <img
                  src={aiPreviewUrl}
                  alt="Aperçu de l'emploi du temps"
                  className="h-full w-full object-contain"
                />
              </div>
              {aiScanning ? (
                <div className="inline-flex items-center gap-2 text-sm text-fg-strong">
                  <Loader2 className="h-4 w-4 animate-spin text-fg-muted" />
                  <span>Analyse de l’emploi du temps…</span>
                </div>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="hub-btn-secondary px-4 py-2 text-xs"
                  >
                    Changer l’image
                  </button>
                  <button
                    type="button"
                    onClick={onResetAi}
                    className="inline-flex items-center rounded-full border border-black/12 bg-black/[0.04] px-4 py-2 text-xs text-fg-muted transition-colors hover:bg-black/[0.09] hover:text-fg-strong dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.09]"
                  >
                    Annuler
                  </button>
                </div>
              )}
            </div>
          )}

          {aiError && (
            <p className="rounded-xl border border-line-strong bg-surface-deep px-4 py-2.5 text-center text-xs text-danger">
              {aiError}
            </p>
          )}

          {aiNotes && !aiError && (
            <p className="text-center text-xs text-fg-muted">{aiNotes}</p>
          )}

          <p className="text-center font-mono text-[10px] text-fg-subtle">
            Pensez à recadrer ou masquer votre nom / matricule avant l’envoi.
          </p>
        </div>
      </div>
    </div>
  );
};
