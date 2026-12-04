/* Garciloga Service 360° chat launcher. Opens the brand's public web channel
 * in a separate window; the platform keeps frame-ancestors 'none'. */
(function () {
  var script = document.currentScript;
  if (!script) return;
  var channel = script.getAttribute("data-channel") || "";
  if (!/^[0-9a-f-]{36}$/i.test(channel)) return;
  var origin = new URL(script.src).origin;
  var color = /^#[0-9a-f]{6}$/i.test(script.getAttribute("data-color") || "") ? script.getAttribute("data-color") : "#4f46e5";
  var left = script.getAttribute("data-position") === "bottom-left";
  var title = (script.getAttribute("data-title") || "Chat").slice(0, 60);
  var rgb = [1, 3, 5].map(function (i) { var c = parseInt(color.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  var text = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] > 0.179 ? "#111827" : "#ffffff";
  var button = document.createElement("button");
  button.type = "button";
  button.textContent = title;
  button.setAttribute("aria-label", title);
  button.style.cssText = "position:fixed;bottom:20px;" + (left ? "left" : "right") + ":20px;z-index:2147483000;min-height:48px;max-width:calc(100vw - 40px);padding:0 20px;border:0;border-radius:999px;font:600 15px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.18);background:" + color + ";color:" + text;
  button.addEventListener("click", function () {
    var url = origin + "/service-360/web/" + channel;
    var popup = window.open(url, "service360_" + channel, "width=420,height=680");
    if (popup) popup.opener = null; else window.location.assign(url);
  });
  (document.body || document.documentElement).appendChild(button);
})();
