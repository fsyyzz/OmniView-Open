/**
 * OmniView PDF 单页画布与交互文本层组件
 * 封装 Canvas 光栅化、TextLayer 选词复制与划词高亮标注
 */
import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Copy, Highlighter, Check } from 'lucide-react';
import { renderPageToCanvas, renderTextLayerToContainer } from '../../../lib/pdfEngine';
import type { PdfAnnotation } from './PdfAnnotationsView';

export type PdfPaperFilter = 'normal' | 'dark' | 'sepia' | 'grayscale';

interface PdfPageCanvasProps {
  doc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  rotation: number;
  searchQuery?: string;
  annotations?: PdfAnnotation[];
  onAddAnnotation?: (ann: Omit<PdfAnnotation, 'id' | 'createdAt'>) => void;
  onPageLoaded?: (dimensions: { width: number; height: number }) => void;
  lazyRender?: boolean;
  estimatedDimensions?: { width: number; height: number };
  paperFilter?: PdfPaperFilter;
}

const getPaperFilterStyle = (filter: PdfPaperFilter = 'normal'): React.CSSProperties => {
  switch (filter) {
    case 'dark':
      return { filter: 'invert(0.92) hue-rotate(180deg) contrast(0.96)' };
    case 'sepia':
      return { filter: 'sepia(0.38) contrast(0.95) brightness(0.96)' };
    case 'grayscale':
      return { filter: 'grayscale(0.9) contrast(1.05)' };
    case 'normal':
    default:
      return {};
  }
};

export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = React.memo(({
  doc,
  pageNumber,
  scale,
  rotation,
  searchQuery,
  annotations = [],
  onAddAnnotation,
  onPageLoaded,
  lazyRender = false,
  estimatedDimensions = { width: 595, height: 842 },
  paperFilter = 'normal',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // 视口懒渲染探测（连续流式模式下优化性能与显存，支持离开视口动态卸载以释放 GPU 纹理显存）
  const [isVisible, setIsVisible] = useState(() => !lazyRender || pageNumber <= 2);
  const [isRendering, setIsRendering] = useState(true);
  const [actualDims, setActualDims] = useState<{ width: number; height: number } | null>(null);
  const [selectedText, setSelectedText] = useState('');
  const [selectionPopupPos, setSelectionPopupPos] = useState<{ x: number; y: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  // 视口观测器：双向动态感测，提前 800px 预渲染，离开 800px 自动卸载光栅缓冲释放显存
  useEffect(() => {
    if (!lazyRender) {
      setIsVisible(true);
      return;
    }
    const el = wrapperRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsVisible(entry.isIntersecting);
        }
      },
      { rootMargin: '800px 0px 800px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [lazyRender]);

  // 持久化 onPageLoaded 引用，坚决不在 useEffect 依赖数组中添加函数引用以杜绝死循环刷新
  const onPageLoadedRef = useRef(onPageLoaded);
  useEffect(() => {
    onPageLoadedRef.current = onPageLoaded;
  });

  const hasRenderedRef = useRef(false);

  // 组件卸载时释放 GPU 显存
  useEffect(() => {
    return () => {
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, []);

  // 移出可视视口时卸载显存
  useEffect(() => {
    if (!isVisible && canvasRef.current) {
      canvasRef.current.width = 0;
      canvasRef.current.height = 0;
      hasRenderedRef.current = false;
    }
  }, [isVisible]);

  // 1. 渲染主 Canvas 与 TextLayer
  useEffect(() => {
    let isCancelled = false;
    const canvas = canvasRef.current;
    const textLayerDiv = textLayerRef.current;
    if (!isVisible || !canvas || !doc) return;

    setIsRendering(true);

    const { promise: canvasPromise, cancel: cancelCanvas } = renderPageToCanvas(
      doc,
      pageNumber,
      canvas,
      { scale, rotation }
    );

    let cancelTextLayer: (() => void) | null = null;

    canvasPromise
      .then(async () => {
        if (isCancelled) return;
        hasRenderedRef.current = true;
        setIsRendering(false);

        // 回传当前页渲染视口尺寸（仅当组件仍挂载时）
        try {
          const page = await doc.getPage(pageNumber);
          if (isCancelled) return;
          const vp = page.getViewport({ scale: 1.0, rotation });
          const dims = { width: Math.round(vp.width), height: Math.round(vp.height) };
          setActualDims(dims);
          onPageLoadedRef.current?.(dims);
        } catch {
          // ignore
        }

        if (textLayerDiv && !isCancelled) {
          const textResult = await renderTextLayerToContainer(doc, pageNumber, textLayerDiv, {
            scale,
            rotation,
            searchQuery,
          });
          if (isCancelled) {
            textResult.cancel();
          } else {
            cancelTextLayer = textResult.cancel;
          }
        }
      })
      .catch((err) => {
        if (isCancelled) return;
        setIsRendering(false);
        if (err?.name !== 'RenderingCancelledException') {
          console.warn(`[OmniView PDF] 第 ${pageNumber} 页 Canvas 渲染异常:`, err);
        }
      });

    return () => {
      isCancelled = true;
      cancelCanvas();
      if (cancelTextLayer) {
        cancelTextLayer();
      }
      // 保持已有 canvas 位图不立即清零，交由 CSS width/height 硬件加速拉伸实现零白屏无缝缩放
    };
  }, [doc, pageNumber, scale, rotation, searchQuery, isVisible]);

  // 2. 划词选中文本与高亮操作浮条
  const handleMouseUp = useCallback(() => {
    setCopied(false);
    setCopyFailed(false);
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !wrapperRef.current) {
      setSelectionPopupPos(null);
      setSelectedText('');
      return;
    }

    const text = selection.toString().trim();
    if (!text) {
      setSelectionPopupPos(null);
      setSelectedText('');
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const wrapperRect = wrapperRef.current.getBoundingClientRect();

      // 计算相对 wrapper 的浮动坐标
      const x = Math.max(10, Math.min(wrapperRect.width - 200, rect.left - wrapperRect.left + rect.width / 2 - 90));
      const y = Math.max(10, rect.top - wrapperRect.top - 42);

      setSelectedText(text);
      setSelectionPopupPos({ x, y });
    } catch {
      setSelectionPopupPos(null);
    }
  }, []);

  const handleCopyText = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedText) return;
    try {
      await navigator.clipboard.writeText(selectedText);
      setCopied(true);
      setCopyFailed(false);
      setTimeout(() => {
        setCopied(false);
        setSelectionPopupPos(null);
        window.getSelection()?.removeAllRanges();
      }, 800);
    } catch (error) {
      console.error('[OmniView PDF] Failed to copy selected text:', error);
      setCopied(false);
      setCopyFailed(true);
    }
  };

  const handleApplyHighlight = (color: 'yellow' | 'green' | 'pink', e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedText || !onAddAnnotation) return;
    onAddAnnotation({
      pageNumber,
      text: selectedText,
      color,
    });
    setSelectionPopupPos(null);
    window.getSelection()?.removeAllRanges();
  };

  // 过滤本页相关的批注
  const pageAnnotations = annotations.filter((a) => a.pageNumber === pageNumber);

  const currentDims = actualDims || estimatedDimensions;
  const pageW = Math.round(currentDims.width * scale);
  const pageH = Math.round(currentDims.height * scale);

  return (
    <div
      ref={wrapperRef}
      onMouseUp={handleMouseUp}
      className="relative shadow-2xl rounded-sm overflow-hidden select-text transition-all duration-150"
      id={`pdf-page-container-${pageNumber}`}
      style={{
        width: `${pageW}px`,
        height: `${pageH}px`,
        borderColor: 'var(--ov-border)',
        borderWidth: 1,
        borderStyle: 'solid',
        backgroundColor: paperFilter === 'dark' ? '#18181b' : '#ffffff',
      }}
    >
      {isVisible ? (
        <>
          {/* 真实页面渲染区（应用滤镜模式） */}
          <div
            className="absolute inset-0 w-full h-full"
            style={{
              backgroundColor: paperFilter === 'dark' ? '#18181b' : '#ffffff',
              ...getPaperFilterStyle(paperFilter),
            }}
          >
            {/* 渲染加载中的半透明轻遮罩（仅首次无位图时提示，缩放时上帧位图平滑过渡不闪烁） */}
            {isRendering && !hasRenderedRef.current && (
              <div className="absolute inset-0 bg-slate-900/10 backdrop-blur-[0.5px] z-10 pointer-events-none" />
            )}

            {/* 真实 Canvas 图像光栅层 (支持 CSS 硬件加速平滑拉伸过渡) */}
            <canvas ref={canvasRef} className="block mx-auto" style={{ width: '100%', height: '100%' }} />

            {/* PDF.js 文本选择与匹配高亮 DOM 层 */}
            <div ref={textLayerRef} className="pdf-text-layer" />
          </div>

          {/* 本页批注标签指示器 (置于滤镜层之上，免受反转变色) */}
          {pageAnnotations.length > 0 && (
            <div
              className="absolute top-2 right-2 z-20 flex items-center gap-1 backdrop-blur px-2 py-0.5 rounded-full border text-[10px] pointer-events-none shadow-sm"
              style={{
                backgroundColor: 'var(--ov-surface-header)',
                borderColor: 'var(--ov-border)',
                color: 'var(--ov-text)',
              }}
            >
              <Highlighter className="w-3 h-3 text-amber-500" />
              <span>{pageAnnotations.length} 处高亮批注</span>
            </div>
          )}

          {/* 选中文本后弹出的迷你快捷工具栏 (置于滤镜层之上) */}
          {selectionPopupPos && (
            <div
              style={{
                left: `${selectionPopupPos.x}px`,
                top: `${selectionPopupPos.y}px`,
                backgroundColor: 'var(--ov-surface-header)',
                borderColor: 'var(--ov-border)',
                color: 'var(--ov-text)',
                boxShadow: 'var(--ov-shadow, 0 10px 25px -5px rgba(0, 0, 0, 0.3))',
              }}
              className="absolute z-30 flex items-center gap-1 p-1 border rounded-lg shadow-xl backdrop-blur text-xs select-none ring-1 ring-[var(--ov-border-subtle)] animate-in fade-in zoom-in-95 duration-100"
              onMouseDown={(e) => e.stopPropagation()}
            >
              {/* 颜色高亮按钮 */}
              <button
                onClick={(e) => handleApplyHighlight('yellow', e)}
                className="w-5 h-5 rounded bg-amber-400 hover:scale-110 transition shadow-sm"
                title="黄色高亮"
              />
              <button
                onClick={(e) => handleApplyHighlight('green', e)}
                className="w-5 h-5 rounded bg-emerald-400 hover:scale-110 transition shadow-sm"
                title="绿色高亮"
              />
              <button
                onClick={(e) => handleApplyHighlight('pink', e)}
                className="w-5 h-5 rounded bg-rose-400 hover:scale-110 transition shadow-sm"
                title="粉色高亮"
              />

              <div className="w-px h-3.5 mx-0.5" style={{ backgroundColor: 'var(--ov-border)' }} />

              {/* 复制按钮 */}
              <button
                onClick={handleCopyText}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] transition hover:bg-[var(--ov-surface-hover)]"
                style={{ color: 'var(--ov-text)' }}
                title={copyFailed ? '复制失败，请检查剪贴板权限' : '复制选中文本'}
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-500" />
                    <span className="text-emerald-500 font-medium">已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 opacity-70" />
                    <span>{copyFailed ? '复制失败' : '复制'}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </>
      ) : (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center select-none"
          style={{
            backgroundColor: 'var(--ov-surface)',
            color: 'var(--ov-text-muted)',
          }}
        >
          <div className="flex flex-col items-center gap-2">
            <div className="w-6 h-6 rounded-full border-2 border-slate-400 border-t-blue-500 animate-spin" />
            <span className="text-xs font-mono font-medium">第 {pageNumber} 页</span>
          </div>
        </div>
      )}
    </div>
  );
});
