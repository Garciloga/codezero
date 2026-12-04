import type { Service360Locale } from "../../../lib/service360/values";
import { widgetInstallSnippet } from "../../../lib/service360/widget";
import { saveWebWidget } from "./actions";
import styles from "../workspace.module.css";

export type WidgetRow = { channel_id: string; title: string; color: string; position: "bottom-right" | "bottom-left"; welcome: string; enabled: boolean };

const COPY: Record<Service360Locale, Record<"heading" | "title" | "color" | "position" | "right" | "left" | "welcome" | "enabled" | "save" | "install" | "installHint" | "notSaved", string>> = {
  es: { heading: "Widget para tu sitio", title: "Texto del botón", color: "Color", position: "Posición", right: "Abajo a la derecha", left: "Abajo a la izquierda", welcome: "Mensaje de bienvenida", enabled: "Widget activo", save: "Guardar widget", install: "Código de instalación", installHint: "Pega este código antes de </body> en tu sitio. El botón abre el chat en una ventana segura.", notSaved: "Guarda el widget para obtener el código de instalación." },
  en: { heading: "Website widget", title: "Button text", color: "Color", position: "Position", right: "Bottom right", left: "Bottom left", welcome: "Welcome message", enabled: "Widget active", save: "Save widget", install: "Installation code", installHint: "Paste this code before </body> on your site. The button opens the chat in a secure window.", notSaved: "Save the widget to get the installation code." },
  pt: { heading: "Widget para seu site", title: "Texto do botão", color: "Cor", position: "Posição", right: "Inferior direito", left: "Inferior esquerdo", welcome: "Mensagem de boas-vindas", enabled: "Widget ativo", save: "Salvar widget", install: "Código de instalação", installHint: "Cole este código antes de </body> no seu site. O botão abre o chat em uma janela segura.", notSaved: "Salve o widget para obter o código de instalação." },
  fr: { heading: "Widget pour votre site", title: "Texte du bouton", color: "Couleur", position: "Position", right: "En bas à droite", left: "En bas à gauche", welcome: "Message d'accueil", enabled: "Widget actif", save: "Enregistrer le widget", install: "Code d'installation", installHint: "Collez ce code avant </body> sur votre site. Le bouton ouvre le chat dans une fenêtre sécurisée.", notSaved: "Enregistrez le widget pour obtenir le code d'installation." },
};

export default function WidgetSettings({ org, language, channelId, channelName, widget }: {
  org: string; language: Service360Locale; channelId: string; channelName: string; widget: WidgetRow | null;
}) {
  const t = COPY[language];
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://garciloga.com";
  let snippet: string | null = null;
  if (widget?.enabled) {
    try {
      snippet = widgetInstallSnippet(baseUrl, { channelId, title: widget.title, color: widget.color, position: widget.position, welcome: widget.welcome, allowedOrigins: ["https://example.com"] });
    } catch { snippet = null; }
  }
  return <section aria-label={t.heading}>
    <h4>{t.heading}</h4>
    <form className={styles.form} action={saveWebWidget.bind(null, org, language, channelId)}>
      <label>{t.title}<input name="title" required maxLength={60} defaultValue={widget?.title ?? channelName.slice(0, 60)} /></label>
      <label>{t.color}<input type="color" name="color" defaultValue={widget?.color ?? "#4f46e5"} /></label>
      <label>{t.position}<select name="position" defaultValue={widget?.position ?? "bottom-right"}>
        <option value="bottom-right">{t.right}</option><option value="bottom-left">{t.left}</option>
      </select></label>
      <label>{t.welcome}<textarea name="welcome" maxLength={280} defaultValue={widget?.welcome ?? ""} /></label>
      <label><input type="checkbox" name="enabled" defaultChecked={widget?.enabled ?? true} /> {t.enabled}</label>
      <button type="submit">{t.save}</button>
    </form>
    <h4>{t.install}</h4>
    {snippet ? <><p>{t.installHint}</p><pre className={styles.content}><code>{snippet}</code></pre></> : <p>{t.notSaved}</p>}
  </section>;
}
