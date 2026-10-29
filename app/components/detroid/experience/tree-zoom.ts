/** Camera math for a bounded, authorized Prisma projection. Pure UI geometry:
 * no decisions, future routes, permissions or competency inference. */
export const TREE_ZOOM_MIN = .05;
export const TREE_ZOOM_MAX = 1.5;
const positive = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
const clamp = (value: number, maximum: number, fallback = 0) =>
  Math.min(maximum, Math.max(0, Number.isFinite(value) ? value : fallback));

export function clampTreeZoom(value: number): number {
  return Number.isFinite(value) ? Math.max(TREE_ZOOM_MIN, Math.min(TREE_ZOOM_MAX, value)) : 1;
}

/** Fit both axes, leaving a 12 px inset on each side. Never generate NaN zoom. */
export function fitTreeZoom(
  viewportWidth: number, viewportHeight: number, worldWidth: number, worldHeight: number,
): number {
  if (![viewportWidth, viewportHeight, worldWidth, worldHeight].every(Number.isFinite)
    || viewportWidth <= 24 || viewportHeight <= 24 || worldWidth <= 0 || worldHeight <= 0) return 1;
  return clampTreeZoom(Math.min((viewportWidth - 24) / worldWidth, (viewportHeight - 24) / worldHeight));
}

export type ZoomAnchor = {
  oldZoom: number;
  newZoom: number;
  worldWidth: number;
  worldHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  scrollLeft: number;
  scrollTop: number;
  /** Offset inside the scrollable viewport in CSS pixels, not window coordinates. */
  anchorX: number;
  anchorY: number;
};

/** Preserve the world point under the cursor after a zoom, clamping to scroll extents.
 * Browser-level Ctrl/Meta+wheel is intentionally not intercepted. */
export function zoomAroundPointer(input: ZoomAnchor): {left: number; top: number} {
  const oldZoom = clampTreeZoom(input.oldZoom);
  const newZoom = clampTreeZoom(input.newZoom);
  const width = positive(input.worldWidth);
  const height = positive(input.worldHeight);
  const vw = positive(input.viewportWidth);
  const vh = positive(input.viewportHeight);
  const x = clamp(input.anchorX, vw, vw / 2);
  const y = clamp(input.anchorY, vh, vh / 2);
  const oldMaxLeft = Math.max(0, width * oldZoom - vw);
  const oldMaxTop = Math.max(0, height * oldZoom - vh);
  const worldX = (clamp(input.scrollLeft, oldMaxLeft) + x) / oldZoom;
  const worldY = (clamp(input.scrollTop, oldMaxTop) + y) / oldZoom;
  return {
    left: clamp(worldX * newZoom - x, Math.max(0, width * newZoom - vw)),
    top: clamp(worldY * newZoom - y, Math.max(0, height * newZoom - vh)),
  };
}
