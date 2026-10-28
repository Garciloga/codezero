/**
 * Orbit X · Frente 1 · deterministic design-token contrast gate.
 *
 * This evaluates the approved Executive palette, not rendered/browser CSS or
 * user-custom palettes. No writes, dependencies, or GitHub Actions required.
 *
 * Usage: node scripts/orbit-x-contrast-audit.mjs --json
 */
import {readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";

export function luminance(hex) {
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new TypeError("Expected opaque six-digit hexadecimal color");
  }
  const channels = [1, 3, 5].map((offset) => {
    const srgb = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function contrastRatio(foreground, background) {
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function getVariableColor(source, name) {
  const match = source.match(new RegExp("--" + name + ":\\s*(#[0-9a-fA-F]{6})(?:\\s|;|})"));
  if (!match) throw new Error("CSS color token missing: --" + name);
  return match[1];
}

export function loadExecutivePalette(root) {
  const colors = JSON.parse(readFileSync(resolve(root, "mobile/shared/executive-tokens.json"), "utf8")).colors;
  const css = readFileSync(resolve(root, "app/design-system-20261022.css"), "utf8");
  if (!css.includes("--ds-focus:var(--ds-coral-600)") ||
      !css.includes("--ds-focus:var(--ds-coral-300)")) {
    throw new Error("Focus tokens no longer use Executive light/dark mappings");
  }
  return {
    colors,
    lightFocus: getVariableColor(css, "ds-coral-600"),
    darkFocus: getVariableColor(css, "ds-coral-300")
  };
}

export function auditExecutiveContrast({colors, lightFocus, darkFocus}) {
  const pairs = [
    ["light text / canvas", colors.textLight, colors.canvasLight, 4.5],
    ["light text / card", colors.textLight, colors.cardLight, 4.5],
    ["light muted / canvas", colors.mutedLight, colors.canvasLight, 4.5],
    ["light muted / card", colors.mutedLight, colors.cardLight, 4.5],
    ["dark text / canvas", colors.textDark, colors.canvasDark, 4.5],
    ["dark text / card", colors.textDark, colors.cardDark, 4.5],
    ["dark muted / canvas", colors.mutedDark, colors.canvasDark, 4.5],
    ["dark muted / card", colors.mutedDark, colors.cardDark, 4.5],
    ["light action text / action", colors.onActionLight, colors.actionLight, 4.5],
    ["dark action text / action", colors.onActionDark, colors.actionDark, 4.5],
    ["light focus / canvas", lightFocus, colors.canvasLight, 3],
    ["light focus / card", lightFocus, colors.cardLight, 3],
    ["dark focus / canvas", darkFocus, colors.canvasDark, 3],
    ["dark focus / card", darkFocus, colors.cardDark, 3]
  ];
  const checks = pairs.map(([label, foreground, background, minimum]) => {
    const contrast = contrastRatio(foreground, background);
    return {label, foreground, background, minimum, ratio: Number(contrast.toFixed(2)),
      pass: contrast >= minimum};
  });
  return {total: checks.length, passed: checks.filter((c) => c.pass).length,
    failed: checks.filter((c) => !c.pass).length, checks};
}

/**
 * Accept a *resolved* palette (all values after the app's defaults and custom
 * overrides have been combined). Partial appearance preferences cannot be
 * audited accurately in isolation.
 */
export function auditResolvedPalette(palette) {
  const modes = ["light", "dark"];
  const pairs = [
    ["main / canvas", "text", "bg", 4.5],
    ["main / card", "text", "surface", 4.5],
    ["muted / canvas", "muted", "bg", 4.5],
    ["muted / card", "muted", "surface", 4.5],
    ["sidebar text / sidebar", "sidebar-text", "sidebar", 4.5],
    ["sidebar muted / sidebar", "sidebar-muted", "sidebar", 4.5],
    ["button text / action", "button-text", "primary", 4.5],
    ["selected text / accent", "selected-text", "accent", 4.5],
    ["selected text / selection", "selection-text", "selection", 4.5],
    ["alert text / alert", "alert-text", "alert-bg", 4.5],
    ["focus / canvas", "focus", "bg", 3],
    ["focus / card", "focus", "surface", 3]
  ];
  if (!palette || typeof palette !== "object" || Array.isArray(palette)) {
    throw new TypeError("Expected resolved {light, dark} palette");
  }
  const checks = [];
  for (const mode of modes) {
    const colors = palette[mode];
    if (!colors || typeof colors !== "object" || Array.isArray(colors)) {
      throw new TypeError("Missing resolved palette mode: " + mode);
    }
    for (const [name, fgKey, bgKey, minimum] of pairs) {
      const fg = colors[fgKey], bg = colors[bgKey];
      const ratio = contrastRatio(fg, bg);
      checks.push({
        label: mode + " " + name,
        foreground: fg, background: bg, minimum,
        ratio: Number(ratio.toFixed(2)), pass: ratio >= minimum
      });
    }
  }
  return {
    total: checks.length,
    passed: checks.filter((check) => check.pass).length,
    failed: checks.filter((check) => !check.pass).length,
    checks
  };
}

const isCli = process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const report = auditExecutiveContrast(loadExecutivePalette(root));
  const customIndex = process.argv.indexOf("--palette-file");
  if (customIndex >= 0) {
    const filename = process.argv[customIndex + 1];
    if (!filename || filename.startsWith("--")) {
      throw new Error("--palette-file requires a JSON path containing resolved light and dark palettes");
    }
    const palette = JSON.parse(readFileSync(resolve(process.cwd(), filename), "utf8"));
    report.customPalette = auditResolvedPalette(palette);
  }
  if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else console.log("Orbit X contrast: " + report.passed + "/" + report.total +
    " approved pairs; custom " + (report.customPalette ?
      report.customPalette.passed + "/" + report.customPalette.total : "not requested"));
  if (report.failed > 0 || (report.customPalette && report.customPalette.failed > 0)) {
    process.exitCode = 1;
  }
}
