import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("F3: four active tabs override legacy five-track styles while respecting native insets",()=>{
 const tabs=source("app/components/mobile-tabs.tsx");
 const breathing=source("app/mobile-nav-breathing-20261022.css");
 const shell=source("app/f6-mobile-shell-20261022.css");
 assert.match(tabs,/const links=\[/);
 assert.match(breathing,/grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
 assert.match(shell,/grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
 assert.doesNotMatch(breathing,/grid-template-columns:\s*repeat\(4/);
 assert.doesNotMatch(shell,/grid-template-columns:\s*repeat\(4/);
 const premium=source("app/orbit-x-premium-all-modules-20261028.css");
 assert.match(premium,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 const pocket=tabs.slice(tabs.indexOf('const personal=mobileCenterEnabled?['),tabs.indexOf(']:[',tabs.indexOf('const personal=mobileCenterEnabled?[')));
 assert.match(pocket,/href:"\/profile"/);
 assert.doesNotMatch(tabs.slice(tabs.indexOf(']:[',tabs.indexOf('const personal=mobileCenterEnabled?['))),/href:"\/profile"/);
 assert.match(shell,/min-height:60px;/);
});

test("F3: organization membership alone cannot expose the Teams dock tab",()=>{
 const tabs=source("app/components/mobile-tabs.tsx");
 const shell=source("app/components/vivo-shell.tsx");
 assert.match(tabs,/const showTeams=Boolean\(orgId&&teamTabAllowed\)/);
 assert.match(tabs,/workspace==='team'&&showTeams&&orgId\?/);
 assert.match(tabs,/href:base,label:t\.team/);
 assert.match(shell,/teamTabAllowed=\{Boolean\(team\)\}/);
 assert.match(shell,/availableWorkspaces\(config\)/);
 assert.match(shell,/navigationForWorkspace\(config,currentSpace\)/);
 assert.match(shell,/const team = role && \(role !== "learner" \|\| org\?\.can_view_teams\)/);
});

test("F3: active subsection is scrolled horizontally without moving the document",()=>{
 const nav=source("app/components/orbit-navigation.tsx");
 const css=source("app/components/orbit-navigation.module.css");
 assert.match(nav,/tabsRef=useRef<HTMLElement>\(null\)/);
 assert.match(nav,/tabs\.scrollTo\(\{left:Math\.max\(0,left\),behavior:'auto'\}\)/);
 assert.doesNotMatch(nav,/\.scrollIntoView\(/);
 assert.match(css,/@media \(max-width: 900px\)/);
 assert.match(css,/scroll-snap-type:x proximity/);
 assert.match(css,/overscroll-behavior-x:contain/);
});

test("F3: native and browser WebViews reserve only their respective system insets",()=>{
 const shell=source("app/f6-mobile-shell-20261022.css");
 const viewport=source("app/mobile-viewport.css");
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 assert.match(shell,/padding-bottom:calc\(76px \+ env\(safe-area-inset-bottom,0px\)\)/);
 assert.doesNotMatch(shell,/\[data-native-insets="true"\] \.vivo-shell/);
 assert.doesNotMatch(viewport,/\[data-native-insets="true"\] \.vivo-shell/);
 assert.doesNotMatch(source("app/mobile-nav-breathing-20261022.css"),/\[data-native-insets="true"\] \.vivo-shell/);
 assert.match(viewport,/data-mobile-keyboard="true"\] \.garciloga-mobile-tabs/);
 assert.match(viewport,/@media \(max-width:900px\) and \(max-height:500px\)/);
 assert.match(native,/webViewSupportsSafeArea = webViewMajorVersion >= 136/);
 assert.match(native,/val webTop = if \(webViewSupportsSafeArea\) 0 else bars\.top/);
 assert.doesNotMatch(native,/addJavascriptInterface\s*\(/);
});

test("F3: mobile navigation uses authorized workspaces, feature gates and the shared search catalog",()=>{
 const navigation=source("lib/navigation-workspaces.ts");
 const shell=source("app/components/vivo-shell.tsx");
 assert.match(navigation,/if\(org&&\(leaders\.has\(role\?\?''\)\|\|c\.canViewTeams\)\)/);
 assert.match(navigation,/if\(!company\)return \[\]/);
 assert.match(navigation,/if\(!platform\)return \[\]/);
 assert.match(navigation,/if\(!org\|\|!availableWorkspaces\(c\)\.some\(w=>w\.id==='team'\)\)return \[\]/);
 assert.match(navigation,/group\('PRISMA',c\.prisma\?/);
 assert.match(navigation,/const nonempty=.*sections\.filter\(s=>s\.items\.length>0\)/);
 assert.match(shell,/const workspaces=availableWorkspaces\(config\)/);
 assert.match(shell,/const currentSpace=permittedWorkspace\(preferredSpace,visibleWorkspaces\)/);
 assert.match(shell,/const groups=operationalMobile\?mobileOperationalGroups\(navigationForWorkspace\(config,currentSpace\)\):navigationForWorkspace\(config,currentSpace\)/);
 assert.match(shell,/const allSearchGroups=visibleWorkspaces\.flatMap\(space=>navigationForWorkspace\(config,space\.id\)/);
});

test("F3: test APK script is review-only and never signs or uploads builds",()=>{
 const script=source("scripts/build-orbit-android.sh");
 assert.match(script,/\-PgarcilogaReview=true/);
 assert.match(script,/:app:testDebugUnitTest :app:assembleDebug/);
 assert.match(script,/gradle\/wrapper\/gradle-wrapper\.jar/);
 assert.doesNotMatch(script,/:app:assembleRelease|:app:publish|:app:bundleRelease|signingConfig/);
 assert.match(script,/unzip -tqq "\$apk_path"/);
 assert.match(script,/aapt_bin/);
 assert.match(script,/dump badging "\$apk_path"/);
 assert.match(script,/name='com\.garciloga\.android\.review'/);
 assert.match(script,/versionName='1\.3\.0-review-orbit-f3'/);
 assert.match(script,/application-debuggable/);
});


test("F3: Android Back dismisses trusted mobile disclosure before navigating",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const method=native.slice(native.indexOf("private fun navigateBack()"),native.indexOf("@Deprecated(\"Usado para Android 12"));
 assert.match(method,/isTrustedOrigin\(Uri\.parse\(currentUrl\)\)/);
 assert.match(method,/document\.querySelector\('details\.vivo-mobile-navigation\[open\]'\)/);
 assert.match(method,/menu\.open = false;/);
 assert.match(method,/trigger\.focus\(\{preventScroll:true\}\)/);
 assert.match(method,/if \(browser\.url != currentUrl\) return@evaluateJavascript/);
 assert.match(method,/browser\.evaluateJavascript\(closeMenu\)/);
 assert.match(method,/if \(result\?\.trim\(\) == "true"\) return@evaluateJavascript/);
 assert.match(method,/browser\.canGoBack\(\)\) browser\.goBack\(\) else finish\(\)/);
 assert.doesNotMatch(method,/addJavascriptInterface|loadUrl\("javascript:/);
});

test("F3: keyboard state is not undone by compact landscape dock styles",()=>{
 const css=source("app/mobile-viewport.css");
 const start=css.indexOf("html[data-design=\"vivo\"][data-mobile-keyboard=\"true\"] .vivo-shell{padding-bottom:0}");
 assert.ok(start>=0);
 assert.match(css,/@media \(max-width:900px\) and \(max-height:500px\)/);
 assert.doesNotMatch(css,/\[data-native-insets="true"\]/);
 assert.match(css,/padding-bottom:calc\(58px \+ env\(safe-area-inset-bottom,0px\)\)/);
 const shell=source("app/f6-mobile-shell-20261022.css");
 assert.doesNotMatch(shell,/\[data-native-insets="true"\] \.vivo-shell/);
});


test("F3: dock keeps readable labels and visible keyboard focus on narrow phones",()=>{
 const css=source("app/f6-mobile-shell-20261022.css");
 assert.match(css,/\.garciloga-mobile-tabs a:focus-visible\s*\{\s*outline:3px solid var\(--vivo-focus,var\(--vivo-primary\)\)/);
 assert.match(css,/@media\(max-width:360px\)[\s\S]*?\.garciloga-mobile-tabs a > span \{font-size:12px;/);
});

test("F3: the opened module menu is bounded by the visual viewport when IME appears",()=>{
 const viewport=source("app/mobile-viewport.css");
 assert.match(viewport,/\[data-mobile-keyboard="true"\] \.vivo-shell \.vivo-mobile-navigation\[open\]>nav\{max-height:max\(0px,min\(580px,68dvh/);
 assert.doesNotMatch(viewport,/max-height:max\(112px/);
 assert.match(viewport,/var\(--gx-visible-height,100dvh\) - 116px/);
});

test("F3: rapid Android Back gestures are coalesced while the trusted page is evaluated",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const block=native.slice(native.indexOf("private fun navigateBack()"),native.indexOf("@Deprecated(\"Usado para Android 12"));
 assert.match(native,/private var backDecisionPending = false/);
 assert.match(block,/if \(backDecisionPending\) return/);
 assert.match(block,/backDecisionPending = true/);
 assert.match(block,/browser\.evaluateJavascript\(closeMenu\) \{ result ->[\s\S]*?if \(token != backDecisionToken\) return@evaluateJavascript/);
 assert.match(block,/backDecisionTimeout\?\.let \{ chromeHandler\.removeCallbacks\(it\) \}/);
 assert.match(block,/if \(browser\.url != currentUrl\) return@evaluateJavascript/);
 assert.doesNotMatch(native,/addJavascriptInterface\s*\(/);
});

test("F3: dock labels remain bounded to two lines with full accessible names",()=>{
 const css=source("app/f6-mobile-shell-20261022.css");
 const tabs=source("app/components/mobile-tabs.tsx");
 assert.match(css,/max-height:2\.5em;\s*overflow:hidden;/);
 assert.match(tabs,/aria-label=\{item\.label\} title=\{item\.label\}/);
});


test("F3: Escape only dismisses an open mobile navigation disclosure",()=>{
 const shell=source("app/components/vivo-shell.tsx");
 assert.match(shell,/event\.key === "Escape" &&\s*menu\.current\?\.open &&\s*matchMedia\(MOBILE_SHELL_QUERY\)\.matches/);
 assert.match(shell,/const MOBILE_SHELL_QUERY = MOBILE_OPERATIONAL_QUERY;/);
 assert.match(source("lib/mobile-operational-navigation.ts"),/export const MOBILE_OPERATIONAL_QUERY = "\(max-width:900px\), \(\(pointer:coarse\) and \(hover:none\) and \(max-width:1250px\)\)"/);
 assert.match(shell,/event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*menu\.current\.open = false;/);
 assert.match(shell,/menu\.current\.querySelector\("summary"\)\?\.focus\(\)/);
});

test("F3: Chromium smoke distinguishes unavailable browser from layout failure",()=>{
 const runner=source("scripts/orbit-x-f3-browser-smoke.mjs");
 assert.match(runner,/process\.exitCode=2/);
 assert.match(runner,/BLOCKED: Chromium did not complete/);
 assert.match(runner,/--user-data-dir=/);
 assert.match(runner,/--disable-background-networking/);
});


test("F3: mobile SSR menu stays hidden until the viewport hydration gate is ready",()=>{
 const shell=source("app/components/vivo-shell.tsx");
 const mobile=source("app/f6-mobile-shell-20261022.css");
 assert.match(shell,/<details\s+ref=\{menu\}\s+open\s+className="vivo-mobile-navigation"/);
 assert.match(shell,/menu\.current\.dataset\.navigationReady = "true"/);
 assert.match(mobile,/\.vivo-mobile-navigation:not\(\[data-navigation-ready="true"\]\) > nav\s*\{\s*display:none!important;/);
 assert.match(mobile,/@media \(max-width:900px\)/);
});


test("F3: each Android Back response is owned by a request token and a timeout",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const block=native.slice(native.indexOf("private fun navigateBack()"),native.indexOf("@Deprecated(\"Usado para Android 12"));
 assert.match(native,/private var backDecisionToken = 0L/);
 assert.match(native,/private var backDecisionTimeout: Runnable\?/);
 assert.match(block,/val token = \+\+backDecisionToken/);
 assert.match(block,/chromeHandler\.postDelayed\(timeout, 1500L\)/);
 assert.match(block,/if \(token == backDecisionToken\) invalidateBackDecision\(\)/);
 assert.match(block,/if \(token != backDecisionToken\) return@evaluateJavascript/);
});

test("F3: native and SPA navigation invalidate stale Back decisions",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 assert.match(native,/override fun onPageStarted[\s\S]{0,230}invalidateBackDecision\(\)/);
 assert.match(native,/override fun doUpdateVisitedHistory[\s\S]{0,230}invalidateBackDecision\(\)/);
 assert.match(native,/override fun onDestroy\(\) \{[\s\S]{0,120}invalidateBackDecision\(\)/);
 assert.match(native,/private fun invalidateBackDecision\(\) \{\s*backDecisionToken \+= 1\s*backDecisionPending = false/);
});


test("F3: navigation focus leaves collapsed mobile disclosure after a link click",()=>{
 const shell=source("app/components/vivo-shell.tsx");
 assert.match(shell,/aria-label="Navegación de Garciloga" onClick=\{event => \{/);
 assert.match(shell,/menu\.current\.open = false;\s*\/\/ Do not interrupt the first tap[^\n]*\s*menuNavigationFromPath\.current = path;/);
 assert.match(shell,/menuNavigationFromPath\.current !== null && menuNavigationFromPath\.current !== path[\s\S]*?menuNavigationFromPath\.current = null;\s*document\.getElementById\("main-content"\)\?\.focus\(\{preventScroll:true\}\)/);
 assert.match(shell,/className="vivo-content" id="main-content" tabIndex=\{-1\}/);
});

test("F3: clicking outside a mobile menu does not leave focus in hidden content",()=>{
 const shell=source("app/components/vivo-shell.tsx");
 assert.match(shell,/const focusWasInside = menu\.current\.contains\(document\.activeElement\)/);
 assert.match(shell,/if \(focusWasInside\) menu\.current\.querySelector\("summary"\)\?\.focus\(\{preventScroll:true\}\)/);
 assert.match(shell,/document\.addEventListener\("pointerdown", closeOutside, \{ passive: true \}\)/);
});


test("F3: React viewport keeps IME baseline through blur and resets zoom marker",()=>{
 const component=source("app/components/mobile-viewport.tsx");
 const geometry=source("lib/mobile-viewport.ts");
 assert.match(component,/nextMobileViewportBaseline\(\{/);
 assert.match(component,/baselineHeight=baseline\.height/);
 assert.match(component,/baselineWidth=baseline\.width/);
 assert.match(component,/Math\.abs\(\(viewport\?\.scale\?\?1\)-1\)>\.05/);
 assert.doesNotMatch(component,/else if\(!editing\)baselineHeight=window\.innerHeight/);
 assert.match(geometry,/visibleHeight>=baselineHeight-24/);
 assert.match(geometry,/Math\.abs\(width-baselineWidth\)>40/);
});


test("F3: dock remains hidden between editor focus events while IME is visible",()=>{
 const component=source("app/components/mobile-viewport.tsx");
 const helper=source("lib/mobile-viewport.ts");
 const regression=source("tests/orbit-x-f3-viewport-client.test.mjs");
 assert.match(component,/shouldHideMobileDock\(\{keyboard:state\.keyboard,previousKeyboard:wasKeyboard,editing,baselineHeight,visibleHeight:state\.height,width\}\)/);
 assert.match(component,/focusScrollPending=true;schedule\(\)/);
 assert.match(component,/if\(keyboard&&\(!wasKeyboard\|\|focusScrollPending\)&&editing/);
 assert.match(helper,/export function shouldHideMobileDock\(/);
 assert.match(helper,/if\(editing\|\|!previousKeyboard\)return false/);
 assert.match(regression,/blur followed by visible viewport recovery reveals dock/);
 assert.match(regression,/an already-open IME scrolls each newly focused hidden field/);
});

test("F3: Android Back does not consume hidden SSR disclosure and supports legacy focus",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const browser=source("tests/orbit-x-f3-android-back-js.test.mjs");
 assert.match(native,/menu\.dataset\.navigationReady !== 'true'/);
 assert.match(native,/try \{trigger\.focus\(\{preventScroll:true\}\);\}/);
 assert.match(native,/try \{trigger\.focus\(\);\} catch \(_\) \{\}/);
 assert.match(browser,/invisible SSR-open menu does not consume Android Back/);
 assert.match(browser,/legacy focus API falls back to parameterless focus/);
 assert.match(browser,/runInNewContext\(closeMenu/);
});


test("F3: modified link clicks preserve the current disclosure and keyboard focus",()=>{
 const shell=source("app/components/vivo-shell.tsx");
 const testSource=source("tests/orbit-x-f3-menu-click.test.mjs");
 assert.match(shell,/event\.defaultPrevented \|\| event\.button !== 0/);
 assert.match(shell,/event\.metaKey \|\| event\.ctrlKey \|\| event\.shiftKey \|\| event\.altKey/);
 assert.match(shell,/target instanceof Element && target\.closest\("a"\)/);
 assert.match(testSource,/runInNewContext\('\(function\(event\)\{'/);
 assert.match(testSource,/new tab \(Ctrl\)/);
 assert.match(testSource,/keyboard activation without pointer detail/);
});


test("F3: system Back does not touch destroyed Activity WebView and Kotlin compilation is covered",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const smoke=source("tests/orbit-x-f3-kotlin-back.test.mjs");
 const method=native.slice(native.indexOf("private fun navigateBack()"),native.indexOf("@Deprecated(\"Usado para Android 12"));
 assert.match(method,/if \(isFinishing \|\| isDestroyed\) return\s*if \(!::browser\.isInitialized\)/);
 assert.match(smoke,/const methods=source\.slice\(start,end\)/);
 assert.match(smoke,/spawnSync\('kotlinc'/);
 assert.match(smoke,/KOTLIN_BACK_PASS=12/);
 assert.match(smoke,/destroyed activity ignores new Back callback/);
});


test("F3: live system theme uses shared Kotlin palette and package-isolated QA shortcuts",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const suite=source("tests/orbit-x-f3-theme-shortcuts.test.mjs");
 const kotlin=source("tests/orbit-x-f3-kotlin-palette.test.mjs");
 assert.match(native,/private fun readNativePalette\(\): Palette = Palette\(/);
 assert.match(native,/override fun onConfigurationChanged\(newConfig: Configuration\) \{/);
 assert.match(native,/refreshOfflinePanelTheme\(\)/);
 assert.match(suite,/QA shortcuts target the distinct installed QA package/);
 assert.match(kotlin,/KOTLIN_PALETTE_PASS=3/);
 assert.doesNotMatch(native,/la app lo adopta en su siguiente apertura/);
});


test("F3: Android native appearance ignores stale and foreign WebView replies",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const jvm=source("tests/orbit-x-f3-kotlin-chrome.test.mjs");
 const verifier=source("scripts/orbit-x-f3-verify.sh");
 assert.match(native,/private var chromeQueryToken = 0L/);
 assert.match(native,/private fun invalidateChromeQuery\(\)/);
 assert.match(native,/val token = \+\+chromeQueryToken/);
 assert.match(native,/if \(token != chromeQueryToken \|\| !chromePollingActive \|\| isFinishing \|\| isDestroyed/);
 assert.match(native,/browser !== view \|\| browser\.url != url/);
 assert.match(native,/override fun onPause\(\) \{\s*chromePollingActive = false\s*invalidateChromeQuery\(\)/);
 assert.match(native,/override fun onDestroy\(\) \{\s*chromePollingActive = false\s*invalidateChromeQuery\(\)/);
 assert.match(native,/if \(newNight == systemNight\) return\s*invalidateChromeQuery\(\)/);
 assert.match(native,/override fun onPageStarted[\s\S]{0,200}invalidateChromeQuery\(\)/);
 assert.match(native,/override fun doUpdateVisitedHistory[\s\S]{0,220}invalidateChromeQuery\(\)/);
 assert.match(jvm,/KOTLIN_CHROME_PASS=12/);
 assert.match(verifier,/tests\/orbit-x-f3-kotlin-chrome\.test\.mjs/);
});


test("F3: Android chrome polling stops on pause and resumes only in foreground",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const kotlin=source("tests/orbit-x-f3-kotlin-chrome.test.mjs");
 assert.match(native,/private var chromePollingActive = false/);
 assert.match(native,/if \(!chromePollingActive \|\| isFinishing \|\| isDestroyed\) return/);
 assert.match(native,/if \(chromePollingActive && !isFinishing && !isDestroyed\)/);
 assert.match(native,/override fun onResume\(\)[\s\S]{0,120}chromePollingActive = true/);
 assert.match(native,/private fun syncChromeWithPage[\s\S]{0,200}!chromePollingActive/);
 assert.match(kotlin,/paused activity rejects both new queries and late replies/);
 assert.match(kotlin,/resuming foreground permits a fresh trusted sample/);
});


test("F3: Kotlin native polling Runnable cannot restart after pause or destruction",()=>{
 const native=source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const runnable=source("tests/orbit-x-f3-kotlin-chrome-polling.test.mjs");
 const offline=source("scripts/orbit-x-f3-verify.sh");
 assert.match(native,/private val chromeSync = object : Runnable/);
 assert.match(native,/if \(!chromePollingActive \|\| isFinishing \|\| isDestroyed\) return/);
 assert.match(native,/if \(chromePollingActive && !isFinishing && !isDestroyed\)/);
 assert.match(native,/override fun onPause\(\) \{\s*chromePollingActive = false/);
 assert.match(native,/override fun onDestroy\(\) \{\s*chromePollingActive = false/);
 assert.match(native,/override fun onResume\(\)[\s\S]{0,170}chromePollingActive = true/);
 assert.match(runnable,/KOTLIN_POLLING_PASS=8/);
 assert.match(runnable,/already-dispatched callback cannot requeue after pause/);
 assert.match(offline,/tests\/orbit-x-f3-kotlin-chrome-polling\.test\.mjs/);
});
