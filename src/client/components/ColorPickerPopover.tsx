import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  const [positioned, setPositioned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPositioned(false);
      return;
    }

    const t = triggerRef.current;
    const p = popRef.current;
    if (!t || !p) return;

    // 同步测量包含块偏移（应对模态框 transform / backdrop-filter 导致 fixed 坐标系偏移）
    p.style.animation = 'none';
    p.style.transform = 'none';
    p.style.top = '0px';
    p.style.left = '0px';

    const rect = t.getBoundingClientRect();
    const originRect = p.getBoundingClientRect();
    const cbLeft = originRect.left;
    const cbTop = originRect.top;

    let top = rect.bottom + 6;
    if (top + originRect.height > window.innerHeight - 10) {
      top = Math.max(10, rect.top - originRect.height - 6);
    }
    let left = rect.left;
    if (left + originRect.width > window.innerWidth - 10) {
      left = window.innerWidth - originRect.width - 10;
    }
    if (left < 10) left = 10;

    const finalTop = top - cbTop;
    const finalLeft = left - cbLeft;
    p.style.top = `${finalTop}px`;
    p.style.left = `${finalLeft}px`;
    p.style.animation = '';
    p.style.transform = '';
    p.style.visibility = 'visible';

    setPos({ top: finalTop, left: finalLeft });
    setPositioned(true);
  }, [open]);

  useEffect(() => {
    if (!open) return;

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
    const onScroll = (e: Event) => {
      if (popRef.current && e.target instanceof Node && popRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('scroll', onScroll, true);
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
          setOpen((v) => !v);
        }}
      >
        <span className="hpw-color-trigger-dot" style={{ background: color }} />
      </button>

      {open ? (
        <div
          ref={popRef}
          className="hpw-color-popover"
          style={{
            top: pos.top,
            left: pos.left,
            visibility: positioned ? 'visible' : 'hidden',
          }}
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
