#!/usr/bin/env node
/**
 * LazyViewportBlock 视口挂载/卸载交互测试。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setupDomEnvironment, cleanupDomEnvironment, bundleAndLoadTsx, it, reportSummary } from './harness/index.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
setupDomEnvironment();

const { LazyViewportBlock } = await bundleAndLoadTsx(`
  export { LazyViewportBlock } from './src/features/viewers/components/drivers/markdown/LazyViewportBlock.tsx';
`, { external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'] });
const React = await import('react');
const { createRoot } = await import('react-dom/client');

const observers = [];
class MockIntersectionObserver {
  constructor(callback, options) {
    this.callback = callback;
    this.options = options;
    observers.push(this);
  }

  observe(target) {
    this.target = target;
  }

  disconnect() {}

  trigger(isIntersecting) {
    this.callback([{ isIntersecting, target: this.target }]);
  }
}

globalThis.IntersectionObserver = MockIntersectionObserver;

await it('离屏块进入视口后挂载，离开保护范围后按设置卸载', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const rootNode = createRoot(container);

  try {
    await React.act(async () => {
      rootNode.render(
        React.createElement(
          LazyViewportBlock,
          { id: 'lazy-enabled', allowUnmount: true },
          React.createElement('span', null, 'heavy content')
        )
      );
    });

    assert.equal(container.querySelector('[data-lazy-mounted]')?.getAttribute('data-lazy-mounted'), '0');
    assert.ok(container.querySelector('.markdown-lazy-placeholder'));

    await React.act(async () => observers[0].trigger(true));
    assert.equal(container.textContent, 'heavy content');
    assert.equal(observers.at(-1)?.options.rootMargin, '2500px 0px 2500px 0px');

    await React.act(async () => observers.at(-1).trigger(false));
    assert.equal(container.querySelector('[data-lazy-mounted]')?.getAttribute('data-lazy-mounted'), '0');
    assert.equal(container.querySelector('.markdown-lazy-placeholder') !== null, true);
    assert.equal(container.textContent, '');
  } finally {
    await React.act(async () => rootNode.unmount());
    container.remove();
  }
});

await it('关闭离屏卸载时保留已挂载内容，并且 MarkdownViewer 不会闲时全量强制挂载', async () => {
  observers.length = 0;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const rootNode = createRoot(container);

  try {
    await React.act(async () => {
      rootNode.render(
        React.createElement(
          LazyViewportBlock,
          { id: 'lazy-disabled', allowUnmount: false },
          React.createElement('span', null, 'retained content')
        )
      );
    });

    await React.act(async () => observers[0].trigger(true));
    await React.act(async () => observers.at(-1).trigger(false));
    assert.equal(container.textContent, 'retained content');

    const viewerSource = fs.readFileSync(
      path.join(root, 'src/features/viewers/components/drivers/MarkdownViewer.tsx'),
      'utf8'
    );
    const lazyBlockCount = (viewerSource.match(/<LazyViewportBlock/g) || []).length;
    const configuredUnmountCount = (viewerSource.match(/allowUnmount=\{allowLazyBlockUnmount\}/g) || []).length;
    assert.equal(configuredUnmountCount, lazyBlockCount, '每个重块都应遵循离屏卸载设置');
    assert.equal(viewerSource.includes('requestIdleCallback'), false, '闲时预热不能再永久开启全量挂载');
  } finally {
    await React.act(async () => rootNode.unmount());
    container.remove();
  }
});

reportSummary('LazyViewportBlock');
cleanupDomEnvironment();
