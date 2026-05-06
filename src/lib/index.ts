import { _mount, redraw, actions } from './render';
import { _initRouter, _routeView, router } from './router';
import type { AppOptions, Spec } from './types';

// ---- createApp --------------------------------------------------------------

export function createApp(opts: AppOptions): void {
  const el = document.querySelector(opts.mount);
  if (!el) throw new Error(`minim: mount target not found: ${opts.mount}`);
  _mount(el, _routeView);
  _initRouter(opts.routes);
}

// ---- component --------------------------------------------------------------

interface ComponentInstance<P> {
  view: (props: Omit<P, 'key'>) => Spec;
  onMount?: () => void | (() => void);
  init?: (props: Omit<P, 'key'>) => void;
  watch?: (props: Omit<P, 'key'>, prev: Omit<P, 'key'>) => void;
}

const _instances = new Map<any, ComponentInstance<any>>();
const _prevProps  = new Map<any, any>();

/**
 * Creates a stateful component. The factory runs once per unique `key`,
 * preserving closure state across redraws.
 *
 *   const Counter = component(() => {
 *     let count = 0;
 *     return {
 *       view: ({ label }: { label: string }) => ({
 *         div: { children: [
 *           { p: `${label}: ${count}` },
 *           { button: { onclick: () => count++, children: '+' }},
 *         ]},
 *       }),
 *     };
 *   });
 *
 *   // In a tree (key is required):
 *   Counter({ label: 'Score', key: 'counter' })
 */
export function component<P extends { key?: any }>(
  factory: () => ComponentInstance<P>
): (props?: P) => Spec {
  return (props: P = {} as P): Spec => {
    const key = props.key ?? factory;
    const { key: _key, ...rest } = props as any;
    if (!_instances.has(key)) {
      const inst = factory();
      _instances.set(key, inst);
      if (inst.onMount) {
        const cleanup = inst.onMount();
        if (typeof cleanup === 'function') {
          (inst as any)._cleanup = cleanup;
        }
      }
      if (inst.init) inst.init(rest);
      _prevProps.set(key, rest);
    } else {
      const prev = _prevProps.get(key);
      const inst = _instances.get(key)!;
      if (inst.watch) inst.watch(rest, prev);
      _prevProps.set(key, rest);
    }
    return _instances.get(key)!.view(rest);
  };
}

/** Remove a component instance from the cache (runs onMount cleanup if any). */
component.destroy = (key: any) => {
  const inst = _instances.get(key) as any;
  if (inst?._cleanup) inst._cleanup();
  _instances.delete(key);
  _prevProps.delete(key);
};

// ---- mountSpec --------------------------------------------------------------

/**
 * Mount a static Spec (e.g. JSON received from a server) without a router.
 * Returns an `update` function to re-render with a new spec.
 *
 *   const view = mountSpec('#widget', serverJson);
 *   // later:
 *   view.update(newServerJson);
 */
export function mountSpec(mount: string, initial: Spec = null): { update: (spec: Spec) => void } {
  const el = document.querySelector(mount);
  if (!el) throw new Error(`minim: mount target not found: ${mount}`);
  let current: Spec = initial;
  _mount(el, () => current);
  return {
    update(spec: Spec) { current = spec; redraw(); },
  };
}

// ---- bind -------------------------------------------------------------------

/**
 * Type-safe two-way binding helper. TS verifies the field exists on the object.
 *
 *   { input: { 'bind:value': bind(state, 'username') } }
 *   { input: { 'bind:checked': bind(todo, 'done') } }
 */
export function bind<T extends object, K extends keyof T>(obj: T, field: K): [T, K] {
  return [obj, field];
}

// ---- exports ----------------------------------------------------------------

export { redraw, router, actions };
export type { Spec, Props, Component, RouteFn, AppOptions } from './types';
