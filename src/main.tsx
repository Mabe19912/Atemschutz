import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SpotifyPlaylistPlayer } from './components/SpotifyPlaylistPlayer.tsx';
import './index.css';

function isUserActivelyEditing(): boolean {
  const win = window as Window & { __bfActiveTrainingRoomCount?: number };
  if ((win.__bfActiveTrainingRoomCount || 0) > 0) return true;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(el.isContentEditable);
}

let swReloadQueued = false;
function scheduleSafeReload(): void {
  if (swReloadQueued) return;
  swReloadQueued = true;
  const attempt = () => {
    if (isUserActivelyEditing()) {
      window.setTimeout(attempt, 5000);
      return;
    }
    window.location.reload();
  };
  window.setTimeout(attempt, 600);
}

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    const checkForSwUpdate = () => {
      void registration.update().catch(() => {});
    };
    window.setInterval(checkForSwUpdate, 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForSwUpdate();
      }
    });
    window.addEventListener('online', checkForSwUpdate);
  },
  onNeedRefresh() {
    scheduleSafeReload();
  },
});

if ('serviceWorker' in navigator) {
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) {
      scheduleSafeReload();
    } else {
      hadController = true;
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
    <SpotifyPlaylistPlayer />
  </ErrorBoundary>
);
