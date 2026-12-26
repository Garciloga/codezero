import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Android Prisma launcher remains opt-in debug only and carries a fixed relative route without private payloads',()=>{
 const gradle=read('mobile/android/app/build.gradle.kts'),widget=read('mobile/android/app/src/main/java/com/garciloga/android/GarcilogaWidgetProvider.kt');
 assert.match(gradle,/getByName\("release"\)[\s\S]*?isDebuggable = false[\s\S]*?"PRISMA_WIDGET_PREVIEW", "false"/);
 assert.match(widget,/BuildConfig.DEBUG && BuildConfig.PRISMA_WIDGET_PREVIEW && \(summary != null \|\| cached != null\)/);
 assert.match(widget,/putExtra\(MainActivity.EXTRA_HREF, "\/detroid\/experiencia"\)/);
 assert.match(widget,/PendingIntent.FLAG_IMMUTABLE/);
 for(const layout of ['widget_garciloga','widget_garciloga_small'])assert.match(read('mobile/android/app/src/main/res/layout/'+layout+'.xml'),/android:id="@\+id\/widget_prisma"/);
 assert.doesNotMatch(widget,/(?:putExtra|setTextViewText)\([^;\n]*(?:attemptId|scenarioId|reviewer|grade|supabase)/);
});
test('iOS launcher validates exact URI with no query or credentials and stays absent from release',()=>{
 const policy=read('mobile/ios/Shared/PrismaWidgetRoute.swift');
 assert.match(policy,/#if DEBUG && PRISMA_WIDGET_PREVIEW/);
 for(const guard of ['parts.scheme == "garciloga"','parts.host == "prisma"','parts.user == nil','parts.password == nil','parts.port == nil','parts.query == nil','parts.fragment == nil','parts.path.isEmpty'])assert.ok(policy.includes(guard));
 assert.match(policy,/return "\/detroid\/experiencia"/);
 const browser=read('mobile/ios/Garciloga/BrowserContainer.swift');
 assert.match(browser,/WebOrigin.isTrusted\(target\)/);assert.match(browser,/pendingWidgetURL = target/);assert.match(browser,/state.takePendingWidgetURL\(\) \?\? WebOrigin.home/);
});
test('preview labels exist in all supported Android locales and mobile token contract remains unchanged',()=>{
 for(const locale of ['values','values-en','values-pt','values-fr'])assert.match(read('mobile/android/app/src/main/res/'+locale+'/strings.xml'),/name="widget_prisma_open"/);
 assert.doesNotMatch(read('lib/mobile-widget.ts'),/prisma|detroid|attempt/i);
});
