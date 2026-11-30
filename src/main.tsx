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

function handleAuth0RedirectCallback(appState?: AppState) {
  const rawReturnTo = appState?.returnTo;
  const safeTarget =
    typeof rawReturnTo === 'string' &&
    rawReturnTo.startsWith('/') &&
    !rawReturnTo.startsWith('//')
      ? rawReturnTo
      : window.location.pathname || '/';

  window.history.replaceState({}, document.title, safeTarget);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Auth0Provider
      domain={AUTH0_DOMAIN}
      clientId={AUTH0_CLIENT_ID}
      cacheLocation="memory"
      authorizationParams={{
        redirect_uri: window.location.origin,
        scope: 'openid profile email',
      }}
      onRedirectCallback={handleAuth0RedirectCallback}
    >
      <App />
    </Auth0Provider>
  </StrictMode>
);
