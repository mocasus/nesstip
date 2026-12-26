import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';

const MotionGridContext = createContext({
  cols: 3,
  rows: 3,
  activeSet: new Set()
});

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e) => setReduced(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

/**
 * Zero-dependency React MotionGrid primitive matching Animate UI's API:
 * - Renders `gridSize: [cols, rows]` cells
 * - Cycles through `frames` every `duration` ms
 * - Marks active cells with `data-active="true"`
 * - Pauses automatically when off-screen or tab is hidden
 * - Holds the current frame under `prefers-reduced-motion: reduce`
 */
export function MotionGrid({
  gridSize = [3, 3],
  frames = [],
  duration = 200,
  animate = true,
  className = '',
  style,
  children,
  ...rest
}) {
  const [cols, rows] = gridSize;
  const rootRef = useRef(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setIsTabVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const safeFrames = Array.isArray(frames) && frames.length > 0 ? frames : [[]];
  const shouldPlay = animate && !reducedMotion && isVisible && isTabVisible && safeFrames.length > 1;

  useEffect(() => {
    if (!shouldPlay) return undefined;
    const interval = setInterval(() => {
      setFrameIndex((i) => (i + 1) % safeFrames.length);
    }, Math.max(60, Number(duration) || 200));
    return () => clearInterval(interval);
  }, [shouldPlay, safeFrames.length, duration]);

  const activeSet = useMemo(() => {
    const current = safeFrames[frameIndex % safeFrames.length] || [];
    const set = new Set();
    for (const coord of current) {
      if (Array.isArray(coord) && coord.length >= 2) {
        set.add(`${coord[0]},${coord[1]}`);
      }
    }
    return set;
  }, [safeFrames, frameIndex]);

  const ctxValue = useMemo(
    () => ({ cols, rows, activeSet }),
    [cols, rows, activeSet]
  );

  return (
    <MotionGridContext.Provider value={ctxValue}>
      <div
        ref={rootRef}
        className={`grid ${className}`}
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          ...style
        }}
        {...rest}
      >
        {children}
      </div>
    </MotionGridContext.Provider>
  );
}

export function MotionGridCells({
  className = '',
  activeClassName = '',
  inactiveClassName = '',
  getCellClassName,
  ...rest
}) {
  const { cols, rows, activeSet } = useContext(MotionGridContext);
  const total = Math.max(0, cols * rows);

  return (
    <>
      {Array.from({ length: total }, (_, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const active = activeSet.has(`${col},${row}`);
        const custom = typeof getCellClassName === 'function' ? getCellClassName({ col, row, active, index: idx }) : '';
        return (
          <div
            key={`${col}-${row}`}
            data-active={active ? 'true' : 'false'}
            className={`motion-grid-cell ${className} ${active ? activeClassName : inactiveClassName} ${custom}`}
            {...rest}
          />
        );
      })}
    </>
  );
}

// Exact 3x3 ripple frames from Animate UI Motion Grid spec
export const MOTION_GRID_RIPPLE_3X3 = [
  [[1, 1]],
  [[0, 1], [1, 0], [1, 2], [2, 1]],
  [[0, 0], [0, 2], [2, 0], [2, 2]],
  []
];

// Clean 5x5 architectural pulse frames for the Nesstip loading screen
export const MOTION_GRID_PULSE_5X5 = [
  [[2, 2]],
  [[2, 1], [1, 2], [2, 2], [3, 2], [2, 3]],
  [[2, 0], [1, 1], [3, 1], [0, 2], [4, 2], [1, 3], [3, 3], [2, 4]],
  [[1, 0], [3, 0], [0, 1], [4, 1], [0, 3], [4, 3], [1, 4], [3, 4]],
  [[0, 0], [4, 0], [0, 4], [4, 4]],
  [[1, 1], [2, 1], [3, 1], [1, 2], [3, 2], [1, 3], [2, 3], [3, 3]],
  [[2, 2]],
  []
];
