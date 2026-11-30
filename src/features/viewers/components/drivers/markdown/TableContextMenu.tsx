/**
 * OmniView Markdown 表格右键快捷上下文菜单 (TableContextMenu)
 * 支持右键在指定行/列插入或删除行列、重命名表头，以及复制整列 (邮件富文本/纯文本/Markdown)、单元格、整行与整表
 * 使用 React Portal 脱离局部层叠上下文，并具备视口智能边界自适应与无障碍键盘支持
 * 作者: 周赞
 */
import React, { useEffect, useRef, useState, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Mail,
  Copy,
  FileSpreadsheet,
  FileText,
  Rows,
  Sparkles,
  Columns,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Locale, t } from '../../../../../shared/lib/i18n';

export interface TableContextMenuProps {
  isOpen: boolean;
  x: number;
  y: number;
  colIdx: number;
  colName: string;
  cellText?: string;
  rowIdx?: number;
  isHeader?: boolean;
  totalRows?: number;
  totalCols?: number;
  locale?: Locale;
  onClose: () => void;
  onCopyColumnEmail: () => void;
  onCopyColumnData: () => void;
  onCopyColumnWithHeader: () => void;
  onCopyColumnMarkdown: () => void;
  onCopyCell?: () => void;
  onCopyRow?: () => void;
  onCopyFullTable?: () => void;
  onInsertRowAbove?: () => void;
  onInsertRowBelow?: () => void;
  onInsertColLeft?: () => void;
  onInsertColRight?: () => void;
  onRenameHeader?: () => void;
  onDeleteRow?: () => void;
  onDeleteCol?: () => void;
}

export const TableContextMenu: React.FC<TableContextMenuProps> = ({
  isOpen,
  x,
  y,
  colIdx,
  colName,
  cellText,
  rowIdx,
  isHeader = false,
  totalCols,
  locale = 'zh-CN',
  onClose,
  onCopyColumnEmail,
  onCopyColumnData,
  onCopyColumnWithHeader,
  onCopyColumnMarkdown,
  onCopyCell,
  onCopyRow,
  onCopyFullTable,
  onInsertRowAbove,
  onInsertRowBelow,
  onInsertColLeft,
  onInsertColRight,
  onRenameHeader,
  onDeleteRow,
  onDeleteCol,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [adjustedPos, setAdjustedPos] = useState<{ x: number; y: number }>({ x, y });

  const hasStructureActions = Boolean(
    onInsertRowAbove ||
      onInsertRowBelow ||
      onInsertColLeft ||
      onInsertColRight ||
      onRenameHeader ||
      onDeleteRow ||
      onDeleteCol
  );
  const canDeleteCol = Boolean(onDeleteCol && (totalCols === undefined || totalCols > 1));

  // 视口边界溢出防护计算
  useLayoutEffect(() => {
    if (!isOpen) return;
    const menuEl = menuRef.current;
    const menuWidth = menuEl ? menuEl.offsetWidth || 256 : 256;
    const menuHeight = menuEl ? menuEl.offsetHeight || (hasStructureActions ? 480 : 310) : 360;

    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let targetX = x;
    let targetY = y;

    if (targetX + menuWidth > viewportW - 12) {
      targetX = Math.max(12, viewportW - menuWidth - 12);
    }
    if (targetY + menuHeight > viewportH - 12) {
      targetY = Math.max(12, viewportH - menuHeight - 12);
    }

    setAdjustedPos({ x: targetX, y: targetY });
  }, [isOpen, x, y, hasStructureActions, isHeader, rowIdx, colIdx]);

  // 全局事件监听 (ESC 键退出、滚轮或外部点击关闭)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const handleWheel = () => {
      onClose();
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const coordBadge = isHeader
    ? `Header · C${colIdx + 1}`
    : rowIdx !== undefined
    ? `R${rowIdx + 1} · C${colIdx + 1}`
    : `Col ${colIdx + 1}`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('tableContextMenuTitle', locale)}
      className="fixed inset-0 z-[99999] pointer-events-auto bg-transparent select-none"
      onContextMenu={e => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={menuRef}
        data-ov-table-context-menu="true"
        style={{
          left: `${adjustedPos.x}px`,
          top: `${adjustedPos.y}px`,
          backgroundColor: 'var(--ov-surface, #1e1e2e)',
          borderColor: 'var(--ov-border, rgba(255, 255, 255, 0.12))',
          boxShadow: '0 12px 32px -4px rgba(0, 0, 0, 0.38), 0 4px 12px rgba(0, 0, 0, 0.22)',
          color: 'var(--ov-text, #cdd6f4)',
        }}
        className="fixed min-w-[252px] max-w-[330px] max-h-[85vh] overflow-y-auto rounded-lg border py-1.5 shadow-2xl backdrop-blur-md text-xs font-sans animate-in fade-in zoom-in-95 duration-100 z-[100000]"
        onClick={e => e.stopPropagation()}
      >
        {/* 顶部标题栏：显示当前所选列名与行列坐标 */}
        <div
          className="px-3 py-1.5 border-b mb-1 flex items-center justify-between gap-2"
          style={{
            borderColor: 'var(--ov-border, rgba(255, 255, 255, 0.1))',
            backgroundColor: 'var(--ov-surface-header, rgba(255, 255, 255, 0.03))',
          }}
        >
          <div className="flex items-center gap-1.5 overflow-hidden">
            <Columns className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ov-accent, #38bdf8)' }} />
            <span className="font-semibold truncate max-w-[165px]" title={colName}>
              {colName}
            </span>
          </div>
          <span
            className="text-[10px] font-mono px-1.5 py-0.2 rounded border shrink-0"
            style={{
              color: 'var(--ov-accent, #38bdf8)',
              borderColor: 'var(--ov-border)',
              backgroundColor: 'var(--ov-surface-hover, rgba(56, 189, 248, 0.1))',
            }}
          >
            {coordBadge}
          </span>
        </div>

        {/* 行列结构编辑动作组（仅可编辑 Markdown 表格呈现） */}
        {hasStructureActions && (
          <>
            <div
              className="px-3 py-0.5 text-[10px] font-medium uppercase tracking-wider"
              style={{ color: 'var(--ov-text-muted)' }}
            >
              {t('tableStructureEditSection', locale)}
            </div>
            <div className="px-1 space-y-0.5">
              {!isHeader && rowIdx !== undefined && onInsertRowAbove && (
                <button
                  type="button"
                  data-table-action="insert-row-above"
                  onClick={() => {
                    onInsertRowAbove();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
                >
                  <ArrowUp className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ov-accent, #38bdf8)' }} />
                  <span>{t('tableInsertRowAbove', locale)}</span>
                </button>
              )}

              {onInsertRowBelow && (
                <button
                  type="button"
                  data-table-action={isHeader ? 'insert-row-first' : 'insert-row-below'}
                  onClick={() => {
                    onInsertRowBelow();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
                >
                  <ArrowDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ov-accent, #38bdf8)' }} />
                  <span>{isHeader ? t('tableInsertRowFirst', locale) : t('tableInsertRowBelow', locale)}</span>
                </button>
              )}

              {onInsertColLeft && (
                <button
                  type="button"
                  data-table-action="insert-col-left"
                  onClick={() => {
                    onInsertColLeft();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ov-success, #34d399)' }} />
                  <span>{t('tableInsertColLeft', locale)}</span>
                </button>
              )}

              {onInsertColRight && (
                <button
                  type="button"
                  data-table-action="insert-col-right"
                  onClick={() => {
                    onInsertColRight();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
                >
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ov-success, #34d399)' }} />
                  <span>{t('tableInsertColRight', locale)}</span>
                </button>
              )}

              {isHeader && onRenameHeader && (
                <button
                  type="button"
                  data-table-action="rename-header"
                  onClick={() => {
                    onRenameHeader();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ov-warning, #fbbf24)' }} />
                  <span>{t('tableRenameCol', locale)}</span>
                </button>
              )}

              {!isHeader && rowIdx !== undefined && onDeleteRow && (
                <button
                  type="button"
                  data-table-action="delete-row"
                  onClick={() => {
                    onDeleteRow();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))]"
                  style={{ color: 'var(--ov-danger, #f87171)' }}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('tableDeleteRow', locale)}</span>
                </button>
              )}

              {canDeleteCol && (
                <button
                  type="button"
                  data-table-action="delete-col"
                  onClick={() => {
                    onDeleteCol?.();
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))]"
                  style={{ color: 'var(--ov-danger, #f87171)' }}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('tableDeleteCol', locale)}</span>
                </button>
              )}
            </div>

            <div
              className="my-1.5 border-t"
              style={{ borderColor: 'var(--ov-border, rgba(255, 255, 255, 0.08))' }}
            />
          </>
        )}

        {/* 核心动作组 1: 邮件与列复制操作 */}
        <div className="px-1 space-y-0.5">
          {/* 1. 邮件富文本格式复制 */}
          <button
            type="button"
            onClick={() => {
              onCopyColumnEmail();
              onClose();
            }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left transition-colors group hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
          >
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
              <span className="font-medium">{t('tableCopyColEmail', locale)}</span>
            </div>
            <span className="text-[10px] px-1.5 py-0.2 rounded font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {t('recommendedEmail', locale)}
            </span>
          </button>

          {/* 2. 纯数据复制 (换行分隔，适合粘贴至 Excel / 终端) */}
          <button
            type="button"
            onClick={() => {
              onCopyColumnData();
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
          >
            <Copy className="w-3.5 h-3.5 text-cyan-400" />
            <span>{t('tableCopyColData', locale)}</span>
          </button>

          {/* 3. 复制本列 (含表头) */}
          <button
            type="button"
            onClick={() => {
              onCopyColumnWithHeader();
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
          >
            <FileText className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('tableCopyColWithHeader', locale)}</span>
          </button>

          {/* 4. 复制本列为 Markdown 表格 */}
          <button
            type="button"
            onClick={() => {
              onCopyColumnMarkdown();
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span>{t('tableCopyColMarkdown', locale)}</span>
          </button>
        </div>

        {/* 分割线 */}
        <div
          className="my-1.5 border-t"
          style={{ borderColor: 'var(--ov-border, rgba(255, 255, 255, 0.08))' }}
        />

        {/* 辅助操作组 2: 单元格与整行/整表操作 */}
        <div className="px-1 space-y-0.5">
          {/* 单个单元格复制 */}
          {cellText !== undefined && onCopyCell && (
            <button
              type="button"
              onClick={() => {
                onCopyCell();
                onClose();
              }}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
            >
              <div className="flex items-center gap-2 truncate pr-2">
                <Copy className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="truncate">{t('tableCopyCell', locale)}</span>
              </div>
              <span className="text-[10px] text-[var(--ov-text-muted)] font-mono truncate max-w-[80px]">
                "{cellText}"
              </span>
            </button>
          )}

          {/* 复制整行 */}
          {rowIdx !== undefined && onCopyRow && (
            <button
              type="button"
              onClick={() => {
                onCopyRow();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
            >
              <Rows className="w-3.5 h-3.5 text-orange-400" />
              <span>{t('tableCopyRow', locale)}</span>
            </button>
          )}

          {/* 复制整张表格为富文本 (直贴 Word / Excel) */}
          {onCopyFullTable && (
            <button
              type="button"
              onClick={() => {
                onCopyFullTable();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors hover:bg-[var(--ov-surface-hover,rgba(255,255,255,0.08))] text-[var(--ov-text)]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t('tableCopyRich', locale)}</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
