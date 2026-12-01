import { Auth0Provider, type AppState } from '@auth0/auth0-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Custom domain Auth0 resmi ekosistem VZ (tidak pernah mengekspos domain tenant asal)
const AUTH0_DOMAIN = (import.meta.env.VITE_AUTH0_DOMAIN || 'accounts.vz.gay').trim();
const AUTH0_CLIENT_ID = (
  import.meta.env.VITE_AUTH0_CLIENT_ID || 'PqjsixbM2v5m1x9BWakveyXx8GuXj0Im'
).trim();

/**
 * Sanitizes Auth0 post-login returnTo target strictly to same-origin relative paths
 * while preserving safe query parameters (e.g. ?tab=passport) and stripping OAuth callback params.
 */
function sanitizeSafeReturnTarget(rawReturnTo: unknown): string {
  if (typeof rawReturnTo !== 'string') return window.location.pathname || '/';
  const trimmed = rawReturnTo.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/';
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.origin !== window.location.origin) return '/';
    parsed.searchParams.delete('code');
    parsed.searchParams.delete('state');
    parsed.searchParams.delete('error');
    parsed.searchParams.delete('error_description');
    const qs = parsed.searchParams.toString();
    return `${parsed.pathname}${qs ? `?${qs}` : ''}`;
  } catch {
    return '/';
  }
}

function handleAuth0RedirectCallback(appState?: AppState) {
  const safeTarget = sanitizeSafeReturnTarget(appState?.returnTo);
  window.history.replaceState({}, document.title, safeTarget);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Auth0Provider
      domain={AUTH0_DOMAIN}
      clientId={AUTH0_CLIENT_ID}
      cacheLocation="memory"
      useRefreshTokens={true}
      useRefreshTokensFallback={true}
      authorizationParams={{
        redirect_uri: window.location.origin,
        scope: 'openid profile email offline_access',
      }}
      onRedirectCallback={handleAuth0RedirectCallback}
    >
      <App />
    </Auth0Provider>
  </StrictMode>
);
