import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/theme.css';
import { initDeviceView } from './lib/deviceView';
import { initGlobalErrorReporting } from './lib/errorReporting';
import { fetchCachedPublicBranding } from './lib/dbCache';
import { getCollegeFaviconAsset } from './lib/brandingUtils';

initDeviceView();
initGlobalErrorReporting();

// Keep the static SVG as a safe fallback, then use the current public college branding logo.
const refreshCollegeFavicon = async (): Promise<void> => {
  const link = document.getElementById('college-favicon') as HTMLLinkElement | null;
  if (!link) return;
  try {
    const branding = await fetchCachedPublicBranding();
    const asset = getCollegeFaviconAsset(branding?.college_logo_data);
    if (asset) {
      link.href = asset.src;
      link.type = asset.type;
    } else {
      link.href = '/icon.svg';
      link.type = 'image/svg+xml';
    }
  } catch {
    // Keep the packaged favicon if public branding is temporarily unavailable.
  }
};

void refreshCollegeFavicon();
window.addEventListener('erp-branding-updated', () => {
  void refreshCollegeFavicon();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
