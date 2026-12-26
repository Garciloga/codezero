import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {ANDROID_PUBLIC_BETA as beta} from "../lib/android-public-beta.mjs";
import {APPROVED_ANDROID_RELEASE} from "../lib/android-approved-release.mjs";
const page=readFileSync(new URL("../app/(public)/descargas/page.tsx",import.meta.url),"utf8");
const source=readFileSync(new URL("../mobile/artifacts/quarantine/garciloga-1.3.0.apk",import.meta.url));
test("public beta references only verified existing bytes, not the user's newer 1.3.2",()=>{
  assert.equal(createHash("sha256").update(source).digest("hex"),beta.sha256);
  assert.equal(source.length,beta.size);
  assert.equal(beta.version,"1.3.0");
  assert.equal(beta.buildType,"debug");
  assert.equal(beta.replacesCurrent132,false);
  assert.equal(beta.readyForGooglePlay,false);
  assert.ok(beta.publicPath.endsWith("beta-debug.apk"));
});
test("commercial APK stays gated and older debug beta is distinctly labelled",()=>{
  assert.equal(APPROVED_ANDROID_RELEASE.distributable,false);
  assert.match(page,/Versión beta 1\.3\.0/);
  assert.match(page,/ANDROID_PUBLIC_BETA\.publicPath/);
  assert.match(page,/1\.3\.2/);
  assert.match(page,/firma de desarrollo/);
  assert.match(page,/contact/);
  assert.doesNotMatch(page,/Beta certificada/);
});
