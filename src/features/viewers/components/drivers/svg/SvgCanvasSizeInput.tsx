import React, { useRef, useState } from 'react';

export interface SvgCanvasSizeInputProps {
  readonly value: number;
  readonly label: string;
  readonly title?: string;
  readonly className?: string;
  readonly onCommit: (value: number) => void;
}

const MIN_SIZE = 16;
const MAX_SIZE = 8192;

export const SvgCanvasSizeInput: React.FC<SvgCanvasSizeInputProps> = ({
  value,
  label,
  title,
  className,
  onCommit,
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const discardOnBlurRef = useRef(false);
  const currentValue = Math.round(value);

  const commitDraft = () => {
    if (discardOnBlurRef.current) {
      discardOnBlurRef.current = false;
      setDraft(null);
      return;
    }

    if (draft !== null && draft.trim() !== '') {
      const parsed = Number(draft);
      if (Number.isFinite(parsed)) {
        const next = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(parsed)));
        if (next !== currentValue) onCommit(next);
      }
    }
    setDraft(null);
  };

  return (
    <input
      type="number"
      min={MIN_SIZE}
      max={MAX_SIZE}
      step={1}
      aria-label={label}
      title={title}
      value={draft ?? String(currentValue)}
      className={className}
      onFocus={(event) => {
        if (draft === null) setDraft(event.currentTarget.value);
      }}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={commitDraft}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          discardOnBlurRef.current = true;
          setDraft(null);
          event.currentTarget.blur();
        }
      }}
    />
  );
};
