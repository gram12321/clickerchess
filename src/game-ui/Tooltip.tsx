import { cloneElement, isValidElement, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './tooltip.css';

type Side = 'top' | 'bottom' | 'left' | 'right';

export function Tooltip({ children, content, className, side = 'top', focusable = false, ariaHidden, label, interactiveChild = false }: {
  children: ReactNode;
  content: ReactNode;
  className?: string;
  side?: Side;
  /** Opt in when the icon itself needs to be reachable by keyboard. */
  focusable?: boolean;
  /** Preserve accessibility when wrapping meaningful, non-focusable text. */
  ariaHidden?: boolean;
  /** Attach the tooltip description to a focusable child such as a button. */
  interactiveChild?: boolean;
  /** Accessible label when the wrapper itself is the keyboard trigger. */
  label?: string;
}) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; side: Side }>();
  const open = hovered || focused;
  const describedChild = interactiveChild && isValidElement(children)
    ? cloneElement(children as ReactElement<{ 'aria-describedby'?: string }>, {
      'aria-describedby': [
        (children as ReactElement<{ 'aria-describedby'?: string }>).props['aria-describedby'],
        open ? id : undefined,
      ].filter(Boolean).join(' ') || undefined,
    })
    : children;

  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tooltipRef.current) return;
    const updatePosition = () => {
      const gap = 9;
      const margin = 8;
      const anchor = anchorRef.current?.getBoundingClientRect();
      const tooltip = tooltipRef.current?.getBoundingClientRect();
      if (!anchor || !tooltip) return;
      const fits = {
        top: anchor.top >= tooltip.height + gap + margin,
        bottom: anchor.bottom + tooltip.height + gap <= window.innerHeight - margin,
        left: anchor.left >= tooltip.width + gap + margin,
        right: anchor.right + tooltip.width + gap <= window.innerWidth - margin,
      };
      const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
      const actualSide = fits[side] ? side : fits[opposite[side]] ? opposite[side] : side;
      const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
      let top = anchor.top + anchor.height / 2 - tooltip.height / 2;
      let left = anchor.left + anchor.width / 2 - tooltip.width / 2;
      if (actualSide === 'top') top = anchor.top - tooltip.height - gap;
      else if (actualSide === 'bottom') top = anchor.bottom + gap;
      else if (actualSide === 'left') left = anchor.left - tooltip.width - gap;
      else left = anchor.right + gap;
      top = clamp(top, margin, window.innerHeight - tooltip.height - margin);
      left = clamp(left, margin, window.innerWidth - tooltip.width - margin);
      setPosition({ top, left, side: actualSide });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, side]);

  useLayoutEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHovered(false);
        setFocused(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return <>
    <span
      ref={anchorRef}
      className={className ? `tooltip-anchor ${className}` : 'tooltip-anchor'}
      aria-hidden={ariaHidden ?? (!focusable && !interactiveChild)}
      aria-label={focusable ? label ?? (typeof content === 'string' ? content : undefined) : undefined}
      aria-describedby={open && !interactiveChild ? id : undefined}
      tabIndex={focusable ? 0 : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >{describedChild}</span>
    {open && createPortal(
      <div
        ref={tooltipRef}
        id={id}
        className="display-tooltip"
        data-side={position?.side ?? side}
        role="tooltip"
        style={position ? { top: position.top, left: position.left } : { visibility: 'hidden', top: 0, left: 0 }}
      >{content}</div>,
      document.body,
    )}
  </>;
}
