import { redraw } from './render';
import type { RouteFn, Spec } from './types';

let routes: Record<string, RouteFn> = {};
let currentComponent: RouteFn | null = null;
let currentParams: Record<string, string> = {};

function match(pathname: string): { fn: RouteFn; params: Record<string, string> } | null {
  for (const pat of Object.keys(routes)) {
    if (pat === '*') continue;
    const p = pat.split('/').filter(Boolean);
    const u = pathname.split('/').filter(Boolean);
    if (p.length !== u.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < p.length; i++) {
      const ps = p[i]!; // i < p.length, always defined
      const us = u[i]!; // lengths are equal
      if (ps.startsWith(':')) params[ps.slice(1)] = decodeURIComponent(us);
      else if (ps !== us) { ok = false; break; }
    }
    if (ok) return { fn: routes[pat]!, params }; // pat is from Object.keys
  }
  const fallback = routes['*'];
  if (fallback) return { fn: fallback, params: {} };
  return null;
}

function resolve() {
  const m = match(location.pathname);
  currentComponent = m ? m.fn : null;
  currentParams = m ? m.params : {};
  redraw();
}

export function go(path: string) {
  history.pushState(null, '', path);
  resolve();
}

export const router = { go };

export function _initRouter(rs: Record<string, RouteFn>) {
  routes = rs;
  window.addEventListener('popstate', resolve);
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement | null)?.closest('a');
    if (!a) return;
    const href = a.getAttribute('href');
    if (!href || a.target === '_blank' || /^([a-z]+:)?\/\//i.test(href)) return;
    e.preventDefault();
    go(href);
  });
  resolve();
}

export function _routeView(): Spec | null {
  return currentComponent ? currentComponent(currentParams) : null;
}
