import { useState, useCallback, useRef } from 'react';
import { exportToWordDocument, exportToPortableHtml, buildPortableHtml } from '../lib/exportEngine';
import { requestPrintHtml } from '../../../shared/lib/printBridge';
import { extractSectionContent, type MarkdownHeading } from '../lib/markdownAst';
import type { VsCodeApi } from '../../../shared/lib/vscode';

export interface WaitForExportReadinessOptions {
  maxWaitMs?: number;
  pollIntervalMs?: number;
}

function waitNextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 16);
    }
  });
}

function waitDelay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isCanvasReadyForExport(canvas: HTMLElement | null): boolean {
  if (!canvas) return true;
  if (canvas.querySelector('[data-lazy-mounted="0"]')) return false;
  if (canvas.querySelector('.markdown-diagram .animate-spin')) return false;
  if (
    canvas.querySelector(
      '.markdown-diagram [data-diagram-pending="true"], .markdown-diagram .ov-diagram-pending'
    )
  ) {
    return false;
  }

  const diagramImgs = Array.from(canvas.querySelectorAll('.markdown-diagram img')) as HTMLImageElement[];
  for (const img of diagramImgs) {
    if (!img.complete && !img.classList.contains('ov-img-broken')) {
      return false;
    }
  }
  return true;
}

/**
 * 等待懒挂载区域、异步图表 (Mermaid / Graphviz / Excalidraw / Markmap) 与外链/PlantUML 图片就绪后，
 * 再克隆 DOM 进行打印或 HTML / Word 导出，彻底避免导出的文档中缺失图形或只残留壳子。
 */
export async function waitForExportReadiness(
  getCanvas: () => HTMLElement | null,
  options: WaitForExportReadinessOptions = {}
): Promise<void> {
  const maxWaitMs = options.maxWaitMs ?? 2500;
  const pollIntervalMs = options.pollIntervalMs ?? 50;

  // 等待至少 2 帧让 React 提交 eager=true 状态并触发各块挂载
  await waitNextFrame();
  await waitNextFrame();

  const initialCanvas = getCanvas();
  const hadMarkmap = Boolean(initialCanvas?.querySelector('.markdown-diagram-markmap'));
  const initiallyPending = !isCanvasReadyForExport(initialCanvas);

  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const canvas = getCanvas();
    if (isCanvasReadyForExport(canvas)) {
      break;
    }
    await waitDelay(pollIntervalMs);
  }

  // 若刚触发了延迟图表挂载（或含 Markmap 350ms D3 展开动画），再给布局与光栅化 1 帧以上稳定窗口
  if (initiallyPending || hadMarkmap) {
    const elapsed = Date.now() - start;
    if (hadMarkmap && elapsed < 380) {
      await waitDelay(Math.min(220, 380 - elapsed));
    }
    await waitNextFrame();
  }
}

export interface UseDocumentExportOptions {
  fileName: string;
  documentContent: string;
  headings: MarkdownHeading[];
  activeHeadingIndex: number;
  getSearchCanvas: () => HTMLElement | null;
  scrollRef: React.RefObject<HTMLElement | null>;
  vscode?: VsCodeApi;
  setPrintEagerMount: (val: boolean) => void;
}

export function useDocumentExport({
  fileName,
  documentContent,
  headings,
  activeHeadingIndex,
  getSearchCanvas,
  scrollRef,
  vscode,
  setPrintEagerMount,
}: UseDocumentExportOptions) {
  const [copied, setCopied] = useState(false);
  const [copiedSection, setCopiedSection] = useState(false);
  const [copiedRich, setCopiedRich] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const activeRunIdRef = useRef(0);

  const handleCopyRawMarkdown = async () => {
    await navigator.clipboard.writeText(documentContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleCopyCurrentSection = async () => {
    const sectionText = extractSectionContent(documentContent, headings, activeHeadingIndex);
    await navigator.clipboard.writeText(sectionText);
    setCopiedSection(true);
    setTimeout(() => setCopiedSection(false), 1600);
  };

  const handleCopyRichText = async () => {
    const canvas = getSearchCanvas();
    if (!canvas) return;
    try {
      const html = canvas.innerHTML;
      const blob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([documentContent], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': blob,
          'text/plain': textBlob,
        }),
      ]);
      setCopiedRich(true);
      setTimeout(() => setCopiedRich(false), 1600);
    } catch {
      await handleCopyRawMarkdown();
    }
  };

  const runWithEagerMount = useCallback(
    (action: () => void | Promise<void>) => {
      const runId = ++activeRunIdRef.current;
      setPrintEagerMount(true);
      void waitForExportReadiness(getSearchCanvas)
        .then(async () => {
          if (activeRunIdRef.current !== runId) return;
          await action();
        })
        .finally(() => {
          if (activeRunIdRef.current === runId) {
            setPrintEagerMount(false);
          }
        });
    },
    [getSearchCanvas, setPrintEagerMount]
  );

  const handleExportHtml = () => {
    runWithEagerMount(() => {
      const canvas = getSearchCanvas();
      if (!canvas) return;
      exportToPortableHtml(fileName, canvas);
    });
  };

  const handlePrint = () => {
    if (vscode) {
      runWithEagerMount(() => {
        const canvas = getSearchCanvas() || (scrollRef.current as HTMLElement | null);
        if (!canvas) {
          void requestPrintHtml(fileName, '<!DOCTYPE html><html><body><p>无可打印内容</p></body></html>', {
            vscode,
          });
          return;
        }
        const html = buildPortableHtml(fileName, canvas);
        requestPrintHtml(fileName, html, { vscode });
      });
      return;
    }
    runWithEagerMount(() => {
      window.print();
    });
  };

  const handleExportWord = () => {
    runWithEagerMount(async () => {
      const canvas = getSearchCanvas();
      if (!canvas) return;
      try {
        setIsExportingWord(true);
        await exportToWordDocument(fileName, canvas);
      } catch (err) {
        console.error('Word export error:', err);
      } finally {
        setIsExportingWord(false);
      }
    });
  };

  return {
    copied,
    copiedSection,
    copiedRich,
    isExportingWord,
    handleCopyRawMarkdown,
    handleCopyCurrentSection,
    handleCopyRichText,
    handleExportHtml,
    handlePrint,
    handleExportWord,
    runWithEagerMount,
  };
}
