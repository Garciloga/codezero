import {readFileSync, mkdirSync, copyFileSync, statSync, existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {join, dirname} from "node:path";
import {ANDROID_PUBLIC_BETA} from "../lib/android-public-beta.mjs";

// Prepare only the exact source APK the owner approved as an early beta.
// A file mismatch must fail the deployment; never substitute another build.
const source = join(process.cwd(), ANDROID_PUBLIC_BETA.sourcePath);
const dest = join(process.cwd(), "public", ANDROID_PUBLIC_BETA.publicPath);
const original = readFileSync(source);
const sha = createHash("sha256").update(original).digest("hex");
if (sha !== ANDROID_PUBLIC_BETA.sha256 ||
    original.length !== ANDROID_PUBLIC_BETA.size ||
    original.subarray(0,2).toString() !== "PK" ||
    ANDROID_PUBLIC_BETA.buildType !== "debug") {
  throw new Error("Android beta source failed pinned integrity gate; NOT publishing an APK");
}
mkdirSync(dirname(dest), {recursive:true});
if (!existsSync(dest) || statSync(dest).size !== original.length ||
    createHash("sha256").update(readFileSync(dest)).digest("hex") !== sha) {
  copyFileSync(source,dest);
}
console.log("Android beta 1.3.0 staged for optional download; pinned SHA-256:",sha);
