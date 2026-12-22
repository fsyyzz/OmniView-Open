#!/usr/bin/env node
/**
 * 单元测试: exportEngine Word (.doc) 导出外链图形与内嵌位图光栅化契约
 * 验证:
 * 1. exportToWordDocument 针对 Canvas/SVG/IMG 的全链路内嵌转换契约
 * 2. convertImageSourceToBase64 针对 DataURI、SVG DataURI、外链网络图与 PlantUML 架构图的转换逻辑
 * 3. Word MSO 模板样式中对图片、KaTeX 公式与 Callout 的白底印刷规范
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const read = (rel) => readFileSync(resolve(root, rel), 'utf8');

const exportEngineCode = read('src/features/viewers/lib/exportEngine.ts');

console.log('🧪 开始 Word (.doc) 导出外链图形与内嵌位图光栅化单元测试...');

// 测试 1: 验证 exportEngine.ts 导入了样式固化与转光栅化引擎
console.log('--- 测试 1: 核心转图引擎依赖契约 ---');
assert.match(
  exportEngineCode,
  /import\s*\{[^}]*solidifySvgElement[^}]*\}\s*from/,
  'exportEngine 必须引入 solidifySvgElement 进行 SVG 样式固化与 foreignObject 逆向'
);
assert.match(
  exportEngineCode,
  /import\s*\{[^}]*convertSvgToDataUrl[^}]*\}\s*from/,
  'exportEngine 必须引入 convertSvgToDataUrl 进行高清白底位图渲染'
);
console.log('✅ 1. 核心转图依赖契约检查通过');

// 测试 2: 验证 convertImageSourceToBase64 函数存在并正确导出
console.log('\n--- 测试 2: convertImageSourceToBase64 转换器契约 ---');
assert.match(
  exportEngineCode,
  /export\s+async\s+function\s+convertImageSourceToBase64\s*\(/,
  'exportEngine 必须导出 convertImageSourceToBase64 供外链图片处理与测试'
);
assert.match(
  exportEngineCode,
  /data:image[\\/]+(png|jpeg|jpg|gif|bmp)/i,
  'convertImageSourceToBase64 必须直接复用已是 Base64 光栅图的数据'
);
assert.match(
  exportEngineCode,
  /data:image\/svg\+xml/,
  'convertImageSourceToBase64 必须识别 SVG DataURI 并转为 PNG'
);
assert.match(
  exportEngineCode,
  /liveImg\.naturalWidth/,
  'convertImageSourceToBase64 优先读取真实 DOM 宿主 liveImg 的像素缓存'
);
assert.match(
  exportEngineCode,
  /plantuml\.com/,
  'convertImageSourceToBase64 具备针对 PlantUML 远程图表与 PNG 降级端点的兼容处理'
);
console.log('✅ 2. convertImageSourceToBase64 接口与逻辑契约检查通过');

// 测试 3: 验证 exportToWordDocument 的三大图元内联与清洗流程
console.log('\n--- 测试 3: exportToWordDocument 图元三级转换流契约 ---');
assert.match(
  exportEngineCode,
  /clone\.querySelectorAll\(['"]canvas['"]\)/,
  'exportToWordDocument 必须查询并处理所有 Canvas 元素 (如 ECharts/画布)'
);
assert.match(
  exportEngineCode,
  /clone\.querySelectorAll\(['"]svg['"]\)/,
  'exportToWordDocument 必须查询并处理所有 SVG 元素 (Mermaid/Graphviz/Markmap)'
);
assert.match(
  exportEngineCode,
  /clone\.querySelectorAll\(['"]img['"]\)/,
  'exportToWordDocument 必须查询并深度处理所有 <img> 元素 (外链图片/PlantUML/Blob)'
);
assert.match(
  exportEngineCode,
  /convertImageSourceToBase64\s*\(\s*src\s*,\s*liveImg\s*\)/,
  'exportToWordDocument 必须调用 convertImageSourceToBase64 将外链图片转为嵌入式 Base64'
);
assert.match(
  exportEngineCode,
  /img\.removeAttribute\(['"]onerror['"]\)/,
  'exportToWordDocument 必须剔除图片的 onerror 事件等运行期污染'
);
assert.match(
  exportEngineCode,
  /img\.classList\.remove\(['"]ov-img-broken['"]\)/,
  'exportToWordDocument 必须清除断链 class，保证 Word 打开干净无黑框'
);
console.log('✅ 3. exportToWordDocument 图元三级转换流契约检查通过');

// 测试 4: 验证 Word HTML 模板中的样式完备性
console.log('\n--- 测试 4: Word MSO 模板样式契约 ---');
assert.match(
  exportEngineCode,
  /\.katex\s*\{[^}]*font-family/s,
  'Word MSO 模板必须包含 KaTeX 公式专属字体样式定义'
);
assert.match(
  exportEngineCode,
  /\.ov-callout\s*\{[^}]*border-left/s,
  'Word MSO 模板必须包含 Callout 语义块边框样式'
);
assert.match(
  exportEngineCode,
  /\.ov-callout-note\s*\{[^}]*border-left-color/s,
  'Word MSO 模板必须包含 Note 类型的 Callout 颜色'
);
assert.match(
  exportEngineCode,
  /\.ov-callout-warning\s*\{[^}]*border-left-color/s,
  'Word MSO 模板必须包含 Warning 类型的 Callout 颜色'
);
console.log('✅ 4. Word MSO 模板样式契约检查通过');

// =========================================================================
// 行为级单测: Word (.doc) 嵌入图片按文档宽度等比缩放（防止原始大尺寸溢出）
// =========================================================================
import { setupDomEnvironment, cleanupDomEnvironment } from './harness/dom-env.mjs';
import { bundleAndLoadTsx } from './harness/module-loader.mjs';

function makePngDataUrl(width, height) {
  const buf = Buffer.alloc(24);
  // PNG signature
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR chunk length & type
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function makeGifDataUrl(width, height) {
  const buf = Buffer.alloc(10);
  buf.write('GIF89a', 0, 'ascii');
  buf.writeUInt16LE(width, 6);
  buf.writeUInt16LE(height, 8);
  return `data:image/gif;base64,${buf.toString('base64')}`;
}

function makeBmpDataUrl(width, height) {
  const buf = Buffer.alloc(26);
  buf.write('BM', 0, 'ascii');
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  return `data:image/bmp;base64,${buf.toString('base64')}`;
}

function makeJpegDataUrl(width, height) {
  // SOI (FF D8) + APP0 (FF E0, len 4) + SOF0 (FF C0, len 11, precision 8, height, width)
  const buf = Buffer.from([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
  ]);
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

const exportMod = await bundleAndLoadTsx(`
  export {
    WORD_CONTENT_WIDTH_PT,
    WORD_MAX_IMAGE_WIDTH_PX,
    WORD_MAX_IMAGE_WIDTH_PT,
    WORD_MAX_IMAGE_HEIGHT_PX,
    WORD_MAX_IMAGE_HEIGHT_PT,
    readDataUrlImageDimensions,
    calculateWordImageDimensions,
    buildWordDocumentHtml,
  } from './src/features/viewers/lib/exportEngine.ts';
`);

console.log('\n--- 测试 5: 二进制 Base64 图片头尺寸解析 (PNG / GIF / BMP / JPEG) ---');
assert.deepEqual(
  exportMod.readDataUrlImageDimensions(makePngDataUrl(1920, 1080)),
  { width: 1920, height: 1080 },
  'PNG DataURL 文件头必须精确解析原始宽高'
);
assert.deepEqual(
  exportMod.readDataUrlImageDimensions(makeGifDataUrl(800, 600)),
  { width: 800, height: 600 },
  'GIF DataURL 文件头必须精确解析原始宽高'
);
assert.deepEqual(
  exportMod.readDataUrlImageDimensions(makeBmpDataUrl(1024, 768)),
  { width: 1024, height: 768 },
  'BMP DataURL 文件头必须精确解析原始宽高'
);
assert.deepEqual(
  exportMod.readDataUrlImageDimensions(makeJpegDataUrl(1600, 900)),
  { width: 1600, height: 900 },
  'JPEG DataURL SOF0 段必须精确解析原始宽高'
);
console.log('✅ 5. 二进制 Base64 图片头尺寸解析通过');

console.log('\n--- 测试 6: calculateWordImageDimensions 等比缩放与不越界契约 ---');
assert.ok(
  exportMod.WORD_MAX_IMAGE_WIDTH_PT < exportMod.WORD_CONTENT_WIDTH_PT,
  '图片最大宽度 (pt) 必须严格小于 A4 文档正文可用宽度 (451.3pt)'
);

const wideFit = exportMod.calculateWordImageDimensions(1920, 1080);
assert.equal(wideFit.scaled, true);
assert.equal(wideFit.widthPx, 580);
assert.equal(wideFit.heightPx, 326);
assert.equal(wideFit.widthPt, 435);
assert.equal(wideFit.heightPt, 244.5);

const ultraWideFit = exportMod.calculateWordImageDimensions(2400, 600);
assert.equal(ultraWideFit.scaled, true);
assert.equal(ultraWideFit.widthPx, 580);
assert.equal(ultraWideFit.heightPx, 145);

const tallFit = exportMod.calculateWordImageDimensions(500, 2000);
assert.equal(tallFit.scaled, true);
assert.equal(tallFit.heightPx, 860);
assert.equal(tallFit.widthPx, 215);

const smallFit = exportMod.calculateWordImageDimensions(320, 180);
assert.equal(smallFit.scaled, false, '小于文档宽度的图片不得被放大');
assert.equal(smallFit.widthPx, 320);
assert.equal(smallFit.heightPx, 180);
assert.equal(smallFit.widthPt, 240);
assert.equal(smallFit.heightPt, 135);

const authorOversizeFit = exportMod.calculateWordImageDimensions(1920, 1080, {
  preferredWidthPx: 1400,
});
assert.equal(authorOversizeFit.scaled, true);
assert.equal(authorOversizeFit.widthPx, 580, '作者指定的超大 width 属性同样不能超过 doc 文档宽度');
assert.equal(authorOversizeFit.heightPx, 326);

const authorSmallerFit = exportMod.calculateWordImageDimensions(1920, 1080, {
  preferredWidthPx: 300,
});
assert.equal(authorSmallerFit.scaled, false);
assert.equal(authorSmallerFit.widthPx, 300);
assert.equal(authorSmallerFit.heightPx, 169);

const mismatchedPreferredFit = exportMod.calculateWordImageDimensions(1600, 900, {
  preferredWidthPx: 400,
  preferredHeightPx: 100,
});
assert.equal(mismatchedPreferredFit.widthPx, 400, '比例失真的首选宽高应以 widthPx 为锚点');
assert.equal(mismatchedPreferredFit.heightPx, 225, '比例失真的首选宽高必须按原始比例 16:9 重算，防止压扁变形');
console.log('✅ 6. calculateWordImageDimensions 等比缩放与不越界契约通过');

console.log('\n--- 测试 7: buildWordDocumentHtml 端到端 DOM 导出宽度约束验证 ---');
const { document } = setupDomEnvironment();
try {
  const container = document.createElement('div');
  const bigPng = makePngDataUrl(1920, 1080);
  const smallPng = makePngDataUrl(240, 120);

  container.innerHTML = `
    <h1>图片导出尺寸测试</h1>
    <p><span class="ov-image-container"><img id="img-big" src="${bigPng}" alt="超宽大图" /></span></p>
    <p><span class="ov-image-container"><img id="img-small" src="${smallPng}" alt="小图标" /></span></p>
    <p><img id="img-attr-wide" src="${bigPng}" width="1600" height="900" alt="超大HTML属性图" /></p>
    <p><span class="ov-image-container"><img id="img-mod-px" src="${bigPng}" style="max-width: 400px; width: 100%;" alt="指定400px" /></span></p>
    <p><span class="ov-image-container"><img id="img-mod-pct" src="${bigPng}" style="max-width: 50%; width: 100%;" alt="指定50%" /></span></p>
    <blockquote><p><img id="img-quote" src="${bigPng}" alt="引用块内大图" /></p></blockquote>
    <table><tr><td><img id="img-table" src="${bigPng}" alt="表格单元格内大图" /></td><td>说明文字</td></tr></table>
    <canvas id="canvas-chart" width="1600" height="800"></canvas>
  `;

  // Mock canvas toDataURL 返回 1600x800 PNG
  const liveCanvas = container.querySelector('#canvas-chart');
  liveCanvas.toDataURL = () => makePngDataUrl(1600, 800);
  liveCanvas.getBoundingClientRect = () => ({ width: 1000, height: 500 });

  const wordHtml = await exportMod.buildWordDocumentHtml('test-doc.md', container);

  assert.doesNotMatch(
    wordHtml,
    /data-ov-word-processed/,
    '导出的 Word HTML 不应残留内部 data-ov-word-processed 标记'
  );

  const parser = new window.DOMParser();
  const parsedDoc = parser.parseFromString(wordHtml, 'text/html');

  const checkImg = (selector, expectedW, expectedH, label) => {
    const el = parsedDoc.querySelector(selector);
    assert.ok(el, `${label}: 导出结果中应存在 ${selector}`);
    const wAttr = Number(el.getAttribute('width'));
    const hAttr = Number(el.getAttribute('height'));
    assert.equal(wAttr, expectedW, `${label}: width 属性应为 ${expectedW}, 实际为 ${wAttr}`);
    assert.equal(hAttr, expectedH, `${label}: height 属性应为 ${expectedH}, 实际为 ${hAttr}`);
    assert.ok(wAttr <= exportMod.WORD_MAX_IMAGE_WIDTH_PX, `${label}: 宽度绝不能超过文档最大宽度`);
    const styleStr = el.getAttribute('style') || '';
    const expectedWPt = Number((expectedW * 0.75).toFixed(1));
    const expectedHPt = Number((expectedH * 0.75).toFixed(1));
    assert.match(styleStr, new RegExp(`width:\\s*${expectedWPt}pt`), `${label}: style 应包含 width: ${expectedWPt}pt`);
    assert.match(styleStr, new RegExp(`height:\\s*${expectedHPt}pt`), `${label}: style 应包含 height: ${expectedHPt}pt`);
    assert.doesNotMatch(styleStr, /height:\s*auto/i, `${label}: 已计算精确尺寸的图片不应残留 height: auto`);
  };

  checkImg('#img-big', 580, 326, '超宽大图(1920x1080)');
  checkImg('#img-small', 240, 120, '小图(240x120不放大)');
  checkImg('#img-attr-wide', 580, 326, '带超大width/height属性图片');
  checkImg('#img-mod-px', 400, 225, 'Markdown |400 修饰符图片');
  checkImg('#img-mod-pct', 290, 163, 'Markdown |50% 修饰符图片');
  checkImg('#img-quote', 544, 306, '引用块内图片收缩至更窄容器');
  checkImg('#img-table', 270, 152, '两列表格单元格内图片收缩至列宽');

  // 验证 Canvas 转换后的图片也被限制在文档宽度内
  const canvasImg = parsedDoc.querySelector('img[alt="Rendered Canvas Diagram"]');
  assert.ok(canvasImg, 'Canvas 图表应转换为 <img>');
  assert.equal(Number(canvasImg.getAttribute('width')), 580, '超宽 Canvas 转换图片宽度应缩放到 580px');
  assert.equal(Number(canvasImg.getAttribute('height')), 290, '超宽 Canvas 转换图片高度应等比缩放到 290px');
  assert.match(canvasImg.getAttribute('style') || '', /width:\s*435pt/);
  assert.match(canvasImg.getAttribute('style') || '', /height:\s*217\.5pt/);

  console.log('✅ 7. buildWordDocumentHtml 端到端 DOM 导出宽度约束验证通过');

  console.log('\n--- 测试 8: buildWordDocumentHtml 代码块行号与代码逐行对齐 (防上下分离) 验证 ---');
  const codeContainer = document.createElement('div');
  codeContainer.innerHTML = `
    <div id="code-1" class="markdown-code-block" data-lang="typescript">
      <div class="code-block-header"><span>typescript</span><button>复制</button></div>
      <div class="code-block-body" data-lang="typescript">
        <div class="code-line-gutter" aria-hidden="true">
          <div class="code-line-number">1</div>
          <div class="code-line-number">2</div>
          <div class="code-line-number">3</div>
        </div>
        <pre class="code-line-body"><code class="language-typescript"><span class="token keyword">function</span> add(a: number, b: number) {
    <span class="token keyword">return</span> a + b;
}</code></pre>
      </div>
    </div>
    <table id="data-table"><tr><th>Key</th><th>Val</th></tr><tr><td>A</td><td>1</td></tr></table>
  `;

  const codeWordHtml = await exportMod.buildWordDocumentHtml('code-test.md', codeContainer);
  const codeDoc = parser.parseFromString(codeWordHtml, 'text/html');

  assert.equal(
    codeDoc.querySelectorAll('.code-line-gutter').length,
    0,
    '导出的 Word 文档中绝不能残留独立的 .code-line-gutter 行号块'
  );
  const codeTable = codeDoc.querySelector('table[data-word-code-table="true"]');
  assert.ok(codeTable, '代码块必须转换为带 data-word-code-table="true" 的 Word 原生双列表格');
  assert.equal(
    codeTable.getAttribute('border'),
    '0',
    'Word 代码表格不得被普通数据表格循环强行覆盖为 border="1"'
  );

  const codeRows = Array.from(codeTable.querySelectorAll('tbody > tr'));
  assert.equal(codeRows.length, 3, '3 行代码应精确生成 3 个逐行对齐的 <tr>');

  // 第 1 行: 行号 1 与 function add(...) 在同一行 <tr> 中
  const r0Cells = codeRows[0].querySelectorAll('td');
  assert.equal(r0Cells.length, 2);
  assert.equal(r0Cells[0].textContent.trim(), '1');
  assert.ok(r0Cells[1].textContent.includes('function add(a: number, b: number)'), '第 1 行代码内容应与行号 1 同行');
  assert.match(r0Cells[1].innerHTML, /style="color:\s*#d73a49/, '代码语法高亮颜色应被内联保留');

  // 第 2 行: 行号 2 与缩进的 return a + b; 在同一行 <tr> 中，且前导缩进保留为 &nbsp;
  const r1Cells = codeRows[1].querySelectorAll('td');
  assert.equal(r1Cells[0].textContent.trim(), '2');
  assert.ok(r1Cells[1].innerHTML.includes('&nbsp;&nbsp;&nbsp;&nbsp;'), '前导 4 空格缩进必须转为 &nbsp; 防止 Word 折叠');
  assert.ok(r1Cells[1].textContent.includes('return a + b;'));

  // 第 3 行: 行号 3 与 } 在同一行 <tr> 中
  const r2Cells = codeRows[2].querySelectorAll('td');
  assert.equal(r2Cells[0].textContent.trim(), '3');
  assert.equal(r2Cells[1].textContent.trim(), '}');

  // 普通数据表格仍应正常保留 border="1"
  const dataTable = codeDoc.querySelector('#data-table');
  assert.ok(dataTable, '普通数据表格应被完整保留');
  assert.equal(dataTable.getAttribute('border'), '1', '普通数据表格仍应设置 border="1"');

  console.log('✅ 8. buildWordDocumentHtml 代码块行号与代码逐行对齐验证通过');

  console.log('\n--- 测试 9: 外部挂载图形 (.doc / HTML) 导出：角标剥离 + 节点映射防错位 + 自适应 SVG 尺寸固化 ---');
  const helperMod = await bundleAndLoadTsx(`
    export { ensureSvgExplicitDimensions } from './src/shared/lib/copyImageHelper.ts';
    export { waitForExportReadiness } from './src/features/viewers/hooks/useDocumentExport.ts';
  `);
  const exportedEngineMod = await bundleAndLoadTsx(`
    export { buildPortableHtml, buildWordDocumentHtml } from './src/features/viewers/lib/exportEngine.ts';
  `);

  // 9.1 ensureSvgExplicitDimensions 必须只改根节点并替换 width="100%" / height="auto"
  const adaptiveSvgInput = '<svg viewBox="0 0 800 400" width="100%" height="auto" style="max-width: 100%; height: auto; background: #fff;"><rect x="0" y="0" width="800" height="400" stroke-width="2" /></svg>';
  const fixedAdaptiveSvg = helperMod.ensureSvgExplicitDimensions(adaptiveSvgInput, 800, 400);
  const fixedDoc = parser.parseFromString(fixedAdaptiveSvg, 'image/svg+xml');
  const fixedRootSvg = fixedDoc.querySelector('svg');
  assert.ok(fixedRootSvg, 'ensureSvgExplicitDimensions 输出必须是有效 SVG');
  assert.equal(fixedRootSvg.getAttribute('width'), '800', '自适应 SVG 根节点 width="100%" 必须固化为像素 800');
  assert.equal(fixedRootSvg.getAttribute('height'), '400', '自适应 SVG 根节点 height="auto" 必须固化为像素 400');
  assert.doesNotMatch(
    fixedRootSvg.getAttribute('style') || '',
    /(?:max-width|max-height|width|height)\s*:/i,
    '固化后的 SVG 根节点 style 不应残留百分比宽高限制'
  );
  assert.equal(fixedRootSvg.querySelector('rect')?.getAttribute('stroke-width'), '2', '子元素属性不能被误改');

  // 9.2 buildPortableHtml 与 buildWordDocumentHtml：剥离 外部挂载文件角标 且 liveSvg 映射不因工具栏图标移除而错位
  const diagContainer = document.createElement('div');
  diagContainer.innerHTML = `
    <div class="markdown-diagram markdown-diagram-mermaid">
      <button class="diagram-compact-trigger" data-clipboard-ignore="true">
        <svg class="toolbar-icon" width="14" height="14" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>
      </button>
      <div class="diagram-header">
        <svg class="toolbar-icon" width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>
      </div>
      <div class="diagram-canvas" style="max-height: 280px; overflow: hidden;">
        <div style="transform: scale(0.6);">
          <svg id="mounted-diagram-svg" viewBox="0 0 640 320" width="100%" height="auto" style="max-width: 100%; height: auto;">
            <rect x="10" y="10" width="620" height="300" fill="#eef2ff" stroke="#3b82f6" />
          </svg>
        </div>
      </div>
      <div class="ov-external-badge-wrapper ov-clipboard-ignore no-print" data-clipboard-ignore="true">
        <div class="ov-external-diagram-badge-pill ov-clipboard-ignore no-print" data-clipboard-ignore="true">
          📌 外部挂载文件: <code>arch.mmd</code>
        </div>
      </div>
    </div>
  `;

  const liveDiagramSvg = diagContainer.querySelector('#mounted-diagram-svg');
  // 故意模拟被预览容器压扁/缩放的屏幕矩形，验证导出优先采信 intrinsic viewBox (640x320)
  liveDiagramSvg.getBoundingClientRect = () => ({ width: 400, height: 100, top: 0, left: 0, right: 400, bottom: 100 });

  // Mock Canvas + Image 以在无头 DOM 中验证完整 SVG -> PNG 位图内联与 Live 节点尺寸传递
  const OrigImage = globalThis.Image;
  const origGetContext = window.HTMLCanvasElement.prototype.getContext;
  const origToDataURL = window.HTMLCanvasElement.prototype.toDataURL;
  const origCreateObjectURL = globalThis.URL?.createObjectURL;
  const origRevokeObjectURL = globalThis.URL?.revokeObjectURL;

  try {
    let drawnSize = null;
    window.HTMLCanvasElement.prototype.getContext = function () {
      return {
        fillStyle: '#ffffff',
        fillRect: () => {},
        drawImage: () => {
          drawnSize = { w: this.width, h: this.height };
        },
        scale: () => {},
      };
    };
    window.HTMLCanvasElement.prototype.toDataURL = function () {
      return makePngDataUrl(Math.round((drawnSize?.w || 1280) / 2), Math.round((drawnSize?.h || 640) / 2));
    };
    if (globalThis.URL) {
      globalThis.URL.createObjectURL = () => 'blob:mock-svg-url';
      globalThis.URL.revokeObjectURL = () => {};
    }
    class MockImage {
      constructor() {
        this.naturalWidth = 640;
        this.naturalHeight = 320;
      }
      set src(val) {
        this._src = val;
        queueMicrotask(() => this.onload?.());
      }
      get src() {
        return this._src || '';
      }
    }
    globalThis.Image = MockImage;
    window.Image = MockImage;

    const portableHtml = exportedEngineMod.buildPortableHtml('external-diagram.md', diagContainer);
    assert.doesNotMatch(portableHtml, /外部挂载文件/, '便携 HTML 导出不得包含 "外部挂载文件" 标记文本');
    assert.match(portableHtml, /max-height:\s*245mm\s*!important/, '便携 HTML 应包含打印页面高度自适应约束');
    const portableDoc = parser.parseFromString(portableHtml, 'text/html');
    assert.equal(portableDoc.querySelectorAll('.ov-external-badge-wrapper').length, 0, '便携 HTML DOM 应彻底清理外部挂载角标容器');
    assert.ok(portableDoc.querySelector('#mounted-diagram-svg'), '便携 HTML 导出必须保留外挂渲染后的 SVG 图形');
    const portableCanvas = portableDoc.querySelector('.diagram-canvas');
    assert.equal(portableCanvas?.style.maxHeight, 'none', '便携 HTML 必须清除图表容器的 max-height 限制');
    assert.equal(portableCanvas?.style.overflow, 'visible', '便携 HTML 必须清除图表容器的 overflow 裁剪');
    assert.equal(portableCanvas?.firstElementChild?.style.transform, 'none', '便携 HTML 必须复位内层缩放 transform');

    const exportedDocHtml = await exportedEngineMod.buildWordDocumentHtml('external-diagram.md', diagContainer);
    assert.doesNotMatch(exportedDocHtml, /外部挂载文件/, 'Word (.doc) 导出不得包含 "外部挂载文件" 标记文本');
    assert.doesNotMatch(exportedDocHtml, /ov-external-badge-wrapper/, 'Word (.doc) 导出应彻底移除外部挂载角标');
    const exportedDocDom = parser.parseFromString(exportedDocHtml, 'text/html');
    const exportedDiagramImg = exportedDocDom.querySelector('.diagram-canvas img');
    assert.ok(exportedDiagramImg, 'Word (.doc) 导出必须将外挂图表 SVG 转换为嵌入 <img>');
    assert.equal(Number(exportedDiagramImg.getAttribute('width')), 580, '640px 外挂图表应等比约束到 Word 文档宽 580px');
    assert.equal(Number(exportedDiagramImg.getAttribute('height')), 290, '即使屏幕矩形被压扁为 400x100，仍应按 viewBox 640x320 等比导出为 290px');
    assert.match(exportedDiagramImg.getAttribute('src') || '', /^data:image\/png;base64,/, 'Word (.doc) 嵌入图片源必须是 PNG Base64');
  } finally {
    globalThis.Image = OrigImage;
    window.Image = OrigImage;
    window.HTMLCanvasElement.prototype.getContext = origGetContext;
    window.HTMLCanvasElement.prototype.toDataURL = origToDataURL;
    if (globalThis.URL && origCreateObjectURL) globalThis.URL.createObjectURL = origCreateObjectURL;
    if (globalThis.URL && origRevokeObjectURL) globalThis.URL.revokeObjectURL = origRevokeObjectURL;
  }

  // 9.3 waitForExportReadiness 必须等待懒加载块及图表旋转/待渲染状态完成后再返回
  const lazyHost = document.createElement('div');
  lazyHost.innerHTML = `
    <div class="lazy-block-wrapper" data-lazy-mounted="0">
      <div class="markdown-lazy-placeholder"></div>
    </div>
    <div class="markdown-diagram">
      <div class="animate-spin">loading</div>
    </div>
  `;
  setTimeout(() => {
    const wrapper = lazyHost.querySelector('.lazy-block-wrapper');
    wrapper.setAttribute('data-lazy-mounted', '1');
    const spin = lazyHost.querySelector('.animate-spin');
    spin?.remove();
    const diag = lazyHost.querySelector('.markdown-diagram');
    if (diag) diag.innerHTML = '<svg viewBox="0 0 100 100"></svg>';
  }, 60);

  await helperMod.waitForExportReadiness(() => lazyHost, { maxWaitMs: 1000, pollIntervalMs: 20 });
  assert.equal(lazyHost.querySelectorAll('[data-lazy-mounted="0"]').length, 0, 'waitForExportReadiness 应等待懒加载块挂载完毕');
  assert.ok(lazyHost.querySelector('.markdown-diagram svg'), 'waitForExportReadiness 应等待异步图表渲染生成 SVG');
  console.log('✅ 9. 外部挂载图形 (.doc / HTML) 导出与异步就绪等待验证通过');
} finally {
  cleanupDomEnvironment();
}

console.log('\n🎉 Word (.doc) 导出外链图形与内嵌位图光栅化单元测试全部顺利通过！');
