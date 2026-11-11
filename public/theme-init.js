// Resolve the approved local schedule before paint, including when storage is unavailable.
(function () {
  try {
    var root = document.documentElement;
    function syncWelcomeVisibility() {
      var user = root.dataset.welcomeUser;
      if (!user) return;
      var hidden = false, completed = false;
      try { hidden = localStorage.getItem("garciloga:welcome:card-hidden:v1:" + user) === "1"; } catch (error) {}
      try { var progress = JSON.parse(localStorage.getItem("garciloga:welcome:v3:" + user) || "null"); completed = Boolean(progress && progress.completed); } catch (error) {}
      root.dataset.welcomeCardVisible = hidden || completed ? "false" : "true";
    }
    syncWelcomeVisibility();
    if (typeof window !== "undefined") {
      window.addEventListener("garciloga:welcome:updated", syncWelcomeVisibility);
      window.addEventListener("storage", syncWelcomeVisibility);
    }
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
