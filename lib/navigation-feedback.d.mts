export function shouldStartNavigationFeedback(intent: {
  href: string | null;
  currentHref: string;
  button?: number;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  target?: string;
  download?: boolean;
  disabled?: boolean;
  external?: boolean;
}): boolean;
