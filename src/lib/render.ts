type Props = Record<string, any>;

export type VNode =
  | { type: 'text'; text: string; el?: Text }
  | { type: 'el'; tag: string; props: Props; children: VNode[]; key?: any; el?: Element };

const RESERVED = new Set(['children', 'key', 'oncreate', 'onupdate', 'onremove']);

// Expand bind:attr props into value/checked + event handler
function expandBindings(raw: Props): Props {
  if (!Object.keys(raw).some(k => k.startsWith('bind:'))) return raw;

  const out: Props = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith('bind:')) {
      const attr = k.slice(5);
      const [obj, field] = v as [Record<string, any>, string];
      out[attr] = obj[field];
      out[attr === 'checked' ? 'onchange' : 'oninput'] = (e: Event) => {
        obj[field] = attr === 'checked'
          ? (e.target as HTMLInputElement).checked
          : (e.target as HTMLInputElement).value;
      };
    } else {
      out[k] = v;
    }
  }
  return out;
}

function normalizeChildren(value: any): VNode[] {
  if (value == null || value === false) return [];
  if (typeof value === 'string' || typeof value === 'number') return [{ type: 'text', text: String(value) }];
  if (Array.isArray(value)) return value.flatMap(c => { const n = normalize(c); return n ? [n] : []; });
  const n = normalize(value);
  return n ? [n] : [];
}

export function normalize(spec: any): VNode | null {
  if (spec == null || spec === false) return null;
  if (typeof spec === 'string' || typeof spec === 'number') return { type: 'text', text: String(spec) };
  if (typeof spec !== 'object' || Array.isArray(spec)) return null;

  const keys = Object.keys(spec);
  if (keys.length !== 1) return null;
  const tag = keys[0]!; // length checked above
  const value = spec[tag];

  let props: Props = {};
  let children: VNode[] = [];

  if (value == null || value === false) {
    // bare tag
  } else if (typeof value === 'string' || typeof value === 'number') {
    children = [{ type: 'text', text: String(value) }];
  } else if (Array.isArray(value)) {
    children = normalizeChildren(value);
  } else if (typeof value === 'object') {
    props = expandBindings(value);
    if ('children' in props) children = normalizeChildren(props['children']);
  }

  return { type: 'el', tag, props, children, key: props['key'] };
}

// --- Lifecycle queue (oncreate fires after node is in DOM) ---
const createQueue: Array<() => void> = [];

function flushCreate() {
  let cb: (() => void) | undefined;
  while ((cb = createQueue.shift())) cb();
}

function fireRemove(vn: VNode) {
  if (vn.type !== 'el') return;
  if (typeof vn.props['onremove'] === 'function') vn.props['onremove'](vn.el);
  for (const c of vn.children) fireRemove(c);
}

// --- DOM helpers ---
// Server-driven action registry: maps string handler names to functions
export const actions: Record<string, (e: Event) => void> = {};

function setProp(el: Element, k: string, v: any, old: any) {
  if (RESERVED.has(k)) return;
  // server-driven: string event handler resolved from actions registry
  if (k.startsWith('on') && typeof v === 'string') v = actions[v] ?? null;
  if (k.startsWith('on') && (typeof v === 'function' || v == null)) {
    const ev = k.slice(2).toLowerCase();
    const slot = `__${k}`;
    const prev = (el as any)[slot];
    if (prev) el.removeEventListener(ev, prev as EventListener);
    if (typeof v === 'function') {
      const handler = (e: Event) => { (v as (e: Event) => void)(e); redraw(); };
      (el as any)[slot] = handler;
      el.addEventListener(ev, handler);
    } else {
      (el as any)[slot] = null;
    }
    return;
  }
  if (k === 'value' && 'value' in el) { (el as any).value = v ?? ''; return; }
  if (k === 'checked' && 'checked' in el) { (el as any).checked = !!v; return; }
  if (v === old) return;
  if (v === false || v == null) el.removeAttribute(k);
  else if (v === true) el.setAttribute(k, '');
  else el.setAttribute(k, String(v));
}

function createDom(vn: VNode): Node {
  if (vn.type === 'text') { const t = document.createTextNode(vn.text); vn.el = t; return t; }
  const el = document.createElement(vn.tag);
  vn.el = el;
  for (const k of Object.keys(vn.props)) setProp(el, k, vn.props[k], undefined);
  for (const c of vn.children) el.appendChild(createDom(c));
  if (typeof vn.props['oncreate'] === 'function') {
    const cb = vn.props['oncreate'] as (el: Element) => void;
    createQueue.push(() => cb(el));
  }
  return el;
}

function patchEl(oldVn: VNode & { type: 'el' }, newVn: VNode & { type: 'el' }) {
  const el = oldVn.el!;
  newVn.el = el;
  const oldP = oldVn.props, newP = newVn.props;
  for (const k of Object.keys(oldP)) if (!(k in newP)) setProp(el, k, undefined, oldP[k]);
  for (const k of Object.keys(newP)) setProp(el, k, newP[k], oldP[k]);
  patchChildren(el, oldVn.children, newVn.children);
  if (typeof newP['onupdate'] === 'function') (newP['onupdate'] as (el: Element) => void)(el);
}

function patchNode(parent: Node, oldVn: VNode, newVn: VNode) {
  if (oldVn.type !== newVn.type || (oldVn.type === 'el' && newVn.type === 'el' && oldVn.tag !== newVn.tag)) {
    fireRemove(oldVn);
    parent.replaceChild(createDom(newVn), oldVn.el!);
    flushCreate();
    return;
  }
  if (oldVn.type === 'text' && newVn.type === 'text') {
    if (oldVn.el) newVn.el = oldVn.el; // el is always set after createDom
    if (oldVn.text !== newVn.text && oldVn.el) oldVn.el.data = newVn.text;
    return;
  }
  patchEl(oldVn as VNode & { type: 'el' }, newVn as VNode & { type: 'el' });
}

function patchChildren(parent: Element, oldCh: VNode[], newCh: VNode[]) {
  const oldKeyed = new Map<any, VNode>();
  const oldUnkeyed: VNode[] = [];
  for (const c of oldCh) {
    if (c.type === 'el' && c.key != null) oldKeyed.set(c.key, c);
    else oldUnkeyed.push(c);
  }

  let ui = 0;
  const matched = new Set<VNode>();
  const pairs = newCh.map(nc => {
    if (nc.type === 'el' && nc.key != null) {
      const oc = oldKeyed.get(nc.key);
      if (oc) matched.add(oc);
      return [oc ?? null, nc] as const;
    }
    const oc = oldUnkeyed[ui++] ?? null;
    if (oc) matched.add(oc);
    return [oc, nc] as const;
  });

  for (const oc of oldCh) {
    if (!matched.has(oc)) {
      fireRemove(oc);
      if (oc.el?.parentNode === parent) parent.removeChild(oc.el);
    }
  }

  for (let i = 0; i < pairs.length; i++) {
    const [oc, nc] = pairs[i]!; // i < pairs.length, always defined
    const ref = parent.childNodes[i] ?? null;
    if (!oc) {
      parent.insertBefore(createDom(nc), ref);
      flushCreate();
    } else {
      if (oc.el !== parent.childNodes[i]) parent.insertBefore(oc.el!, ref);
      patchNode(parent, oc, nc);
    }
  }
}

// --- Public ---
let mountEl: Element | null = null;
let rootView: () => any = () => null;
let currentTree: VNode | null = null;
let scheduled = false;

export function redraw() {
  if (scheduled || !mountEl) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    if (!mountEl) return;
    const next = normalize(rootView());
    if (currentTree && next) {
      patchNode(mountEl, currentTree, next);
    } else {
      mountEl.innerHTML = '';
      if (next) { mountEl.appendChild(createDom(next)); flushCreate(); }
    }
    currentTree = next;
  });
}

export function _mount(el: Element, view: () => any) {
  mountEl = el;
  rootView = view;
  const next = normalize(view());
  el.innerHTML = '';
  if (next) { el.appendChild(createDom(next)); flushCreate(); }
  currentTree = next;
}
