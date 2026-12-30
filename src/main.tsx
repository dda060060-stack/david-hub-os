import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Recover cleanly once from stale lazy-loaded chunk errors after a fresh deployment
const CHUNK_RELOAD_KEY = 'htg_vite_preload_reloaded';
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      if (!window.sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
  // Clear guard once app boots cleanly
  window.setTimeout(() => {
    try {
      window.sessionStorage.removeItem(CHUNK_RELOAD_KEY);
    } catch {
      // ignore storage errors
    }
  }, 4000);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
