#!/usr/bin/env node
import { setupDomEnvironment, bundleAndLoadTsx, it, reportSummary, assert } from './harness/index.mjs';

setupDomEnvironment();
const { SvgCanvasSizeInput } = await bundleAndLoadTsx(`
  export { SvgCanvasSizeInput } from './src/features/viewers/components/drivers/svg/SvgCanvasSizeInput.tsx';
`, { external: ['react', 'react/jsx-runtime'] });

const React = await import('react');
const { act } = React;
const { createRoot } = await import('react-dom/client');

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  assert.ok(setter, 'input value setter is available');
  setter.call(input, value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
}

await it('commits one valid dimension change on blur rather than on every keystroke', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const changes = [];
  let root;

  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(SvgCanvasSizeInput, {
        value: 800,
        label: 'SVG width',
        onCommit: (value) => changes.push(value),
      }),
    );
  });

  const input = container.querySelector('input');
  await act(async () => {
    input.focus();
    setInputValue(input, '1200');
  });
  assert.deepStrictEqual(changes, []);

  await act(async () => input.blur());
  assert.deepStrictEqual(changes, [1200]);

  await act(async () => root.unmount());
  container.remove();
});

await it('Enter commits the draft exactly once', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const changes = [];
  let root;

  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(SvgCanvasSizeInput, {
        value: 800,
        label: 'SVG width',
        onCommit: (value) => changes.push(value),
      }),
    );
  });

  const input = container.querySelector('input');
  await act(async () => {
    input.focus();
    setInputValue(input, '1024');
  });
  await act(async () => {
    input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  assert.deepStrictEqual(changes, [1024]);

  await act(async () => root.unmount());
  container.remove();
});

await it('Escape discards the draft and invalid/empty values do not change the document', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const changes = [];
  let root;

  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(SvgCanvasSizeInput, {
        value: 800,
        label: 'SVG width',
        onCommit: (value) => changes.push(value),
      }),
    );
  });

  const input = container.querySelector('input');
  await act(async () => {
    input.focus();
    setInputValue(input, '1200');
    input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  assert.deepStrictEqual(changes, []);

  await act(async () => {
    input.focus();
    setInputValue(input, '');
    input.blur();
  });
  assert.deepStrictEqual(changes, []);

  await act(async () => root.unmount());
  container.remove();
});

await it('clamps a committed dimension to the supported range', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const changes = [];
  let root;

  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(SvgCanvasSizeInput, {
        value: 800,
        label: 'SVG width',
        onCommit: (value) => changes.push(value),
      }),
    );
  });

  const input = container.querySelector('input');
  await act(async () => {
    input.focus();
    setInputValue(input, '10000');
    input.blur();
  });
  assert.deepStrictEqual(changes, [8192]);

  await act(async () => root.unmount());
  container.remove();
});

reportSummary();
