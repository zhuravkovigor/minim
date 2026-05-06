# minim

A tiny UI framework inspired by [Mithril.js](https://mithril.js.org) and JSON Schema. **2.4 KB gzip, 0 dependencies, everything included.**

- Declarative UI via plain JS objects
- Global redraw with DOM diffing (keyed lists)
- Built-in history router with params and guards
- Lifecycle hooks: `oncreate`, `onupdate`, `onremove`
- Stateful components via `component()`
- Two-way binding via `bind:` props
- Server-driven UI via `mountSpec()` and `actions`
- Full TypeScript support

---

## Install

```bash
npm install minim
```

---

## Quick start

```ts
import { createApp } from 'minim';

const HomePage = () => ({
  div: {
    class: 'page',
    children: [
      { h1: 'Hello, world!' },
      { p: 'Welcome to minim.' },
    ],
  },
});

createApp({
  mount: '#app',
  routes: { '/': HomePage },
});
```

---

## UI syntax

UI is described with plain JS objects in the form `{ tag: value }`. The value is polymorphic:

```ts
{ hr: null }                    // bare tag — no attrs, no children

{ h1: 'Hello' }                 // string → text content

{ ul: [                         // array → children
  { li: 'One' },
  { li: 'Two' },
]}

{ a: { href: '/', children: 'Home' } }  // object → props

{ div: {                        // props + children
  class: 'card',
  children: [
    { h2: 'Title' },
    { p: 'Body text' },
  ],
}}
```

### Children

The `children` prop accepts a string, a single node, or an array of nodes:

```ts
{ p: 'Plain text' }
{ p: { class: 'note', children: 'Text with attrs' }}
{ ul: { children: [{ li: 'a' }, { li: 'b' }] }}
```

Falsy values (`null`, `undefined`, `false`) are skipped — useful for conditional rendering:

```ts
{ div: { children: [
  isLoggedIn && { span: 'Welcome!' },
  !isLoggedIn && { a: { href: '/login', children: 'Log in' }},
]}}
```

---

## State

No special API. Just objects in modules:

```ts
// store.ts
export const state = {
  count: 0,
  todos: [] as Todo[],
};

export function increment() {
  state.count++;
}
```

**Redraw is triggered automatically** after every DOM event handler. For async operations, call `redraw()` manually:

```ts
import { redraw } from 'minim';

async function loadTodos() {
  state.todos = await fetch('/api/todos').then(r => r.json());
  redraw();
}
```

---

## Two-way binding

`bind(obj, field)` creates a two-way binding between an input and a plain object field. Use it with the `bind:value` or `bind:checked` prop:

```ts
import { component, bind } from 'minim';

const LoginForm = component(() => {
  const form = { email: '', password: '' };

  return {
    view: () => ({
      form: { onsubmit: (e: SubmitEvent) => { e.preventDefault(); submit(form); }, children: [
        { label: { for: 'email', children: 'Email' } },
        { input: { id: 'email', type: 'email', 'bind:value': bind(form, 'email') } },

        { label: { for: 'pass', children: 'Password' } },
        { input: { id: 'pass', type: 'password', 'bind:value': bind(form, 'password') } },

        { button: { type: 'submit', children: 'Log in' } },
      ]},
    }),
  };
});
```

`bind:value` wires `oninput` — the field updates on every keystroke. `bind:checked` wires `onchange` for checkboxes:

```ts
const state = { agreed: false };

// somewhere in a view:
{ input: { type: 'checkbox', 'bind:checked': bind(state, 'agreed') } }
```

---

## Components

A component is a function that receives props and returns a node spec:

```ts
import type { Component, Spec } from 'minim';

interface ButtonProps {
  label: string;
  onclick: () => void;
  disabled?: boolean;
}

const Button: Component<ButtonProps> = ({ label, onclick, disabled }): Spec => ({
  button: { onclick, disabled, children: label },
});

// Used in a tree:
Button({ label: 'Save', onclick: save })
```

### Stateful components

Use `component()` when a component needs local state that persists across redraws. The factory runs **once per `key`** — closure variables survive re-renders:

```ts
import { component } from 'minim';

const Counter = component(() => {
  let count = 0; // local state — lives in the closure

  return {
    view: ({ label }: { label: string }) => ({
      div: { children: [
        { p: `${label}: ${count}` },
        { button: { onclick: () => { count++; }, children: '+' }},
        { button: { onclick: () => { count--; }, children: '−' }},
      ]},
    }),
  };
});

// key is only needed when rendering multiple instances of the same component.
// A single-use component works fine without it.
Counter({ label: 'Score', key: 'score' })
Counter({ label: 'Lives', key: 'lives' })
```

`onMount` runs once after the first render and can return a cleanup function:

```ts
const Timer = component(() => {
  let seconds = 0;

  return {
    view: () => ({ p: `Elapsed: ${seconds}s` }),
    onMount: () => {
      const id = setInterval(() => { seconds++; redraw(); }, 1000);
      return () => clearInterval(id); // called when component.destroy(key)
    },
  };
});
```

To release an instance manually:

```ts
import { component } from 'minim';
component.destroy('score');
```

### Props + local state

Props come in through `view()` on every redraw — they are always fresh. Local state lives in the closure — it persists between redraws. Both are available at the same time.

Use `init` to run logic once with the initial props, and `watch` to react when props change on subsequent renders:

```ts
const SearchBox = component(() => {
  let results: string[] = [];

  return {
    // called once — good for fetching initial data based on props
    init: ({ endpoint }: SearchProps) => {
      fetch(`${endpoint}/default`).then(r => r.json()).then(data => {
        results = data;
        redraw();
      });
    },

    // called on every re-render when props arrive fresh — good for reacting to changes
    watch: ({ endpoint }: SearchProps, prev: SearchProps) => {
      if (endpoint !== prev.endpoint) {
        results = []; // reset local state when endpoint changes
        redraw();
      }
    },

    view: ({ endpoint }: SearchProps) => ({
      ul: results.map(r => ({ li: r })),
    }),
  };
});
```

```ts
interface SearchProps {
  endpoint: string; // passed from the parent, can change
  key: string;
}

const SearchBox = component(() => {
  let query  = '';
  let results: string[] = [];
  let loading = false;

  return {
    view: ({ endpoint }: SearchProps) => ({
      div: { children: [
        { input: {
          placeholder: 'Search…',
          'bind:value': bind(state, 'query'),
          onkeydown: async (e: KeyboardEvent) => {
            if (e.key !== 'Enter') return;
            loading = true;
            results = await fetch(`${endpoint}?q=${query}`).then(r => r.json());
            loading = false;
          },
        }},
        loading
          ? { p: 'Loading…' }
          : { ul: { children: results.map(r => ({ li: r })) } },
      ]},
    }),
  };
});

// parent can swap endpoint without resetting the component instance
SearchBox({ endpoint: '/api/users', key: 'search' })
```

`endpoint` is read from props each render — the parent can change it freely. `query`, `results`, and `loading` are private to the instance and survive re-renders.

### Children as props

Pass children to a component via the `children` prop:

```ts
const Card: Component<{ title: string; children?: any }> = ({ title, children }) => ({
  div: {
    class: 'card',
    children: [
      { h2: title },
      ...children,
    ],
  },
});

// Usage:
Card({
  title: 'My Card',
  children: [
    { p: 'First paragraph' },
    { p: 'Second paragraph' },
  ],
})
```

---

## Router

Configured inside `createApp`. Uses the History API — no hash.

```ts
import { createApp, router } from 'minim';

createApp({
  mount: '#app',
  routes: {
    '/':            HomePage,
    '/users/:id':   UserPage,      // :id available in props
    '*':            NotFound,      // fallback
  },
});
```

### Path params

Params from the URL pattern are passed as props to the route component:

```ts
const UserPage: Component<{ id: string }> = ({ id }) => ({
  div: { children: [
    { h1: `User ${id}` },
  ]},
});
```

### Navigation

Links with `href` are intercepted automatically — no full page reload:

```ts
{ a: { href: '/users/42', children: 'View user' }}
```

Programmatic navigation:

```ts
import { router } from 'minim';

router.go('/users/42');
```

### Route guards

Guard logic lives in the component itself:

```ts
const AdminPage = () => {
  if (!isAuthenticated()) {
    router.go('/login');
    return null;
  }
  return { div: 'Admin panel' };
};
```

---

## Lifecycle hooks

Three reserved props fire at different points in an element's life:

| Prop | When |
|---|---|
| `oncreate(el)` | After the element is inserted into the DOM |
| `onupdate(el)` | After the element's props and children are patched |
| `onremove(el)` | Before the element is removed from the DOM |

```ts
{ div: {
  class: 'modal',
  oncreate: (el) => el.querySelector('input')?.focus(),
  onremove: (el) => el.classList.add('fade-out'),
}}
```

Hooks fire recursively: removing a parent element triggers `onremove` on all its descendants.

---

## Keyed lists

Add a `key` prop to list items so minim can match elements across redraws — preserving DOM nodes and avoiding unnecessary patches:

```ts
{ ul: todos.map(todo => ({
  li: {
    key: todo.id,         // any primitive value
    class: todo.done ? 'done' : '',
    children: todo.text,
  },
}))}
```

Without `key`, children are matched by index.

---

## TypeScript

All public types are exported:

```ts
import type { Spec, Props, Component, AppOptions } from 'minim';
```

| Type | Description |
|---|---|
| `Spec` | Any valid node: `{ div: ... }`, string, null, etc. |
| `Props` | Element props with typed events, attrs, and lifecycle hooks |
| `Component<P>` | A component function with typed props |
| `AppOptions` | Options for `createApp` |

---

## Full example — Todo app

```ts
import { createApp, redraw } from 'minim';
import type { Component, Spec } from 'minim';

interface Todo { id: number; text: string; done: boolean }

const state = {
  todos: [] as Todo[],
  input: '',
  filter: 'all' as 'all' | 'active' | 'done',
};

const visible = () => state.todos.filter(t =>
  state.filter === 'active' ? !t.done :
  state.filter === 'done'   ?  t.done : true
);

const addTodo = () => {
  const text = state.input.trim();
  if (!text) return;
  state.todos.push({ id: Date.now(), text, done: false });
  state.input = '';
};

const TodoItem: Component<{ todo: Todo }> = ({ todo }): Spec => ({
  li: {
    key: todo.id,
    class: todo.done ? 'done' : '',
    children: [
      { input: {
        type: 'checkbox',
        checked: todo.done,
        onchange: () => { todo.done = !todo.done; },
      }},
      { span: todo.text },
      { button: {
        onclick: () => {
          state.todos.splice(state.todos.indexOf(todo), 1);
        },
        children: '✕',
      }},
    ],
  },
});

const App = (): Spec => ({
  div: {
    class: 'app',
    children: [
      { h1: 'Todos' },
      { div: { children: [
        { input: {
          placeholder: 'What needs to be done?',
          value: state.input,
          oninput: (e: Event) => { state.input = (e.target as HTMLInputElement).value; },
          onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') addTodo(); },
        }},
        { button: { onclick: addTodo, children: 'Add' }},
      ]}},
      { div: { children: (['all', 'active', 'done'] as const).map(f => ({
        button: {
          class: state.filter === f ? 'active' : '',
          onclick: () => { state.filter = f; },
          children: f,
        },
      }))}},
      { ul: visible().map(todo => TodoItem({ todo })) },
      { p: `${state.todos.filter(t => !t.done).length} items left` },
    ],
  },
});

// Async example — manual redraw
async function loadTodos() {
  state.todos = await fetch('/api/todos').then(r => r.json());
  redraw();
}

createApp({ mount: '#app', routes: { '/': App } });
loadTodos();
```

---

## Server-driven UI

`Spec` is plain JSON, so the server can fully describe the UI and send it to the client. The client only mounts it and registers event handlers via `actions`.

```ts
// server (any backend)
app.get('/widget', () =>
  Response.json({
    div: { class: 'card', children: [
      { h2: 'Balance' },
      { p: '$1,234.56' },
      { button: { onclick: 'refresh', children: 'Refresh' } },
    ]},
  })
);
```

```ts
// client
import { mountSpec, actions } from 'minim';

const widget = mountSpec('#widget');

async function refresh() {
  const spec = await fetch('/widget').then(r => r.json());
  widget.update(spec);
}

// string event names are resolved from this registry at render time
actions['refresh'] = refresh;

refresh();
```

The server controls structure, content, and visibility. The client only knows about named actions — no JS in the server response.

### Embedding a server fragment inside a component

`Spec` is a plain value, so a server response can be stored in component state and rendered inline as part of any view tree:

```ts
import { component, redraw, actions } from 'minim';
import type { Spec } from 'minim';

// Register actions at module level — they live for the lifetime of the app
// and must not be placed inside the component factory to avoid re-registration.
actions['closeBanner'] = () => { bannerSpec = null; redraw(); };
actions['reloadBanner'] = () => loadBanner();

let bannerSpec: Spec = null;

async function loadBanner() {
  bannerSpec = await fetch('/api/banner').then(r => r.json());
  redraw();
}

const Banner = component(() => ({
  onMount: loadBanner,
  view: () => ({
    div: {
      class: 'page',
      children: [
        { h1: 'Home' },
        bannerSpec,           // server-driven fragment, null renders nothing
        { p: 'Page content' },
      ],
    },
  }),
}));
```

The server response can reference any registered action by name:

```ts
// server
app.get('/api/banner', () =>
  Response.json({
    div: { class: 'banner', children: [
      { p: 'Sale — 20% off this week!' },
      { button: { onclick: 'closeBanner', children: 'Dismiss' } },
      { button: { onclick: 'reloadBanner', children: 'Refresh' } },
    ]},
  })
);
```

---

## API reference

### `createApp(options)`

Mounts the application and starts the router.

```ts
createApp({ mount: '#app', routes: { '/': HomePage } });
```

### `redraw()`

Schedules a redraw. Batched with `queueMicrotask` — safe to call multiple times synchronously.

### `router.go(path)`

Navigates to a path and triggers a redraw.

---

## Size

| Format | Raw | Gzip |
|---|---|---|
| ESM | 5.3 KB | **2.0 KB** |
| CJS | 4.1 KB | **1.8 KB** |

No runtime dependencies.
