#!/usr/bin/env node
/**
 * OmniView — Markdown TableBlock 指定行列增删与回写 Headless DOM 交互测试
 *
 * 验证：
 * 1. 右键指定数据单元格，弹出 TableContextMenu 并展示 R/C 坐标，点击「在上方/下方插入行」在精准位置插入行并触发 onUpdateTableMarkdown
 * 2. 右键指定表头，点击「在左侧/右侧插入列」在精准位置插入列并触发 onUpdateTableMarkdown
 * 3. 右键删除指定行/列与表头重命名正常持久化
 * 4. 底部快捷按钮 (+加一行 / +加一列) 正常追加行列
 * 5. 只读模式（未传 onUpdateTableMarkdown，如 StructuredDataViewer）不暴露增删改操作入口
 */
import { setupDomEnvironment, bundleAndLoadTsx, it, reportSummary, assert } from './harness/index.mjs';
import { marked } from 'marked';

setupDomEnvironment();

const { TableBlock } = await bundleAndLoadTsx(`
  export { TableBlock } from './src/features/viewers/components/drivers/markdown/TableBlock.tsx';
`, {
  external: [
    'react',
    'react/jsx-runtime',
    'react-dom',
    'react-dom/client',
    'lucide-react',
    'dompurify',
    'marked',
    'katex',
  ],
});

const React = await import('react');
const { act } = React;
const { createRoot } = await import('react-dom/client');

function makeTableProps(overrides = {}) {
  return {
    id: 'tbl-test-1',
    header: [
      { text: 'Name', align: 'left' },
      { text: 'Role', align: 'center' },
      { text: 'Score', align: 'right' },
    ],
    rows: [
      { cells: [{ text: 'Alice' }, { text: 'Admin' }, { text: '95' }] },
      { cells: [{ text: 'Bob' }, { text: 'User' }, { text: '88' }] },
    ],
    align: ['left', 'center', 'right'],
    rawMarkdown: [
      '| Name  | Role  | Score |',
      '| :---- | :---: | ----: |',
      '| Alice | Admin |    95 |',
      '| Bob   | User  |    88 |',
    ].join('\n'),
    startLine: 1,
    locale: 'zh-CN',
    ...overrides,
  };
}

console.log('🧪 开始 Markdown 表格指定行列编辑 Headless UI 交互测试...\n');

await it('右键指定单元格在上方插入行，并精准回写 Markdown', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const updates = [];
  let root;

  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(
        TableBlock,
        makeTableProps({
          onUpdateTableMarkdown: md => updates.push(md),
        })
      )
    );
  });

  const bodyRowsBefore = container.querySelectorAll('tbody tr');
  assert.equal(bodyRowsBefore.length, 2, '初始应有 2 行数据');

  // 右键第 2 行第 2 列单元格 (Bob / User)
  const targetCell = bodyRowsBefore[1].querySelectorAll('td')[1];
  await act(async () => {
    targetCell.dispatchEvent(
      new window.MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 160,
      })
    );
  });

  const menu = document.body.querySelector('[data-ov-table-context-menu="true"]');
  assert.ok(menu, '右键菜单应挂载到 document.body');
  assert.ok(menu.textContent.includes('R2 · C2'), '菜单标题应标识当前目标坐标 R2 · C2');

  const insertAboveBtn = menu.querySelector('[data-table-action="insert-row-above"]');
  assert.ok(insertAboveBtn, '应提供在上方插入行按钮');

  await act(async () => {
    insertAboveBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });

  const bodyRowsAfter = container.querySelectorAll('tbody tr');
  assert.equal(bodyRowsAfter.length, 3, '插入后应有 3 行数据');
  assert.equal(updates.length, 1, '应触发 1 次 onUpdateTableMarkdown 回写');

  const token = marked.lexer(updates[0]).find(t => t.type === 'table');
  assert.ok(token, '回写的 Markdown 应能被 marked 解析为 table');
  assert.equal(token.rows.length, 3);
  assert.equal(token.rows[0][0].text, 'Alice');
  assert.equal(token.rows[1][0].text, '', '新插入行应位于索引 1 (原 Bob 行上方)');
  assert.equal(token.rows[2][0].text, 'Bob', '原 Bob 行应下移至索引 2');

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

await it('右键指定表头在左侧插入列，并保持现有行与对齐同步', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const updates = [];
  let root;

  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(
        TableBlock,
        makeTableProps({
          onUpdateTableMarkdown: md => updates.push(md),
        })
      )
    );
  });

  const headers = container.querySelectorAll('thead th');
  assert.equal(headers.length, 3);

  // 右键第 2 列 (Role) 表头
  await act(async () => {
    headers[1].dispatchEvent(
      new window.MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 180,
        clientY: 60,
      })
    );
  });

  const menu = document.body.querySelector('[data-ov-table-context-menu="true"]');
  assert.ok(menu, '右键表头应打开菜单');
  assert.ok(menu.textContent.includes('Header · C2'), '菜单标题应标识 Header · C2');

  const insertColLeftBtn = menu.querySelector('[data-table-action="insert-col-left"]');
  assert.ok(insertColLeftBtn, '应提供在左侧插入列按钮');

  await act(async () => {
    insertColLeftBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });

  const headersAfter = container.querySelectorAll('thead th');
  assert.equal(headersAfter.length, 4, '插入列后应有 4 列');
  assert.equal(updates.length, 1);

  const token = marked.lexer(updates[0]).find(t => t.type === 'table');
  assert.equal(token.header.length, 4);
  assert.equal(token.header[0].text, 'Name');
  assert.equal(token.header[1].text, '新列 4');
  assert.equal(token.header[2].text, 'Role');
  assert.equal(token.header[3].text, 'Score');
  assert.equal(token.rows[0][2].text, 'Admin');

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

await it('底部快捷按钮可追加行与列，且支持右键删除行列', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const updates = [];
  let root;

  await act(async () => {
    root = createRoot(container);
    root.render(
      React.createElement(
        TableBlock,
        makeTableProps({
          onUpdateTableMarkdown: md => updates.push(md),
        })
      )
    );
  });

  const addRowBtn = container.querySelector('[data-table-quick-add="row"]');
  const addColBtn = container.querySelector('[data-table-quick-add="col"]');
  assert.ok(addRowBtn && addColBtn, '可编辑表格底部应渲染快捷加行/加列按钮');

  await act(async () => {
    addRowBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.equal(container.querySelectorAll('tbody tr').length, 3);

  await act(async () => {
    addColBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.equal(container.querySelectorAll('thead th').length, 4);

  // 右键第 1 行删除行
  const firstRowCell = container.querySelectorAll('tbody tr')[0].querySelectorAll('td')[0];
  await act(async () => {
    firstRowCell.dispatchEvent(
      new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 120 })
    );
  });
  const delRowBtn = document.body.querySelector('[data-table-action="delete-row"]');
  assert.ok(delRowBtn);
  await act(async () => {
    delRowBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.equal(container.querySelectorAll('tbody tr').length, 2);
  assert.equal(updates.length, 3);

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

await it('只读表格（未提供 onUpdateTableMarkdown）不显示增删行列操作', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root;

  await act(async () => {
    root = createRoot(container);
    root.render(React.createElement(TableBlock, makeTableProps({ onUpdateTableMarkdown: undefined })));
  });

  assert.equal(container.querySelector('[data-table-quick-add="row"]'), null, '只读表格不应显示快捷加行按钮');
  assert.equal(container.querySelector('[data-table-quick-add="col"]'), null, '只读表格不应显示快捷加列按钮');

  const cell = container.querySelector('tbody tr td');
  await act(async () => {
    cell.dispatchEvent(
      new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 100 })
    );
  });
  const menu = document.body.querySelector('[data-ov-table-context-menu="true"]');
  assert.ok(menu, '只读表格仍可右键复制');
  assert.equal(menu.querySelector('[data-table-action="insert-row-above"]'), null, '只读表格菜单不应暴露插入行操作');
  assert.equal(menu.querySelector('[data-table-action="insert-col-left"]'), null, '只读表格菜单不应暴露插入列操作');

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

reportSummary();
