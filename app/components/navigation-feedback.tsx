"use client";

import {useEffect, useRef} from "react";
import {usePathname, useSearchParams} from "next/navigation";
import {shouldStartNavigationFeedback} from "../../lib/navigation-feedback.mjs";

/** One passive observer; never blocks native link events or generates requests. */
export default function NavigationFeedback() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const route = pathname + "?" + searchParams.toString();
  const clearPending = useRef<() => void>(() => {});

  useEffect(() => { clearPending.current(); }, [route]);

  useEffect(() => {
    const root = document.documentElement;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
      delete root.dataset.navPending;
    };
    clearPending.current = clear;
    const onClick = (event: MouseEvent) => {
      const element = event.target;
      if (!(element instanceof Element)) return;
      const anchor = element.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || !shouldStartNavigationFeedback({
        href: anchor.getAttribute("href"),
        currentHref: window.location.href,
        button: event.button,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        target: anchor.target,
        download: anchor.hasAttribute("download"),
        disabled: anchor.getAttribute("aria-disabled") === "true",
        external: anchor.relList.contains("external"),
      })) return;
      root.dataset.navPending = "true";
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(clear, 8000);
    };
    // Capture fires before Next Link's client-side preventDefault handler.
    document.addEventListener("click", onClick, {capture:true, passive:true});
    window.addEventListener("pageshow", clear);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pageshow", clear);
      clear();
      clearPending.current = () => {};
    };
  }, []);
  return null;
}
