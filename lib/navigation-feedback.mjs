/** Only navigation clicks, never forms, external pages, new tabs or hash jumps. */
export function shouldStartNavigationFeedback({
  href, currentHref, button = 0, altKey = false, ctrlKey = false,
  metaKey = false, shiftKey = false, target = '', download = false,
  disabled = false, external = false,
}) {
  if (!href || !currentHref || button !== 0 || altKey || ctrlKey || metaKey || shiftKey
    || download || disabled || external || (target && target.toLowerCase() !== '_self')) return false;
  try {
    const from = new URL(currentHref);
    const to = new URL(href, from);
    return (to.protocol === 'https:' || to.protocol === 'http:')
      && from.origin === to.origin
      && (to.pathname !== from.pathname || to.search !== from.search);
  } catch {
    return false;
  }
}
