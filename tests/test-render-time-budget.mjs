#!/usr/bin/env node
/**
 * 验证同步 HTML 块耗时预算与大纲慢块标记。
 */
import assert from 'node:assert/strict';
import { bundleAndLoadTsx } from './harness/index.mjs';

const { DEFAULT_BLOCK_TIME_BUDGET_MS, renderTimeBudgetRegistry } = await bundleAndLoadTsx(`
  export { DEFAULT_BLOCK_TIME_BUDGET_MS, renderTimeBudgetRegistry } from './src/features/viewers/lib/renderTimeBudget.ts';
`);

assert.equal(DEFAULT_BLOCK_TIME_BUDGET_MS, 80);

renderTimeBudgetRegistry.clear();
assert.equal(renderTimeBudgetRegistry.recordTime('fast-html', 'html', 79, 10, 11), false);
assert.equal(renderTimeBudgetRegistry.isLineSlow(10), false);
assert.equal(renderTimeBudgetRegistry.recordTime('slow-html', 'html', 80, 20, 21), true);
assert.equal(renderTimeBudgetRegistry.isLineSlow(20), true);
assert.equal(renderTimeBudgetRegistry.getMetric('slow-html')?.durationMs, 80);
renderTimeBudgetRegistry.clear();

console.log('✅ HTML 块 80ms 耗时预算与慢块标记通过');
