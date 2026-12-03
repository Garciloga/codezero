import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {renderMobileTabs} from './helpers/render-mobile-tabs.mjs';

const root=new URL("../", import.meta.url);
const file=path=>readFileSync(fileURLToPath(new URL(path,root)),"utf8");

test("All twelve planned mobile features are explicitly tracked in PR220",()=>{
  const registry=file("lib/mobile-capabilities.ts");
  const ids=[...registry.matchAll(/\{id:"(m\d+)",title:/g)].map(x=>x[1]);
  assert.deepEqual(ids,Array.from({length:12},(_,i)=>"m"+(i+1)));
  assert.match(registry,/state:"blocked"/);
  assert.match(registry,/gate:"FCM\/APNs/);
  assert.match(registry,/cifrad[oa]/i);
});

test("Mobile toolkit requires a server session and never modifies learning records",()=>{
  const route=file("app/mobile/page.tsx");
  const ui=file("app/mobile/mobile-toolkit.tsx");
  assert.match(route,/getServerUser/);
  assert.match(route,/if\(!user\) redirect\("\/login"\)/);
  assert.match(ui,/Pocket Coach/);
  assert.match(ui,/BarcodeDetector/);
  assert.match(ui,/getUserMedia/);
  assert.match(ui,/type="datetime-local"/);
  assert.match(ui,/navigator\.share/);
  assert.match(ui,/capture="environment"/);
  assert.match(ui,/capture="user"/);
  assert.match(ui,/navigator\.vibrate/);
  assert.match(ui,/text\/calendar/);
  assert.match(ui,/sin conexión/);
  assert.doesNotMatch(ui,/\/api\/(?:exams|certificates|lessons)\/.*(?:POST|PUT)/);
  assert.doesNotMatch(ui,/service_role|serviceRole|SUPABASE_SECRET/);
});

test("Native Android widget uses the encrypted opt-in cache and navigates only to the app",()=>{
  const manifest=file("mobile/android/app/src/main/AndroidManifest.xml");
  const provider=file("mobile/android/app/src/main/java/com/garciloga/android/GarcilogaWidgetProvider.kt");
  const info=file("mobile/android/app/src/main/res/xml/garciloga_widget.xml");
  const layout=file("mobile/android/app/src/main/res/layout/widget_garciloga.xml");
  assert.match(manifest,/android\.appwidget\.provider/);
  assert.match(provider,/EngagementActivity::class\.java/);
  assert.match(provider,/EngagementStore\.read\(context\)/);
  assert.doesNotMatch(provider,/HttpURLConnection|openConnection|CookieManager/);
  assert.match(provider,/FLAG_IMMUTABLE/);
  // F12 keeps the public fallback, refreshing the explicitly downloaded cache
  // every thirty minutes without opening a network or authentication session.
  assert.match(info,/updatePeriodMillis="1800000"/);
  assert.match(layout,/mobile_widget_title/);
  assert.doesNotMatch(provider,/cookies|Supabase|access_token|SharedPreferences|userId|profile/);
});

test("Mobile toolkit has no insecure JS-to-native bridge or background private cache",()=>{
  const android=file("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
  const ui=file("app/mobile/mobile-toolkit.tsx");
  assert.doesNotMatch(android,/addJavascriptInterface\s*\(/);
  assert.doesNotMatch(ui,/caches\.open|indexedDB|localStorage\.setItem\s*\(/);
  assert.match(ui,/Sin transcripción ni envío/);
  assert.match(ui,/La foto permanece local/);
});

test("Authenticated Inicio keeps classic work, learning, and role-filtered dock destinations distinct from Pocket",()=>{
  const home=file("app/inicio/focus-home.tsx");
  const css=file("app/adaptive-workspace-mobile-20261023.css");
  assert.match(home,/href="\/mobile"/);
  assert.match(css,/\.gx-mobile-hub-entry/);
  const orgId='00000000-0000-4000-8000-000000000001';
  const personal=renderMobileTabs({coursesEnabled:true,roleTrainingActive:true,teamTabAllowed:true,orgId});
  assert.equal((personal.match(/<a /g)??[]).length,3);
  assert.match(personal,/gx-hr-classic-tabs/);
  assert.match(personal,/gx-support-dock-slot/);
  assert.match(personal,/href="\/courses"/);
  assert.match(personal,/href="\/mi-trabajo"/);
  assert.match(personal,/<button[^>]*gx-mobile-more/);
  assert.ok(!personal.includes('href="/teams/'));
  const denied=renderMobileTabs({orgId,workspace:'team',teamTabAllowed:false});
  assert.ok(!denied.includes('href="/teams/'));
  const team=renderMobileTabs({orgId,workspace:'team',teamTabAllowed:true});
  assert.equal((team.match(/<a /g)??[]).length,4);
  assert.ok(team.includes('href="/teams/'+orgId+'"'));
  assert.match(team,/aria-label="Equipo"/);
  const individual=renderMobileTabs({coursesEnabled:true,roleTrainingActive:true,orgId:null});
  assert.ok(individual.includes('href="/positions'));
  assert.ok(!individual.includes('href="/teams/'));
  const pocket=renderMobileTabs({orgId,mobileCenterEnabled:true});
  assert.equal((pocket.match(/<a /g)??[]).length,4);
  for(const href of ['/mobile','/mobile/jornada','/mobile/modulos','/profile'])assert.ok(pocket.includes('href="'+href+'"'),href);
  assert.doesNotMatch(pocket,/gx-hr-classic-tabs/);
});

test("Pocket Coach uses current account-scoped self-practice with honest fallback",()=>{
  const page=file("app/mobile/page.tsx");
  const mobile=file("app/mobile/mobile-toolkit.tsx");
  const engine=file("lib/academic-microlearning.ts");
  assert.match(page,/getServerUser\(\)/);
  assert.match(page,/from\("private_practice_progress"\)/);
  assert.match(page,/\.eq\("user_id",user\.id\)/);
  assert.match(page,/validPracticeProgress\(data\.progress\)/);
  assert.match(page,/microlearningPlan\(data\.progress\.role,data\.progress\.passed,3\)/);
  assert.doesNotMatch(page,/createAdminSupabase|service_role|serviceRole/);
  assert.match(mobile,/PocketCoachSuggestion/);
  assert.match(mobile,/recommendations\.length>0/);
  assert.match(mobile,/POCKET\[lesson%POCKET\.length\]/);
  assert.match(mobile,/href=\{"\/practice#sample-"/);
  assert.match(mobile,/No representan una evaluación ni una calificación/);
  assert.match(engine,/Ya exploraste estas muestras/);
});

test("Lean release can pause new mobile screens without disabling core app",()=>{
  const feature=file("lib/mobile-release.ts");
  const page=file("app/mobile/page.tsx");
  const home=file("app/inicio/focus-home.tsx");
  assert.match(feature,/GARCILOGA_MOBILE_PAUSED === "1"/);
  assert.match(page,/if\(mobileToolboxPaused\(\)\) redirect\("\/inicio"\)/);
  assert.match(home,/!mobileToolboxPaused\(\)/);
  assert.match(home,/href="\/mobile"/);
  assert.doesNotMatch(feature,/Stripe|payment|service_role/);
});

test("Mobile notice inbox is explicit refresh, same-origin and without background polling",()=>{
  const inbox=file("app/mobile/mobile-notices.tsx");
  const toolkit=file("app/mobile/mobile-toolkit.tsx");
  assert.match(inbox,/fetch\("\/api\/notifications"/);
  assert.match(inbox,/credentials:"same-origin"/);
  assert.match(inbox,/cache:"no-store"/);
  assert.match(inbox,/safeMobileNotice/);
  assert.match(inbox,/json\.incomplete===true/);
  assert.match(inbox,/controller\.current\?\.abort\(\)/);
  assert.match(toolkit,/<MobileNotices\/>/);
  assert.doesNotMatch(inbox,/setInterval\(|localStorage|PushManager/);
});


test("Classic HR dock keeps compact landscape geometry and yields to the keyboard",()=>{
  const css=file("app/mobile-layout-stability-20261120.css");
  const marker=css.indexOf("HR mobile option 2: compact landscape dock");
  assert.ok(marker>=0);
  const finalRules=css.slice(marker);
  assert.match(finalRules,/@media screen and \(max-width:767px\) and \(max-height:500px\)/);
  assert.match(finalRules,/\[data-mobile-experience="classic"\][^\n]*\.gx-hr-classic-tabs/);
  assert.match(finalRules,/min-height:44px!important/);
  assert.match(finalRules,/\[data-mobile-keyboard="true"\][^\n]*\.gx-hr-classic-tabs\s*\{\s*display:none!important/);
  assert.match(finalRules,/\.gx-support-dock-slot\s*\{\s*min-width:0/);
  assert.match(finalRules,/:focus-visible/);
});
