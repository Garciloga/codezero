// Sets light or dark before the first paint. The server already sets it when the account has an explicit choice.
(function () {
  try {
    var root = document.documentElement;
    if (root.dataset.appearance) return;
    var saved = JSON.parse(localStorage.getItem(root.dataset.appearanceKey) || "null");
    var mode = (saved && saved.mode) || "system";
    var hour = new Date().getHours();
    var dark = mode === "dark" || (mode === "schedule" ? (hour < 8 || hour >= 19) : (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches));
    root.dataset.appearance = dark ? "dark" : "light";
  } catch (error) {}
})();
