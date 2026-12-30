import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Box,
  Download,
  Grid,
  Moon,
  RotateCcw,
  Search,
  Sun,
  User,
} from 'lucide-react';
import { TabId } from '../types';
import { useHub } from '../context/HubContext';
import { useTheme } from '../context/ThemeContext';
import { exportAdminContentJson, resetAdminContent } from '../services/adminData';
import { AuthModal } from './AuthModal';
import { Modal } from './Modal';
import { CommandPalette } from './CommandPalette';
import { FooterCircuit } from './FooterCircuit';
import { OFFICIAL_SOCIALS } from '../config/socials';
import { buildWhatsAppUrl } from '../config/contact';

const ADMIN_EMAIL = 'dda060060@gmail.com';

/** Official 4-color Google "G" mark (exception for third-party Google sign-in identity) */
const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.225 1.16-3.25 0-6.01-2.2-6.99-5.15H1.01v3.14C3.05 21.2 7.21 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.01 14a7.17 7.17 0 0 1 0-4V6.86H1.01a12 12 0 0 0 0 10.28L5.01 14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.85c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.01 6.86L5.01 10c.98-2.95 3.74-5.15 6.99-5.15Z"
    />
  </svg>
);

const PcbBackground3D = lazy(() =>
  import('./PcbBackground3D').then((m) => ({ default: m.PcbBackground3D }))
);

interface LayoutProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: TabId; label: string; shortLabel?: string }[] = [
  { id: 'dashboard', label: 'Accueil' },
  { id: 'resources', label: 'Ressources' },
  { id: 'announcements', label: 'Annonces' },
  { id: 'sync', label: 'Planning' },
  { id: 'cge', label: 'Projet Génie Électrique', shortLabel: 'Projets' },
];

export const Layout: React.FC<LayoutProps> = ({ activeTab, onTabChange, children }) => {
  const {
    syncMode,
    user,
    isAuthModalOpen,
    setAuthModalOpen,
    resetToSeedData,
  } = useHub();
  const { theme, toggleTheme, gridEnabled, toggleGrid } = useTheme();
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState<1 | 2>(1);
  const [resetting, setResetting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const handleExport = async () => {
    if (!isAdmin || exporting) return;
    setExporting(true);
    try {
      const counts = await exportAdminContentJson();
      showToast(
        `Export JSON prêt (${counts.resources} ress., ${counts.projects} proj., ${counts.announcements} ann., ${counts.meetings} salles).`
      );
    } catch {
      showToast('Export impossible. Vérifiez vos droits administrateur.');
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!isAdmin || resetting) return;
    setResetting(true);
    try {
      const res = await resetAdminContent();
      resetToSeedData();
      setResetOpen(false);
      setResetStep(1);
      showToast(
        `Réinitialisé : ${res.resourcesDeleted} ress., ${res.projectsDeleted} proj., ${res.announcementsDeleted} ann., ${res.meetingsDeleted} salles.`
      );
    } catch {
      showToast('Réinitialisation impossible. Vérifiez vos droits administrateur.');
    } finally {
      setResetting(false);
    }
  };

  const navigate = (tab: TabId) => {
    onTabChange(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isAdmin = user?.email === ADMIN_EMAIL;

  const statusText = user
    ? syncMode === 'cloud-syncing'
      ? 'Synchronisation…'
      : syncMode === 'cloud-error'
        ? 'Synchronisation'
        : 'Synchronisé'
    : 'Mon compte';

  const show3dPcb = gridEnabled && theme === 'dark';

  return (
    <div
      className={`relative flex min-h-screen flex-col bg-ink text-fg ${
        !show3dPcb ? 'backdrop-grid' : ''
      }`}
    >
      {/* Lazy-loaded Three.js 3D PCB Motherboard (dark mode) / 2D Blueprint Grid fallback */}
      {show3dPcb && (
        <Suspense fallback={null}>
          <PcbBackground3D active={show3dPcb} />
        </Suspense>
      )}

      {/* Fixed 73px Header */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-ink/75 backdrop-blur-md select-none">
        <div className="shell flex h-[var(--header-h)] items-center justify-between gap-2 xl:gap-4">
          {/* Left: Logo + Compact Search Ctrl K */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex shrink-0 items-center gap-2 rounded-full focus-visible:outline-offset-4"
              aria-label="Accueil Hub TechGenie"
            >
              {theme === 'light' ? (
                <img
                  src="/assets/brand/logo-horizontal.png"
                  alt="Hub TechGenie"
                  className="hidden h-7 w-auto object-contain 2xl:block"
                />
              ) : (
                <img
                  src="/assets/brand/logo-mark.png"
                  alt="Hub TechGenie"
                  className="h-8 w-8 object-contain"
                />
              )}
              {theme === 'light' && (
                <img
                  src="/assets/brand/logo-mark.png"
                  alt="Hub TechGenie"
                  className="h-8 w-8 object-contain 2xl:hidden"
                />
              )}
              {theme === 'dark' && (
                <span className="font-display hidden whitespace-nowrap text-sm font-extrabold tracking-tight text-fg-strong 2xl:inline">
                  Hub TechGenie
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-keyshortcuts="Meta+K Control+K"
              aria-label="Rechercher (Ctrl K)"
              className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-fg/[0.03] px-2.5 text-xs text-fg-muted transition-colors duration-200 hover:border-line-strong hover:text-fg-strong md:inline-flex"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <kbd className="whitespace-nowrap rounded-full border border-line px-1.5 py-0.5 font-mono text-[10px] leading-none text-fg-subtle">
                Ctrl K
              </kbd>
            </button>
          </div>

          {/* Center: Pill Navigation (Desktop) */}
          <nav
            aria-label="Navigation principale"
            className="hidden min-w-0 items-center justify-center gap-0.5 xl:gap-1 lg:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] transition-colors duration-200 xl:px-3 ${
                    active
                      ? 'bg-fg/10 font-medium text-fg-strong'
                      : 'text-fg-muted hover:bg-fg/[0.05] hover:text-fg-strong'
                  }`}
                >
                  {item.shortLabel ? (
                    <>
                      <span className="xl:hidden">{item.shortLabel}</span>
                      <span className="hidden xl:inline">{item.label}</span>
                    </>
                  ) : (
                    item.label
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Utility Icons + Monochrome Focus CTA */}
          <div className="flex shrink-0 items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-fg-muted transition-colors hover:border-line-strong hover:text-fg-strong md:hidden"
              aria-label="Rechercher"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="hidden h-9 w-9 items-center justify-center rounded-full text-fg-muted transition-colors duration-200 hover:bg-fg/[0.06] hover:text-fg-strong sm:flex"
              aria-label={theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre'}
              title={theme === 'dark' ? 'Thème clair' : 'Thème sombre'}
            >
              {theme === 'dark' ? (
                <Sun className="theme-icon-spin h-4 w-4" />
              ) : (
                <Moon className="theme-icon-spin h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleGrid}
              className={`hidden h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 sm:flex ${
                gridEnabled
                  ? 'bg-fg/[0.08] text-fg-strong'
                  : 'text-fg-muted hover:bg-fg/[0.06] hover:text-fg-strong'
              }`}
              aria-pressed={gridEnabled}
              aria-label={gridEnabled ? 'Passer en grille 2D' : 'Activer le fond 3D PCB'}
              title={gridEnabled ? 'Fond 3D PCB (cliquer pour grille 2D)' : 'Grille blueprint 2D (cliquer pour PCB 3D)'}
            >
              {show3dPcb ? <Box className="h-4 w-4" /> : <Grid className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hub-btn-blue hidden h-9 shrink-0 whitespace-nowrap px-4 py-0 text-[13px] sm:inline-flex"
            >
              {user ? (
                <>
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20 text-[11px] font-bold uppercase">
                    {(user.displayName || user.email || 'U').charAt(0)}
                  </span>
                  Mon compte
                </>
              ) : (
                'Se connecter'
              )}
            </button>

            {/* Mobile Hamburger (exact Koda 2-bar toggle) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="menu-mobile"
              aria-label="Menu"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-fg transition-colors hover:border-line-strong lg:hidden"
            >
              <span className="relative h-3 w-4">
                <span
                  className={`absolute left-0 h-px w-4 bg-current transition-transform duration-200 ${
                    mobileMenuOpen ? 'top-1.5 rotate-45' : 'top-0.5'
                  }`}
                />
                <span
                  className={`absolute left-0 h-px w-4 bg-current transition-transform duration-200 ${
                    mobileMenuOpen ? 'top-1.5 -rotate-45' : 'top-2.5'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            id="menu-mobile"
            aria-label="Navigation mobile"
            className="border-t border-line bg-ink/95 px-4 py-4 backdrop-blur-xl lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`rounded-full px-4 py-2.5 text-left text-sm transition-colors ${
                      active
                        ? 'bg-fg/10 font-medium text-fg-strong'
                        : 'text-fg-muted hover:bg-fg/[0.05] hover:text-fg-strong'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="hub-btn-secondary flex-1 py-2 text-xs"
                >
                  {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  {theme === 'dark' ? 'Clair' : 'Sombre'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthModalOpen(true);
                  }}
                  className="hub-btn-secondary flex-1 py-2 text-xs"
                >
                  {user ? (
                    <GoogleGIcon className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <User className="h-3.5 w-3.5" />
                  )}
                  {statusText}
                </button>
              </div>
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main id="contenu" className="relative z-10 flex-1 pt-[calc(var(--header-h)+2rem)]">
        <div className="shell pb-16">{children}</div>
      </main>

      {/* Koda-inspired Technical Footer */}
      <footer className="relative z-10 mt-16 border-t border-line bg-ink/80 backdrop-blur-md">
        <div className="shell grid gap-10 py-14 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            <div className="flex items-center gap-3">
              {theme === 'light' ? (
                <img
                  src="/assets/brand/logo-horizontal.png"
                  alt="Hub TechGenie"
                  className="h-9 w-auto object-contain"
                />
              ) : (
                <div className="flex items-center gap-3">
                  <img
                    src="/assets/brand/logo-mark.png"
                    alt="Hub TechGenie"
                    className="h-10 w-10 object-contain"
                  />
                  <div>
                    <p className="font-display text-base font-extrabold text-fg-strong">
                      Hub TechGenie
                    </p>
                    <p className="font-mono text-[11px] text-fg-subtle">
                      Électronique · Robotique · Automatisme · Électricité
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5 pt-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                Sauvegarde
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center gap-2 text-xs text-fg-muted transition-colors hover:text-fg-strong"
              >
                {user ? (
                  <GoogleGIcon className="h-4 w-4 shrink-0" />
                ) : (
                  <User className="h-3.5 w-3.5 text-fg-subtle" />
                )}
                <span>{user ? user.email ?? statusText : statusText}</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-2">
            <h2 className="mb-3 font-mono text-xs text-fg-subtle">Navigation</h2>
            <ul className="space-y-1.5 text-sm">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigate(item.id)}
                    className="text-fg-muted transition-colors hover:text-fg-strong"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {isAdmin ? (
            <div className="md:col-span-2">
              <h2 className="mb-3 font-mono text-xs text-fg-subtle">Données</h2>
              <ul className="space-y-1.5 text-sm">
                <li>
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={() => void handleExport()}
                    className="inline-flex items-center gap-1.5 text-fg-muted transition-colors hover:text-fg-strong disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {exporting ? 'Export…' : 'Exporter JSON'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep(1);
                      setResetOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-fg-muted transition-colors hover:text-fg-strong"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Réinitialiser
                  </button>
                </li>
              </ul>
            </div>
          ) : (
            <div className="md:col-span-2">
              <h2 className="mb-3 font-mono text-xs text-fg-subtle">Accès &amp; Infos</h2>
              <ul className="space-y-1.5 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('cge')}
                    className="text-left text-fg-muted transition-colors hover:text-fg-strong"
                  >
                    Soumettre un projet / demande
                  </button>
                </li>
                <li>
                  <a
                    href="/confidentialite"
                    onClick={(e) => {
                      e.preventDefault();
                      window.history.pushState({}, '', '/confidentialite');
                      window.dispatchEvent(new PopStateEvent('popstate'));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-fg-muted transition-colors hover:text-fg-strong"
                  >
                    Politique de confidentialité
                  </a>
                </li>
                <li>
                  <a
                    href={buildWhatsAppUrl('Bonjour Hub TechGenie, j’ai une question.')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fg-muted transition-colors hover:text-fg-strong"
                  >
                    WhatsApp direct
                  </a>
                </li>
              </ul>
            </div>
          )}

          <div className="md:col-span-3">
            <h2 className="mb-3 font-mono text-xs text-fg-subtle">Réseaux Sociaux</h2>
            <ul className="space-y-2 text-sm">
              {OFFICIAL_SOCIALS.map(({ id, label, url, Icon }) => (
                <li key={id}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-fg-muted transition-colors hover:text-fg-strong"
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-5 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="text-xs text-fg-muted transition-colors hover:text-fg-strong"
              >
                Mon compte
              </button>
            </div>
          </div>
        </div>

        {/* Animated Monochrome PCB Circuit Medallion (kodafrance.com signature) */}
        <FooterCircuit />

        <div className="shell flex flex-col gap-2 border-t border-line py-6 text-xs text-fg-subtle sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono">Hub TechGenie · Projet Génie Électrique</p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="/confidentialite"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/confidentialite');
                window.dispatchEvent(new PopStateEvent('popstate'));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="font-mono transition-colors hover:text-fg-strong"
            >
              Confidentialité
            </a>
            <p className="font-mono">© {new Date().getFullYear()} Tous droits réservés.</p>
          </div>
        </div>
      </footer>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-full border border-line-strong bg-surface px-4 py-2 text-xs font-medium text-fg-strong animate-appear">
          {toast}
        </div>
      )}

      <AuthModal open={isAuthModalOpen} onClose={() => setAuthModalOpen(false)} />

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={navigate}
      />

      <Modal
        open={resetOpen}
        onClose={() => {
          if (!resetting) {
            setResetOpen(false);
            setResetStep(1);
          }
        }}
        title={resetStep === 1 ? 'Réinitialiser les données ?' : 'Confirmer la suppression'}
        subtitle={
          resetStep === 1
            ? 'Vide les contenus publics vers un état neuf (aucun pré-exemple réinjecté).'
            : 'Deuxième confirmation requise avant la suppression définitive.'
        }
        maxWidthClass="max-w-md"
      >
        {resetStep === 1 ? (
          <>
            <p className="text-sm leading-relaxed text-fg-muted">
              Cette action supprime les documents actuels des collections{' '}
              <strong className="text-fg-strong">Ressources</strong>,{' '}
              <strong className="text-fg-strong">Projets</strong>,{' '}
              <strong className="text-fg-strong">Annonces</strong> et{' '}
              <strong className="text-fg-strong">Planning</strong> (salles et participants), ainsi
              que les préférences locales du navigateur. Votre compte administrateur et les profils
              utilisateurs restent intacts.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setResetOpen(false);
                  setResetStep(1);
                }}
                className="hub-btn-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => setResetStep(2)}
                className="hub-btn-blue"
              >
                Continuer
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-fg-muted">
              Les contenus supprimés seront remis à <strong className="text-fg-strong">0</strong>{' '}
              sans réinjection de données de démonstration. Pensez à effectuer un{' '}
              <strong className="text-fg-strong">Exporter JSON</strong> avant de confirmer si vous
              souhaitez conserver une copie.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetStep(1)}
                className="hub-btn-secondary"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleConfirmReset()}
                className="hub-btn-danger"
              >
                <RotateCcw className="h-4 w-4" />
                {resetting ? 'Réinitialisation…' : 'Confirmer et vider'}
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};
