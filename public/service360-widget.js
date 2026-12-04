/* Garciloga Service 360° · embeddable web chat loader.
 * Usage: <script src="https://<app>/service360-widget.js" data-channel="<uuid>" data-lang="es" defer></script>
 * The chat runs in an iframe served from the app origin; the host page never sees the conversation. */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || !script.src) return;
  var channel = (script.getAttribute("data-channel") || "").toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(channel)) return;
  var lang = script.getAttribute("data-lang");
  if (["es", "en", "pt", "fr"].indexOf(lang) < 0) lang = "es";
  var labels = { es: ["Chat de atención", "Cerrar chat"], en: ["Support chat", "Close chat"],
    pt: ["Chat de atendimento", "Fechar chat"], fr: ["Chat d’assistance", "Fermer le chat"] }[lang];
  var origin = new URL(script.src).origin;
  var id = "garciloga-s360-" + channel.slice(0, 8);
  if (document.getElementById(id)) return;

  var root = document.createElement("div");
  root.id = id;
  root.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483000;font:600 15px/1.2 system-ui,sans-serif";
  var button = document.createElement("button");
  button.type = "button";
  button.textContent = labels[0];
  button.setAttribute("aria-expanded", "false");
  button.style.cssText = "min-height:48px;padding:0 18px;border:0;border-radius:24px;background:#067659;color:#fff;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.2)";
  var frame = null;

  function toggle() {
    var open = button.getAttribute("aria-expanded") !== "true";
    if (open && !frame) {
      frame = document.createElement("iframe");
      frame.title = labels[0];
      frame.src = origin + "/service-360/embed/" + channel + "?lang=" + lang;
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox");
      frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      frame.style.cssText = "display:block;width:min(380px,calc(100vw - 32px));height:min(560px,calc(100vh - 96px));margin-bottom:12px;border:1px solid #afcbbe;border-radius:16px;background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.25)";
      root.insertBefore(frame, button);
    }
    if (frame) frame.style.display = open ? "block" : "none";
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? labels[1] : labels[0];
  }
  button.addEventListener("click", toggle);
  root.appendChild(button);
  (document.body || document.documentElement).appendChild(root);
})();
