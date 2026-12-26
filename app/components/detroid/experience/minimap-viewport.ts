/** Rendering-only camera math for the authorized, bounded Prisma tree window.
 * Values are viewport pixels unless the name ends in `Fraction`.
 * Never changes the selected decision or projects unvisited nodes. */
export type MinimapViewport = {
  worldWidth: number;
  worldHeight: number;
  zoom: number;
  viewportWidth: number;
  viewportHeight: number;
};
export type MinimapScroll = {left: number; top: number};
const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const positive = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;

function extent(view: MinimapViewport) {
  const zoom = Number.isFinite(view.zoom) && view.zoom > 0 ? view.zoom : 1;
  const width = positive(view.worldWidth) * zoom;
  const height = positive(view.worldHeight) * zoom;
  const viewportWidth = positive(view.viewportWidth);
  const viewportHeight = positive(view.viewportHeight);
  return {
    width, height, viewportWidth, viewportHeight,
    maxLeft: Math.max(0, width - viewportWidth),
    maxTop: Math.max(0, height - viewportHeight),
  };
}

/** Account for the clickable minimap's actual rendered bounds, not its SVG viewBox. */
export function minimapFraction(clientX: number, clientY: number, rect: {
  left: number; top: number; width: number; height: number;
}): {x: number; y: number} | null {
  if (![rect.left, rect.top, rect.width, rect.height, clientX, clientY].every(Number.isFinite)
    || rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: clamp((clientX - rect.left) / rect.width, 0, 1),
    y: clamp((clientY - rect.top) / rect.height, 0, 1),
  };
}

/** Center a world position under the viewport, with scroll ranges clamped. */
export function minimapTarget(xFraction: number, yFraction: number, view: MinimapViewport): MinimapScroll {
  const v = extent(view);
  return {
    left: clamp(v.width * clamp(xFraction, 0, 1) - v.viewportWidth / 2, 0, v.maxLeft),
    top: clamp(v.height * clamp(yFraction, 0, 1) - v.viewportHeight / 2, 0, v.maxTop),
  };
}

/** Arrow-key panning moves the viewport only; Home/End jump to map corners. */
export function minimapKeyboardTarget(
  current: MinimapScroll, key: string, view: MinimapViewport,
): MinimapScroll | null {
  const v = extent(view);
  const left = clamp(current.left, 0, v.maxLeft);
  const top = clamp(current.top, 0, v.maxTop);
  switch (key) {
    case 'ArrowLeft': return {left: clamp(left - v.viewportWidth * .65, 0, v.maxLeft), top};
    case 'ArrowRight': return {left: clamp(left + v.viewportWidth * .65, 0, v.maxLeft), top};
    case 'ArrowUp': return {left, top: clamp(top - v.viewportHeight * .65, 0, v.maxTop)};
    case 'ArrowDown': return {left, top: clamp(top + v.viewportHeight * .65, 0, v.maxTop)};
    case 'Home': return {left: 0, top: 0};
    case 'End': return {left: v.maxLeft, top: v.maxTop};
    default: return null;
  }
}
