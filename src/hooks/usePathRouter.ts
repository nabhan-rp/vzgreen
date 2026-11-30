import { useCallback, useEffect, useState } from 'react';

export type GreenView =
  | 'home'
  | 'carbon'
  | 'conservation'
  | 'actions'
  | 'feeds'
  | 'report'
  | 'charter'
  | 'admin';

export interface ParsedRoute {
  pathname: string;
  view: GreenView;
}

export function parseRoute(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  if (lower === '/carbon' || lower === '/karbon') {
    return { pathname: '/carbon', view: 'carbon' };
  }
  if (lower === '/conservation' || lower === '/konservasi') {
    return { pathname: '/conservation', view: 'conservation' };
  }
  if (lower === '/actions' || lower === '/aksi') {
    return { pathname: '/actions', view: 'actions' };
  }
  if (lower === '/feeds' || lower === '/kabar' || lower === '/berita') {
    return { pathname: '/feeds', view: 'feeds' };
  }
  if (lower === '/report' || lower === '/lapor') {
    return { pathname: '/report', view: 'report' };
  }
  if (lower === '/charter' || lower === '/piagam' || lower === '/legal') {
    return { pathname: '/charter', view: 'charter' };
  }
  if (lower === '/admin' || lower === '/moderasi' || lower === '/moderation') {
    return { pathname: '/admin', view: 'admin' };
  }

  return { pathname: '/', view: 'home' };
}

export function usePathRouter() {
  const [route, setRoute] = useState<ParsedRoute>(() =>
    parseRoute(typeof window !== 'undefined' ? window.location.pathname : '/')
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const next = parseRoute(to);
    if (window.location.pathname !== next.pathname) {
      window.history.pushState({}, '', next.pathname);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return { route, navigate };
}
