/**
 * Markdown 打印/导出契约：代码块行号对齐 + 表格排序箭头剥离
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const read = (rel) => readFileSync(resolve(root, rel), 'utf8');

const codeBlock = read('src/features/viewers/components/drivers/markdown/CodeBlock.tsx');
const tableBlock = read('src/features/viewers/components/drivers/markdown/TableBlock.tsx');
const exportEngine = read('src/features/viewers/lib/exportEngine.ts');
const indexCss = read('src/index.css');

assert.match(codeBlock, /code-block-header/, 'CodeBlock 必须标记 code-block-header 供导出清理');
assert.match(codeBlock, /code-line-gutter/, 'CodeBlock 必须标记 code-line-gutter');
assert.match(codeBlock, /code-line-body/, 'CodeBlock 必须标记 code-line-body');
assert.match(codeBlock, /code-block-body/, 'CodeBlock 必须标记 code-block-body');

assert.match(tableBlock, /ov-table-sort-icon/, 'TableBlock 排序图标必须带 ov-table-sort-icon');

assert.match(
  exportEngine,
  /['"]\.ov-table-sort-icon['"]/,
  'cleanInteractiveElements 必须移除 .ov-table-sort-icon'
);
assert.match(
  exportEngine,
  /\.ov-table-sort-icon\s*\{[^}]*display:\s*none/s,
  '便携 HTML 内联样式必须隐藏排序箭头'
);
assert.match(
  exportEngine,
  /\.markdown-code-block\s+\.code-block-body\s*\{[^}]*display:\s*flex/s,
  '便携 HTML 必须为代码块提供 flex 行号布局（不依赖 Tailwind）'
);
assert.match(
  exportEngine,
  /\.markdown-code-block\s+\.code-line-body[\s\S]*?white-space:\s*pre/s,
  '便携 HTML 有行号代码块禁止 pre-wrap，避免行号错位'
);

assert.match(
  indexCss,
  /\.ov-table-sort-icon\s*\{[^}]*display:\s*none\s*!important/s,
  '打印样式必须隐藏表格排序箭头'
);
assert.match(
  indexCss,
  /\.markdown-code-block\s+\.code-line-gutter[\s\S]*?white-space:\s*pre\s*!important/s,
  '打印样式 gutter 必须 white-space:pre'
);
assert.match(
  indexCss,
  /\.markdown-code-block\s+\.code-line-body[\s\S]*?white-space:\s*pre\s*!important/s,
  '打印样式 code-line-body 必须 white-space:pre，与 gutter 一对一'
);

assert.match(
  tableBlock,
  /ov-table-block-footer[^>]*no-print/,
  'TableBlock 底部统计分析栏必须带有 no-print 标记'
);

assert.match(
  exportEngine,
  /['"]\.ov-table-block-footer['"]/,
  'cleanInteractiveElements 必须移除 .ov-table-block-footer'
);

assert.match(
  exportEngine,
  /\.ov-table-block-footer\s*,\s*[^}]*display:\s*none/s,
  '便携 HTML 打印样式必须隐藏表格底部统计栏'
);

assert.match(
  indexCss,
  /\.ov-table-block-footer[\s\S]*?display:\s*none\s*!important/s,
  '全局打印样式必须隐藏表格底部统计栏（行数统计与就地编辑提示）'
);

const externalBadgePill = read('src/features/viewers/components/common/ExternalBadgePill.tsx');
const compactTrigger = read('src/features/viewers/components/drivers/markdown/DiagramCompactTrigger.tsx');

assert.match(externalBadgePill, /ov-external-badge-wrapper[\s\S]*no-print/, 'ExternalBadgePill 外层必须带 no-print');
assert.match(externalBadgePill, /ov-external-diagram-badge-pill[\s\S]*no-print/, 'ExternalBadgePill 胶囊必须带 no-print');
assert.match(compactTrigger, /diagram-compact-trigger[\s\S]*no-print/, 'DiagramCompactTrigger 必须带 no-print');

assert.match(exportEngine, /['"]\.ov-external-badge-wrapper['"]/, 'cleanInteractiveElements 必须剥离 .ov-external-badge-wrapper');
assert.match(exportEngine, /['"]\.ov-external-diagram-badge-pill['"]/, 'cleanInteractiveElements 必须剥离 .ov-external-diagram-badge-pill');
assert.match(exportEngine, /['"]\[data-clipboard-ignore\]['"]/, 'cleanInteractiveElements 必须剥离 [data-clipboard-ignore]');
assert.match(indexCss, /\.ov-external-badge-wrapper[\s\S]*?display:\s*none\s*!important/s, '打印样式必须彻底隐藏外部挂载文件角标');

const workbenchHeader = read('src/features/workbench/components/WorkbenchHeader.tsx');
const pluginDocView = read('src/features/viewers/PluginDocumentView.tsx');
const astPipeline = read('src/features/viewers/hooks/useMarkdownAstPipeline.ts');
assert.match(workbenchHeader, /new CustomEvent\(['"]ov-request-print['"]/, 'WorkbenchHeader 打印需优先通知文档视图完成懒挂载图表预渲染');
assert.match(pluginDocView, /addEventListener\(['"]ov-request-print['"]/, 'PluginDocumentView 需响应 ov-request-print 并复用 handlePrint');
assert.match(astPipeline, /primaryLang[\s\S]*?['"]excalidraw['"][\s\S]*?type:\s*['"]excalidraw['"]/, 'useMarkdownAstPipeline 必须将外部挂载的 excalidraw 代码块识别为 excalidraw 图表块');

// 智能打印与导出大图尺寸适配契约
assert.match(indexCss, /\.diagram-canvas[\s\S]*?max-height:\s*none\s*!important/, '打印样式必须清除 .diagram-canvas max-height 限制，避免压缩大图');
assert.match(indexCss, /\.diagram-canvas[\s\S]*?overflow:\s*visible\s*!important/, '打印样式必须清除 .diagram-canvas overflow 裁剪');
assert.match(indexCss, /max-height:\s*245mm\s*!important/, '打印样式必须使用 245mm 等比页面高度约束防止跨页截断');
assert.match(indexCss, /object-fit:\s*contain\s*!important/, '打印样式必须强制 object-fit: contain 保持图片/图表原始宽高比');
assert.match(exportEngine, /max-height:\s*245mm\s*!important/, '便携 HTML 打印样式必须包含 245mm 页面高度约束');
assert.match(exportEngine, /object-fit:\s*contain/, '便携 HTML 图片与 SVG 样式必须包含 object-fit: contain');

console.log('test-markdown-print-export: OK');
