/** UX-05: classifies notices already loaded under the user's permissions; reads no new sources. */
export const ACTION_CENTER_VIEWS = ["todo", "avisos", "todos"];

export function isActionable(notice) {
  if (!notice || notice.read) return false;
  if (notice.type === "invitation" || notice.type === "ticket") return true;
  if (notice.type === "assignment") return true;
  return notice.type === "review" && String(notice.id).startsWith("review-pending:");
}

/** Due-soon assignments first, then oldest pending work, so nothing waits silently. */
export function actionCenter(notices, view = "todo") {
  const list = Array.isArray(notices) ? notices : [];
  const todo = list.filter(isActionable).sort((a, b) => {
    const due = Number(String(b.id).endsWith(":due")) - Number(String(a.id).endsWith(":due"));
    return due || String(a.at).localeCompare(String(b.at));
  });
  const ids = new Set(todo.map((n) => n.id));
  const avisos = list.filter((n) => !ids.has(n.id));
  const selected = ACTION_CENTER_VIEWS.includes(view) ? view : "todo";
  return { view: selected, todo, avisos, items: selected === "todo" ? todo : selected === "avisos" ? avisos : list, counts: { todo: todo.length, avisos: avisos.length, todos: list.length } };
}
