/**
 * Markdown 块级原地专注编辑与块级 CRUD 引擎单元测试套件
 * 覆盖：提取切片、无损替换、智能空行归一化删除、下方克隆、上下插入、上下块交换移动与行号反查
 */
import fs from 'node:fs';
import path from 'node:path';
import { setupDomEnvironment, bundleAndLoadTsx, it, reportSummary, assert } from './harness/index.mjs';

setupDomEnvironment();

const {
  extractBlockRawMarkdown,
  replaceBlockRawMarkdown,
  deleteBlockRawMarkdown,
  duplicateBlockRawMarkdown,
  insertAdjacentBlockRawMarkdown,
  moveBlockRawMarkdown,
  findBlockBySourceLine,
  MarkdownBlockActionBar,
} = await bundleAndLoadTsx(`
  export {
    extractBlockRawMarkdown,
    replaceBlockRawMarkdown,
    deleteBlockRawMarkdown,
    duplicateBlockRawMarkdown,
    insertAdjacentBlockRawMarkdown,
    moveBlockRawMarkdown,
    findBlockBySourceLine,
  } from './src/features/viewers/lib/markdownBlockEditor.ts';
  export { MarkdownBlockActionBar } from './src/features/viewers/components/drivers/markdown/MarkdownBlockActionBar.tsx';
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

console.log('🧪 开始 Markdown 块级原地编辑与块级 CRUD (Delete/Insert/Duplicate/Move) 单元测试...');

const sampleDoc = [
  '# 第一章 标题',
  '',
  '这是第一段正文内容，包含第二行：',
  '第一段第二行。',
  '',
  '> [!NOTE]',
  '> 这是一个警告提示块。',
  '',
  '```ts',
  'const x = 42;',
  '```',
].join('\n');

// 1. 测试 extractBlockRawMarkdown 自动剥离末尾吞入空行
{
  const slice = extractBlockRawMarkdown(sampleDoc, 3, 5);
  assert.equal(slice.rawSlice, '这是第一段正文内容，包含第二行：\n第一段第二行。');
  assert.equal(slice.actualStartLine, 3);
  assert.equal(slice.actualEndLine, 4);
  assert.equal(slice.lineCount, 2);
  console.log('  ✅ 1. extractBlockRawMarkdown 块尾空行剥离与精准切片测试通过');
}

// 2. 测试 deleteBlockRawMarkdown 删除中间块（智能消除连续双空行）
{
  const res = deleteBlockRawMarkdown(sampleDoc, 3, 5);
  assert.equal(res.deletedSlice, '这是第一段正文内容，包含第二行：\n第一段第二行。');
  assert.equal(res.deletedStartLine, 3);
  assert.equal(res.deletedEndLine, 4);

  const expected = [
    '# 第一章 标题',
    '',
    '> [!NOTE]',
    '> 这是一个警告提示块。',
    '',
    '```ts',
    'const x = 42;',
    '```',
  ].join('\n');
  assert.equal(res.newFullContent, expected);
  console.log('  ✅ 2. deleteBlockRawMarkdown 删除中间块并自动消除双空行测试通过');
}

// 3. 测试 deleteBlockRawMarkdown 删除首块与末块（不留首尾孤立空行）
{
  const delFirst = deleteBlockRawMarkdown(sampleDoc, 1, 2);
  assert.ok(
    delFirst.newFullContent.startsWith('这是第一段正文内容，包含第二行：'),
    '删除首块后不应残留顶部空行'
  );

  const delLast = deleteBlockRawMarkdown(sampleDoc, 9, 11);
  assert.ok(
    delLast.newFullContent.endsWith('> 这是一个警告提示块。'),
    '删除末块后不应残留尾部空行'
  );
  console.log('  ✅ 3. deleteBlockRawMarkdown 删除首块与末块边界空行清理测试通过');
}

// 4. 测试 duplicateBlockRawMarkdown 原地向下方克隆块
{
  const dup = duplicateBlockRawMarkdown(sampleDoc, 6, 7);
  assert.equal(dup.clonedSlice, '> [!NOTE]\n> 这是一个警告提示块。');
  assert.equal(dup.insertedStartLine, 9);
  assert.equal(dup.insertedEndLine, 10);

  const expected = [
    '# 第一章 标题',
    '',
    '这是第一段正文内容，包含第二行：',
    '第一段第二行。',
    '',
    '> [!NOTE]',
    '> 这是一个警告提示块。',
    '',
    '> [!NOTE]',
    '> 这是一个警告提示块。',
    '',
    '```ts',
    'const x = 42;',
    '```',
  ].join('\n');
  assert.equal(dup.newFullContent, expected);
  console.log('  ✅ 4. duplicateBlockRawMarkdown 原地克隆副本与新行号计算测试通过');
}

// 5. 测试 insertAdjacentBlockRawMarkdown 上方与下方插入新块
{
  const insBelow = insertAdjacentBlockRawMarkdown(
    sampleDoc,
    3,
    4,
    'below',
    '新插入的段落'
  );
  assert.equal(insBelow.insertedStartLine, 6);
  assert.equal(insBelow.insertedEndLine, 6);
  const linesBelow = insBelow.newFullContent.split('\n');
  assert.equal(linesBelow[5], '新插入的段落');

  const insAboveFirst = insertAdjacentBlockRawMarkdown(
    sampleDoc,
    1,
    1,
    'above',
    '顶部导言块'
  );
  assert.equal(insAboveFirst.insertedStartLine, 1);
  assert.equal(insAboveFirst.insertedEndLine, 1);
  assert.ok(insAboveFirst.newFullContent.startsWith('顶部导言块\n\n# 第一章 标题'));
  console.log('  ✅ 5. insertAdjacentBlockRawMarkdown 上方/下方插入新块与定位行号测试通过');
}

// 6. 测试 moveBlockRawMarkdown 上移与下移块
{
  // 将 Callout 块 (L6-L7) 上移，与第一段正文 (L3-L4) 交换
  const moveUp = moveBlockRawMarkdown(
    sampleDoc,
    { startLine: 6, endLine: 7 },
    { startLine: 3, endLine: 4 }
  );
  assert.equal(moveUp.newStartLine, 3);
  assert.equal(moveUp.newEndLine, 4);

  const expectedAfterMoveUp = [
    '# 第一章 标题',
    '',
    '> [!NOTE]',
    '> 这是一个警告提示块。',
    '',
    '这是第一段正文内容，包含第二行：',
    '第一段第二行。',
    '',
    '```ts',
    'const x = 42;',
    '```',
  ].join('\n');
  assert.equal(moveUp.newFullContent, expectedAfterMoveUp);

  // 再将该块下移回原位
  const moveDown = moveBlockRawMarkdown(
    moveUp.newFullContent,
    { startLine: 3, endLine: 4 },
    { startLine: 6, endLine: 7 }
  );
  assert.equal(moveDown.newFullContent, sampleDoc);
  assert.equal(moveDown.newStartLine, 6);
  assert.equal(moveDown.newEndLine, 7);
  console.log('  ✅ 6. moveBlockRawMarkdown 上移/下移块交换与无损还原测试通过');
}

// 7. 测试 replaceBlockRawMarkdown 与 findBlockBySourceLine 联动
{
  const rep = replaceBlockRawMarkdown(sampleDoc, 3, 4, '单行精简段落');
  assert.equal(rep.newLineCount, 1);
  assert.equal(rep.lineDelta, -1);

  const mockBlocks = [
    { id: 'b1', type: 'html', startLine: 1, endLine: 1 },
    { id: 'b2', type: 'html', startLine: 3, endLine: 3 },
    { id: 'b3', type: 'html', startLine: 5, endLine: 6 },
  ];
  const found = findBlockBySourceLine(mockBlocks, 5);
  assert.equal(found?.id, 'b3');
  console.log('  ✅ 7. replaceBlockRawMarkdown 与 findBlockBySourceLine 联动测试通过');
}

// 8. 测试首块下移 (Move Down) 与中间块连续下移（验证排除 space 空块后下移 100% 生效）
{
  // 首块 (# 第一章 标题, L1-L1) 与第二块 (正文段落, L3-L4) 交换下移
  const moveFirstDown = moveBlockRawMarkdown(
    sampleDoc,
    { startLine: 1, endLine: 1 },
    { startLine: 3, endLine: 4 }
  );
  assert.ok(
    moveFirstDown.newFullContent.startsWith('这是第一段正文内容，包含第二行：\n第一段第二行。\n\n# 第一章 标题'),
    '首块点击向下移动后应与下一可见块成功互换位置'
  );
  assert.equal(moveFirstDown.newStartLine, 4);
  assert.equal(moveFirstDown.newEndLine, 4);
  console.log('  ✅ 8. 首块与中间块向下移动 (Move Down) 互换位置测试通过');
}

// 9. 测试 MarkdownBlockActionBar 二段式极简渐进披露契约（默认仅展示「编辑」与「更多」两个小按钮，点击「更多」后展开进阶操作）
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const actionBarSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/viewers/components/drivers/markdown/MarkdownBlockActionBar.tsx'),
    'utf8'
  );
  assert.match(
    actionBarSource,
    /const\s+\[isMoreOpen,\s*setIsMoreOpen\]\s*=\s*useState\(false\)/,
    'MarkdownBlockActionBar 应包含 isMoreOpen 折叠状态且默认为 false'
  );
  assert.match(
    actionBarSource,
    /aria-label="Focused Block Edit"/,
    '应包含主操作「编辑」小按钮'
  );
  assert.match(
    actionBarSource,
    /aria-label="More Block Actions"/,
    '应包含「更多」小按钮用于按需展开更多操作'
  );
  assert.match(
    actionBarSource,
    /\{!isMoreOpen\s*\?\s*\(/,
    '默认未展开状态下应仅渲染「更多」触发按钮，隐藏插入/克隆/上下移动/删除按钮'
  );
  console.log('  ✅ 9. MarkdownBlockActionBar 默认二按钮（编辑 + 更多）渐进披露契约测试通过');
}

// 10. 测试 Markdown 悬浮操作最左侧留白槽垂直展示定位契约（绝不覆盖正文内容 + 留足左侧 gutter 空间）
{
  const actionBarSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/viewers/components/drivers/markdown/MarkdownBlockActionBar.tsx'),
    'utf8'
  );
  assert.match(
    actionBarSource,
    /position\s*=\s*'left-gutter'/,
    'MarkdownBlockActionBar 默认对齐位置应为 left-gutter（正文左侧留白槽外侧）'
  );
  assert.match(
    actionBarSource,
    /layout\s*=\s*'vertical'/,
    'MarkdownBlockActionBar 默认布局应为 vertical 垂直排列'
  );
  assert.match(
    actionBarSource,
    /right:\s*'100%'/,
    'MarkdownBlockActionBar 应依托 right: 100% 锚定于块级正文外侧左缘，避免遮挡内容'
  );
  assert.match(
    actionBarSource,
    /paddingRight:\s*`\$\{gutterGapPx\}px`/,
    'MarkdownBlockActionBar 应通过 paddingRight 搭建隐形悬浮桥，确保鼠标移入左侧操作栏时不丢失 hover'
  );

  const viewerSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/viewers/components/drivers/MarkdownViewer.tsx'),
    'utf8'
  );
  assert.match(
    viewerSource,
    /<MarkdownBlockActionBar[\s\S]*?position="left-gutter"[\s\S]*?layout="vertical"/,
    'MarkdownViewer 中渲染的块级悬浮操作栏应明确指定 position="left-gutter" 与 layout="vertical"'
  );
  assert.doesNotMatch(
    viewerSource,
    /computeBlockContentRightOffset\(e\.currentTarget\)/,
    'MarkdownViewer 不应在 onMouseEnter 中计算动态右偏移，彻底杜绝到处跳变'
  );

  const cssSource = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.match(
    cssSource,
    /padding:\s*16px 24px 48px 38px;/,
    '紧凑模式下 .markdown-document 必须保留至少 38px 左侧留白槽，确保垂直操作栏不裁剪不覆盖正文'
  );
  assert.match(
    cssSource,
    /padding-left:\s*clamp\(38px,\s*4vw,\s*56px\)/,
    'full 宽度模式下 .markdown-document 必须保证至少 38px 左侧留白槽'
  );
  console.log('  ✅ 10. Markdown 悬浮操作最左侧留白槽垂直定位契约测试通过');
}

// 11. Headless DOM 交互测试：垂直左槽悬浮栏折叠态、向下展开进阶操作与删除确认流
await it('Headless DOM：MarkdownBlockActionBar 默认渲染垂直左槽二按钮，展开后垂直排列且删除确认流不断裂', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root;
  let editCount = 0;
  let deleteCount = 0;

  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(MarkdownBlockActionBar, {
        blockId: 'b-test-1',
        startLine: 12,
        endLine: 14,
        canMoveUp: true,
        canMoveDown: true,
        locale: 'zh-CN',
        onEdit: () => {
          editCount++;
        },
        onInsertBelow: () => {},
        onDuplicate: () => {},
        onMoveUp: () => {},
        onMoveDown: () => {},
        onDelete: () => {
          deleteCount++;
        },
      })
    );
  });

  const trigger = container.querySelector('.ov-block-edit-trigger');
  assert.ok(trigger, '应渲染 .ov-block-edit-trigger 根节点');
  assert.strictEqual(trigger.getAttribute('data-layout'), 'vertical', '默认 data-layout 应为 vertical');
  assert.strictEqual(trigger.getAttribute('data-position'), 'left-gutter', '默认 data-position 应为 left-gutter');
  assert.strictEqual(trigger.style.right, '100%', '应定位在块级左边缘之外 (right: 100%)');
  assert.strictEqual(trigger.style.paddingRight, '6px', '应包含 6px 隐形悬浮桥 paddingRight');

  const innerRail = trigger.firstElementChild;
  assert.ok(innerRail?.className.includes('flex-col'), '内层操作条必须采用 flex-col 垂直布局');

  const editBtn = container.querySelector('button[aria-label="Focused Block Edit"]');
  const moreBtn = container.querySelector('button[aria-label="More Block Actions"]');
  assert.ok(editBtn && moreBtn, '默认折叠态应渲染编辑与更多两个垂直按钮');
  assert.strictEqual(
    container.querySelector('button[aria-label="Delete Block"]'),
    null,
    '默认折叠态不应渲染删除按钮'
  );

  // 点击编辑按钮
  await act(async () => {
    editBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.strictEqual(editCount, 1, '点击编辑应触发 onEdit');

  // 点击「更多」展开垂直操作项
  await act(async () => {
    moreBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });

  const insertBtn = container.querySelector('button[aria-label="Insert Block Below"]');
  const dupBtn = container.querySelector('button[aria-label="Duplicate Block"]');
  const upBtn = container.querySelector('button[aria-label="Move Block Up"]');
  const downBtn = container.querySelector('button[aria-label="Move Block Down"]');
  const delBtn = container.querySelector('button[aria-label="Delete Block"]');
  const collapseBtn = container.querySelector('button[aria-label="Collapse More Actions"]');
  assert.ok(
    insertBtn && dupBtn && upBtn && downBtn && delBtn && collapseBtn,
    '展开后应在同一垂直栏中显示插入/克隆/上移/下移/删除/收起按钮'
  );
  assert.ok(innerRail?.className.includes('flex-col'), '展开后仍保持 flex-col 垂直布局，绝不横向覆盖正文');

  // 点击删除按钮打开锚定确认浮窗（垂直栏保持挂载不断裂）
  await act(async () => {
    delBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.ok(
    container.querySelector('button[aria-label="Delete Block"]'),
    '进入删除确认态时垂直操作栏应保持挂载，避免鼠标骤然失焦'
  );
  const confirmDelBtn = container.querySelector('button[aria-label="Confirm Delete Block"]');
  assert.ok(confirmDelBtn, '应渲染确认删除浮窗按钮');

  await act(async () => {
    confirmDelBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.strictEqual(deleteCount, 1, '确认删除后应触发 onDelete');

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

reportSummary();
console.log('🎉 Markdown 块级原地专注编辑、垂直左槽悬浮栏与块级 CRUD 引擎全部测试 100% 通过！');
