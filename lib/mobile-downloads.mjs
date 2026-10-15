// Public distribution remains fail-closed until the release file, hash and approval are configured.
export function getAndroidApkRelease(env = process.env) {
  if (env.GARCILOGA_ANDROID_APK_PUBLISHED !== "1") return null;
  const version = env.GARCILOGA_ANDROID_APK_VERSION || "";
  const sha256 = env.GARCILOGA_ANDROID_APK_SHA256 || "";
  if (!/^\\d+\\.\\d+\\.\\d+(?:[-+][a-zA-Z0-9.-]+)?$/.test(version) || !/^[a-f0-9]{64}$/i.test(sha256)) return null;
  try {
    const url = new URL(env.GARCILOGA_ANDROID_APK_URL || "");
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash) return null;
    return { url: url.toString(), version, sha256: sha256.toLowerCase() };
  } catch {
    return null;
  }
}
