import React from 'react';
import { PanelTopOpen } from 'lucide-react';

interface DiagramCompactTriggerProps {
  onExpand: () => void;
  title?: string;
  label?: string;
}

export const DiagramCompactTrigger: React.FC<DiagramCompactTriggerProps> = ({
  onExpand,
  title = '展开图表工具栏',
  label = '工具栏',
}) => {
  return (
    <div
      data-clipboard-ignore="true"
      className="diagram-compact-trigger ov-clipboard-ignore no-print absolute top-2 right-2 z-20 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-hover:pointer-events-auto"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onExpand();
        }}
        className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border border-[var(--ov-border)] bg-[var(--ov-surface-header,var(--ov-surface))] text-[var(--ov-text-secondary)] hover:text-[var(--ov-text)] hover:border-[var(--ov-accent)] hover:bg-[var(--ov-surface-hover)] shadow-sm backdrop-blur-md transition cursor-pointer"
        style={{
          borderColor: 'var(--ov-border)',
          backgroundColor: 'color-mix(in srgb, var(--ov-surface-header, var(--ov-surface)) 92%, transparent)',
          color: 'var(--ov-text)',
          boxShadow: 'var(--ov-shadow, 0 2px 8px rgba(0, 0, 0, 0.18))',
        }}
        title={title}
        aria-label={title}
      >
        <PanelTopOpen className="w-3.5 h-3.5" style={{ color: 'var(--ov-accent)' }} />
        <span>{label}</span>
      </button>
    </div>
  );
};
