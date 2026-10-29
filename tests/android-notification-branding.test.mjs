import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = "mobile/android/app/src/main/";
const read = path => readFileSync(path, "utf8");
const drawable = read(root + "res/drawable/ic_stat_garciloga.xml");
const launcher = read(root + "res/drawable/ic_launcher_monochrome.xml");

test("notification icon is the authorized monochrome G adapted to 24dp", () => {
  assert.match(drawable, /android:width="24dp" android:height="24dp"/);
  assert.match(drawable, /android:viewportWidth="24" android:viewportHeight="24"/);
  assert.match(drawable, /android:fillColor="#FFFFFF"/);
  const paths = xml => [...xml.matchAll(/android:pathData="([^"]+)"/g)].map(match => match[1]);
  assert.ok(paths(drawable).length > 0);
  assert.deepEqual(paths(drawable), paths(launcher));
});

test("all local and remote notifications use G, including lock-screen privacy versions", () => {
  const native = "java/com/garciloga/android/";
  for (const file of ["GarcilogaMessagingService.kt", "StudyReminderReceiver.kt"]) {
    const src = read(root + native + file);
    assert.equal((src.match(/setSmallIcon\(R\.drawable\.ic_stat_garciloga\)/g) || []).length, 2, file);
    assert.doesNotMatch(src, /setSmallIcon\(android\.R\.drawable\.ic_dialog_info\)/);
  }
  const manifest = read(root + "AndroidManifest.xml");
  assert.match(manifest, /com\.google\.firebase\.messaging\.default_notification_icon" android:resource="@drawable\/ic_stat_garciloga"/);
  assert.match(manifest, /com\.google\.firebase\.messaging\.default_notification_color" android:resource="@color\/garciloga_green"/);
  const gradle = read("mobile/android/app/build.gradle.kts");
  assert.match(gradle, /versionCode = 13/);
  assert.match(gradle, /versionName = "1\.3\.1"/);
});
