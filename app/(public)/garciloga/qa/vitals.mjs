/**
 * Browser-side lab observer for an opt-in preview QA script.
 * Only reads PerformanceObserver entries. Does not send data or read page content.
 * Do not label synthetic event timing as real-user Interaction to Next Paint.
 */
export function installLabVitalsObserver() {
  const state = {
    lcpMs: null,
    cls: 0,
    maxEventDurationMs: null,
    supported: { lcp: false, cls: false, eventTiming: false }
  };
  Object.defineProperty(window, "__garcilogaLabVitals", { value: state, configurable: false });

  function observe(type, key, handle) {
    try {
      if (typeof PerformanceObserver === "undefined" ||
          !PerformanceObserver.supportedEntryTypes?.includes(type)) return;
      const observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) handle(entry);
      });
      observer.observe({ type, buffered: true });
      state.supported[key] = true;
    } catch {
      // Unsupported observers are reported as unavailable, never as zero scores.
      state.supported[key] = false;
    }
  }

  observe("largest-contentful-paint", "lcp", entry => {
    const candidate = entry.startTime;
    if (Number.isFinite(candidate)) state.lcpMs = Math.round(candidate);
  });
  // CLS uses the highest session-window score: maximum 5 seconds per
  // window and at most 1 second between eligible layout shifts.
  // Summing every shift for a whole page would overstate the CWV metric.
  let sessionStart = null;
  let previousShift = null;
  let sessionValue = 0;
  observe("layout-shift", "cls", entry => {
    if (entry.hadRecentInput || !Number.isFinite(entry.value) ||
        !Number.isFinite(entry.startTime)) return;
    if (sessionStart === null || previousShift === null ||
        entry.startTime - previousShift > 1000 ||
        entry.startTime - sessionStart > 5000) {
      sessionStart = entry.startTime;
      sessionValue = 0;
    }
    sessionValue += entry.value;
    previousShift = entry.startTime;
    state.cls = Math.round(Math.max(state.cls, sessionValue) * 10000) / 10000;
  });
  observe("event", "eventTiming", entry => {
    if (!Number.isFinite(entry.duration)) return;
    state.maxEventDurationMs = Math.max(state.maxEventDurationMs ?? 0, entry.duration);
  });
}
