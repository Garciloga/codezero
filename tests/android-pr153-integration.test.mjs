import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(p,"utf8");
test("Native PR153 tools are integrated without reintroducing a 48px fixed toolbar",()=>{
 const main=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const native=read("mobile/android/app/src/main/java/com/garciloga/android/NativeTools.kt");
 const web=read("app/mobile/mobile-toolkit.tsx");
 assert.match(main,/nativeTools = NativeTools\(this, browser/);
 assert.match(main,/nativeTools\.showContextMenu\(browser\)/);
 assert.match(main,/request\.hasGesture\(\)/);
 assert.match(main,/request\.url\.host == "tools"/);
 assert.match(main,/request\.url\.path == "\/menu"/);
 assert.match(main,/Uri\.parse\(it\)\.path == "\/mobile"/);
 assert.match(native,/fun showContextMenu\(anchor: View\) = showMenu\(anchor\)/);
 for(const x of ["find_page","print_page","open_downloads","keep_awake","share_app_title"]){
  assert.ok(native.includes("R.string."+x),x);
 }
 assert.match(web,/garciloga:\/\/tools\/menu/);
 assert.doesNotMatch(main,/nativeToolbar\s*=\s*nativeTools\.toolbar\(\)/);
 assert.doesNotMatch(main,/toolbarHeight.*48/);
});
test("Launch shortcuts accept only whitelisted, HTTPS-local destinations",()=>{
 const main=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const xml=read("mobile/android/app/src/main/res/xml/shortcuts.xml");
 const manifest=read("mobile/android/app/src/main/AndroidManifest.xml");
 assert.match(xml,/shortcutId="continue"/);
 assert.match(xml,/shortcutId="help"/);
 assert.match(manifest,/android\.app\.shortcuts/);
 assert.match(manifest,/android:launchMode="singleTop"/);
 assert.match(main,/"dashboard" -> homeUrl \+ "inicio"/);
 assert.match(main,/"help" -> homeUrl \+ "help\/tickets"/);
 assert.match(main,/browser\.loadUrl\(shortcutUrl\(intent\) \?: hrefUrl\(intent\) \?: homeUrl\)/);
 assert.match(main,/setPositiveButton\(R\.string\.shortcut_open\)/);
});
test("Official vector logos and localized tools are part of the unified PR",()=>{
 const files=["brand_wordmark.xml","splash_icon.xml","ic_launcher_foreground.xml"];
 for(const file of files){
  const content=read("mobile/android/app/src/main/res/drawable/"+file);
  assert.match(content,/<vector/);
  assert.match(content,/android:pathData="[^"]+"/);
  if(file==='ic_launcher_foreground.xml'){
   assert.match(content,/#65E7AC/);
   assert.match(content,/#00604B/);
  }else{
   // La G antigua (gris y menta, geométrica) ya no se usa: solo la aprobada, con sus degradados.
   assert.doesNotMatch(content,/M78\.64 19\.86/);
   // El arranque lleva la G original con sus luces; la barra, la G aprobada plana.
   assert.match(content,file==='splash_icon.xml'?/#FF8FF0DC[\s\S]*#FF0AE9C0[\s\S]*#FF01D873/:/#B6FFDF[\s\S]*#81F3BD[\s\S]*#45D99B/);
  }
 }
 for(const locale of ["values","values-en","values-fr","values-pt"]){
  const xml=read("mobile/android/app/src/main/res/"+locale+"/strings.xml");
  for(const key of ["android_tools","find_page","print_page","shortcut_continue","shortcut_help"]){
   assert.ok(xml.includes('name="'+key+'"'),key);
  }
 }
});
