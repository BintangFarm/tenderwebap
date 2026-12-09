import { useEffect, useState } from 'react';

export interface RouteMatch {
  path: string;
  query: URLSearchParams;
}

const LISTENERS = new Set<() => void>();

export function navigate(to: string): void {
  if (window.location.pathname + window.location.search === to) return;
  window.history.pushState({}, '', to);
  LISTENERS.forEach((fn) => fn());
  window.scrollTo(0, 0);
}

export function useRoute(): RouteMatch {
  const [loc, setLoc] = useState<RouteMatch>(() => ({
    path: window.location.pathname,
    query: new URLSearchParams(window.location.search),
  }));

  useEffect(() => {
    const sync = () => {
      setLoc({
        path: window.location.pathname,
        query: new URLSearchParams(window.location.search),
      });
    };
    LISTENERS.add(sync);
    window.addEventListener('popstate', sync);
    return () => {
      LISTENERS.delete(sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  return loc;
}
