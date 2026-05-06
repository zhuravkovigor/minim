// ---- Props ------------------------------------------------------------------

/**
 * Props for any element node. Includes typed common HTML attributes,
 * lifecycle hooks, and an escape hatch for anything else.
 */
export interface Props {
  key?: any;
  // children typed as `any` to break the Spec → Props → Spec circular reference;
  // at runtime normalize() accepts string | Spec | (string | Spec)[]
  children?: any;
  class?: string;
  id?: string;
  style?: string;

  // Lifecycle
  oncreate?: (el: Element) => void;
  onupdate?: (el: Element) => void;
  onremove?: (el: Element) => void;

  // Common events
  onclick?: (e: MouseEvent) => void;
  ondblclick?: (e: MouseEvent) => void;
  oninput?: (e: InputEvent) => void;
  onchange?: (e: Event) => void;
  onkeydown?: (e: KeyboardEvent) => void;
  onkeyup?: (e: KeyboardEvent) => void;
  onfocus?: (e: FocusEvent) => void;
  onblur?: (e: FocusEvent) => void;
  onsubmit?: (e: SubmitEvent) => void;
  onmouseover?: (e: MouseEvent) => void;
  onmouseout?: (e: MouseEvent) => void;

  // Common HTML attributes
  href?: string;
  src?: string;
  alt?: string;
  type?: string;
  value?: string | number;
  checked?: boolean;
  disabled?: boolean;
  placeholder?: string;
  readonly?: boolean;
  required?: boolean;
  multiple?: boolean;
  selected?: boolean;
  for?: string;
  name?: string;
  target?: string;
  rel?: string;
  tabindex?: number;
  role?: string;
  'aria-label'?: string;
  'aria-hidden'?: boolean | 'true' | 'false';

  // Two-way binding shorthand: bind:value / bind:checked
  // Usage: { input: { 'bind:value': [state, 'field'] } }
  [bind: `bind:${string}`]: [Record<string, any>, string];

  // Server-driven: string event handler resolved from actions registry
  // Usage: { button: { onclick: 'increment' } }
  // Escape hatch for arbitrary HTML attrs / custom on* events
  [attr: string]: any;
}

// ---- Spec -------------------------------------------------------------------

type ElementValue = Props | string | number | false | null | undefined | Spec[];

/**
 * A valid UI node: a single-tag object, plain text, or nothing.
 *
 * The mapped union gives autocomplete for all HTML tags and enforces
 * that each node describes exactly one element:
 *
 *   { div: { class: 'card', children: [...] } }
 *   { p: 'Hello' }
 *   { hr: null }
 */
export type Spec =
  | { [K in keyof HTMLElementTagNameMap]: Record<K, ElementValue> }[keyof HTMLElementTagNameMap]
  | string
  | number
  | false
  | null
  | undefined;

// ---- Component & Routes -----------------------------------------------------

/**
 * A stateless component: receives typed props, returns a Spec.
 *
 *   const Button: Component<{ label: string; onclick: () => void }> =
 *     ({ label, onclick }) => ({ button: { onclick, children: label } });
 */
export type Component<P extends Record<string, any> = Record<string, never>> =
  (props: P) => Spec;

/** Route handler — any component can serve as a route. */
export type RouteFn = (props: any) => Spec;

export interface AppOptions {
  mount: string;
  routes: Record<string, RouteFn>;
}
