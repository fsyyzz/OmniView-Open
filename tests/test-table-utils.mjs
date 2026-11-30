/**
 * Markdown 富表格核心功能测试 (test-table-utils.mjs)
 * 验证数值探测、智能排序、富文本渲染、CSV/Markdown 互转与图表列探测
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import {
  parseNumericValue,
  parseDateValue,
  compareCellValues,
  formatRichCellContent,
  tableToCsv,
  tableToTsv,
  tableToHtml,
  copyTableToRichClipboard,
  tableToMarkdown,
  detectChartableColumns,
  highlightMatches,
  tableColumnToText,
  tableColumnToEmailHtml,
  tableColumnToMarkdown,
  copyColumnToClipboard,
  insertTableRow,
  insertTableColumn,
  deleteTableRow,
  deleteTableColumn,
  updateTableCell,
  updateTableHeaderCell,
  shiftColWidthsAfterInsert,
  shiftColWidthsAfterDelete,
} from '../src/features/viewers/components/drivers/markdown/tableUtils.ts';

console.log('🧪 开始 Markdown 表格工具链单元测试...');

// 1. 数值解析单元测试
{
  assert.equal(parseNumericValue('123'), 123);
  assert.equal(parseNumericValue('-45.67'), -45.67);
  assert.equal(parseNumericValue('1,234,567.89'), 1234567.89);
  assert.equal(parseNumericValue('85.5%'), 85.5);
  assert.equal(parseNumericValue('$99.9'), 99.9);
  assert.equal(parseNumericValue('¥1200'), 1200);
  assert.equal(parseNumericValue('€45.5'), 45.5);
  assert.equal(parseNumericValue('128MB'), 128);
  assert.equal(parseNumericValue('45ms'), 45);
  assert.equal(parseNumericValue('**16 GB**'), 16);
  assert.equal(parseNumericValue('Text Only'), null);
  assert.equal(parseNumericValue(''), null);
  console.log('  ✅ 1. 数值解析 (parseNumericValue) 测试通过');
}

// 2. 日期解析测试
{
  assert.notEqual(parseDateValue('2026-09-08'), null);
  assert.notEqual(parseDateValue('2026/01/15 14:30'), null);
  assert.equal(parseDateValue('Not a date'), null);
  console.log('  ✅ 2. 日期解析 (parseDateValue) 测试通过');
}

// 3. 多态列排序测试
{
  // 数值升序与降序
  assert(compareCellValues('10ms', '2ms', 'asc') > 0);
  assert(compareCellValues('10ms', '2ms', 'desc') < 0);
  assert(compareCellValues('$1,000', '$200', 'asc') > 0);
  assert(compareCellValues('85%', '92%', 'asc') < 0);

  // 自然文本序
  assert(compareCellValues('Item 2', 'Item 10', 'asc') < 0);
  assert(compareCellValues('Apple', 'Banana', 'asc') < 0);
  console.log('  ✅ 3. 多态智能排序 (compareCellValues) 测试通过');
}

// 4. 富文本渲染 (数学公式、复选框、徽标与高亮)
{
  // 公式
  const withMath = formatRichCellContent('Formula: $E = mc^2$');
  assert(withMath.includes('katex'));

  // 复选框
  const withCheck = formatRichCellContent('[x] Done [ ] Pending');
  assert(withCheck.includes('ov-table-checkbox-checked'));
  assert(withCheck.includes('ov-table-checkbox'));

  // 状态徽标
  const withBadge = formatRichCellContent('[SUCCESS] [FAIL] [WARN]');
  assert(withBadge.includes('ov-badge-success'));
  assert(withBadge.includes('ov-badge-danger'));
  assert(withBadge.includes('ov-badge-warning'));

  // 搜索关键词高亮
  const withHighlight = highlightMatches('<span>Hello World</span>', 'world');
  assert(withHighlight.includes('ov-table-search-mark'));
  assert(withHighlight.includes('World'));

  // 行内代码段包裹的公式源码不得被二次 KaTeX 渲染转义为 &lt;span class="ov-katex-inline"&gt;
  const codeWithMath = formatRichCellContent(
    '`$\\lVert \\mathbf{w} \\rVert_{1} = \\sum_{i} \\lvert w_{i} \\rvert$`'
  );
  assert.ok(codeWithMath.includes('<code>'), '应渲染为 <code> 标签');
  assert.ok(!codeWithMath.includes('&lt;span'), '严禁将 KaTeX HTML 标签转义进 <code> 内部');
  assert.ok(!codeWithMath.includes('ov-katex-inline'), '反引号内的公式源码不应被渲染为 KaTeX DOM');

  // 同一单元格同时包含行内代码公式与真实渲染公式
  const mixedCodeAndMath = formatRichCellContent(
    '写法 `$\\lVert \\mathbf{w} \\rVert_{1}$` 渲染为 $\\lVert \\mathbf{w} \\rVert_{1}$'
  );
  assert.ok(mixedCodeAndMath.includes('<code>$\\lVert \\mathbf{w} \\rVert_{1}$</code>'), '反引号部分应保持源码');
  assert.ok(mixedCodeAndMath.includes('ov-katex-inline'), '非反引号部分应正常渲染为 KaTeX 公式');
  assert.ok(!mixedCodeAndMath.includes('&lt;span'), '混合单元格不得产生转义的 HTML 标签');

  // 单元格存在搜索词（如数字 0 或 1）时，不得破坏 %%OV_MATH_INLINE_0%% 占位符
  const mathWithSearch = formatRichCellContent('稀疏范数 $L_1$ 耗时 10ms', '0');
  assert.ok(mathWithSearch.includes('ov-katex-inline'), '带搜索词时公式仍应正常还原');
  assert.ok(!mathWithSearch.includes('OV_MATH'), '不得残留未还原的数学占位符');
  assert.ok(mathWithSearch.includes('ov-table-search-mark'), '纯文本中的匹配项应正常高亮');

  console.log('  ✅ 4. 单元格富文本渲染、反引号公式保护与高亮测试通过');
}

// 5. CSV 与 Markdown 导出格式测试
{
  const headers = ['Name', 'Score', 'Status'];
  const rows = [
    ['Alice', '95', 'Passed'],
    ['Bob, Jr.', '88', 'Passed'],
  ];

  const csv = tableToCsv(headers, rows);
  assert(csv.includes('Name,Score,Status'));
  assert(csv.includes('"Bob, Jr."')); // 逗号正确转义

  const md = tableToMarkdown(headers, rows, ['left', 'right', 'center']);
  assert(md.includes('| Name'));
  assert(md.includes(':--'));
  assert(md.includes('--:'));
  assert(/:--+:/.test(md));
  console.log('  ✅ 5. CSV 与 Markdown 转换导出测试通过');
}

// 6. 图表潜力探测测试
{
  const headers = ['Module', 'Latency', 'QPS'];
  const rows = [
    ['Auth', '12ms', '1400'],
    ['Gateway', '8ms', '2500'],
    ['Database', '45ms', '800'],
  ];

  const chartable = detectChartableColumns(headers, rows);
  assert.notEqual(chartable, null);
  assert.equal(chartable?.labelColIndex, 0);
  assert.deepEqual(chartable?.valueColIndices, [1, 2]);

  // 全文本表格不能作为图表
  const textHeaders = ['Name', 'Title', 'City'];
  const textRows = [
    ['Alice', 'Engineer', 'Beijing'],
    ['Bob', 'Designer', 'Shanghai'],
  ];
  assert.equal(detectChartableColumns(textHeaders, textRows), null);
  console.log('  ✅ 6. 图表化潜能探测 (detectChartableColumns) 测试通过');
}

{
  const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  const toolbarBlock = css.match(/\.table-block-toolbar\s*\{[\s\S]*?\}/);
  assert.ok(toolbarBlock, '必须定义 .table-block-toolbar');
  assert.match(toolbarBlock[0], /position:\s*absolute/, '表格工具栏必须绝对定位悬浮');
  assert.match(toolbarBlock[0], /top:\s*0/, '表格工具栏须贴顶，与 diagram-header 一致');
  assert.match(toolbarBlock[0], /left:\s*0/, '表格工具栏须左右贴边，与 diagram-header 一致');
  assert.match(toolbarBlock[0], /opacity:\s*0/, '默认隐藏透明度');
  assert.doesNotMatch(toolbarBlock[0], /max-height:\s*0/, '禁止用 max-height 收起（会进文档流）');
  assert.doesNotMatch(toolbarBlock[0], /top:\s*8px/, '禁止内缩胶囊定位，须与图片/图表工具栏一致');
  const hoverBlock = css.match(/\.ov-table-block:hover \.table-block-toolbar[\s\S]*?\{[\s\S]*?\}/);
  assert.ok(hoverBlock, '必须定义悬停展开规则');
  assert.doesNotMatch(hoverBlock[0], /max-height:\s*72px/, '悬停时禁止用 max-height 撑开布局');
  console.log('  ✅ 7. 表格工具栏悬浮定位契约测试通过');
}

// 8. 富文本表格转换与 Office / Excel 互操作性测试
(async () => {
  const headers = ['品类', '销售额', '毛利率', '备注'];
  const rows = [
    ['电子产品', '¥128,000', '28.5%', '畅销品\t热卖'],
    ['日用百货', '¥64,500', '15.2%', '库存充足'],
  ];
  const aligns = ['left', 'right', 'right', 'center'];

  // TSV 转换测试 (Excel 原生网格粘附)
  const tsv = tableToTsv(headers, rows);
  assert(tsv.includes('品类\t销售额\t毛利率\t备注'));
  assert(tsv.includes('"畅销品\t热卖"') || tsv.includes('畅销品 热卖'));

  // HTML 转换测试 (Word / Docx 原生带边框表格)
  const html = tableToHtml(headers, rows, aligns);
  assert(html.includes('<table style='));
  assert(html.includes('<th style='));
  assert(html.includes('text-align: right;'));
  assert(html.includes('¥128,000'));
  assert(html.includes('border: 1px solid'));

  // 剪贴板复合复制调用测试
  const copyRes = await copyTableToRichClipboard(headers, rows, aligns);
  assert.ok(typeof copyRes.success === 'boolean');

  console.log('  ✅ 8. 富文本 (Word/Docx) 与 TSV (Excel) 互操作转换测试通过');

  // 9. 单列数据提取、Markdown 列、邮件富文本表格格式化与复制测试
  {
    // (1) 纯文本提取测试
    const colTextWithoutHeader = tableColumnToText(headers, rows, 1, { includeHeader: false });
    assert.equal(colTextWithoutHeader, '¥128,000\r\n¥64,500');

    const colTextWithHeader = tableColumnToText(headers, rows, 1, { includeHeader: true });
    assert.equal(colTextWithHeader, '销售额\r\n¥128,000\r\n¥64,500');

    // (2) Markdown 单列表格格式化测试
    const colMd = tableColumnToMarkdown(headers, rows, 1, 'right');
    assert(colMd.includes('| 销售额 |'));
    assert(colMd.includes('| ---: |'));
    assert(colMd.includes('| ¥128,000 |'));
    assert(colMd.includes('| ¥64,500 |'));

    // (3) 邮件富文本原生 HTML <table> 格式化测试
    const colEmailHtml = tableColumnToEmailHtml(headers, rows, 1, {
      includeHeader: true,
      align: 'right',
    });
    assert(colEmailHtml.includes('<table style='));
    assert(colEmailHtml.includes('<thead><tr><th style='));
    assert(colEmailHtml.includes('销售额'));
    assert(colEmailHtml.includes('¥128,000'));
    assert(colEmailHtml.includes('text-align: right;'));
    assert(colEmailHtml.includes('border: 1px solid #cbd5e1;'));
    assert(colEmailHtml.includes('font-family: -apple-system'));

    // (4) 单列剪贴板复制调用测试
    const copyColRes = await copyColumnToClipboard(headers, rows, 1, {
      includeHeader: true,
      align: 'right',
      format: 'email-html',
    });
    assert.ok(typeof copyColRes.success === 'boolean');

    const copyColPlainRes = await copyColumnToClipboard(headers, rows, 1, {
      includeHeader: false,
      format: 'plain-text',
    });
    assert.ok(typeof copyColPlainRes.success === 'boolean');

    const copyColMdRes = await copyColumnToClipboard(headers, rows, 1, {
      format: 'markdown',
      align: 'right',
    });
    assert.ok(typeof copyColMdRes.success === 'boolean');

    console.log('  ✅ 9. 单列数据提取、Markdown 列、邮件富文本 HTML 与剪贴板互操作测试通过');
  }

  // 10. 指定行列插入/删除/单元格与表头更新及 Markdown 解析往返测试
  {
    const baseHeaders = ['Name', 'Role', 'Score'];
    const baseRows = [
      ['Alice', 'Admin', '95'],
      ['Bob', 'User', '88'],
    ];
    const baseAligns = ['left', 'center', 'right'];

    // (1) 在指定行上方/下方插入行
    const insAbove = insertTableRow(baseHeaders, baseRows, 1, 'above', baseAligns);
    assert.equal(insAbove.rows.length, 3);
    assert.equal(insAbove.insertedIndex, 1);
    assert.deepEqual(insAbove.rows[1], ['', '', '']);
    assert.deepEqual(insAbove.rows[2], ['Bob', 'User', '88']);

    const insBelow = insertTableRow(baseHeaders, baseRows, 0, 'below', baseAligns, ['Carol', 'Mod', '91']);
    assert.equal(insBelow.rows.length, 3);
    assert.equal(insBelow.insertedIndex, 1);
    assert.deepEqual(insBelow.rows[1], ['Carol', 'Mod', '91']);

    // 空表插入首行
    const insEmpty = insertTableRow(baseHeaders, [], 0, 'above', baseAligns);
    assert.equal(insEmpty.rows.length, 1);
    assert.deepEqual(insEmpty.rows[0], ['', '', '']);

    // (2) 在指定列左侧/右侧插入列（同步扩展 aligns 与每行单元格）
    const insColLeft = insertTableColumn(baseHeaders, baseRows, baseAligns, 1, 'left', 'Dept');
    assert.deepEqual(insColLeft.headers, ['Name', 'Dept', 'Role', 'Score']);
    assert.deepEqual(insColLeft.aligns, ['left', null, 'center', 'right']);
    assert.equal(insColLeft.insertedIndex, 1);
    assert.deepEqual(insColLeft.rows, [
      ['Alice', '', 'Admin', '95'],
      ['Bob', '', 'User', '88'],
    ]);

    const insColRight = insertTableColumn(baseHeaders, baseRows, baseAligns, 2, 'right', 'Note');
    assert.deepEqual(insColRight.headers, ['Name', 'Role', 'Score', 'Note']);
    assert.deepEqual(insColRight.aligns, ['left', 'center', 'right', null]);
    assert.equal(insColRight.insertedIndex, 3);
    assert.deepEqual(insColRight.rows, [
      ['Alice', 'Admin', '95', ''],
      ['Bob', 'User', '88', ''],
    ]);

    // (3) 删除指定行与指定列（保留至少 1 列）
    const delRow = deleteTableRow(baseHeaders, baseRows, 0, baseAligns);
    assert.deepEqual(delRow.rows, [['Bob', 'User', '88']]);

    const delCol = deleteTableColumn(baseHeaders, baseRows, baseAligns, 1);
    assert.deepEqual(delCol.headers, ['Name', 'Score']);
    assert.deepEqual(delCol.aligns, ['left', 'right']);
    assert.deepEqual(delCol.rows, [
      ['Alice', '95'],
      ['Bob', '88'],
    ]);

    const singleColGuard = deleteTableColumn(['Only'], [['v1']], ['left'], 0);
    assert.deepEqual(singleColGuard.headers, ['Only'], '删除最后仅剩的一列时应保持不变');

    // (4) 表头、单元格更新与列宽映射偏移
    const updatedCell = updateTableCell(insColLeft.headers, insColLeft.rows, 0, 1, 'Platform | Core', insColLeft.aligns);
    const updatedHeader = updateTableHeaderCell(updatedCell.headers, updatedCell.rows, 1, 'Team', updatedCell.aligns);
    const roundtripMd = tableToMarkdown(updatedHeader.headers, updatedHeader.rows, updatedHeader.aligns);
    const parsedTokens = marked.lexer(roundtripMd);
    const tableToken = parsedTokens.find(tok => tok.type === 'table');
    assert.ok(tableToken, '生成的 Markdown 表格必须能被 marked 正常解析');
    assert.equal(tableToken.header.length, 4);
    assert.equal(tableToken.header[1].text, 'Team');
    assert.equal(tableToken.rows.length, 2);
    assert.equal(tableToken.rows[0][1].text, 'Platform | Core');

    // 列宽映射同步平移
    assert.deepEqual(shiftColWidthsAfterInsert({ 0: 100, 1: 140, 2: 180 }, 1), { 0: 100, 2: 140, 3: 180 });
    assert.deepEqual(shiftColWidthsAfterDelete({ 0: 100, 1: 140, 2: 180 }, 1), { 0: 100, 1: 180 });

    console.log('  ✅ 10. 指定行列插入/删除、单元格转义与 marked 往返解析测试通过');
  }

  console.log('🎉 所有 Markdown 表格单元测试全部通过！');
})();
