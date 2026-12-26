/**
 * Emergency release switch for the experimental mobile workspace.
 * An operator can set GARCILOGA_MOBILE_PAUSED=1 in the web deployment and
 * redeploy to hide this new surface without disabling existing courses.
 * This does not roll back already installed native APK/IPA binaries.
 */
export function mobileToolboxPaused(env: Record<string,string|undefined> = process.env): boolean {
  return env.GARCILOGA_MOBILE_PAUSED === "1";
}
