import './fonts.css';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import './index.css';
import App from './App';
import { clearRetiredLocalState } from './lib/retiredLocalState';
import { watchLinks, warmUp } from './lib/preload';
import { preloadPath } from './pages';
import { DesktopNav } from './components/Navbar';
import { isDesktop } from './hooks/useDesktop';

clearRetiredLocalState();

// Preserve old bookmarked hash URLs while moving the public site to clean
// browser paths. Vercel's SPA rewrite serves the app for direct visits.
if (window.location.hash.startsWith('#/')) window.history.replaceState(null, '', window.location.hash.slice(1));

const start = () => createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <Toaster position="top-right" theme="dark" />
  </>
);
// The page's own file first, so what is already on screen is replaced once, by the finished page.
void Promise.allSettled([preloadPath(window.location.pathname), isDesktop() ? DesktopNav.preload() : null]).then(() => { start(); watchLinks(); });

window.addEventListener('load', () => {
  warmUp();
  // Register service worker for PWA
  navigator.serviceWorker?.register('/sw.js').catch(() => {
    // Silently fail — PWA features are non-critical
  });
});
