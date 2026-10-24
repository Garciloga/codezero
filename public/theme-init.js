// Resolve the approved local schedule before paint, including when storage is unavailable.
(function () {
  try {
    var root = document.documentElement;
    if (!root.dataset.appearance) {
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem(root.dataset.appearanceKey) || "null"); } catch (error) {}
      var mode = (saved && saved.mode) || "system";
      var hour = new Date().getHours();
      var dark = mode === "dark" || (mode === "schedule" ? (hour < 8 || hour >= 19) : (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches));
      root.dataset.appearance = dark ? "dark" : "light";
    }
    if (typeof document.querySelectorAll === "function") {
      document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
        meta.setAttribute("content", (typeof getComputedStyle === "function" && getComputedStyle(root).getPropertyValue("--vivo-bg").trim()) || (root.dataset.appearance === "dark" ? "#0B1512" : "#F6F5F0"));
      });
    }
  } catch (error) {}
})();
