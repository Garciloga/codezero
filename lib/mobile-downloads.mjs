// Public distribution remains fail-closed until the release file, hash and approval are configured.
export function getAndroidApkRelease(env = process.env) {
  if (env.GARCILOGA_ANDROID_APK_PUBLISHED !== "1") return null;
  const version = env.GARCILOGA_ANDROID_APK_VERSION || "";
  const sha256 = env.GARCILOGA_ANDROID_APK_SHA256 || "";
  const sizeBytes = Number(env.GARCILOGA_ANDROID_APK_SIZE_BYTES);
  const releasedAt = env.GARCILOGA_ANDROID_APK_RELEASED_AT || "";
  const channel = env.GARCILOGA_ANDROID_APK_CHANNEL;
  const signing = env.GARCILOGA_ANDROID_APK_SIGNING;
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(releasedAt) || !Number.isFinite(Date.parse(releasedAt)) || new Date(releasedAt).toISOString().slice(0,10) !== releasedAt) return null;
  if (channel !== "beta" && channel !== "release") return null;
  if (signing !== "debug" && signing !== "release") return null;
  if (channel === "release" && signing !== "release") return null;
  if (!/^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/.test(version) || !/^[a-f0-9]{64}$/i.test(sha256)) return null;
  try {
    const url = new URL(env.GARCILOGA_ANDROID_APK_URL || "");
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash) return null;
    if (!url.pathname.toLowerCase().endsWith(".apk")) return null;
    return { url: url.toString(), version, sha256: sha256.toLowerCase(), sizeBytes, releasedAt, channel, signing };
  } catch {
    return null;
  }
}
