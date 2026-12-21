#!/usr/bin/env node
/**
 * OmniView — Markdown 字数统计、阅读时间与底部状态栏 Headless DOM 回归测试
 *
 * 验证：
 * 1. 纯中文无空格段落按汉字逐字统计（彻底修复 split(/\s+/) 将整段中文误计为 1 的缺陷）
 * 2. 中日韩 (CJK) 与英文/数字混排精确拆分，不产生拉丁词粘连
 * 3. 空文档、纯空白、仅 Frontmatter 文档统计结果为 0 字 / 0 分钟（不再虚报为 1）
 * 4. 自动过滤 YAML/TOML Frontmatter、HTML 注释/标签、<svg>/<style>/<script>、
 *    图表/公式围栏块 (mermaid/plantuml/svg/echarts/math 等)、图片/Base64 DataURI、
 *    链接 URL（保留锚文本）、WikiLink 别名、Callout 指令、表格分隔线与水平线，
 *    同时保留普通代码块正文与脚注正文
 * 5. PluginDocumentView 基于实时 documentContent 计算字数，不再读取滞后的 file?.content.split
 * 6. DocStatusBar Headless DOM 渲染验证中英双语字数、阅读时间、空文档 0 值与明细 Tooltip
 */
import fs from 'node:fs';
import path from 'node:path';
import { setupDomEnvironment, bundleAndLoadTsx, it, reportSummary, assert } from './harness/index.mjs';

setupDomEnvironment();

const { computeMarkdownStats, DocStatusBar } = await bundleAndLoadTsx(`
  export { computeMarkdownStats } from './src/features/viewers/lib/markdownAst.ts';
  export { DocStatusBar } from './src/features/viewers/components/DocStatusBar.tsx';
`, {
  external: [
    'react',
    'react/jsx-runtime',
    'react-dom',
    'react-dom/client',
    'lucide-react',
  ],
});

const React = await import('react');
const { act } = React;
const { createRoot } = await import('react-dom/client');

console.log('🧪 开始 Markdown 字数统计与底部状态栏回归测试...\n');

await it('纯中文无空格段落按字精确统计，而非误算为 1', async () => {
  const md = '这是一段完全没有空格的中文测试文档用于验证字数统计是否准确。';
  const stats = computeMarkdownStats(md);
  assert.strictEqual(stats.cjkChars, 29, '应精确统计 29 个汉字');
  assert.strictEqual(stats.latinWords, 0, '无拉丁/数字词');
  assert.strictEqual(stats.wordCount, 29, '总字数应等于 29');
  assert.strictEqual(stats.readingMinutes, 1, '非空短文档阅读时间至少为 1 分钟');
});

await it('中日韩与英文/数字混排精确切分，相邻拉丁词不粘连', async () => {
  const md = '使用React和TypeScript开发OmniView v1.4.57，日本語テスト与한국어支持！';
  const stats = computeMarkdownStats(md);
  // CJK: 使(1)用(2)和(3)开(4)发(5)日(6)本(7)語(8)テ(9)ス(10)ト(11)与(12)한(13)국(14)어(15)支(16)持(17) = 17
  // Latin/Num: React, TypeScript, OmniView, v1.4.57 = 4
  assert.strictEqual(stats.cjkChars, 17, '应精确统计 17 个 CJK 字符（汉字/假名/谚文）');
  assert.strictEqual(stats.latinWords, 4, '应精确识别 React/TypeScript/OmniView/v1.4.57 四个词');
  assert.strictEqual(stats.wordCount, 21, '总字/词数应为 17 + 4 = 21');
});

await it('空文档、纯空白、仅 Frontmatter 或仅分隔线文档返回 0 字 / 0 分钟', async () => {
  const emptyCases = [
    '',
    '   \n\t\n  ',
    '\uFEFF---\ntitle: 测试文档\nauthor: OmniView\ntags: [a, b]\n---\n',
    '+++\ntitle = "TOML Meta"\n+++\n\n---\n***\n___\n',
  ];

  for (const sample of emptyCases) {
    const stats = computeMarkdownStats(sample);
    assert.strictEqual(stats.wordCount, 0, `空/仅元数据文档 wordCount 必须为 0: ${JSON.stringify(sample)}`);
    assert.strictEqual(stats.charCount, 0, '正文字符数应为 0');
    assert.strictEqual(stats.readingMinutes, 0, '空文档预计阅读时间应为 0 分钟');
  }
});

await it('剥离 Frontmatter、图表/公式围栏、图片与 Base64、链接 URL、HTML、Callout 与表格分隔线', async () => {
  const hugeBase64 = 'A'.repeat(2000);
  const md = [
    '---',
    'title: Metadata Should Not Count',
    'description: 不应计入正文',
    '---',
    '',
    '# 项目概述 ###',
    '',
    '> [!IMPORTANT] 核心提示',
    '> 请访问 [官方文档](https://example.com/docs/path_(v2)?q=1) 或 [[Architecture|架构设计]]。',
    '',
    `![架构图](data:image/png;base64,${hugeBase64})`,
    '![[embedded-diagram.png]]',
    '',
    '<!-- 隐藏 HTML 注释不应该被统计到字数中 -->',
    '<svg viewBox="0 0 100 100"><text>SVGNoiseToken</text></svg>',
    '<style>.hidden { color: red; }</style>',
    '<div class="badge">徽章</div>',
    '',
    '| 列名 | 数值 |',
    '| :--- | ---: |',
    '| 吞吐 | 100 |',
    '',
    '```mermaid',
    'graph TD',
    '  NodeAlpha[Alpha Node] --> NodeBeta[Beta Node]',
    '```',
    '',
    '```echarts',
    '{"series":[{"type":"bar","data":[10,20,30]}]}',
    '```',
    '',
    '$$',
    '\\sum_{i=1}^{n} x_i = \\alpha + \\beta',
    '$$',
    '',
    '```ts',
    'const snake_case_val = 42;',
    '```',
    '',
    '[ref-link]: https://should-not-be-counted.example.com/long/url',
    '[^1]: 脚注说明',
  ].join('\n');

  const stats = computeMarkdownStats(md);
  // 逐项核对有效正文：
  // 标题: 项目概述 (4 CJK)
  // Callout: 核心提示 (4 CJK)
  // 引用行: 请访问 (3) 官方文档 (4) 或 (1) 架构设计 (4) = 12 CJK
  // div: 徽章 (2 CJK)
  // 表格: 列名 (2) 数值 (2) 吞吐 (2) + 100 (1 Latin/Num) = 6 CJK + 1 Num
  // ts 代码块: const, snake_case_val, 42 = 3 Latin/Num
  // 脚注定义: 脚注说明 (4 CJK)
  // 合计: CJK = 4 + 4 + 12 + 2 + 6 + 4 = 32; Latin/Num = 1 + 3 = 4; total = 36
  assert.strictEqual(stats.cjkChars, 32, `应精确统计 32 个正文汉字，实际为 ${stats.cjkChars}`);
  assert.strictEqual(stats.latinWords, 4, `应精确统计 4 个拉丁/数字词，实际为 ${stats.latinWords}`);
  assert.strictEqual(stats.wordCount, 36, `总字/词数应为 36，实际为 ${stats.wordCount}`);
  assert.ok(stats.charCount < 100, `剥离 Base64 与图表后的 charCount 不应膨胀，实际为 ${stats.charCount}`);
  assert.ok(stats.rawCharCount > 2000, 'rawCharCount 保留原始源码长度');
});

await it('阅读时间按中英混排加权估算（中文 400 字/分 + 英文 250 词/分）', async () => {
  const cn801 = '中'.repeat(801);
  const cnStats = computeMarkdownStats(cn801);
  assert.strictEqual(cnStats.wordCount, 801);
  assert.strictEqual(cnStats.readingMinutes, 3, '801 个汉字按 400 字/分向上取整应为 3 分钟');

  const en501 = Array.from({ length: 501 }, (_, i) => `word${i}`).join(' ');
  const enStats = computeMarkdownStats(en501);
  assert.strictEqual(enStats.latinWords, 501);
  assert.strictEqual(enStats.readingMinutes, 3, '501 个英文词按 250 词/分向上取整应为 3 分钟');

  const mixed = `${'文'.repeat(400)} ${Array.from({ length: 250 }, () => 'token').join(' ')}`;
  const mixedStats = computeMarkdownStats(mixed);
  assert.strictEqual(mixedStats.wordCount, 650);
  assert.strictEqual(mixedStats.readingMinutes, 2, '400 汉字 (1 分钟) + 250 英文词 (1 分钟) = 2 分钟');
});

await it('PluginDocumentView 接入 computeMarkdownStats(documentContent) 且移除旧的滞后 split 逻辑', async () => {
  const viewPath = path.resolve('src/features/viewers/PluginDocumentView.tsx');
  const viewSource = fs.readFileSync(viewPath, 'utf8');
  assert.ok(
    viewSource.includes('computeMarkdownStats(documentContent)'),
    'PluginDocumentView 必须基于实时编辑态 documentContent 调用 computeMarkdownStats'
  );
  assert.ok(
    !viewSource.includes("(file?.content || '').trim().split(/\\s+/)"),
    'PluginDocumentView 禁止继续使用过期的 file?.content.split(/\\s+/) 统计字数'
  );
  assert.ok(
    viewSource.includes('cjkChars={docStats.cjkChars}') &&
      viewSource.includes('latinWords={docStats.latinWords}') &&
      viewSource.includes('readingMinutes={docStats.readingMinutes}'),
    'PluginDocumentView 必须将细粒度字数统计与阅读时间传给 DocStatusBar'
  );
});

await it('DocStatusBar Headless DOM 渲染验证中英双语字数、空文档 0 值与明细 Tooltip', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root;

  // 1. 中文非空文档渲染
  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(DocStatusBar, {
        wordCount: 1250,
        cjkChars: 1000,
        latinWords: 250,
        charCount: 1860,
        readingMinutes: 4,
        sectionCount: 6,
        readingProgress: 42,
        activeMatchIndex: -1,
        matchCount: 0,
        searchText: '',
        zoom: 1,
        fontSize: 15,
        contentWidth: 'standard',
        locale: 'zh-CN',
      })
    );
  });

  const items = container.querySelectorAll('.doc-status-left .doc-status-item');
  assert.strictEqual(items.length, 3, '左侧应渲染字数、章节数、阅读时间三项指标');
  assert.strictEqual(items[0].querySelector('.doc-status-value')?.textContent, '1,250');
  assert.ok(
    items[0].getAttribute('title')?.includes('中文/CJK 1,000 字') &&
      items[0].getAttribute('title')?.includes('英文/数字 250 词') &&
      items[0].getAttribute('title')?.includes('正文字符 1,860'),
    `中文 Tooltip 应展示详细统计，实际为: ${items[0].getAttribute('title')}`
  );
  assert.strictEqual(items[2].querySelector('.doc-status-value')?.textContent, '4', '应使用精确计算的 readingMinutes');

  // 2. 英文空文档渲染（0 字 / 0 分钟，不虚报为 1）
  await act(async () => {
    root.render(
      React.createElement(DocStatusBar, {
        wordCount: 0,
        cjkChars: 0,
        latinWords: 0,
        charCount: 0,
        readingMinutes: 0,
        sectionCount: 0,
        readingProgress: 0,
        activeMatchIndex: -1,
        matchCount: 0,
        searchText: '',
        zoom: 1,
        fontSize: 15,
        contentWidth: 'standard',
        locale: 'en-US',
      })
    );
  });

  const emptyItems = container.querySelectorAll('.doc-status-left .doc-status-item');
  assert.strictEqual(emptyItems[0].querySelector('.doc-status-value')?.textContent, '0', '空文档字数应显示 0');
  assert.strictEqual(emptyItems[2].querySelector('.doc-status-value')?.textContent, '0', '空文档阅读时间应显示 0');
  assert.ok(
    emptyItems[0].getAttribute('title')?.includes('CJK: 0') &&
      emptyItems[0].getAttribute('title')?.includes('Words: 0'),
    `英文 Tooltip 应展示英文明细，实际为: ${emptyItems[0].getAttribute('title')}`
  );

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

reportSummary();
