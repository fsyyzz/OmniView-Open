/**
 * OmniView 原生专业 EPUB 电子书阅读器 (EpubViewer)
 * 具备三种流式阅读形态：
 * 1. 双叶并排 (Two-page Spread): 双栏拟真书卷跨页，书脊折痕阴影与 3D 翻书动效
 * 2. 单页流式 (Single-page Flow): 优雅单栏居中留白，支持左右平滑翻页与 3D 翻书动效
 * 3. 连续滚动 (Continuous Scroll): 纵向无断点平滑流式阅读
 *
 * 全面支持点击设置与阅读进度的自动持久化 (epubSettingsStorage):
 * - 流式模式、字号、行距、字体族 (宋体/黑体/楷体/等宽)、首行缩进、对齐、版心宽度、翻书动效、主题色彩 100% 自动保存
 * - 书籍专属阅读进度 (章节、页码、阅读百分比) 自动记忆并无感恢复
 */
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  BookOpen,
  Info,
  RotateCcw,
  Highlighter,
  StickyNote,
  X,
} from 'lucide-react';
import {
  searchEpubBook,
  type ParsedEpubBook,
  type EpubChapter,
  type EpubTocItem,
  type EpubSearchResult,
} from '../../lib/epubEngine';
import {
  type EpubReaderSettings,
  type EpubFlowMode,
  type EpubReaderTheme,
  type EpubFontFamily,
  type EpubContentWidth,
  type EpubAnnotation,
  DEFAULT_EPUB_SETTINGS,
  loadEpubAnnotations,
  saveEpubAnnotations,
} from '../../lib/epubSettingsStorage';
import { useEpubReader } from '../../hooks/useEpubReader';
import type { ThemeId, DensityMode } from '../../../../shared/types';
import { t, type Locale } from '../../../../shared/lib/i18n';
import { EpubToolbar } from './epub/EpubToolbar';
import { EpubTocSidebar } from './epub/EpubTocSidebar';
import { EpubInfoModal } from './epub/EpubInfoModal';
import { EpubToolsSidebar, type EpubToolsMode } from './epub/EpubToolsSidebar';

interface SelectedEpubText {
  quote: string;
  chapterIndex: number;
  startOffset: number;
  endOffset: number;
  left: number;
  top: number;
}

function safeDecodeEpubPath(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function getTextNodes(root: HTMLElement): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node.textContent && !node.parentElement?.closest('style, script, head')) nodes.push(node as Text);
  }
  return nodes;
}

function textOffsetBeforeRange(root: HTMLElement, range: Range): number {
  let offset = 0;
  for (const node of getTextNodes(root)) {
    if (node === range.startContainer) {
      return offset + range.startOffset;
    }
    offset += node.length;
  }
  return offset;
}

function textRangeAtOffsets(root: HTMLElement, start: number, end: number): Range | null {
  if (start < 0 || end <= start) return null;
  const nodes = getTextNodes(root);
  let cursor = 0;
  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;
  for (const node of nodes) {
    const length = node.data.length;
    if (!startNode && start <= cursor + length) {
      startNode = node;
      startOffset = Math.max(0, start - cursor);
    }
    if (end <= cursor + length) {
      endNode = node;
      endOffset = Math.max(0, end - cursor);
      break;
    }
    cursor += length;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, Math.min(startOffset, startNode.length));
  range.setEnd(endNode, Math.min(endOffset, endNode.length));
  return range;
}

function textRangeForOccurrence(root: HTMLElement, query: string, occurrence: number): Range | null {
  const normalizedQuery = query.toLocaleLowerCase();
  if (!normalizedQuery || occurrence < 1) return null;
  const nodes = getTextNodes(root);
  const text = nodes.map(node => node.data).join('');
  const normalizedText = text.toLocaleLowerCase();
  let fromIndex = 0;
  let matchIndex = -1;
  for (let index = 0; index < occurrence; index += 1) {
    matchIndex = normalizedText.indexOf(normalizedQuery, fromIndex);
    if (matchIndex === -1) return null;
    fromIndex = matchIndex + Math.max(1, normalizedQuery.length);
  }
  return textRangeAtOffsets(root, matchIndex, matchIndex + normalizedQuery.length);
}

function wrapTextRange(root: HTMLElement, start: number, end: number, annotationId: string): void {
  let cursor = 0;
  const segments: Array<{ node: Text; start: number; end: number }> = [];
  for (const node of getTextNodes(root)) {
    const nodeStart = cursor;
    const nodeEnd = cursor + node.length;
    cursor = nodeEnd;
    const overlapStart = Math.max(start, nodeStart);
    const overlapEnd = Math.min(end, nodeEnd);
    if (overlapStart < overlapEnd) {
      segments.push({ node, start: overlapStart - nodeStart, end: overlapEnd - nodeStart });
    }
  }

  for (const segment of segments.reverse()) {
    let selected = segment.node;
    if (segment.end < selected.length) selected.splitText(segment.end);
    if (segment.start > 0) selected = selected.splitText(segment.start);
    const mark = document.createElement('mark');
    mark.className = 'epub-saved-annotation';
    mark.dataset.epubAnnotationId = annotationId;
    selected.parentNode?.replaceChild(mark, selected);
    mark.appendChild(selected);
  }
}

export interface EpubViewerProps {
  content?: string;
  binaryUrl?: string;
  fileName?: string;
  fileSize?: number;
  theme?: ThemeId;
  isDarkTheme?: boolean;
  density?: DensityMode;
  locale?: Locale;
}

export const EpubViewer: React.FC<EpubViewerProps> = ({
  content,
  binaryUrl,
  fileName = 'ebook.epub',
  fileSize,
  theme,
  isDarkTheme = true,
  locale = 'zh-CN',
}) => {
  const {
    book,
    loading,
    error,
    loadEpubData,
    settings,
    setSettings,
    updateSetting,
    currentChapterIndex,
    setCurrentChapterIndex,
    currentPageIndex,
    setCurrentPageIndex,
    totalSpreadPages,
    flipDirection,
    progressRestoredToast,
    readingProgress,
    effectiveColumnsCount,
    columnGapPx,
    pageStepPx,
    pageTranslationX,
    isNarrowViewport,
    viewportWidth,
    viewportHeight,
    isPaginatedMode,
    currentChapter,
    totalChapters,
    goToPrev,
    goToNext,
    scrollToChapter,
    handleContinuousScroll,
    recalculateSpreadPages,
    spreadColumnsWrapperRef,
    scrollContainerRef,
    continuousScrollContainerRef,
  } = useEpubReader({ binaryUrl, content, fileName, locale });

  // 浮层交互状态
  const [showToc, setShowToc] = useState<boolean>(false);
  const [showInfo, setShowInfo] = useState<boolean>(false);
  const [showTypographyMenu, setShowTypographyMenu] = useState<boolean>(false);
  const [tocSearch, setTocSearch] = useState<string>('');
  const [toolsMode, setToolsMode] = useState<EpubToolsMode | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [annotations, setAnnotations] = useState<EpubAnnotation[]>([]);
  const [annotationsBookKey, setAnnotationsBookKey] = useState<string>('');
  const [selectedText, setSelectedText] = useState<SelectedEpubText | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const typographyMenuRef = useRef<HTMLDivElement>(null);

  const bookStorageKey = useMemo(() => {
    if (book?.metadata?.identifier) return book.metadata.identifier;
    if (book?.metadata?.title) return `${book.metadata.title}_${book.metadata.creator || ''}`;
    return fileName || 'default_epub';
  }, [book, fileName]);

  const searchResults = useMemo(
    () => book ? searchEpubBook(book, searchQuery) : [],
    [book, searchQuery]
  );

  useEffect(() => {
    setAnnotations(loadEpubAnnotations(bookStorageKey));
    setAnnotationsBookKey(bookStorageKey);
  }, [bookStorageKey]);

  useEffect(() => {
    if (annotationsBookKey === bookStorageKey) {
      saveEpubAnnotations(bookStorageKey, annotations);
    }
  }, [annotations, annotationsBookKey, bookStorageKey]);

  useEffect(() => {
    const activeChapterIndex = isPaginatedMode ? currentChapterIndex : -1;
    const roots = document.querySelectorAll<HTMLElement>('.epub-rendered-content[data-chapter-index]');
    roots.forEach(root => {
      root.querySelectorAll('mark.epub-saved-annotation').forEach(mark => {
        const parent = mark.parentNode;
        if (!parent) return;
        while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
        parent.removeChild(mark);
      });
      const chapterIndex = Number(root.dataset.chapterIndex);
      if (activeChapterIndex >= 0 && chapterIndex !== activeChapterIndex) return;
      const matches = annotations
        .filter(annotation =>
          annotation.chapterIndex === chapterIndex &&
          annotation.kind !== 'bookmark' &&
          annotation.startOffset !== null &&
          annotation.endOffset !== null
        )
        .sort((left, right) => (right.startOffset || 0) - (left.startOffset || 0));
      matches.forEach(annotation => {
        wrapTextRange(root, annotation.startOffset || 0, annotation.endOffset || 0, annotation.id);
      });
    });
  }, [annotations, currentChapterIndex, isPaginatedMode, book]);

  // 点击外部自动收起排版面板
  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      if (
        showTypographyMenu &&
        typographyMenuRef.current &&
        !typographyMenuRef.current.contains(e.target as Node)
      ) {
        setShowTypographyMenu(false);
      }
    };
    window.addEventListener('mousedown', handleGlobalClick);
    return () => window.removeEventListener('mousedown', handleGlobalClick);
  }, [showTypographyMenu]);

  // 键盘快捷键监听 (← / → 翻页/翻章，Space 下一页)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToPrev();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && isPaginatedMode)) {
        e.preventDefault();
        goToNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToPrev, goToNext, isPaginatedMode]);

  // 循环切换多种版心宽度 (标准 720/880px -> 宽幅 960/1180px -> 全幅 100%)
  const cycleContentWidth = useCallback(() => {
    const order: EpubContentWidth[] = ['standard', 'wide', 'full'];
    const nextWidth = order[(order.indexOf(settings.contentWidth) + 1) % order.length];
    updateSetting('contentWidth', nextWidth);
    setTimeout(recalculateSpreadPages, 50);
  }, [settings.contentWidth, updateSetting, recalculateSpreadPages]);

  const navigateToEpubHref = (href: string): boolean => {
    if (!book) return false;
    const hashIndex = href.indexOf('#');
    const rawPath = hashIndex === -1 ? href : href.slice(0, hashIndex);
    const fragment = hashIndex === -1 ? '' : safeDecodeEpubPath(href.slice(hashIndex + 1));
    const targetPath = rawPath ? safeDecodeEpubPath(rawPath) : book.chapters[currentChapterIndex]?.href;
    let targetIndex = book.chapters.findIndex(chapter => chapter.href === targetPath);
    if (targetIndex === -1 && targetPath) {
      const baseName = targetPath.split('/').pop()?.toLowerCase();
      targetIndex = book.chapters.findIndex(chapter => chapter.href.split('/').pop()?.toLowerCase() === baseName);
    }
    if (targetIndex === -1) return false;

    setCurrentChapterIndex(targetIndex);
    setCurrentPageIndex(0);
    if (!isPaginatedMode) scrollToChapter(targetIndex, 'smooth');
    if (fragment) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const contentRoot = Array.from(
          document.querySelectorAll<HTMLElement>('.epub-rendered-content[data-chapter-index]')
        ).find(root => Number(root.dataset.chapterIndex) === targetIndex);
        const target = contentRoot
          ? Array.from(contentRoot.querySelectorAll<HTMLElement>('[id]')).find(element => element.id === fragment)
          : null;
        if (!target) return;
        if (isPaginatedMode && spreadColumnsWrapperRef.current && pageStepPx > 0) {
          const wrapperRect = spreadColumnsWrapperRef.current.getBoundingClientRect();
          const page = Math.max(0, Math.floor((target.getBoundingClientRect().left - wrapperRect.left) / pageStepPx));
          setCurrentPageIndex(Math.min(totalSpreadPages - 1, page));
        } else {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }));
    }
    return true;
  };

  // 目录跳转：高容错路径匹配，桌面端选定章节后保持目录常驻打开，窄屏移动端才自动收起
  const jumpToToc = (tocItem: EpubTocItem) => {
    if (!book || book.chapters.length === 0) return;
    const rawTarget = tocItem.href.split('#')[0];
    const cleanTarget = safeDecodeEpubPath(rawTarget.replace(/^\.\//, ''));
    const targetBaseName = cleanTarget.split('/').pop()?.toLowerCase();

    // 1. 精确相对路径匹配
    let foundIndex = book.chapters.findIndex(ch => {
      const cleanCh = safeDecodeEpubPath(ch.href.split('#')[0].replace(/^\.\//, ''));
      return cleanCh === cleanTarget;
    });

    // 2. 文件名基名降级匹配 (例如 text/ch01.xhtml 匹配 ch01.xhtml)
    if (foundIndex === -1 && targetBaseName) {
      foundIndex = book.chapters.findIndex(ch => {
        const chBaseName = ch.href.split('#')[0].split('/').pop()?.toLowerCase();
        return chBaseName === targetBaseName;
      });
    }

    // 3. 按 spine/item ID 匹配
    if (foundIndex === -1 && tocItem.id) {
      foundIndex = book.chapters.findIndex(ch => ch.id === tocItem.id);
    }

    // 4. 按章节标题全等匹配
    if (foundIndex === -1 && tocItem.label) {
      foundIndex = book.chapters.findIndex(ch => ch.title.trim() === tocItem.label.trim());
    }

    if (foundIndex !== -1) {
      navigateToEpubHref(tocItem.href || book.chapters[foundIndex].href);
      // 桌面端保持目录常驻展开（方便用户连续浏览大纲），仅在小屏移动设备 (< 640px) 遮挡全文时才自动收起
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        setShowToc(false);
      }
    }
  };

  // 过滤 TOC 章节
  const filteredToc = useMemo(() => {
    if (!book) return [];
    if (!tocSearch.trim()) return book.toc;
    const q = tocSearch.toLowerCase();
    const filterItems = (items: EpubTocItem[]): EpubTocItem[] =>
      items.flatMap(item => {
        const subitems = filterItems(item.subitems || []);
        return item.label.toLowerCase().includes(q) || subitems.length > 0
          ? [{ ...item, subitems }]
          : [];
      });
    return filterItems(book.toc);
  }, [book, tocSearch]);

  const openTools = (mode: EpubToolsMode) => {
    setShowToc(false);
    setToolsMode(mode);
  };

  const createAnnotation = (
    kind: EpubAnnotation['kind'],
    selection: SelectedEpubText | null = null
  ) => {
    if (!book) return;
    const chapterIndex = selection?.chapterIndex ?? currentChapterIndex;
    const chapter = book.chapters[chapterIndex];
    if (!chapter) return;

    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `epub-note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const annotation: EpubAnnotation = {
      id,
      kind,
      chapterIndex,
      pageIndex: isPaginatedMode ? currentPageIndex : 0,
      chapterHref: chapter.href,
      chapterTitle: chapter.title,
      quote: selection?.quote || '',
      note: '',
      startOffset: selection?.startOffset ?? null,
      endOffset: selection?.endOffset ?? null,
      createdAt: Date.now(),
    };
    setAnnotations(previous => [annotation, ...previous]);
    setSelectedText(null);
    window.getSelection()?.removeAllRanges();
    if (kind === 'note') openTools('annotations');
  };

  const captureTextSelection = () => {
    const selection = window.getSelection();
    const quote = selection?.toString() || '';
    if (!selection || !quote.trim() || selection.rangeCount === 0 || !containerRef.current) {
      setSelectedText(null);
      return;
    }

    const range = selection.getRangeAt(0);
    const closestContent = (node: Node): HTMLElement | null => {
      const element = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
      return element?.closest<HTMLElement>('.epub-rendered-content') || null;
    };
    const startRoot = closestContent(range.startContainer);
    const endRoot = closestContent(range.endContainer);
    if (!startRoot || startRoot !== endRoot) {
      setSelectedText(null);
      return;
    }

    const trimmedQuote = quote.trim();
    const leadingWhitespace = quote.indexOf(trimmedQuote);
    const startOffset = textOffsetBeforeRange(startRoot, range) + Math.max(0, leadingWhitespace);
    const rect = range.getBoundingClientRect();
    const rootRect = containerRef.current.getBoundingClientRect();
    setSelectedText({
      quote: trimmedQuote,
      chapterIndex: Number(startRoot.dataset.chapterIndex ?? currentChapterIndex),
      startOffset,
      endOffset: startOffset + trimmedQuote.length,
      left: Math.max(8, Math.min(rootRect.width - 210, rect.left - rootRect.left)),
      top: Math.max(52, rect.bottom - rootRect.top + 6),
    });
  };

  const getChapterContent = (chapterIndex: number): HTMLElement | null => {
    const roots = document.querySelectorAll<HTMLElement>('.epub-rendered-content[data-chapter-index]');
    return Array.from(roots).find(root => Number(root.dataset.chapterIndex) === chapterIndex) || null;
  };

  const placeRangeInReader = (range: Range) => {
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    if (isPaginatedMode && spreadColumnsWrapperRef.current && pageStepPx > 0) {
      const wrapperRect = spreadColumnsWrapperRef.current.getBoundingClientRect();
      const rangeRect = range.getBoundingClientRect();
      const absoluteLeft = rangeRect.left - wrapperRect.left;
      const targetPage = Math.max(0, Math.floor(absoluteLeft / pageStepPx));
      setCurrentPageIndex(Math.min(totalSpreadPages - 1, targetPage));
    } else {
      const element = range.startContainer.parentElement;
      element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const navigateToPosition = (
    chapterIndex: number,
    findRange: (root: HTMLElement) => Range | null,
    pageIndex = 0
  ) => {
    setCurrentChapterIndex(chapterIndex);
    setCurrentPageIndex(pageIndex);
    if (!isPaginatedMode) scrollToChapter(chapterIndex, 'smooth');
    const locate = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const root = getChapterContent(chapterIndex);
          const range = root ? findRange(root) : null;
          if (range) placeRangeInReader(range);
        });
      });
    };
    locate();
  };

  const selectSearchResult = (result: EpubSearchResult) => {
    navigateToPosition(
      result.chapterIndex,
      root => textRangeForOccurrence(root, searchQuery, result.matchOrdinal)
    );
  };

  const selectAnnotation = (annotation: EpubAnnotation) => {
    const hasTextAnchor = annotation.startOffset !== null && annotation.endOffset !== null;
    navigateToPosition(
      annotation.chapterIndex,
      root => hasTextAnchor
        ? textRangeAtOffsets(root, annotation.startOffset || 0, annotation.endOffset || 0)
        : null,
      annotation.pageIndex
    );
  };

  const updateAnnotation = (id: string, patch: Partial<EpubAnnotation>) => {
    setAnnotations(previous => previous.map(annotation =>
      annotation.id === id ? { ...annotation, ...patch } : annotation
    ));
  };

  const deleteAnnotation = (id: string) => {
    setAnnotations(previous => previous.filter(annotation => annotation.id !== id));
  };

  const handleContentClick = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target;
    const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
    const anchor = element?.closest<HTMLAnchorElement>('a[data-epub-href]');
    if (!anchor) return;
    event.preventDefault();
    navigateToEpubHref(anchor.dataset.epubHref || '');
  };

  // 全屏切换
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // 实际生效的阅读器主题：若设置为 'auto'，则无缝跟随全局工作台与宿主主题；否则使用专属独立阅读主题
  const effectiveTheme: ThemeId = useMemo(() => {
    if (settings.readerTheme === 'auto') {
      return theme || 'dark';
    }
    return settings.readerTheme as ThemeId;
  }, [settings.readerTheme, theme]);

  // 主题色彩计算 (100% 依托 OmniView 整体主题与 --ov-* 设计令牌，保持与工作台及全应用主题统一)
  const themeStyles = useMemo(() => ({
    bg: 'var(--ov-bg)',
    paper: 'var(--ov-surface)',
    text: 'var(--ov-text)',
    subtext: 'var(--ov-text-secondary)',
    border: 'var(--ov-border)',
    accent: 'var(--ov-accent)',
    toolbarBg: 'var(--ov-surface-header)',
    codeBg: 'var(--ov-code-bg)',
  }), []);

  // 字体族 CSS 规则计算
  const fontFamilyCss = useMemo(() => {
    switch (settings.fontFamily) {
      case 'serif':
        return `'Songti SC', 'Source Han Serif SC', 'Noto Serif CJK SC', 'SimSun', 'STSong', 'Georgia', serif`;
      case 'sans':
        return `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`;
      case 'kaiti':
        return `'Kaiti SC', 'STKaiti', 'KaiTi', '楷体', serif`;
      case 'mono':
        return `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      default:
        return 'inherit';
    }
  }, [settings.fontFamily]);

  // 最大宽度控制
  const maxWidthClass = useMemo(() => {
    if (settings.flowMode === 'spread') {
      return settings.contentWidth === 'standard'
        ? 'max-w-4xl'
        : settings.contentWidth === 'wide'
          ? 'max-w-6xl'
          : 'max-w-full';
    }
    if (settings.flowMode === 'single') {
      return settings.contentWidth === 'standard'
        ? 'max-w-2xl'
        : settings.contentWidth === 'wide'
          ? 'max-w-3xl'
          : 'max-w-5xl';
    }
    return settings.contentWidth === 'standard'
      ? 'max-w-3xl'
      : settings.contentWidth === 'wide'
        ? 'max-w-5xl'
        : 'max-w-full';
  }, [settings.flowMode, settings.contentWidth]);

  if (loading) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center select-none" style={{ background: themeStyles.bg, color: themeStyles.text }}>
        <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-500 mb-4 animate-pulse">
          <BookOpen className="w-10 h-10" />
        </div>
        <h3 className="text-base font-semibold mb-1">正在载入并解析 EPUB 电子书...</h3>
        <p className="text-xs opacity-60 font-mono">正在解构 OCF 容器、Spine 阅读序列表与样式表</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center" style={{ background: themeStyles.bg, color: themeStyles.text }}>
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 mb-4">
          <Info className="w-10 h-10" />
        </div>
        <h3 className="text-base font-semibold mb-1">EPUB 电子书解析异常</h3>
        <p className="text-xs text-rose-400 max-w-md mb-6">{error}</p>
        <button
          onClick={loadEpubData}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition shadow-xs"
        >
          重新尝试加载
        </button>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-theme={effectiveTheme}
      className="w-full h-full flex flex-col overflow-hidden relative select-none font-sans"
      style={{
        background: themeStyles.bg,
        color: themeStyles.text,
      }}
    >
      {/* 恢复进度轻量浮动 Toast */}
      {progressRestoredToast && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-slate-900/90 text-white text-xs shadow-xl border border-slate-700/80 backdrop-blur-md flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-300">
          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{progressRestoredToast}</span>
        </div>
      )}

      {/* 顶部主工具栏 */}
      <EpubToolbar
        bookTitle={book?.metadata?.title || fileName}
        isPaginatedMode={isPaginatedMode}
        currentPageIndex={currentPageIndex}
        totalSpreadPages={totalSpreadPages}
        currentChapterIndex={currentChapterIndex}
        totalChapters={totalChapters}
        showToc={showToc}
        showInfo={showInfo}
        showTypographyMenu={showTypographyMenu}
        isFullscreen={isFullscreen}
        settings={settings}
        theme={theme}
        locale={locale}
        themeStyles={themeStyles}
        typographyMenuRef={typographyMenuRef}
        onToggleToc={() => {
          setToolsMode(null);
          setShowToc(!showToc);
        }}
        onOpenSearch={() => openTools('search')}
        onOpenAnnotations={() => openTools('annotations')}
        onAddBookmark={() => createAnnotation('bookmark')}
        hasAnnotations={annotations.length > 0}
        onToggleInfo={() => setShowInfo(!showInfo)}
        onToggleTypographyMenu={() => setShowTypographyMenu(!showTypographyMenu)}
        onToggleFullscreen={toggleFullscreen}
        onGoToPrev={goToPrev}
        onGoToNext={goToNext}
        onUpdateSetting={updateSetting}
        onResetSettings={setSettings}
        onRecalculatePages={recalculateSpreadPages}
        onScrollToChapter={(idx) => {
          setTimeout(() => {
            const targetEl = document.getElementById(`epub-chapter-node-${idx}`);
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }, 60);
        }}
      />

      {/* 顶部阅读进度指示条 */}
      <div className="w-full h-1 bg-black/10 dark:bg-white/10 shrink-0">
        <div
          className="h-full bg-blue-500 transition-all duration-300 ease-out"
          style={{ width: `${readingProgress}%` }}
        />
      </div>

      {/* 阅读器主视口区域 */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* 左侧：目录导航抽屉 (TOC Drawer) */}
        <EpubTocSidebar
          showToc={showToc}
          toc={book?.toc || []}
          filteredToc={filteredToc}
          tocSearch={tocSearch}
          currentChapter={currentChapter ?? null}
          themeStyles={themeStyles}
          onClose={() => setShowToc(false)}
          onSearchChange={setTocSearch}
          onJumpToToc={jumpToToc}
        />

        {toolsMode && (
          <EpubToolsSidebar
            mode={toolsMode}
            searchQuery={searchQuery}
            searchResults={searchResults}
            annotations={annotations}
            themeStyles={themeStyles}
            onClose={() => setToolsMode(null)}
            onSearchChange={setSearchQuery}
            onSelectSearchResult={selectSearchResult}
            onSelectAnnotation={selectAnnotation}
            onUpdateAnnotation={updateAnnotation}
            onDeleteAnnotation={deleteAnnotation}
          />
        )}

        {/* 右侧：电子书元数据抽屉 (Info Drawer) */}
        <EpubInfoModal
          showInfo={showInfo}
          book={book}
          fileSize={fileSize}
          themeStyles={themeStyles}
          onClose={() => setShowInfo(false)}
        />

        {/* 正文主视口 */}
        <main
          ref={scrollContainerRef}
          onMouseUp={captureTextSelection}
          onClick={handleContentClick}
          className="flex-1 h-full overflow-hidden flex flex-col items-center relative p-2 sm:p-5"
        >
          {isPaginatedMode ? (
            /* ====================================================================
               双叶并排 (Two-Page Spread) 或 单页流式 (Single-Page Flow) 视口
               ==================================================================== */
            <div className="w-full h-full flex flex-col items-center justify-center relative select-text">
              {/* 3D 实体书页容器 */}
              <div
                className={`w-full ${maxWidthClass} h-[calc(100%-48px)] rounded-xl border shadow-2xl relative flex overflow-hidden epub-spread-container transition-all duration-300`}
                style={{
                  background: themeStyles.paper,
                  borderColor: themeStyles.border,
                }}
              >
                {/* 仅在双叶模式且宽屏时渲染书脊中缝光影 (Book Spine Center Crease) */}
                {settings.flowMode === 'spread' && !isNarrowViewport && (
                  <>
                    <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-8 pointer-events-none z-20 epub-book-spine-shadow" />
                    <div
                      className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px pointer-events-none z-20 opacity-30"
                      style={{ background: themeStyles.border }}
                    />
                  </>
                )}

                {/* 翻书效果动效层 (3D Flipping Page Layer) */}
                {flipDirection === 'next' && (
                  <div
                    className={`absolute inset-y-0 right-0 ${
                      settings.flowMode === 'spread' && !isNarrowViewport ? 'w-1/2 rounded-r-xl' : 'w-full rounded-xl'
                    } pointer-events-none z-30 animate-epub-flip-next overflow-hidden shadow-2xl`}
                    style={{
                      background: themeStyles.paper,
                      borderLeft: `1px solid ${themeStyles.border}`,
                    }}
                  >
                    <div className="w-full h-full p-6 sm:p-10 opacity-30 blur-[0.5px]">
                      <div className="text-xs font-mono opacity-50 mb-4">PAGE FLIP...</div>
                      <div className="h-3 w-3/4 bg-slate-400/20 rounded mb-3" />
                      <div className="h-3 w-5/6 bg-slate-400/20 rounded mb-3" />
                      <div className="h-3 w-2/3 bg-slate-400/20 rounded mb-3" />
                      <div className="h-3 w-4/5 bg-slate-400/20 rounded mb-3" />
                    </div>
                  </div>
                )}

                {flipDirection === 'prev' && (
                  <div
                    className={`absolute inset-y-0 left-0 ${
                      settings.flowMode === 'spread' && !isNarrowViewport ? 'w-1/2 rounded-l-xl' : 'w-full rounded-xl'
                    } pointer-events-none z-30 animate-epub-flip-prev overflow-hidden shadow-2xl`}
                    style={{
                      background: themeStyles.paper,
                      borderRight: `1px solid ${themeStyles.border}`,
                    }}
                  >
                    <div className="w-full h-full p-6 sm:p-10 opacity-30 blur-[0.5px]">
                      <div className="text-xs font-mono opacity-50 mb-4">PAGE FLIP...</div>
                      <div className="h-3 w-3/4 bg-slate-400/20 rounded mb-3" />
                      <div className="h-3 w-5/6 bg-slate-400/20 rounded mb-3" />
                      <div className="h-3 w-2/3 bg-slate-400/20 rounded mb-3" />
                      <div className="h-3 w-4/5 bg-slate-400/20 rounded mb-3" />
                    </div>
                  </div>
                )}

                {/* 纸张微弱光影渐变 */}
                {settings.flowMode === 'spread' && !isNarrowViewport && (
                  <>
                    <div className="absolute inset-y-0 left-0 w-1/2 pointer-events-none z-10 epub-page-left-sheen" />
                    <div className="absolute inset-y-0 right-0 w-1/2 pointer-events-none z-10 epub-page-right-sheen" />
                  </>
                )}

                {/* 装订内边距舞台 (Content Stage)：四周提供均一对称留白，消除单侧 padding 导致的跨页漂移与截断 */}
                <div className="w-full h-full p-4 sm:p-6 lg:p-8 flex flex-col box-border overflow-hidden relative">
                  {/* 流式分页视口容器 (CSS Multi-Column 流式排版引擎) */}
                  <div
                    ref={spreadColumnsWrapperRef}
                    className="w-full h-full relative overflow-hidden"
                  >
                    <div
                      className="h-full transition-transform duration-300 ease-out"
                      style={{
                        transform: `translateX(-${pageTranslationX}px)`,
                      }}
                    >
                      <article
                        className="h-full box-border"
                        style={{
                          columns: effectiveColumnsCount,
                          columnGap: `${columnGapPx}px`,
                          columnRule: effectiveColumnsCount === '2' ? `1px dashed ${themeStyles.border}` : 'none',
                          columnFill: 'auto',
                          height: '100%',
                          padding: 0,
                        }}
                      >
                        {/* 章节标题头 */}
                        {currentChapter && (
                          <div className="mb-5 pb-2 border-b break-inside-avoid-column" style={{ borderColor: themeStyles.border }}>
                            <div className="text-[10px] font-mono opacity-50 uppercase tracking-widest mb-1">
                              Chapter {currentChapterIndex + 1} of {totalChapters}
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                              {currentChapter.title}
                            </h1>
                          </div>
                        )}

                        {/* 章节 HTML 正文渲染 */}
                        {currentChapter && (
                          <div
                            className="epub-rendered-content leading-relaxed"
                            data-chapter-index={currentChapterIndex}
                            style={{
                              fontSize: `${settings.fontSize}px`,
                              lineHeight: settings.lineHeight,
                              textAlign: settings.textAlign,
                            }}
                            dangerouslySetInnerHTML={{ __html: currentChapter.htmlContent }}
                          />
                        )}
                      </article>
                    </div>
                  </div>
                </div>

                {/* 悬浮边缘翻页触发区 (左右透明点击区) */}
                <button
                  onClick={goToPrev}
                  disabled={currentChapterIndex <= 0 && currentPageIndex <= 0}
                  className="absolute inset-y-0 left-0 w-16 hover:bg-black/5 dark:hover:bg-white/5 opacity-0 hover:opacity-100 flex items-center justify-start pl-2 z-20 transition group disabled:pointer-events-none"
                  title={t('epubPrevPage', locale)}
                >
                  <div className="p-2 rounded-full bg-black/40 text-white backdrop-blur-xs group-hover:scale-110 transition">
                    <ChevronLeft className="w-5 h-5" />
                  </div>
                </button>

                <button
                  onClick={goToNext}
                  disabled={currentChapterIndex >= totalChapters - 1 && currentPageIndex >= totalSpreadPages - 1}
                  className="absolute inset-y-0 right-0 w-16 hover:bg-black/5 dark:hover:bg-white/5 opacity-0 hover:opacity-100 flex items-center justify-end pr-2 z-20 transition group disabled:pointer-events-none"
                  title={t('epubNextPage', locale)}
                >
                  <div className="p-2 rounded-full bg-black/40 text-white backdrop-blur-xs group-hover:scale-110 transition">
                    <ChevronRight className="w-5 h-5" />
                  </div>
                </button>
              </div>

              {/* 底部翻页控制器 */}
              <div
                className={`w-full ${maxWidthClass} h-12 flex items-center justify-between px-2 sm:px-4 text-xs select-none`}
              >
                <button
                  onClick={goToPrev}
                  disabled={currentChapterIndex <= 0 && currentPageIndex <= 0}
                  className="px-3 py-1.5 rounded-lg border flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none transition"
                  style={{ borderColor: themeStyles.border }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>上一页</span>
                </button>

                <div className="flex items-center gap-2 font-mono text-[11px] opacity-70">
                  <span>
                    第 {currentChapterIndex + 1}/{totalChapters} 章 · 页码 {currentPageIndex + 1}/{totalSpreadPages}
                  </span>
                  <span>·</span>
                  <span>进度 {readingProgress}%</span>
                </div>

                <button
                  onClick={goToNext}
                  disabled={currentChapterIndex >= totalChapters - 1 && currentPageIndex >= totalSpreadPages - 1}
                  className="px-3 py-1.5 rounded-lg border flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white border-transparent disabled:opacity-30 disabled:pointer-events-none transition shadow-xs"
                >
                  <span>下一页</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            /* ====================================================================
               连续流式滚动模式 (Continuous Flow Scroll Mode - 全书无缝纵向连滚)
               ==================================================================== */
            <div
              ref={continuousScrollContainerRef}
              onScroll={handleContinuousScroll}
              className="w-full h-full overflow-y-auto overflow-x-hidden flex flex-col items-center px-3 sm:px-6 relative scroll-smooth"
            >
              <article className={`w-full ${maxWidthClass} transition-all duration-200 py-4 select-text`}>
                {book?.chapters.map((chapter, idx) => (
                  <section
                    key={chapter.id || `chapter-section-${idx}`}
                    id={`epub-chapter-node-${idx}`}
                    data-chapter-index={idx}
                    className="epub-chapter-section py-8 first:pt-2"
                  >
                    {/* 章节过桥分割线 (第一章后呈现) */}
                    {idx > 0 && (
                      <div className="my-14 flex items-center justify-center gap-4 select-none opacity-40 hover:opacity-75 transition">
                        <div className="h-px bg-current flex-1" />
                        <div className="flex items-center gap-2 text-[11px] font-mono tracking-widest uppercase px-3.5 py-1 rounded-full border border-current/20 bg-black/5 dark:bg-white/5">
                          <BookOpen className="w-3.5 h-3.5 text-blue-500" />
                          <span>Chapter {idx + 1}</span>
                        </div>
                        <div className="h-px bg-current flex-1" />
                      </div>
                    )}

                    {/* 章节标题头 */}
                    <div className="mb-6 pb-4 border-b flex items-baseline justify-between" style={{ borderColor: themeStyles.border }}>
                      <div>
                        <div className="text-[11px] font-mono opacity-50 uppercase tracking-widest mb-1.5 flex items-center gap-2">
                          <span>Chapter {idx + 1} of {totalChapters}</span>
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                          {chapter.title}
                        </h2>
                      </div>
                      <span className="text-xs font-mono opacity-30 font-medium shrink-0 ml-4">
                        #{idx + 1}
                      </span>
                    </div>

                    {/* 章节 HTML 正文渲染 */}
                    <div
                      className="epub-rendered-content leading-relaxed"
                      data-chapter-index={idx}
                      style={{
                        fontSize: `${settings.fontSize}px`,
                        lineHeight: settings.lineHeight,
                        textAlign: settings.textAlign,
                      }}
                      dangerouslySetInnerHTML={{ __html: chapter.htmlContent }}
                    />
                  </section>
                ))}

                {/* 全书完结装帧卡片 */}
                {book && (
                  <div
                    className="mt-16 mb-20 p-8 rounded-2xl border text-center select-none"
                    style={{ borderColor: themeStyles.border, background: 'rgba(125, 125, 125, 0.05)' }}
                  >
                    <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold mb-1">{book.metadata.title || '全书阅读完毕'}</h3>
                    <p className="text-xs opacity-60 mb-6 font-mono">
                      {book.metadata.creator ? `作者：${book.metadata.creator} · ` : ''}全书共 {totalChapters} 章节已全部载入
                    </p>
                    <div className="flex items-center justify-center gap-3">
                      <button
                        onClick={() => scrollToChapter(0, 'smooth')}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-2 transition shadow-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>回到书首重新阅读</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>

              {/* 连续滚动浮动状态与快捷跳章小工具栏 */}
              <div
                className="sticky bottom-4 z-20 px-4 py-2 rounded-full border shadow-lg backdrop-blur-md flex items-center gap-3 text-xs select-none"
                style={{
                  background: themeStyles.paper,
                  borderColor: themeStyles.border,
                }}
              >
                <button
                  onClick={goToPrev}
                  disabled={currentChapterIndex <= 0}
                  className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
                  title="上一章"
                  aria-label="上一章"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono text-[11px] opacity-75">
                  第 {currentChapterIndex + 1}/{totalChapters} 章 · {readingProgress}%
                </span>
                <button
                  onClick={goToNext}
                  disabled={currentChapterIndex >= totalChapters - 1}
                  className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
                  title="下一章"
                  aria-label="下一章"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </main>
        {selectedText && (
          <div
            className="absolute z-50 flex items-center gap-1 rounded-lg border p-1 shadow-xl backdrop-blur-md"
            style={{
              left: selectedText.left,
              top: selectedText.top,
              background: themeStyles.paper,
              borderColor: themeStyles.border,
            }}
          >
            <button
              onClick={() => createAnnotation('highlight', selectedText)}
              className="px-2 py-1 rounded text-xs flex items-center gap-1 hover:bg-amber-500/15 text-amber-600"
              title="标记选中文本"
            >
              <Highlighter className="w-3.5 h-3.5" />
              划线
            </button>
            <button
              onClick={() => createAnnotation('note', selectedText)}
              className="px-2 py-1 rounded text-xs flex items-center gap-1 hover:bg-blue-500/15"
              title="为选中文本添加笔记"
            >
              <StickyNote className="w-3.5 h-3.5" />
              笔记
            </button>
            <button
              onClick={() => setSelectedText(null)}
              className="p-1 rounded opacity-60 hover:opacity-100"
              aria-label="关闭选中文本工具栏"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 注入流式排版专属样式 (字体、段落首行缩进、引用、表格与防冲突隔离) */}
      <style>{`
        .epub-chapter-section {
          content-visibility: auto;
          contain-intrinsic-size: 1px 800px;
        }
        .epub-rendered-content {
          font-family: ${fontFamilyCss};
          orphans: 2;
          widows: 2;
          text-rendering: optimizeLegibility;
          -webkit-font-smoothing: antialiased;
          color: var(--ov-text) !important;
        }
        .epub-rendered-content mark.epub-saved-annotation {
          color: inherit;
          background: rgba(250, 204, 21, 0.4);
          border-radius: 2px;
          padding: 0 1px;
        }
        .epub-rendered-content p,
        .epub-rendered-content div:not(.callout),
        .epub-rendered-content span,
        .epub-rendered-content li,
        .epub-rendered-content dd,
        .epub-rendered-content dt,
        .epub-rendered-content section,
        .epub-rendered-content article {
          color: var(--ov-text);
        }
        .epub-rendered-content p {
          margin-top: 0;
          margin-bottom: 0.85em;
          text-indent: ${settings.textIndent ? '2em' : '0'};
          word-break: break-word;
          overflow-wrap: break-word;
          line-height: inherit;
        }
        .epub-rendered-content h1,
        .epub-rendered-content h2,
        .epub-rendered-content h3,
        .epub-rendered-content h4,
        .epub-rendered-content h5,
        .epub-rendered-content h6 {
          color: var(--ov-text) !important;
          font-weight: 700;
          margin-top: 1.2em;
          margin-bottom: 0.5em;
          line-height: 1.35;
          text-indent: 0 !important;
          break-after: avoid-column;
          page-break-after: avoid;
          break-inside: avoid-column;
        }
        .epub-rendered-content h1 { font-size: 1.8em; }
        .epub-rendered-content h2 { font-size: 1.5em; }
        .epub-rendered-content h3 { font-size: 1.25em; }
        .epub-rendered-content a {
          color: var(--ov-accent) !important;
          text-decoration: underline;
          text-underline-offset: 2px;
        }
        .epub-rendered-content a:hover {
          opacity: 0.8;
        }
        .epub-rendered-content strong,
        .epub-rendered-content b {
          font-weight: 700;
          color: var(--ov-text) !important;
        }
        .epub-rendered-content ul,
        .epub-rendered-content ol {
          margin-left: 1.5em;
          margin-bottom: 1em;
          text-indent: 0 !important;
          color: var(--ov-text);
        }
        .epub-rendered-content li {
          margin-bottom: 0.35em;
          text-indent: 0 !important;
        }
        .epub-rendered-content ul { list-style-type: disc; }
        .epub-rendered-content ol { list-style-type: decimal; }
        .epub-rendered-content blockquote {
          border-left: 3px solid var(--ov-accent);
          background: var(--ov-quote-bg, rgba(125, 125, 125, 0.08));
          color: var(--ov-text);
          opacity: 0.95;
          padding: 0.5em 1em;
          margin: 1em 0;
          font-style: italic;
          text-indent: 0 !important;
          break-inside: avoid-column;
          page-break-inside: avoid;
          border-radius: 0 4px 4px 0;
        }
        .epub-rendered-content img {
          max-width: 100% !important;
          max-height: 80% !important;
          object-fit: contain;
          margin: 1em auto;
          display: block;
          border-radius: 6px;
          break-inside: avoid-column;
          page-break-inside: avoid;
        }
        .epub-rendered-content code {
          padding: 0.15em 0.35em;
          background: var(--ov-inline-code-bg, rgba(125, 125, 125, 0.15));
          color: var(--ov-inline-code-color, var(--ov-accent)) !important;
          border-radius: 4px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
          font-size: 0.9em;
        }
        .epub-rendered-content pre {
          padding: 0.85em;
          background: var(--ov-code-bg, rgba(125, 125, 125, 0.12));
          color: var(--ov-text) !important;
          border: 1px solid var(--ov-border);
          border-radius: 6px;
          overflow-x: auto;
          margin-bottom: 1em;
          text-indent: 0 !important;
          break-inside: avoid-column;
          page-break-inside: avoid;
        }
        .epub-rendered-content pre code {
          background: transparent;
          color: inherit !important;
          padding: 0;
        }
        .epub-rendered-content table {
          width: 100%;
          border-collapse: collapse;
          margin: 1.25em 0;
          break-inside: avoid-column;
          page-break-inside: avoid;
          color: var(--ov-text);
        }
        .epub-rendered-content th,
        .epub-rendered-content td {
          border: 1px solid var(--ov-border);
          padding: 0.4em 0.6em;
          text-align: left;
          color: var(--ov-text);
        }
        .epub-rendered-content th {
          background: var(--ov-table-th, rgba(125, 125, 125, 0.1));
          font-weight: 600;
        }
        .epub-rendered-content hr {
          border: none;
          border-top: 1px solid var(--ov-border);
          margin: 1.5em 0;
        }
      `}</style>
    </div>
  );
};
