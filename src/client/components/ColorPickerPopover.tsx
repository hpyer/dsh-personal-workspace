import React, { useEffect, useRef, useState } from 'react';
import { CAT_PALETTE } from '../utils';

interface ColorTriggerProps {
  color: string;
  tip?: string;
  onChange: (color: string) => void;
}

export const ColorPickerTrigger: React.FC<ColorTriggerProps> = ({
  color,
  tip,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const position = () => {
      const t = triggerRef.current;
      const p = popRef.current;
      if (!t || !p) return;
      const rect = t.getBoundingClientRect();
      const popRect = p.getBoundingClientRect();
      let top = rect.bottom + 6;
      if (top + popRect.height > window.innerHeight - 10) {
        top = Math.max(10, rect.top - popRect.height - 6);
      }
      let left = rect.left;
      if (left + popRect.width > window.innerWidth - 10) {
        left = window.innerWidth - popRect.width - 10;
      }
      setPos({ top, left });
    };

    requestAnimationFrame(position);

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="hpw-color-trigger"
        data-tip={tip}
        onClick={(e) => {
          e.stopPropagation();
          if (!open && triggerRef.current) {
            const rect = triggerRef.current.getBoundingClientRect();
            setPos({ top: rect.bottom + 6, left: rect.left });
          }
          setOpen((v) => !v);
        }}
      >
        <span className="hpw-color-trigger-dot" style={{ background: color }} />
      </button>

      {open ? (
        <div
          ref={popRef}
          className="hpw-color-popover"
          style={{ top: pos.top, left: pos.left }}
        >
          <div className="hpw-color-popover-title">选择分类配色</div>
          <div className="hpw-color-swatches">
            {CAT_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                className={`hpw-swatch ${color.toLowerCase() === c ? 'is-selected' : ''}`}
                style={{ background: c }}
                data-tip={c}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(c);
                  setOpen(false);
                }}
              />
            ))}
            <label className="hpw-swatch-custom" data-tip="自定义颜色（调色盘）">
              <input
                type="color"
                value={color}
                onChange={(e) => onChange(e.target.value)}
              />
            </label>
          </div>
        </div>
      ) : null}
    </>
  );
};
