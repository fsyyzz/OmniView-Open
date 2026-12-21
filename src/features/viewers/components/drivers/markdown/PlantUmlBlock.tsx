/**
 * Markdown PlantUML 架构图渲染组件 (纯图标 + 悬浮提示 + 多语言支持 + 实时即时编译)
 */
import React from 'react';
import {
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Code,
  Eye,
  ExternalLink,
  Image as ImageIcon,
  RefreshCw,
  PanelTopClose,
} from 'lucide-react';
import { DiagramCompactTrigger } from './DiagramCompactTrigger';
import { Locale, t } from '../../../../../shared/lib/i18n';
import { copySvgOrImageToClipboard } from '../../../../../shared/lib/copyImageHelper';
import { getPlantUmlSvgUrl, getPlantUmlPngUrl, hasRenderablePlantUmlCode, withPlantUmlCacheBust } from '../../../../../shared/lib/plantuml';
import { analyzePlantUmlError } from '../../../lib/diagramDiagnostics';
import { DiagramDiagnosticCard } from '../../common/DiagramDiagnosticCard';
import { ExternalBadgePill } from '../../common/ExternalBadgePill';
import { persistentPlantUmlCache, makeDeterministicCacheKey } from '../../../lib/diagramCache';
import { ThemeId } from '../../../../../shared/types';

interface PlantUmlBlockProps {
  id: string;
  code: string;
  startLine?: number;
  endLine?: number;
  svgUrl?: string;
  isCopied: boolean;
  viewMode: 'visual' | 'code';
  zoom: number;
  editedCode: string;
  isDarkTheme?: boolean;
  theme?: ThemeId;
  onChangeEditedCode: (val: string) => void;
  onSetViewMode: (mode: 'visual' | 'code') => void;
  onZoomChange: (delta: number) => void;
  onResetZoom: () => void;
  onOpenLightbox: (payload?: { content?: string; url?: string }) => void;
  onReRender: () => void;
  onCopy: () => void;
  onOpenSourceAtLine?: (line: number) => void;
  externalFile?: string;
  eagerLoad?: boolean;
  locale?: Locale;
}

export const PlantUmlBlock: React.FC<PlantUmlBlockProps> = ({
  id,
  code,
  startLine,
  endLine,
  svgUrl,
  isCopied,
  viewMode,
  zoom,
  editedCode,
  isDarkTheme = true,
  theme,
  onChangeEditedCode,
  onSetViewMode,
  onZoomChange,
  onResetZoom,
  onOpenLightbox,
  onReRender,
  onCopy,
  onOpenSourceAtLine,
  externalFile,
  eagerLoad = false,
  locale = 'zh-CN',
}) => {
  const [hasError, setHasError] = React.useState<boolean>(false);
  const [renderNonce, setRenderNonce] = React.useState(0);
  const [isCopiedImage, setIsCopiedImage] = React.useState<boolean>(false);
  const [isCopyingImage, setIsCopyingImage] = React.useState<boolean>(false);
  const [isToolbarExpanded, setIsToolbarExpanded] = React.useState<boolean>(false);
  const activeCode = editedCode !== undefined ? editedCode : code;
  const canRender = hasRenderablePlantUmlCode(activeCode);

  // 解析并对齐当前激活主题标识 (支持 14 大渲染主题独立调色盘)
  const activeThemeId = theme || (isDarkTheme ? 'dark' : 'light');

  // 1. 确定性复合缓存键 (版本升级至 v3，正交绑定 activeThemeId)
  const cacheKey = React.useMemo(() => {
    if (!canRender) return '';
    return makeDeterministicCacheKey('plantuml:v3', activeCode, activeThemeId, 'svg');
  }, [canRender, activeCode, activeThemeId]);

  // 2. 离线缓存数据状态 (内存同步快照优先)
  const [cachedSvg, setCachedSvg] = React.useState<string | null>(() => {
    if (!cacheKey) return null;
    return persistentPlantUmlCache.getSync(cacheKey) || null;
  });

  const activeSvgUrl = canRender ? withPlantUmlCacheBust(getPlantUmlSvgUrl(activeCode, undefined, activeThemeId), renderNonce) : '';
  const activePngUrl = canRender ? withPlantUmlCacheBust(getPlantUmlPngUrl(activeCode, undefined, activeThemeId), renderNonce) : '';

  // 3. 核心修复：当 cacheKey / theme 改变时，立即重置并探测缓存，严防跨主题脏快照导致主题联动失效
  React.useEffect(() => {
    if (!canRender || !cacheKey) {
      setCachedSvg(null);
      return;
    }

    const syncHit = persistentPlantUmlCache.getSync(cacheKey) || null;
    setCachedSvg(syncHit);

    let isCancelled = false;
    persistentPlantUmlCache.get(cacheKey).then((cached) => {
      if (!isCancelled) {
        setCachedSvg(cached || null);
        setHasError(false);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [cacheKey, canRender]);

  React.useEffect(() => {
    setHasError(false);
    setRenderNonce(n => n + 1);
  }, [activeCode, activeThemeId]);

  // 4. 远程加载成功后，静默拉取 SVG 源码沉淀到 IndexedDB 离线缓存池
  const handleRemoteSvgLoad = React.useCallback(async () => {
    if (!cacheKey || cachedSvg || !activeSvgUrl) return;
    try {
      const resp = await fetch(activeSvgUrl);
      if (resp.ok) {
        const text = await resp.text();
        if (text && text.includes('<svg')) {
          setCachedSvg(text);
          await persistentPlantUmlCache.set(cacheKey, text, 'svg');
        }
      }
    } catch {
      // 离线环境静默忽略
    }
  }, [cacheKey, cachedSvg, activeSvgUrl]);

  // 5. 优先使用本地离线 Data URI 保证断网秒开
  const effectiveImgSrc = React.useMemo(() => {
    if (cachedSvg) {
      return `data:image/svg+xml;utf8,${encodeURIComponent(cachedSvg)}`;
    }
    return activeSvgUrl;
  }, [cachedSvg, activeSvgUrl]);

  const handleCopyImage = async () => {
    if (!canRender || isCopyingImage) return;
    setIsCopyingImage(true);
    // 优先尝试直接请求 PNG URL，如果不可用自动通过 SVG 转 Canvas 栅格化
    const targetUrl = activePngUrl || effectiveImgSrc;
    const success = await copySvgOrImageToClipboard(targetUrl, true, '#ffffff');
    setIsCopyingImage(false);
    if (success) {
      setIsCopiedImage(true);
      setTimeout(() => setIsCopiedImage(false), 2000);
    }
  };

  return (
    <div
      id={id}
      data-theme={theme}
      data-source-line={startLine}
      data-source-end-line={endLine}
      className={`markdown-diagram markdown-diagram-plantuml group relative ${isToolbarExpanded ? 'is-toolbar-open' : ''}`}
      style={{
        backgroundColor: 'var(--ov-surface)',
        borderColor: 'var(--ov-border)',
        color: 'var(--ov-text)',
      }}
    >
      {/* 默认折叠微型展开胶囊 */}
      {!isToolbarExpanded && viewMode !== 'code' && (
        <DiagramCompactTrigger
          onExpand={() => setIsToolbarExpanded(true)}
          title={t('expandDiagramToolbar', locale)}
          label={t('expandDiagramToolbar', locale)}
        />
      )}

      {/* Card Header Toolbar: 悬浮 Overlay 纯图标设计 */}
      <div className={`diagram-header ${viewMode === 'code' ? 'is-code' : ''}`}>
        <div className="flex items-center gap-2 font-mono text-purple-400">
          <span className="inline-block w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
          <span className="font-semibold">{t('plantUmlTitle', locale)}</span>
          {startLine && onOpenSourceAtLine && (
            <button
              onClick={() => onOpenSourceAtLine(startLine)}
              className="text-[10px] text-slate-400 hover:text-purple-400 transition-colors font-mono"
              title={t('openSourceAtLine', locale).replace('{line}', String(startLine))}
            >
              L{startLine}
            </button>
          )}
          {viewMode === 'visual' && (
            <span className="text-slate-400 text-[11px]">({Math.round(zoom * 100)}%)</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* View Mode Toggle */}
          <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-750 mr-1">
            <button
              onClick={() => onSetViewMode('visual')}
              className={`p-1.5 rounded transition ${
                viewMode === 'visual'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title={t('previewTooltip', locale)}
              aria-label={t('preview', locale)}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSetViewMode('code')}
              className={`p-1.5 rounded transition ${
                viewMode === 'code'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title={t('codeTooltip', locale)}
              aria-label={t('code', locale)}
            >
              <Code className="w-3.5 h-3.5" />
            </button>
          </div>

          {viewMode === 'visual' ? (
            <>
              <button
                onClick={() => onZoomChange(-0.2)}
                className="p-1 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded transition"
                title={t('zoomOut', locale)}
                aria-label={t('zoomOut', locale)}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onZoomChange(0.2)}
                className="p-1 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded transition"
                title={t('zoomIn', locale)}
                aria-label={t('zoomIn', locale)}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onResetZoom}
                className="px-1.5 py-0.5 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded text-[10px] transition font-mono"
                title={t('zoomReset', locale)}
              >
                1:1
              </button>
              <button
                onClick={() => onOpenLightbox(cachedSvg ? { content: cachedSvg } : { url: activeSvgUrl })}
                className="p-1 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded transition"
                title={t('fullScreen', locale)}
                aria-label={t('fullScreen', locale)}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <div className="h-3 w-px bg-slate-700 mx-0.5" />
              <button
                onClick={handleCopyImage}
                disabled={isCopyingImage}
                className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded transition"
                title={isCopiedImage ? t('imageCopied', locale) : t('copyImage', locale)}
                aria-label={t('copyImage', locale)}
              >
                {isCopiedImage ? (
                  <Check className="w-3.5 h-3.5 text-green-400" />
                ) : isCopyingImage ? (
                  <RefreshCw className="w-3.5 h-3.5 text-purple-400 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-purple-400" />
                )}
              </button>
              <a
                href={activeSvgUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded transition"
                title={t('highResImage', locale)}
                aria-label={t('highResImage', locale)}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </>
          ) : (
            <span
              className={`text-[11px] font-mono px-1 flex items-center gap-1 ${
                cachedSvg ? 'text-emerald-400' : 'text-purple-400/80'
              }`}
              title={cachedSvg ? '本地 IndexedDB 离线持久化快照已就绪 (断网无忧)' : '在线实时渲染中'}
            >
              {cachedSvg ? '⚡ 离线就绪' : '⚡ Live'}
            </span>
          )}

          <div className="h-3 w-px bg-slate-700 mx-0.5" />

          {/* Copy Button */}
          <button
            onClick={onCopy}
            className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded transition"
            title={isCopied ? t('copied', locale) : t('copyCode', locale)}
            aria-label={t('copyCode', locale)}
          >
            {isCopied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          {/* 收起工具栏 */}
          {viewMode !== 'code' && (
            <button
              type="button"
              onClick={() => setIsToolbarExpanded(false)}
              className="p-1 rounded hover:bg-[var(--ov-surface-hover)] transition cursor-pointer text-slate-400 hover:text-slate-200 ml-0.5"
              title={t('collapseDiagramToolbar', locale)}
              aria-label={t('collapseDiagramToolbar', locale)}
            >
              <PanelTopClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* PlantUML Body */}
      {viewMode === 'visual' ? (
        <div
          className="p-2.5 overflow-x-auto flex justify-center items-center bg-[var(--ov-diagram-canvas-bg,transparent)] min-h-[100px] cursor-zoom-in"
          onDoubleClick={(e) => {
            if (!hasError && canRender) {
              e.stopPropagation();
              onOpenLightbox(cachedSvg ? { content: cachedSvg } : { url: activeSvgUrl });
            }
          }}
          title={canRender && !hasError ? t('fullScreen', locale) : undefined}
        >
          {hasError ? (
            <DiagramDiagnosticCard
              diagnostic={analyzePlantUmlError(
                activeCode,
                'PlantUML 渲染服务无响应或网络异常 (Network / Render Server Error)',
                startLine,
                endLine,
                locale
              )}
              locale={locale}
              isRestored={!hasError && activeCode !== code}
              onApplyQuickFix={(fixed) => onChangeEditedCode(fixed)}
              onOpenSourceAtLine={onOpenSourceAtLine}
              onToggleCodeView={() => onSetViewMode('code')}
              onReRender={() => {
                setHasError(false);
                setRenderNonce(n => n + 1);
                onReRender();
              }}
            />
          ) : !canRender ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              暂无可渲染的 PlantUML 内容（空图会被显示成白点，已拦截）
            </div>
          ) : (
            <div
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
              className="transition-transform duration-150 flex justify-center items-center max-w-full cursor-zoom-in"
              onDoubleClick={(e) => {
                e.stopPropagation();
                onOpenLightbox(cachedSvg ? { content: cachedSvg } : { url: activeSvgUrl });
              }}
              title={t('fullScreen', locale)}
            >
              <img
                key={effectiveImgSrc}
                src={effectiveImgSrc}
                alt="PlantUML Diagram"
                className="max-w-full h-auto max-h-[550px] object-contain rounded shadow-xs p-1.5"
                loading={eagerLoad ? 'eager' : 'lazy'}
                onLoad={handleRemoteSvgLoad}
                onError={() => {
                  if (!cachedSvg) {
                    setHasError(true);
                  }
                }}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 bg-slate-950">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2 font-mono">
            <span>{t('editDiagramSource', locale)}:</span>
            <span>{activeCode.split('\n').length} {t('linesCode', locale)}</span>
          </div>
          <textarea
            value={activeCode}
            onChange={e => onChangeEditedCode(e.target.value)}
            spellCheck={false}
            rows={Math.min(18, Math.max(5, activeCode.split('\n').length + 1))}
            className="w-full p-3.5 bg-slate-900 border border-slate-800 rounded-lg text-purple-300 font-mono text-xs leading-relaxed outline-none focus:border-purple-500 transition resize-y"
          />
        </div>
      )}

      <ExternalBadgePill externalFile={externalFile} />
    </div>
  );
};
