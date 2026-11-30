/**
 * Word / WPS 原生双列高保真代码表格转换引擎 (零重依赖纯 DOM/字符串模块)
 *
 * 供 Word 剪贴板复制 (wordClipboardHelper) 与 Word (.doc) 文档导出 (exportEngine) 共享复用：
 * - 将基于 CSS flex 的 .markdown-code-block / .code-block-body 转换为原生双列 <table>，
 *   每一行代码与左侧行号严格绑定在同一 <tr> 中，彻底消除 Word / WPS 中行号与代码上下分离问题
 * - 内联 Prism 语法高亮颜色与前导缩进空格 (&nbsp;)，确保 Word 打开后缩进与着色完整保留
 */

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * 为 Prism Token 标签注入行内样式，确保在 Word / WPS / 邮件等外部富文本软件中完整保留语法着色
 */
export function inlinePrismStyles(html: string): string {
  const tokenStyles: Record<string, string> = {
    'comment': 'color: #6a737d; font-style: italic;',
    'prolog': 'color: #6a737d; font-style: italic;',
    'doctype': 'color: #6a737d; font-style: italic;',
    'cdata': 'color: #6a737d; font-style: italic;',
    'punctuation': 'color: #24292e;',
    'namespace': 'color: #6f42c1;',
    'property': 'color: #005cc5;',
    'tag': 'color: #22863a;',
    'boolean': 'color: #005cc5; font-weight: 600;',
    'number': 'color: #005cc5;',
    'constant': 'color: #005cc5;',
    'symbol': 'color: #005cc5;',
    'deleted': 'color: #b31d28; background-color: #ffeef0;',
    'selector': 'color: #22863a;',
    'attr-name': 'color: #6f42c1;',
    'string': 'color: #032f62;',
    'char': 'color: #032f62;',
    'builtin': 'color: #005cc5;',
    'inserted': 'color: #22863a; background-color: #f0fff4;',
    'operator': 'color: #d73a49;',
    'entity': 'color: #6f42c1;',
    'url': 'color: #032f62;',
    'variable': 'color: #e36209;',
    'atrule': 'color: #d73a49;',
    'attr-value': 'color: #032f62;',
    'function': 'color: #6f42c1;',
    'class-name': 'color: #6f42c1; font-weight: 600;',
    'keyword': 'color: #d73a49; font-weight: 600;',
    'regex': 'color: #032f62;',
    'important': 'color: #d73a49; font-weight: bold;',
  };

  return html.replace(/<span\s+class="token\s+([^"]+)"([^>]*)>/g, (match, classes, rest) => {
    if (rest.includes('style=')) return match;
    const classList = classes.split(/\s+/);
    let matchedStyle = '';
    for (const cls of classList) {
      if (tokenStyles[cls]) {
        matchedStyle += tokenStyles[cls] + ' ';
      }
    }
    if (matchedStyle) {
      return `<span class="token ${classes}" style="${matchedStyle.trim()}"${rest}>`;
    }
    return match;
  });
}

/**
 * 平衡分行后的 HTML 标签，保证多行注释或字符串在跨行拆分后每行都是合法的 HTML 结构
 */
export function balanceMultilineSpans(rawLines: string[]): string[] {
  const result: string[] = [];
  const openSpanStack: string[] = [];

  for (const line of rawLines) {
    let currentLine = '';
    for (const openTag of openSpanStack) {
      currentLine += openTag;
    }

    const tagRegex = /<span\b[^>]*>|<\/span>/gi;
    let match: RegExpExecArray | null;

    while ((match = tagRegex.exec(line)) !== null) {
      const tag = match[0];
      if (tag.toLowerCase() === '</span>') {
        if (openSpanStack.length > 0) {
          openSpanStack.pop();
        }
      } else {
        openSpanStack.push(tag);
      }
    }

    currentLine += line;

    for (let i = openSpanStack.length - 1; i >= 0; i--) {
      currentLine += '</span>';
    }

    result.push(currentLine);
  }

  return result;
}

/**
 * 保留代码行内的前导缩进、制表符与连续空格，防止 Word / WPS 解析 HTML 表格单元格时折叠缩进空白
 * 仅处理 HTML 标签外的文本段，绝不改动 <span ...> 属性中的空格
 */
export function preserveWordCodeSpaces(lineHtml: string): string {
  if (!lineHtml) return '&nbsp;';
  const parts = lineHtml.split(/(<[^>]+>)/g);
  let seenVisibleChar = false;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part || (part.startsWith('<') && part.endsWith('>'))) continue;

    let text = part.replace(/\t/g, '&nbsp;&nbsp;&nbsp;&nbsp;');
    if (!seenVisibleChar) {
      const leadingMatch = text.match(/^( +)(.*)$/s);
      if (leadingMatch) {
        const leadingNbsp = '&nbsp;'.repeat(leadingMatch[1].length);
        const rest = leadingMatch[2];
        if (rest.length > 0) {
          seenVisibleChar = true;
          text = leadingNbsp + rest.replace(/ {2,}/g, (spaces) => '&nbsp;'.repeat(spaces.length - 1) + ' ');
        } else {
          text = leadingNbsp;
        }
      } else if (text.length > 0) {
        seenVisibleChar = true;
        text = text.replace(/ {2,}/g, (spaces) => '&nbsp;'.repeat(spaces.length - 1) + ' ');
      }
    } else {
      text = text.replace(/ {2,}/g, (spaces) => '&nbsp;'.repeat(spaces.length - 1) + ' ');
    }
    parts[i] = text;
  }

  return parts.join('');
}

/**
 * 将代码和高亮 HTML 转换为 Word / WPS 原生支持的高保真 2 列排版表格 (左列行号，右列语法高亮代码)
 */
export function generateWordCodeTableHtml(code: string, highlightedHtml: string, lang = ''): string {
  const normalizedCode = code.replace(/\r\n?/g, '\n');
  const inlinedHtml = inlinePrismStyles(highlightedHtml.replace(/\r\n?/g, '\n'));
  const lines = normalizedCode.split('\n');
  const highlightedLines = balanceMultilineSpans(inlinedHtml.split('\n'));

  let rowsHtml = '';
  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const lineHtml =
      highlightedLines[i] !== undefined && highlightedLines[i] !== ''
        ? highlightedLines[i]
        : escapeHtml(lines[i]);
    const safeLineHtml = lineHtml === '' ? '&nbsp;' : preserveWordCodeSpaces(lineHtml);
    const padTop = i === 0 ? '6pt' : '1pt';
    const padBottom = i === lines.length - 1 ? '6pt' : '1pt';

    rowsHtml += `
      <tr>
        <td width="40" style="width: 30pt; text-align: right; padding: ${padTop} 6pt ${padBottom} 6pt; background-color: #f1f5f9; color: #94a3b8; font-family: Consolas, Monaco, 'Courier New', monospace; font-size: 9pt; line-height: 1.45; border: none; border-right: 1pt solid #e2e8f0; user-select: none; vertical-align: top; white-space: nowrap;">${lineNum}</td>
        <td style="padding: ${padTop} 8pt ${padBottom} 8pt; background-color: #f8fafc; border: none; font-family: Consolas, Monaco, 'Courier New', monospace; font-size: 9pt; line-height: 1.45; color: #0f172a; white-space: pre-wrap; word-break: break-word; vertical-align: top;">${safeLineHtml}</td>
      </tr>`;
  }

  const langLabel = lang
    ? `<div style="font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 8pt; font-weight: bold; color: #64748b; text-transform: uppercase; margin-bottom: 4pt; letter-spacing: 0.5px;">${escapeHtml(lang.toUpperCase())}</div>`
    : '';

  return `
    <div data-word-code-table="true" style="margin: 10pt 0;">
      ${langLabel}
      <table data-word-code-table="true" border="0" cellspacing="0" cellpadding="0" width="100%" style="border-collapse: collapse; table-layout: fixed; width: 100%; max-width: 100%; background-color: #f8fafc; border: 1pt solid #e2e8f0; margin: 0;">
        <colgroup><col style="width: 30pt;" /><col /></colgroup>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>`.trim();
}

/**
 * 将克隆 DOM 树中的所有代码块 (.markdown-code-block 或局部选中的 .code-block-body) 转换为 Word 原生双列高保真代码表格
 */
export function convertCodeBlocksToWordTables(cloneRoot: HTMLElement): void {
  // 1. 查找所有完整的代码块容器
  const codeBlocks = Array.from(cloneRoot.querySelectorAll('.markdown-code-block'));

  // 2. 查找未被 .markdown-code-block 包裹的局部选中代码块主体 (例如跨行划选)
  const codeBodies = Array.from(cloneRoot.querySelectorAll('.code-block-body')).filter((body) => {
    return !body.closest?.('.markdown-code-block');
  });

  const targets = [...codeBlocks, ...codeBodies];

  for (const target of targets) {
    const codeEl = target.querySelector?.('pre.code-line-body code, pre code, code') as HTMLElement | null;
    if (!codeEl) continue;

    // 提取语言
    let lang = target.getAttribute?.('data-lang') || '';
    if (!lang && codeEl.className) {
      const match = codeEl.className.match(/language-([^\s]+)/);
      if (match) lang = match[1];
    }
    if (!lang) {
      const headerSpan = target.querySelector?.('.code-block-header span');
      if (headerSpan?.textContent) {
        lang = headerSpan.textContent.trim().toLowerCase();
      }
    }

    const code = codeEl.textContent || '';
    const highlightedHtml = codeEl.innerHTML || escapeHtml(code);

    const wordTableHtml = generateWordCodeTableHtml(code, highlightedHtml, lang);

    // 在 DOM 环境下将代码块替换为原生 Word 表格
    const doc =
      (typeof document !== 'undefined' ? document : (cloneRoot as any).ownerDocument) ||
      (target as any).ownerDocument;
    if (doc?.createElement && target.parentNode) {
      const tempDiv = doc.createElement('div');
      tempDiv.innerHTML = wordTableHtml;
      const replacement = tempDiv.firstElementChild || tempDiv;
      target.parentNode.replaceChild(replacement, target);
    }
  }

  // 3. 彻底清除任何残留的独立行号槽 (防止任何极端选区下孤立行号漏入 Word)
  const leftoverGutters = Array.from(cloneRoot.querySelectorAll('.code-line-gutter'));
  for (const gutter of leftoverGutters) {
    gutter.remove?.();
  }
}
