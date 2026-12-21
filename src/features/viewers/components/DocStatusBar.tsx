/**
 * OmniView 文档底部状态栏
 * 常驻展示字数、章节数、阅读进度、搜索匹配数、缩放比等文档指标
 */
import React from 'react';
import { Locale, t } from '../../../shared/lib/i18n';

interface DocStatusBarProps {
  /** 文档总字/词数（CJK 字数 + 英文/数字词数） */
  wordCount: number;
  /** 可选：中文/CJK 字符数（用于悬浮详情展示） */
  cjkChars?: number;
  /** 可选：英文/数字词数（用于悬浮详情展示） */
  latinWords?: number;
  /** 可选：正文非空白字符数（用于悬浮详情展示） */
  charCount?: number;
  /** 可选：按中英混排精确估算的阅读时间（分钟） */
  readingMinutes?: number;
  /** 章节数 */
  sectionCount: number;
  /** 阅读进度 0-100 */
  readingProgress: number;
  /** 搜索激活时的当前匹配索引（-1 表示未搜索） */
  activeMatchIndex: number;
  /** 搜索总匹配数 */
  matchCount: number;
  /** 当前搜索文本（非空则显示搜索态） */
  searchText: string;
  /** 页面缩放 */
  zoom: number;
  /** 字号 */
  fontSize: number;
  /** 内容宽度模式 */
  contentWidth: string;
  /** 多语言 */
  locale?: Locale;
}

/** 估算阅读时间（中文 400字/分钟，英文 250词/分钟；空文档为 0 分钟） */
function estimateReadingTime(wordCount: number, locale?: string): number {
  if (wordCount <= 0) return 0;
  const wpm = locale === 'en-US' ? 250 : 400;
  return Math.max(1, Math.ceil(wordCount / wpm));
}

export const DocStatusBar: React.FC<DocStatusBarProps> = ({
  wordCount,
  cjkChars,
  latinWords,
  charCount,
  readingMinutes,
  sectionCount,
  readingProgress,
  activeMatchIndex,
  matchCount,
  searchText,
  zoom,
  fontSize,
  contentWidth,
  locale = 'zh-CN',
}) => {
  const isSearchActive = searchText.trim().length > 0;
  const readingMin =
    typeof readingMinutes === 'number' ? readingMinutes : estimateReadingTime(wordCount, locale);
  const zoomPct = Math.round(zoom * 100);

  const hasBreakdown =
    typeof cjkChars === 'number' && typeof latinWords === 'number';
  const wordCountTooltip = hasBreakdown
    ? locale === 'en-US'
      ? `Word count: ${wordCount.toLocaleString()} (CJK: ${cjkChars.toLocaleString()} · Words: ${latinWords.toLocaleString()}${typeof charCount === 'number' ? ` · Chars: ${charCount.toLocaleString()}` : ''})`
      : `字数统计：${wordCount.toLocaleString()} 词/字（中文/CJK ${cjkChars.toLocaleString()} 字 · 英文/数字 ${latinWords.toLocaleString()} 词${typeof charCount === 'number' ? ` · 正文字符 ${charCount.toLocaleString()}` : ''}）`
    : undefined;

  const widthLabel: Record<string, string> = {
    narrow: locale === 'en-US' ? '720px' : '窄版 720px',
    standard: locale === 'en-US' ? '880px' : '标准 880px',
    wide: locale === 'en-US' ? '1180px' : '全景 1180px',
    full: locale === 'en-US' ? 'Full' : '自适应铺满',
    a4: locale === 'en-US' ? 'A4 (210mm)' : 'A4 纸张排版',
  };

  return (
    <div className="doc-status-bar">
      {/* Left: doc stats */}
      <div className="doc-status-left">
        <span className="doc-status-item" title={wordCountTooltip}>
          <span className="doc-status-value">{wordCount.toLocaleString()}</span>
          <span className="doc-status-label">{t('wordsCount', locale)}</span>
        </span>
        <span className="doc-status-sep">·</span>
        <span className="doc-status-item">
          <span className="doc-status-value">{sectionCount}</span>
          <span className="doc-status-label">{t('chapters', locale)}</span>
        </span>
        <span className="doc-status-sep">·</span>
        <span className="doc-status-item" title={t('readingTime', locale)}>
          <span className="doc-status-value">{readingMin}</span>
          <span className="doc-status-label">{t('minutes', locale)}</span>
        </span>
      </div>

      {/* Center: search match indicator (only when searching) */}
      {isSearchActive && (
        <div className="doc-status-center">
          {matchCount === 0 ? (
            <span className="doc-status-no-match">{t('noMatches', locale)}</span>
          ) : (
            <span className="doc-status-match">
              <span className="doc-status-value">{activeMatchIndex + 1}</span>
              <span className="doc-status-sep">/</span>
              <span className="doc-status-value">{matchCount}</span>
              <span className="doc-status-label">{locale === 'en-US' ? 'matches' : '匹配'}</span>
            </span>
          )}
        </div>
      )}

      {/* Right: zoom / width / progress */}
      <div className="doc-status-right">
        {zoom !== 1 && (
          <>
            <span className="doc-status-item">
              <span className="doc-status-value">{zoomPct}%</span>
              <span className="doc-status-label">{t('zoomLabel', locale)}</span>
            </span>
            <span className="doc-status-sep">·</span>
          </>
        )}
        <span className="doc-status-item">
          <span className="doc-status-value">{fontSize}px</span>
        </span>
        <span className="doc-status-sep">·</span>
        <span className="doc-status-item">
          <span className="doc-status-value">{widthLabel[contentWidth] || contentWidth}</span>
        </span>
        <span className="doc-status-sep">·</span>
        <span className="doc-status-item">
          <span className="doc-status-value">{readingProgress}%</span>
        </span>
      </div>
    </div>
  );
};
