/**
 * Markdown 核心 AST 与文本处理工具库
 */

export interface MarkdownHeading {
  level: number;
  text: string;
  index: number;
}

/** 大纲树节点：由扁平标题按 heading level 嵌套而成 */
export interface OutlineTreeNode {
  heading: MarkdownHeading;
  children: OutlineTreeNode[];
}

/**
 * 迭代 Markdown 非代码块源码行（跳过 YAML/TOML Frontmatter、围栏代码块 ``` / ~~~、
 * 多行 HTML 注释 <!-- ... -->、<pre>...</pre> 与 $$ ... $$ 块级公式），
 * 为回调提供原始行文本及 0-based 源码行号。
 */
export function iterateMarkdownProseLines(
  content: string,
  visitor: (line: string, lineIndex: number) => void
): void {
  if (!content) return;
  const lines = content.split(/\r?\n/);
  const total = lines.length;
  let startIdx = 0;

  // 1. 跳过文档开头的 YAML (---) / TOML (+++) Frontmatter（仅当存在配对闭合行时）
  let firstNonEmpty = 0;
  while (firstNonEmpty < total && lines[firstNonEmpty].replace(/^\uFEFF/, '').trim() === '') {
    firstNonEmpty++;
  }
  if (firstNonEmpty < total) {
    const opener = lines[firstNonEmpty].replace(/^\uFEFF/, '');
    if (/^---[ \t]*$/.test(opener) || /^\+\+\+[ \t]*$/.test(opener)) {
      const isToml = opener.startsWith('+++');
      const closeRe = isToml ? /^\+\+\+[ \t]*$/ : /^(?:---|\.\.\.)[ \t]*$/;
      for (let j = firstNonEmpty + 1; j < total; j++) {
        if (closeRe.test(lines[j])) {
          startIdx = j + 1;
          break;
        }
      }
    }
  }

  let fenceChar: '`' | '~' | null = null;
  let fenceLen = 0;
  let inMathBlock = false;
  let inHtmlComment = false;
  let inPreBlock = false;

  for (let i = startIdx; i < total; i++) {
    const rawLine = i === 0 ? lines[i].replace(/^\uFEFF/, '') : lines[i];

    // 2. 围栏代码块内部跳过，直至遇到同类型且长度 >= 起始围栏的闭合行
    if (fenceChar !== null) {
      const closeMatch = /^[ ]{0,3}(`{3,}|~{3,})[ \t]*$/.exec(rawLine);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      continue;
    }

    // 3. 多行 HTML 注释内部跳过
    if (inHtmlComment) {
      if (rawLine.includes('-->')) {
        inHtmlComment = false;
      }
      continue;
    }

    // 4. 多行 HTML <pre> 块内部跳过
    if (inPreBlock) {
      if (/<\/pre\s*>/i.test(rawLine)) {
        inPreBlock = false;
      }
      continue;
    }

    // 5. 多行块级公式 $$ ... $$ 内部跳过
    if (inMathBlock) {
      if (/^[ ]{0,3}\$\$[ \t]*$/.test(rawLine)) {
        inMathBlock = false;
      }
      continue;
    }

    // 检测围栏代码块起始 (CommonMark §4.5: 反引号围栏的 info string 不能包含反引号)
    const backtickOpen = /^[ ]{0,3}(`{3,})([^`]*)$/.exec(rawLine);
    if (backtickOpen) {
      fenceChar = '`';
      fenceLen = backtickOpen[1].length;
      continue;
    }
    const tildeOpen = /^[ ]{0,3}(~{3,})(.*)$/.exec(rawLine);
    if (tildeOpen) {
      fenceChar = '~';
      fenceLen = tildeOpen[1].length;
      continue;
    }

    // 检测多行块级公式 $$ ... $$（仅当后文存在闭合 $$ 时进入跳过状态）
    if (/^[ ]{0,3}\$\$[ \t]*$/.test(rawLine)) {
      for (let j = i + 1; j < total; j++) {
        if (/^[ ]{0,3}\$\$[ \t]*$/.test(lines[j])) {
          inMathBlock = true;
          break;
        }
      }
      if (inMathBlock) continue;
    }

    // 检测多行 HTML 注释 <!-- ... -->（仅当后文存在闭合 --> 时进入跳过状态）
    if (/^[ ]{0,3}<!--/.test(rawLine) && !rawLine.includes('-->')) {
      for (let j = i + 1; j < total; j++) {
        if (lines[j].includes('-->')) {
          inHtmlComment = true;
          break;
        }
      }
      if (inHtmlComment) continue;
    }

    // 检测多行 HTML <pre>...</pre>（仅当后文存在闭合 </pre> 时进入跳过状态）
    if (/^[ ]{0,3}<pre\b[^>]*>/i.test(rawLine) && !/<\/pre\s*>/i.test(rawLine)) {
      for (let j = i + 1; j < total; j++) {
        if (/<\/pre\s*>/i.test(lines[j])) {
          inPreBlock = true;
          break;
        }
      }
      if (inPreBlock) continue;
    }

    visitor(rawLine, i);
  }
}

/**
 * 提取 Markdown 文本中的标题层级信息（自动忽略代码块、Frontmatter、注释与数学块中的 # 文本）
 */
export function parseMarkdownHeadings(content: string): MarkdownHeading[] {
  if (!content) return [];
  const headings: MarkdownHeading[] = [];
  iterateMarkdownProseLines(content, (line, index) => {
    const match = /^[ ]{0,3}(#{1,6})[ \t]+(.+?)$/.exec(line);
    if (!match) return;
    const rawTitle = match[2].replace(/(?:^|[ \t]+)#+[ \t]*$/, '').trim();
    const text = rawTitle.replace(/[`*_]/g, '').trim();
    if (!text) return;
    headings.push({
      level: match[1].length,
      text,
      index,
    });
  });
  return headings;
}


/**
 * 将扁平标题列表构建为树（同级/降级挂到最近的更浅层父节点下）
 */
export function buildOutlineTree(headings: MarkdownHeading[]): OutlineTreeNode[] {
  const roots: OutlineTreeNode[] = [];
  const stack: OutlineTreeNode[] = [];

  for (const heading of headings) {
    const node: OutlineTreeNode = { heading, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].heading.level >= heading.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }

  return roots;
}

export interface VisibleOutlineRow {
  node: OutlineTreeNode;
  depth: number;
  hasChildren: boolean;
}

/**
 * 按折叠集合展开可见树行（collapsed 存放标题源码行 index）
 */
export function flattenVisibleOutlineTree(
  nodes: OutlineTreeNode[],
  collapsed: ReadonlySet<number>,
  depth = 0,
): VisibleOutlineRow[] {
  const rows: VisibleOutlineRow[] = [];
  for (const node of nodes) {
    const hasChildren = node.children.length > 0;
    rows.push({ node, depth, hasChildren });
    if (hasChildren && !collapsed.has(node.heading.index)) {
      rows.push(...flattenVisibleOutlineTree(node.children, collapsed, depth + 1));
    }
  }
  return rows;
}

/**
 * 收集从根到目标标题的祖先标题 index（不含自身），用于自动展开当前章节路径
 */
export function collectOutlineAncestorIndexes(
  nodes: OutlineTreeNode[],
  targetIndex: number,
  trail: number[] = [],
): number[] | null {
  for (const node of nodes) {
    if (node.heading.index === targetIndex) {
      return trail;
    }
    const found = collectOutlineAncestorIndexes(node.children, targetIndex, [
      ...trail,
      node.heading.index,
    ]);
    if (found) return found;
  }
  return null;
}

/**
 * 根据当前活跃标题提取该章节完整的 Markdown 内容
 */
export function extractSectionContent(
  content: string,
  headings: MarkdownHeading[],
  activeHeadingIndex: number
): string {
  if (!content || headings.length === 0) return content;
  const currentHeading = headings[activeHeadingIndex] || headings[0];
  const lines = content.split(/\r?\n/);
  const startLine = currentHeading.index;
  let endLine = lines.length;

  for (let i = activeHeadingIndex + 1; i < headings.length; i++) {
    if (headings[i].level <= currentHeading.level) {
      endLine = headings[i].index;
      break;
    }
  }

  return lines.slice(startLine, endLine).join('\n');
}

/**
 * 构建自包含样式的单文件 HTML 导出模板
 */
export function buildExportHtml(documentTitle: string, renderedHtml: string): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>${documentTitle}</title>
  <style>
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.7; max-width: 960px; margin: 40px auto; padding: 0 20px; color: #1e293b; background: #ffffff; }
    pre { background: #0f172a; color: #f8fafc; padding: 16px; border-radius: 8px; overflow-x: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 0.9em; }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; }
    blockquote { border-left: 4px solid #3b82f6; margin: 16px 0; padding: 8px 16px; background: #eff6ff; color: #1e40af; }
    img, svg { max-width: 100%; height: auto; }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 24px 0; }
  </style>
</head>
<body>
  ${renderedHtml}
</body>
</html>`;
}
