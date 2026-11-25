import React, { useRef } from 'react';
import {
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  ArrowUpToLine,
  ArrowUp,
  ArrowDown,
  ArrowDownToLine,
  Group,
  Ungroup,
  CopyPlus,
  Trash2,
  Lock,
  Unlock,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  BookmarkPlus,
  Focus,
} from 'lucide-react';
import {
  ExcalidrawDefaultStyle,
  PC_STROKE_PALETTE,
  PC_FILL_PALETTE,
  PC_TEXT_PALETTE,
  AlignmentAction,
  AlignmentTargetMode,
  LayerOrderAction,
  getElementBounds,
} from './excalidrawStudioEngine';

export interface ExcalidrawRightInspectorProps {
  isZh: boolean;
  selectedElements: any[];
  boundTextElement?: any | null;
  totalElementCount?: number;
  containingFrameName?: string | null;
  alignTargetMode?: AlignmentTargetMode;
  onAlignTargetModeChange?: (mode: AlignmentTargetMode) => void;
  defaultStyle: ExcalidrawDefaultStyle;
  onUpdateDefaultStyle: (patch: Partial<ExcalidrawDefaultStyle>) => void;
  onUpdateSelectedProps: (patch: Record<string, any>) => void;
  onUpdateSelectedGeometry: (geom: Partial<{ x: number; y: number; width: number; height: number; angleDeg: number }>) => void;
  onAlign: (action: AlignmentAction) => void;
  onLayerOrder: (action: LayerOrderAction) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSaveAsStencil: () => void;
  canvasBgColor: string;
  onCanvasBgColorChange: (color: string) => void;
}

export const ExcalidrawRightInspector: React.FC<ExcalidrawRightInspectorProps> = ({
  isZh,
  selectedElements,
  boundTextElement = null,
  totalElementCount = 0,
  containingFrameName = null,
  alignTargetMode = 'auto',
  onAlignTargetModeChange,
  defaultStyle,
  onUpdateDefaultStyle,
  onUpdateSelectedProps,
  onUpdateSelectedGeometry,
  onAlign,
  onLayerOrder,
  onGroup,
  onUngroup,
  onDuplicate,
  onDelete,
  onSaveAsStencil,
  canvasBgColor,
  onCanvasBgColorChange,
}) => {
  const hasSelection = selectedElements.length > 0;
  const primary = selectedElements[0] || null;
  const primaryBounds = primary ? getElementBounds(primary) : null;

  const currentStroke = hasSelection ? (primary.strokeColor || defaultStyle.strokeColor) : defaultStyle.strokeColor;
  const currentFill = hasSelection ? (primary.backgroundColor || 'transparent') : defaultStyle.backgroundColor;
  const currentFillStyle = hasSelection ? (primary.fillStyle || 'hachure') : defaultStyle.fillStyle;
  const isBlankFill = !currentFill || currentFill === 'transparent' || currentFill === 'none' || currentFillStyle === 'none';

  const lastFillColorRef = useRef<string>('#dbeafe');
  const lastFillStyleRef = useRef<'hachure' | 'cross-hatch' | 'solid'>('hachure');
  if (currentFill && currentFill !== 'transparent' && currentFill !== 'none') {
    lastFillColorRef.current = currentFill;
  }
  if (currentFillStyle === 'hachure' || currentFillStyle === 'cross-hatch' || currentFillStyle === 'solid') {
    lastFillStyleRef.current = currentFillStyle;
  }

  const currentStrokeWidth = hasSelection ? (primary.strokeWidth ?? 2) : defaultStyle.strokeWidth;
  const currentStrokeStyle = hasSelection ? (primary.strokeStyle || 'solid') : defaultStyle.strokeStyle;
  const currentRoughness = hasSelection ? (primary.roughness ?? 1) : defaultStyle.roughness;
  const currentRoundness = hasSelection ? Boolean(primary.roundness) : defaultStyle.roundness;
  const currentOpacity = hasSelection ? (primary.opacity ?? 100) : defaultStyle.opacity;
  const currentTextColor = hasSelection
    ? primary.type === 'text'
      ? primary.strokeColor || defaultStyle.textColor
      : boundTextElement?.strokeColor || primary.textColor || (primary.type === 'frame' ? primary.strokeColor : null) || defaultStyle.textColor
    : defaultStyle.textColor;
  const currentFontSize = hasSelection
    ? boundTextElement?.fontSize || primary.fontSize || defaultStyle.fontSize
    : defaultStyle.fontSize;
  const currentTextAlign = hasSelection
    ? boundTextElement?.textAlign || primary.textAlign || defaultStyle.textAlign
    : defaultStyle.textAlign;
  const currentVerticalAlign: 'top' | 'middle' | 'bottom' = hasSelection
    ? boundTextElement?.verticalAlign ||
      primary.verticalAlign ||
      (primary.type === 'text' && !primary.containerId ? 'top' : defaultStyle.verticalAlign)
    : defaultStyle.verticalAlign;
  const isLocked = hasSelection && selectedElements.every((el) => Boolean(el.locked));
  const hasGroup = hasSelection && selectedElements.some((el) => Array.isArray(el.groupIds) && el.groupIds.length > 0);

  const applyStylePatch = (patch: Record<string, any>) => {
    if (hasSelection) {
      onUpdateSelectedProps(patch);
    }
    onUpdateDefaultStyle(patch as Partial<ExcalidrawDefaultStyle>);
  };

  const handleSelectFillColor = (color: string) => {
    if (color === 'transparent') {
      applyStylePatch({ backgroundColor: 'transparent', fillStyle: 'none' });
      return;
    }
    lastFillColorRef.current = color;
    const nextFillStyle = currentFillStyle === 'none' ? lastFillStyleRef.current : currentFillStyle;
    applyStylePatch({ backgroundColor: color, fillStyle: nextFillStyle });
  };

  const handleSelectFillStyle = (styleId: 'none' | 'hachure' | 'cross-hatch' | 'solid') => {
    if (styleId === 'none') {
      applyStylePatch({ fillStyle: 'none', backgroundColor: 'transparent' });
      return;
    }
    lastFillStyleRef.current = styleId;
    const nextBg =
      !currentFill || currentFill === 'transparent' || currentFill === 'none'
        ? lastFillColorRef.current
        : currentFill;
    applyStylePatch({ fillStyle: styleId, backgroundColor: nextBg });
  };

  const effectiveSingleMode: 'frame' | 'canvas' | 'content' =
    containingFrameName && alignTargetMode !== 'canvas' && alignTargetMode !== 'content'
      ? 'frame'
      : alignTargetMode === 'content' && totalElementCount >= 2
      ? 'content'
      : 'canvas';
  const effectiveMultiMode: 'selection' | 'canvas' = alignTargetMode === 'canvas' ? 'canvas' : 'selection';

  return (
    <div
      style={{
        backgroundColor: 'var(--ov-surface)',
        borderLeftColor: 'var(--ov-border)',
        color: 'var(--ov-text)',
      }}
      className="w-64 flex-shrink-0 border-l flex flex-col h-full select-none overflow-y-auto z-10"
    >
      {/* 标题栏 */}
      <div
        style={{
          backgroundColor: 'var(--ov-surface-header)',
          borderBottomColor: 'var(--ov-border)',
        }}
        className="px-3 py-2 border-b flex items-center justify-between"
      >
        <span className="text-xs font-semibold">
          {hasSelection
            ? isZh
              ? `已选中 (${selectedElements.length})`
              : `Selected (${selectedElements.length})`
            : isZh
            ? '画笔默认样式与画布'
            : 'Default Brush & Canvas'}
        </span>
        {hasSelection && primary && (
          <span
            style={{ color: 'var(--ov-accent)' }}
            className="text-[10px] font-mono uppercase tracking-wider"
          >
            {primary.type}
          </span>
        )}
      </div>

      <div className="p-3 space-y-4 text-xs">
        {/* 1. 图形位置对齐与等距分布 (单选/多选均可用：靠左/右/上/下/居中) */}
        {hasSelection && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
                {isZh ? '位置对齐' : 'Position & Align'}
              </span>
              {selectedElements.length >= 2 ? (
                <div
                  style={{
                    backgroundColor: 'var(--ov-surface-header)',
                    borderColor: 'var(--ov-border)',
                  }}
                  className="flex items-center p-0.5 rounded border text-[10px]"
                >
                  {(
                    [
                      { id: 'selection', labelZh: '选区', labelEn: 'Sel' },
                      { id: 'canvas', labelZh: '画布', labelEn: 'Canvas' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onAlignTargetModeChange?.(opt.id)}
                      style={{
                        backgroundColor:
                          effectiveMultiMode === opt.id ? 'color-mix(in srgb, var(--ov-accent) 20%, transparent)' : 'transparent',
                        color: effectiveMultiMode === opt.id ? 'var(--ov-accent)' : 'var(--ov-text-secondary)',
                      }}
                      className="px-1.5 py-0.5 rounded transition cursor-pointer"
                    >
                      {isZh ? opt.labelZh : opt.labelEn}
                    </button>
                  ))}
                </div>
              ) : containingFrameName ? (
                <div
                  style={{
                    backgroundColor: 'var(--ov-surface-header)',
                    borderColor: 'var(--ov-border)',
                  }}
                  className="flex items-center p-0.5 rounded border text-[10px]"
                >
                  {(
                    [
                      { id: 'frame', labelZh: '画框', labelEn: 'Frame' },
                      { id: 'canvas', labelZh: '画布', labelEn: 'Canvas' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onAlignTargetModeChange?.(opt.id)}
                      style={{
                        backgroundColor:
                          effectiveSingleMode === opt.id ? 'color-mix(in srgb, var(--ov-accent) 20%, transparent)' : 'transparent',
                        color: effectiveSingleMode === opt.id ? 'var(--ov-accent)' : 'var(--ov-text-secondary)',
                      }}
                      className="px-1.5 py-0.5 rounded transition cursor-pointer"
                      title={opt.id === 'frame' ? containingFrameName : undefined}
                    >
                      {isZh ? opt.labelZh : opt.labelEn}
                    </button>
                  ))}
                </div>
              ) : totalElementCount >= 2 ? (
                <div
                  style={{
                    backgroundColor: 'var(--ov-surface-header)',
                    borderColor: 'var(--ov-border)',
                  }}
                  className="flex items-center p-0.5 rounded border text-[10px]"
                >
                  {(
                    [
                      { id: 'canvas', labelZh: '画布', labelEn: 'Canvas' },
                      { id: 'content', labelZh: '全图', labelEn: 'All' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onAlignTargetModeChange?.(opt.id)}
                      style={{
                        backgroundColor:
                          effectiveSingleMode === opt.id ? 'color-mix(in srgb, var(--ov-accent) 20%, transparent)' : 'transparent',
                        color: effectiveSingleMode === opt.id ? 'var(--ov-accent)' : 'var(--ov-text-secondary)',
                      }}
                      className="px-1.5 py-0.5 rounded transition cursor-pointer"
                    >
                      {isZh ? opt.labelZh : opt.labelEn}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-[10px]" style={{ color: 'var(--ov-text-muted)' }}>
                  {isZh ? '相对画布' : 'To Canvas'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1">
              {[
                { id: 'align-left' as const, icon: AlignStartVertical, labelZh: '靠左', labelEn: 'Left' },
                { id: 'align-center' as const, icon: AlignCenterVertical, labelZh: '水平居中', labelEn: 'Center H' },
                { id: 'align-right' as const, icon: AlignEndVertical, labelZh: '靠右', labelEn: 'Right' },
                { id: 'align-top' as const, icon: AlignStartHorizontal, labelZh: '靠上', labelEn: 'Top' },
                { id: 'align-middle' as const, icon: AlignCenterHorizontal, labelZh: '垂直居中', labelEn: 'Center V' },
                { id: 'align-bottom' as const, icon: AlignEndHorizontal, labelZh: '靠下', labelEn: 'Bottom' },
              ].map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => onAlign(btn.id)}
                    style={{
                      backgroundColor: 'var(--ov-surface-header)',
                      borderColor: 'var(--ov-border)',
                    }}
                    className="flex items-center justify-center gap-1 py-1.5 px-1 rounded border text-[11px] hover:border-[var(--ov-accent)] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                    title={isZh ? btn.labelZh : btn.labelEn}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{isZh ? btn.labelZh : btn.labelEn}</span>
                  </button>
                );
              })}
            </div>

            <div className={`grid ${selectedElements.length >= 3 ? 'grid-cols-3' : 'grid-cols-1'} gap-1`}>
              <button
                type="button"
                disabled={isLocked}
                onClick={() => onAlign('align-center-both')}
                style={{
                  backgroundColor: 'var(--ov-surface-header)',
                  borderColor: 'var(--ov-border)',
                }}
                className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded border text-[11px] hover:border-[var(--ov-accent)] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                title={isZh ? '水平与垂直同时居中' : 'Center Horizontally & Vertically'}
              >
                <Focus className="w-3.5 h-3.5 shrink-0" />
                <span>{selectedElements.length >= 3 ? (isZh ? '正中' : 'Center') : isZh ? '水平垂直居中' : 'Center Both'}</span>
              </button>

              {selectedElements.length >= 3 && (
                <>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => onAlign('distribute-horizontal')}
                    style={{
                      backgroundColor: 'var(--ov-surface-header)',
                      borderColor: 'var(--ov-border)',
                    }}
                    className="flex items-center justify-center gap-1 py-1.5 px-1 rounded border text-[11px] hover:border-[var(--ov-accent)] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                    title={isZh ? '水平等距分布' : 'Distribute Horizontally'}
                  >
                    <AlignHorizontalDistributeCenter className="w-3.5 h-3.5 shrink-0" />
                    <span>{isZh ? '水平分布' : 'Dist H'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => onAlign('distribute-vertical')}
                    style={{
                      backgroundColor: 'var(--ov-surface-header)',
                      borderColor: 'var(--ov-border)',
                    }}
                    className="flex items-center justify-center gap-1 py-1.5 px-1 rounded border text-[11px] hover:border-[var(--ov-accent)] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                    title={isZh ? '垂直等距分布' : 'Distribute Vertically'}
                  >
                    <AlignVerticalDistributeCenter className="w-3.5 h-3.5 shrink-0" />
                    <span>{isZh ? '垂直分布' : 'Dist V'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* 2. 几何坐标与尺寸面板 (X / Y / W / H / Angle) */}
        {hasSelection && primaryBounds && (
          <div className="space-y-1.5">
            <div style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
              {isZh ? '几何坐标与尺寸' : 'Geometry & Size'}
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
              <label
                style={{
                  backgroundColor: 'var(--ov-bg)',
                  borderColor: 'var(--ov-border)',
                }}
                className="flex items-center justify-between px-2 py-1 rounded border"
              >
                <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[10px]">X</span>
                <input
                  type="number"
                  value={Math.round(primaryBounds.x)}
                  onChange={(e) => onUpdateSelectedGeometry({ x: Number(e.target.value) })}
                  style={{ color: 'var(--ov-text)' }}
                  className="w-16 text-right bg-transparent outline-none text-xs font-mono tabular-nums"
                />
              </label>
              <label
                style={{
                  backgroundColor: 'var(--ov-bg)',
                  borderColor: 'var(--ov-border)',
                }}
                className="flex items-center justify-between px-2 py-1 rounded border"
              >
                <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[10px]">Y</span>
                <input
                  type="number"
                  value={Math.round(primaryBounds.y)}
                  onChange={(e) => onUpdateSelectedGeometry({ y: Number(e.target.value) })}
                  style={{ color: 'var(--ov-text)' }}
                  className="w-16 text-right bg-transparent outline-none text-xs font-mono tabular-nums"
                />
              </label>
              <label
                style={{
                  backgroundColor: 'var(--ov-bg)',
                  borderColor: 'var(--ov-border)',
                }}
                className="flex items-center justify-between px-2 py-1 rounded border"
              >
                <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[10px]">W</span>
                <input
                  type="number"
                  min={8}
                  value={Math.round(primaryBounds.width)}
                  onChange={(e) => onUpdateSelectedGeometry({ width: Math.max(8, Number(e.target.value)) })}
                  style={{ color: 'var(--ov-text)' }}
                  className="w-16 text-right bg-transparent outline-none text-xs font-mono tabular-nums"
                />
              </label>
              <label
                style={{
                  backgroundColor: 'var(--ov-bg)',
                  borderColor: 'var(--ov-border)',
                }}
                className="flex items-center justify-between px-2 py-1 rounded border"
              >
                <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[10px]">H</span>
                <input
                  type="number"
                  min={8}
                  value={Math.round(primaryBounds.height)}
                  onChange={(e) => onUpdateSelectedGeometry({ height: Math.max(8, Number(e.target.value)) })}
                  style={{ color: 'var(--ov-text)' }}
                  className="w-16 text-right bg-transparent outline-none text-xs font-mono tabular-nums"
                />
              </label>
            </div>
          </div>
        )}

        {/* 3. 描边颜色 (Stroke Color) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
              {isZh ? '描边颜色' : 'Stroke Color'}
            </span>
            <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--ov-text-muted)' }}>
              {currentStroke}
            </span>
          </div>
          <div className="flex items-center flex-wrap gap-1.5">
            {PC_STROKE_PALETTE.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => applyStylePatch({ strokeColor: color })}
                style={{
                  backgroundColor: color,
                  borderColor: currentStroke === color ? 'var(--ov-accent)' : 'var(--ov-border)',
                  transform: currentStroke === color ? 'scale(1.12)' : 'scale(1)',
                }}
                className="w-5 h-5 rounded border-2 transition cursor-pointer"
                title={color}
              />
            ))}
            <input
              type="color"
              value={currentStroke.startsWith('#') ? currentStroke : '#3b82f6'}
              onChange={(e) => applyStylePatch({ strokeColor: e.target.value })}
              className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
              title={isZh ? '自定义描边色' : 'Custom Stroke Color'}
            />
          </div>
        </div>

        {/* 4. 背景填充色 (Background Color) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
              {isZh ? '背景填充' : 'Background Fill'}
            </span>
            <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--ov-text-muted)' }}>
              {isBlankFill ? (isZh ? '空白 (无填充)' : 'None') : currentFill}
            </span>
          </div>
          <div className="flex items-center flex-wrap gap-1.5">
            {PC_FILL_PALETTE.map((color) => {
              const isTransparentSwatch = color === 'transparent';
              const isActiveSwatch = isTransparentSwatch ? isBlankFill : !isBlankFill && currentFill === color;
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => handleSelectFillColor(color)}
                  style={{
                    backgroundColor: isTransparentSwatch ? 'var(--ov-bg)' : color,
                    backgroundImage: isTransparentSwatch
                      ? 'linear-gradient(45deg, rgba(148,163,184,0.22) 25%, transparent 25%, transparent 75%, rgba(148,163,184,0.22) 75%), linear-gradient(45deg, rgba(148,163,184,0.22) 25%, transparent 25%, transparent 75%, rgba(148,163,184,0.22) 75%)'
                      : undefined,
                    backgroundSize: isTransparentSwatch ? '6px 6px' : undefined,
                    backgroundPosition: isTransparentSwatch ? '0 0, 3px 3px' : undefined,
                    borderColor: isActiveSwatch ? 'var(--ov-accent)' : 'var(--ov-border)',
                    transform: isActiveSwatch ? 'scale(1.12)' : 'scale(1)',
                  }}
                  className="w-5 h-5 rounded border-2 transition cursor-pointer relative overflow-hidden"
                  title={
                    isTransparentSwatch
                      ? isZh
                        ? '空白 / 无填充 (透明)'
                        : 'Blank / Transparent'
                      : color === '#ffffff'
                      ? isZh
                        ? '纯白 (#ffffff)'
                        : 'White (#ffffff)'
                      : color
                  }
                >
                  {isTransparentSwatch && (
                    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 20 20">
                      <line x1="2" y1="18" x2="18" y2="2" stroke="#ef4444" strokeWidth="2" />
                    </svg>
                  )}
                </button>
              );
            })}
            <input
              type="color"
              value={currentFill.startsWith('#') ? currentFill : '#dbeafe'}
              onChange={(e) => handleSelectFillColor(e.target.value)}
              className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
              title={isZh ? '自定义填充色' : 'Custom Fill Color'}
            />
          </div>
        </div>

        {/* 5. 图形填充样式 (空白 / 斜线 / 网线 / 实心) */}
        <div className="space-y-1.5">
          <div style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
            {isZh ? '图形填充样式' : 'Fill Style'}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'none', labelZh: '空白', labelEn: 'Blank', titleZh: '空白 / 无填充 (透明)', titleEn: 'Blank / No Fill' },
                { id: 'hachure', labelZh: '斜线', labelEn: 'Hachure', titleZh: '斜线手绘填充', titleEn: 'Hachure Fill' },
                { id: 'cross-hatch', labelZh: '网线', labelEn: 'Cross', titleZh: '交叉网线填充', titleEn: 'Cross-Hatch Fill' },
                { id: 'solid', labelZh: '实心', labelEn: 'Solid', titleZh: '实心纯色填充', titleEn: 'Solid Fill' },
              ] as const
            ).map((item) => {
              const isActive = item.id === 'none' ? isBlankFill : !isBlankFill && currentFillStyle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectFillStyle(item.id)}
                  style={{
                    backgroundColor: isActive
                      ? 'color-mix(in srgb, var(--ov-accent) 18%, transparent)'
                      : 'var(--ov-surface-header)',
                    borderColor: isActive ? 'var(--ov-accent)' : 'var(--ov-border)',
                    color: isActive ? 'var(--ov-accent)' : 'var(--ov-text)',
                  }}
                  className="py-1 px-1 rounded border text-[11px] transition cursor-pointer whitespace-nowrap shrink-0"
                  title={isZh ? item.titleZh : item.titleEn}
                >
                  {isZh ? item.labelZh : item.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* 6. 描边粗细与线条样式 */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
              {isZh ? '线条粗细' : 'Stroke Width'}
            </div>
            <div className="grid grid-cols-3 gap-1 font-mono tabular-nums">
              {[1, 2, 4].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => applyStylePatch({ strokeWidth: w })}
                  style={{
                    backgroundColor:
                      currentStrokeWidth === w
                        ? 'color-mix(in srgb, var(--ov-accent) 18%, transparent)'
                        : 'var(--ov-surface-header)',
                    borderColor: currentStrokeWidth === w ? 'var(--ov-accent)' : 'var(--ov-border)',
                    color: currentStrokeWidth === w ? 'var(--ov-accent)' : 'var(--ov-text)',
                  }}
                  className="py-1 rounded border text-[11px] transition cursor-pointer"
                >
                  {w}px
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
              {isZh ? '边框虚实' : 'Stroke Style'}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[
                { id: 'solid', label: '───' },
                { id: 'dashed', label: '- -' },
                { id: 'dotted', label: '···' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => applyStylePatch({ strokeStyle: st.id })}
                  style={{
                    backgroundColor:
                      currentStrokeStyle === st.id
                        ? 'color-mix(in srgb, var(--ov-accent) 18%, transparent)'
                        : 'var(--ov-surface-header)',
                    borderColor: currentStrokeStyle === st.id ? 'var(--ov-accent)' : 'var(--ov-border)',
                    color: currentStrokeStyle === st.id ? 'var(--ov-accent)' : 'var(--ov-text)',
                  }}
                  className="py-1 rounded border text-[10px] font-mono transition cursor-pointer"
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 7. 手绘粗糙度 (Roughness 0 / 1 / 2) 与圆角开关 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
              {isZh ? '手绘糙度 (Roughness)' : 'Hand-Drawn Roughness'}
            </span>
            <button
              type="button"
              onClick={() => applyStylePatch({ roundness: currentRoundness ? null : { type: 3 } })}
              style={{
                color: currentRoundness ? 'var(--ov-accent)' : 'var(--ov-text-secondary)',
              }}
              className="text-[11px] hover:underline cursor-pointer"
            >
              {currentRoundness ? (isZh ? '✓ 圆角边框' : '✓ Rounded') : (isZh ? '直角边框' : 'Sharp Edge')}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {[
              { val: 0, labelZh: '精准几何', labelEn: 'Architect' },
              { val: 1, labelZh: '经典手绘', labelEn: 'Artist' },
              { val: 2, labelZh: '狂野涂鸦', labelEn: 'Cartoonist' },
            ].map((r) => (
              <button
                key={r.val}
                type="button"
                onClick={() => applyStylePatch({ roughness: r.val })}
                style={{
                  backgroundColor:
                    currentRoughness === r.val
                      ? 'color-mix(in srgb, var(--ov-accent) 18%, transparent)'
                      : 'var(--ov-surface-header)',
                  borderColor: currentRoughness === r.val ? 'var(--ov-accent)' : 'var(--ov-border)',
                  color: currentRoughness === r.val ? 'var(--ov-accent)' : 'var(--ov-text)',
                }}
                className="py-1 px-1.5 rounded border text-[11px] transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {isZh ? r.labelZh : r.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* 8. 字体颜色、字号与对齐方式 */}
        <div className="space-y-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
                {isZh ? '字体颜色' : 'Font Color'}
              </span>
              <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--ov-text-muted)' }}>
                {currentTextColor}
              </span>
            </div>
            <div className="flex items-center flex-wrap gap-1.5">
              {PC_TEXT_PALETTE.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => applyStylePatch({ textColor: color })}
                  style={{
                    backgroundColor: color,
                    borderColor: currentTextColor === color ? 'var(--ov-accent)' : 'var(--ov-border)',
                    transform: currentTextColor === color ? 'scale(1.12)' : 'scale(1)',
                  }}
                  className="w-5 h-5 rounded border-2 transition cursor-pointer"
                  title={color === '#ffffff' ? (isZh ? '纯白 (#ffffff)' : 'White (#ffffff)') : color}
                />
              ))}
              <input
                type="color"
                value={currentTextColor.startsWith('#') ? currentTextColor : '#1e293b'}
                onChange={(e) => applyStylePatch({ textColor: e.target.value })}
                className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                title={isZh ? '自定义字体颜色' : 'Custom Font Color'}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
              {isZh ? '文本字号与对齐' : 'Typography & Align'}
            </div>
            <div className="grid grid-cols-4 gap-1 font-mono tabular-nums">
              {[
                { size: 14, label: 'S' },
                { size: 16, label: 'M' },
                { size: 20, label: 'L' },
                { size: 28, label: 'XL' },
              ].map((f) => (
                <button
                  key={f.size}
                  type="button"
                  onClick={() => applyStylePatch({ fontSize: f.size })}
                  style={{
                    backgroundColor:
                      currentFontSize === f.size
                        ? 'color-mix(in srgb, var(--ov-accent) 18%, transparent)'
                        : 'var(--ov-surface-header)',
                    borderColor: currentFontSize === f.size ? 'var(--ov-accent)' : 'var(--ov-border)',
                    color: currentFontSize === f.size ? 'var(--ov-accent)' : 'var(--ov-text)',
                  }}
                  className="py-1 rounded border text-[11px] transition cursor-pointer"
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="space-y-1">
                <div style={{ color: 'var(--ov-text-muted)' }} className="text-[10px]">
                  {isZh ? '水平对齐' : 'Horizontal'}
                </div>
                <div className="grid grid-cols-3 gap-0.5">
                  {[
                    { align: 'left' as const, icon: AlignLeft, labelZh: '左对齐', labelEn: 'Align Left' },
                    { align: 'center' as const, icon: AlignCenter, labelZh: '水平居中', labelEn: 'Align Center' },
                    { align: 'right' as const, icon: AlignRight, labelZh: '右对齐', labelEn: 'Align Right' },
                  ].map((a) => {
                    const Icon = a.icon;
                    const active = currentTextAlign === a.align;
                    return (
                      <button
                        key={a.align}
                        type="button"
                        onClick={() => applyStylePatch({ textAlign: a.align })}
                        title={isZh ? a.labelZh : a.labelEn}
                        aria-label={isZh ? a.labelZh : a.labelEn}
                        style={{
                          backgroundColor: active
                            ? 'color-mix(in srgb, var(--ov-accent) 18%, transparent)'
                            : 'var(--ov-surface-header)',
                          borderColor: active ? 'var(--ov-accent)' : 'var(--ov-border)',
                          color: active ? 'var(--ov-accent)' : 'var(--ov-text)',
                        }}
                        className="flex items-center justify-center py-1.5 rounded border transition cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1">
                <div style={{ color: 'var(--ov-text-muted)' }} className="text-[10px]">
                  {isZh ? '垂直对齐' : 'Vertical'}
                </div>
                <div className="grid grid-cols-3 gap-0.5">
                  {[
                    { align: 'top' as const, icon: AlignVerticalJustifyStart, labelZh: '顶部对齐', labelEn: 'Align Top' },
                    { align: 'middle' as const, icon: AlignVerticalJustifyCenter, labelZh: '垂直居中', labelEn: 'Align Middle' },
                    { align: 'bottom' as const, icon: AlignVerticalJustifyEnd, labelZh: '底部对齐', labelEn: 'Align Bottom' },
                  ].map((v) => {
                    const Icon = v.icon;
                    const active = currentVerticalAlign === v.align;
                    return (
                      <button
                        key={v.align}
                        type="button"
                        onClick={() => applyStylePatch({ verticalAlign: v.align })}
                        title={isZh ? v.labelZh : v.labelEn}
                        aria-label={isZh ? v.labelZh : v.labelEn}
                        style={{
                          backgroundColor: active
                            ? 'color-mix(in srgb, var(--ov-accent) 18%, transparent)'
                            : 'var(--ov-surface-header)',
                          borderColor: active ? 'var(--ov-accent)' : 'var(--ov-border)',
                          color: active ? 'var(--ov-accent)' : 'var(--ov-text)',
                        }}
                        className="flex items-center justify-center py-1.5 rounded border transition cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 9. 透明度控制 */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
              {isZh ? '不透明度 (Opacity)' : 'Opacity'}
            </span>
            <span className="font-mono tabular-nums text-[11px]">{currentOpacity}%</span>
          </div>
          <input
            type="range"
            min={15}
            max={100}
            step={5}
            value={currentOpacity}
            onChange={(e) => applyStylePatch({ opacity: Number(e.target.value) })}
            className="w-full accent-[var(--ov-accent)] cursor-pointer"
          />
        </div>

        {/* 10. 选中图元的图层顺序与动作面板 */}
        {hasSelection ? (
          <div className="pt-2 border-t space-y-2.5" style={{ borderColor: 'var(--ov-border)' }}>
            <div className="space-y-1">
              <div style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
                {isZh ? '图层叠放次序 (Z-Order)' : 'Layer Order'}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'front' as const, icon: ArrowUpToLine, label: isZh ? '置顶' : 'Front' },
                  { id: 'forward' as const, icon: ArrowUp, label: isZh ? '上移' : 'Up' },
                  { id: 'backward' as const, icon: ArrowDown, label: isZh ? '下移' : 'Down' },
                  { id: 'back' as const, icon: ArrowDownToLine, label: isZh ? '置底' : 'Back' },
                ].map((l) => {
                  const Icon = l.icon;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onLayerOrder(l.id)}
                      style={{
                        backgroundColor: 'var(--ov-surface-header)',
                        borderColor: 'var(--ov-border)',
                      }}
                      className="flex flex-col items-center gap-0.5 py-1.5 rounded border hover:border-[var(--ov-accent)] transition cursor-pointer"
                      title={l.label}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="text-[10px] whitespace-nowrap">{l.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <div style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
                {isZh ? '快捷操作与资产沉淀' : 'Actions'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {selectedElements.length >= 2 && (
                  <button
                    type="button"
                    onClick={onGroup}
                    style={{
                      backgroundColor: 'var(--ov-surface-header)',
                      borderColor: 'var(--ov-border)',
                    }}
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded border hover:border-[var(--ov-accent)] transition cursor-pointer whitespace-nowrap"
                  >
                    <Group className="w-3.5 h-3.5" />
                    <span>{isZh ? '编组 (Ctrl+G)' : 'Group'}</span>
                  </button>
                )}
                {hasGroup && (
                  <button
                    type="button"
                    onClick={onUngroup}
                    style={{
                      backgroundColor: 'var(--ov-surface-header)',
                      borderColor: 'var(--ov-border)',
                    }}
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded border hover:border-[var(--ov-accent)] transition cursor-pointer whitespace-nowrap"
                  >
                    <Ungroup className="w-3.5 h-3.5" />
                    <span>{isZh ? '解组' : 'Ungroup'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onDuplicate}
                  style={{
                    backgroundColor: 'var(--ov-surface-header)',
                    borderColor: 'var(--ov-border)',
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded border hover:border-[var(--ov-accent)] transition cursor-pointer whitespace-nowrap"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  <span>{isZh ? '克隆 (Ctrl+D)' : 'Clone'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSelectedProps({ locked: !isLocked })}
                  style={{
                    backgroundColor: 'var(--ov-surface-header)',
                    borderColor: 'var(--ov-border)',
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded border hover:border-[var(--ov-accent)] transition cursor-pointer whitespace-nowrap"
                >
                  {isLocked ? <Unlock className="w-3.5 h-3.5 text-amber-400" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{isLocked ? (isZh ? '解锁' : 'Unlock') : (isZh ? '锁定' : 'Lock')}</span>
                </button>
                <button
                  type="button"
                  onClick={onSaveAsStencil}
                  style={{
                    backgroundColor: 'var(--ov-surface-header)',
                    borderColor: 'var(--ov-border)',
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded border hover:border-[var(--ov-accent)] transition cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" style={{ color: 'var(--ov-accent)' }} />
                  <span>{isZh ? '存为物料' : 'To Stencil'}</span>
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  style={{
                    backgroundColor: 'var(--ov-surface-header)',
                    borderColor: 'var(--ov-border)',
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded border text-red-400 hover:border-red-500 transition cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isZh ? '删除 (Del)' : 'Delete'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* 未选中任何图元时：展示画布底色设置与 PC 操作提示 */
          <div className="pt-2 border-t space-y-2.5" style={{ borderColor: 'var(--ov-border)' }}>
            <div className="space-y-1.5">
              <div style={{ color: 'var(--ov-text-secondary)' }} className="text-[11px] font-medium">
                {isZh ? '画布背景底色' : 'Canvas Background'}
              </div>
              <div className="flex items-center gap-1.5">
                {['#ffffff', '#f8fafc', '#fefce8', '#121212', '#0f172a', '#1e1b4b'].map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => onCanvasBgColorChange(bg)}
                    style={{
                      backgroundColor: bg,
                      borderColor: canvasBgColor === bg ? 'var(--ov-accent)' : 'var(--ov-border)',
                    }}
                    className="w-6 h-6 rounded border-2 transition cursor-pointer"
                    title={bg}
                  />
                ))}
              </div>
            </div>

            <div
              style={{
                backgroundColor: 'var(--ov-surface-header)',
                borderColor: 'var(--ov-border)',
                color: 'var(--ov-text-secondary)',
              }}
              className="p-2.5 rounded-lg border text-[11px] leading-relaxed space-y-1"
            >
              <div className="font-medium" style={{ color: 'var(--ov-text)' }}>
                {isZh ? 'PC 桌面高效操作提示' : 'PC Studio Tips'}
              </div>
              <div>• {isZh ? '双击任意形状可直接内联输入居中文字' : 'Double-click any shape to edit centered label'}</div>
              <div>• {isZh ? '使用箭头 (A) 靠近节点边缘可自动磁吸绑定' : 'Drag Arrow (A) near shape ports to bind'}</div>
              <div>• {isZh ? '按住 Space 键或鼠标中键可随时拖拽漫游画布' : 'Hold Space or Middle-Click to pan canvas'}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
