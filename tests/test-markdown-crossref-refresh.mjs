#!/usr/bin/env node
/**
 * Cross-reference registry must follow the current source synchronously.
 */
import assert from 'node:assert/strict';
import { setupDomEnvironment, cleanupDomEnvironment, bundleAndLoadTsx, reportSummary, it } from './harness/index.mjs';

setupDomEnvironment();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { useMarkdownAstPipeline } = await bundleAndLoadTsx(`
  export { useMarkdownAstPipeline } from './src/features/viewers/hooks/useMarkdownAstPipeline.ts';
`, {
  external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', 'plantuml-encoder'],
});
const React = await import('react');
const { createRoot } = await import('react-dom/client');
let currentPipeline;

function Probe({ content }) {
  currentPipeline = useMarkdownAstPipeline({
    content,
    files: [],
    locale: 'en-US',
    isDarkTheme: false,
  });
  return null;
}

await it('内容变更后立即使用当前公式引用注册表', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const firstContent = '$$\nx = y \\label{eq:old}\n$$';
  const nextContent = '$$\nx = z \\label{eq:new}\n$$';

  try {
    await React.act(async () => {
      root.render(React.createElement(Probe, { content: firstContent }));
    });
    assert.equal(currentPipeline.crossRefRegistry.has('eq:old'), true);

    await React.act(async () => {
      root.render(React.createElement(Probe, { content: nextContent }));
    });
    assert.equal(currentPipeline.crossRefRegistry.has('eq:old'), false);
    assert.equal(currentPipeline.crossRefRegistry.has('eq:new'), true);
  } finally {
    await React.act(async () => root.unmount());
    container.remove();
  }
});

reportSummary('Markdown Cross-reference Refresh');
cleanupDomEnvironment();
