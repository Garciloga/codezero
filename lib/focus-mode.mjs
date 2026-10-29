/** Learning surfaces where distractions can be hidden during lessons and assessments. */
export const FOCUS_MODE_PATHS = ["/learn", "/positions", "/practice", "/practicar", "/simulator", "/role-training", "/customer-success", "/leadership", "/growth", "/certificate"];
export const FOCUS_MODE_STORAGE_KEY = "garciloga.focus-mode.v1";

export function focusModeAvailable(path) {
  return typeof path === "string" && FOCUS_MODE_PATHS.some((p) => path === p || path.startsWith(p + "/"));
}
