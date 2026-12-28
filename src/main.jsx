import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initAnalytics } from './lib/analytics';
import { initSentry } from './lib/sentry';
import './index.css';

initSentry();
initAnalytics();

// Recover once automatically if a deploy replaces hashed JS chunks while tab is open
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    if (!sessionStorage.getItem('nesstip_chunk_reloaded')) {
      sessionStorage.setItem('nesstip_chunk_reloaded', '1');
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

if (
  typeof window !== 'undefined' &&
  window.isSecureContext &&
  'serviceWorker' in navigator &&
  import.meta.env.PROD
) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
    } catch {
      // ignore restricted Safari / WebView environments
    }
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
