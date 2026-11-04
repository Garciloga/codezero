/** Local per-account guide dismissal; never represents academic completion. */
export const INTRO_GUIDE_IDS = Object.freeze(['recorrido', 'diagnostico']);

export function introGuideKey(userId, guide) {
  if (typeof userId !== 'string' || !userId.trim() || !INTRO_GUIDE_IDS.includes(guide)) return null;
  return 'garciloga.intro-guides.v1:' + encodeURIComponent(userId) + ':' + guide;
}
export function guideIsFinished(storage, userId, guide) {
  const key = introGuideKey(userId, guide);
  if (!key || !storage) return false;
  try { return storage.getItem(key) === 'done'; } catch { return false; }
}
export function finishGuide(storage, userId, guide) {
  const key = introGuideKey(userId, guide);
  if (!key || !storage) return false;
  try { storage.setItem(key, 'done'); return true; } catch { return false; }
}
export function reopenGuide(storage, userId, guide) {
  const key = introGuideKey(userId, guide);
  if (!key || !storage) return false;
  try { storage.removeItem(key); return true; } catch { return false; }
}
