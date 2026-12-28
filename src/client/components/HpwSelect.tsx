import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface SelectOption {
  value: string;
  label: string;
  group?: string;
  dotColor?: string;
  icon?: string;
}

interface HpwSelectProps {
  value: string;
  options: SelectOption[];
  variant?: 'default' | 'compact' | 'pill';
  extraClass?: string;
  align?: 'left' | 'right';
  tip?: string;
  onChange: (value: string) => void;
}

export const HpwSelect: React.FC<HpwSelectProps> = ({
  value,
  options,
  variant = 'default',
  extraClass = '',
  align = 'left',
  tip,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [positioned, setPositioned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; minWidth: number }>({
    top: 0,
    left: 0,
    minWidth: 138,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const current = options.find((o) => o.value === value) ?? options[0] ?? { value: '', label: '' };

  useLayoutEffect(() => {
    if (!open) {
      setPositioned(false);
      return;
    }

    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;

    // 同步在首次绘制前测量包含块偏移（如 backdrop-filter 遮罩），测量时临时关闭动画避免 scale 影响 getBoundingClientRect
    menu.style.animation = 'none';
    menu.style.transform = 'none';
    menu.style.top = '0px';
    menu.style.left = '0px';
    const rect = trigger.getBoundingClientRect();
    const minWidth = Math.max(138, rect.width);
    menu.style.minWidth = `${minWidth}px`;

    const originRect = menu.getBoundingClientRect();
    const cbLeft = originRect.left;
    const cbTop = originRect.top;

    let top = rect.bottom + 6;
    if (top + originRect.height > window.innerHeight - 10) {
      top = Math.max(10, rect.top - originRect.height - 6);
    }
    let left = align === 'right' ? rect.right - originRect.width : rect.left;
    if (left + originRect.width > window.innerWidth - 10) {
      left = window.innerWidth - originRect.width - 10;
    }
    if (left < 10) left = 10;

    const finalTop = top - cbTop;
    const finalLeft = left - cbLeft;
    menu.style.top = `${finalTop}px`;
    menu.style.left = `${finalLeft}px`;
    menu.style.animation = '';
    menu.style.transform = '';
    menu.style.visibility = 'visible';

    setPos({ top: finalTop, left: finalLeft, minWidth });
    setPositioned(true);
  }, [open, align, options.length]);

  useEffect(() => {
    if (!open) return;

    const handleDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', handleDown);
    document.addEventListener('keydown', handleKey);
    document.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, align]);

  const variantClass =
    variant === 'compact' ? 'is-compact' : variant === 'pill' ? 'is-pill' : '';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`hpw-select-trigger ${variantClass} ${extraClass} ${open ? 'is-open' : ''}`}
        data-tip={tip}
        onClick={() => {
          setOpen((prev) => !prev);
        }}
      >
        <span className="hpw-select-label">
          {current.dotColor ? (
            <span className="hpw-select-dot" style={{ background: current.dotColor }} />
          ) : null}
          {current.icon ? <span>{current.icon}</span> : null}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {current.label}
          </span>
        </span>
        <span className="hpw-select-caret" aria-hidden="true">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </span>
      </button>

      {open ? (
        <div
          ref={menuRef}
          className="hpw-select-menu"
          role="listbox"
          style={{
            top: pos.top,
            left: pos.left,
            minWidth: pos.minWidth,
            maxWidth: 'calc(100vw - 20px)',
            visibility: positioned ? 'visible' : 'hidden',
          }}
        >
          {options.map((opt, idx) => {
            const active = opt.value === value;
            const prevGroup = idx > 0 ? options[idx - 1].group : undefined;
            const showGroupHeader = Boolean(opt.group && opt.group !== prevGroup);
            return (
              <React.Fragment key={opt.value}>
                {showGroupHeader ? (
                  <div
                    className={`hpw-select-group-label ${idx > 0 ? 'has-divider' : ''}`}
                    role="presentation"
                  >
                    {opt.group}
                  </div>
                ) : null}
                <button
                  type="button"
                  className={`hpw-select-option ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    setOpen(false);
                    onChange(opt.value);
                  }}
                >
                  <span className="hpw-select-option-left">
                    {opt.dotColor ? (
                      <span className="hpw-select-dot" style={{ background: opt.dotColor }} />
                    ) : null}
                    {opt.icon ? <span>{opt.icon}</span> : null}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {opt.label}
                    </span>
                  </span>
                  <span>{active ? '✓' : ''}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      ) : null}
    </>
  );
};
