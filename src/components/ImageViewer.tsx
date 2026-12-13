'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import Icon from './Icon';

const MIN = 1;
const MAX = 8;
const STEP = 1.25;
const PAN_STEP = 60;

type View = { scale: number; x: number; y: number };
const FIT: View = { scale: 1, x: 0, y: 0 };

/**
 * An image on the item page that opens in a full-screen, zoomable viewer. Zoom with the buttons,
 * the mouse wheel, a pinch or a double click; drag or use the arrow keys to move around; + and -
 * zoom, 0 fits the image again and Escape closes. Focus goes back to the button that opened it.
 */
export default function ImageViewer({ src, alt, title }: { src: string; alt: string; title: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View>(FIT);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; scale: number } | null>(null);

  /** Keeps the picture from being dragged out of sight: it can move only as far as it overflows. */
  const clamp = useCallback((v: View): View => {
    const stage = stageRef.current;
    const img = imgRef.current;
    const scale = Math.min(MAX, Math.max(MIN, v.scale));
    if (!stage || !img) return { scale, x: 0, y: 0 };
    const maxX = Math.max(0, (img.offsetWidth * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * scale - stage.clientHeight) / 2);
    return { scale, x: Math.min(maxX, Math.max(-maxX, v.x)), y: Math.min(maxY, Math.max(-maxY, v.y)) };
  }, []);

  /** Zooms with `next(scale)`, keeping the point (px, py), measured from the stage centre, in place. */
  const zoom = useCallback(
    (next: (scale: number) => number, px = 0, py = 0) =>
      setView((v) => {
        const scale = Math.min(MAX, Math.max(MIN, next(v.scale)));
        const k = scale / v.scale;
        return clamp({ scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
      }),
    [clamp],
  );

  // React's wheel handler is passive, so the wheel listener is added by hand to be able to cancel scrolling.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    function onWheel(e: globalThis.WheelEvent) {
      e.preventDefault();
      const r = stage!.getBoundingClientRect();
      zoom((s) => s * (e.deltaY < 0 ? STEP : 1 / STEP), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    }
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [zoom]);

  // The transform is set through the CSSOM, which the strict style CSP allows (style attributes it would block).
  useEffect(() => {
    const img = imgRef.current;
    if (img) img.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  }, [view]);

  function open() {
    setView(FIT);
    dialogRef.current?.showModal();
    closeRef.current?.focus();
  }

  function close() {
    dialogRef.current?.close();
  }

  function fromCentre(clientX: number, clientY: number) {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add('is-dragging');
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale: view.scale };
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()];
      const mid = fromCentre((a.x + b.x) / 2, (a.y + b.y) / 2);
      const target = gesture.current.scale * (Math.hypot(a.x - b.x, a.y - b.y) / gesture.current.dist);
      zoom(() => target, mid.x, mid.y);
    } else if (pointers.current.size === 1) {
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      setView((v) => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
    }
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) e.currentTarget.classList.remove('is-dragging');
    if (pointers.current.size < 2) gesture.current = null;
  }

  function onDoubleClick(e: MouseEvent<HTMLDivElement>) {
    const p = fromCentre(e.clientX, e.clientY);
    if (view.scale > 1) setView(FIT);
    else zoom(() => 2.5, p.x, p.y);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.target instanceof HTMLElement && e.target.closest('a')) return;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [PAN_STEP, 0],
      ArrowRight: [-PAN_STEP, 0],
      ArrowUp: [0, PAN_STEP],
      ArrowDown: [0, -PAN_STEP],
    };
    if (e.key === '+' || e.key === '=') zoom((s) => s * STEP);
    else if (e.key === '-' || e.key === '_') zoom((s) => s / STEP);
    else if (e.key === '0') setView(FIT);
    else if (moves[e.key]) {
      const [dx, dy] = moves[e.key];
      setView((v) => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
    } else return;
    e.preventDefault();
  }

  const percent = Math.round(view.scale * 100);

  return (
    <>
      <div className="image-frame">
        {/* The image itself opens the viewer for mouse and touch users; the Zoom button does it for keyboards. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} onClick={open} />
        <button ref={openerRef} type="button" className="btn btn-sm image-zoom-open" onClick={open}>
          <Icon name="expand" /> Zoom
        </button>
      </div>
      <dialog
        ref={dialogRef}
        className="image-dialog"
        aria-labelledby="image-dialog-title"
        aria-describedby="image-dialog-help"
        onKeyDown={onKeyDown}
        onClose={() => openerRef.current?.focus()}
      >
        <div className="image-toolbar">
          <h2 id="image-dialog-title" className="image-dialog-title">{title}</h2>
          <div className="image-tools" role="toolbar" aria-label="Zoom">
            <button type="button" className="icon-btn" onClick={() => zoom((s) => s / STEP)} aria-disabled={view.scale <= MIN} aria-label="Zoom out">
              <Icon name="minus" />
            </button>
            <output className="zoom-level" aria-live="polite" aria-label="Zoom level">{percent}%</output>
            <button type="button" className="icon-btn" onClick={() => zoom((s) => s * STEP)} aria-disabled={view.scale >= MAX} aria-label="Zoom in">
              <Icon name="plus" />
            </button>
            <button type="button" className="icon-btn" onClick={() => setView(FIT)} aria-disabled={view.scale === 1} aria-label="Fit to screen">
              <Icon name="fit" />
            </button>
            <a className="icon-btn" href={src} target="_blank" rel="noopener" aria-label="Open the original in a new tab">
              <Icon name="link" />
            </a>
            <button type="button" className="icon-btn" ref={closeRef} onClick={close} aria-label="Close viewer">
              <Icon name="close" />
            </button>
          </div>
        </div>
        <div
          ref={stageRef}
          className={`image-stage${view.scale > 1 ? ' is-zoomed' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={onDoubleClick}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={imgRef} src={src} alt={alt} draggable={false} />
        </div>
        <p id="image-dialog-help" className="image-help">
          + and − zoom, arrow keys move, 0 fits the image, Escape closes. You can also scroll, pinch, drag or double-click.
        </p>
      </dialog>
    </>
  );
}
