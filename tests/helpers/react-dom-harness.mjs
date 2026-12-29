import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { transform } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

export { React, act };
export const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
export const document = dom.window.document;
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLCanvasElement', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'MutationObserver']) {
  Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key], writable: true });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.ResizeObserver = class {
  constructor(callback) { this.callback = callback; }
  observe(target) { this.callback([{ target, contentRect: { width: 720 } }]); }
  disconnect() {}
};
dom.window.ResizeObserver = globalThis.ResizeObserver;
Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return 720; } });
const canvasContexts = new WeakMap();
dom.window.HTMLCanvasElement.prototype.getContext = function getContext() {
  if (!canvasContexts.has(this)) canvasContexts.set(this, { canvas: this });
  return canvasContexts.get(this);
};
dom.window.confirm = () => true;

// React's event support must be initialized after a DOM exists, otherwise it
// chooses a non-browser input-event path and the tests would not exercise typing.
const { createRoot } = await import('react-dom/client');
const require = createRequire(import.meta.url);
const sourceRoot = new URL('../../', import.meta.url);
const compiled = new Map();

export async function loadComponent(sourcePath, mockModules = {}) {
  if (!compiled.has(sourcePath)) {
    compiled.set(sourcePath, readFile(new URL(sourcePath, sourceRoot), 'utf8').then((contents) => transform(contents, {
      sourcefile: sourcePath,
      loader: 'jsx',
      jsx: 'automatic',
      format: 'cjs',
      target: 'es2019',
      supported: { 'dynamic-import': false },
    })).then((result) => result.code));
  }
  const compiledModule = { exports: {} };
  const load = (name) => Object.hasOwn(mockModules, name) ? mockModules[name] : require(name);
  // Only compile the checked-in component under test. Dependency boundaries are
  // injected; component state, effects, DOM mounting and event handlers are real.
  new Function('require', 'module', 'exports', await compiled.get(sourcePath))(load, compiledModule, compiledModule.exports);
  return compiledModule.exports.default;
}

export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

export async function settle() {
  await act(async () => {
    await new Promise((resolve) => setImmediate(resolve));
  });
}

export async function mount(Component, props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => { root.render(React.createElement(Component, props)); });
  await settle();
  return {
    container,
    async rerender(nextProps) {
      await act(async () => { root.render(React.createElement(Component, nextProps)); });
      await settle();
    },
    async unmount() {
      await act(async () => { root.unmount(); });
      container.remove();
    },
  };
}

export async function setInputValue(input, value) {
  assert.ok(input, 'Expected an input');
  const prototype = input.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value').set;
  await act(async () => {
    // Bypass React's value-tracking setter, just as a browser changes the value
    // before delivering the real input event.
    setter.call(input, value);
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  await settle();
}

export async function click(element) {
  assert.ok(element, 'Expected a clickable element');
  await act(async () => { element.click(); });
  await settle();
}
