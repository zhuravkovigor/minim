import { createApp, component } from '../src/lib/index';

const Counter = component(() => {
  let count = 0;

  return {
    view: () => ({
      div: [
        { p: `Count: ${count}` },
        { button: { onclick: () => { count++; }, children: '+' } },
        { button: { onclick: () => { count--; }, children: '−' } },
      ],
    }),
  };
});

createApp({
  mount: '#app',
  routes: {
    '/': () => Counter(),
  },
});
