import { useCallback, useEffect, useState } from 'react';

export type GreenView =
  | 'home'
  | 'carbon'
  | 'conservation'
  | 'community'
  | 'actions'
  | 'feeds'
  | 'report'
  | 'charter'
  | 'changelog'
  | 'admin';

export interface ParsedRoute {
  pathname: string;
  search: string;
  view: GreenView;
  profileHandle?: string;
  profileShareKey?: string;
  communityTab?: string;
}

export function parseRoute(input: string): ParsedRoute {
  const [rawPath, rawSearch = ''] = input.split('?');
  const search = rawSearch ? `?${rawSearch}` : '';
  const params = new URLSearchParams(rawSearch);
  const clean = (rawPath || '/').replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  // Public or Unlisted Link-in-Bio short path: /u/<handle> or /u/<handle>?k=<token>
  const userMatch = clean.match(/^\/u\/([a-zA-Z0-9._-]{3,32})$/i);
  if (userMatch) {
    const handle = userMatch[1].toLowerCase();
    const shareKey = (params.get('k') || '').trim();
    return {
      pathname: `/u/${handle}`,
      search: shareKey ? `?k=${encodeURIComponent(shareKey)}` : '',
      view: 'community',
      profileHandle: handle,
      profileShareKey: shareKey || undefined,
    };
  }

  if (lower === '/community' || lower === '/komunitas') {
    const handleParam = (params.get('u') || '').trim().toLowerCase().replace(/^@/, '');
    const shareKey = (params.get('k') || '').trim();
    const tabParam = (params.get('tab') || '').trim().toLowerCase();
    return {
      pathname: '/community',
      search,
      view: 'community',
      profileHandle: /^[a-z0-9._-]{3,32}$/.test(handleParam) ? handleParam : undefined,
      profileShareKey: shareKey || undefined,
      communityTab: tabParam || undefined,
    };
  }
  if (lower === '/carbon' || lower === '/karbon') {
    return { pathname: '/carbon', search: '', view: 'carbon' };
  }
  if (lower === '/conservation' || lower === '/konservasi') {
    return { pathname: '/conservation', search: '', view: 'conservation' };
  }
  if (lower === '/actions' || lower === '/aksi') {
    return { pathname: '/actions', search: '', view: 'actions' };
  }
  if (lower === '/feeds' || lower === '/kabar' || lower === '/berita') {
    return { pathname: '/feeds', search: '', view: 'feeds' };
  }
  if (lower === '/report' || lower === '/lapor') {
    return { pathname: '/report', search: '', view: 'report' };
  }
  if (lower === '/charter' || lower === '/piagam' || lower === '/legal') {
    return { pathname: '/charter', search: '', view: 'charter' };
  }
  if (
    lower === '/changelog' ||
    lower === '/rilis' ||
    lower === '/versi' ||
    lower === '/updates'
  ) {
    return { pathname: '/changelog', search: '', view: 'changelog' };
  }
  if (lower === '/admin' || lower === '/moderasi' || lower === '/moderation') {
    return { pathname: '/admin', search: '', view: 'admin' };
  }

  return { pathname: '/', search: '', view: 'home' };
}

export function usePathRouter() {
  const [route, setRoute] = useState<ParsedRoute>(() =>
    parseRoute(
      typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/'
    )
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(`${window.location.pathname}${window.location.search}`));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const next = parseRoute(to);
    const fullNext = `${next.pathname}${next.search}`;
    const fullCurr = `${window.location.pathname}${window.location.search}`;
    if (fullCurr !== fullNext) {
      window.history.pushState({}, '', fullNext);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return { route, navigate };
}
