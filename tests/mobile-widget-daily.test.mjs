import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("Android widget keeps the public fallback and renders both sizes from local cache",()=>{
 const k=read("mobile/android/app/src/main/java/com/garciloga/android/GarcilogaWidgetProvider.kt");
 const layout=read("mobile/android/app/src/main/res/layout/widget_garciloga.xml");
 const xml=read("mobile/android/app/src/main/res/xml/garciloga_widget.xml");
 assert.match(k,/Calendar\.DAY_OF_YEAR/);
 assert.match(k,/setTextViewText\(R\.id\.widget_subtitle/);
 assert.match(layout,/android:id="@\+id\/widget_subtitle"/);
 assert.match(xml,/android:updatePeriodMillis="1800000"/);
 assert.match(k,/EngagementStore\.read\(context\)/);
 assert.match(k,/R\.layout\.widget_garciloga_small/);
 assert.doesNotMatch(k,/GarcilogaWidgetData\.fetch|HttpURLConnection|openConnection/);
 assert.doesNotMatch(k,/CookieManager|getSession|auth\.getUser|sessionToken|user_id|score|profileId/);
 for(const locale of ["values","values-en","values-pt","values-fr"]){
   const strings=read("mobile/android/app/src/main/res/"+locale+"/strings.xml");
   for(let i=1;i<=3;i++)assert.match(strings,new RegExp('name="mobile_widget_tip'+i+'"'));
 }
});
test("iOS WidgetKit timeline rotates public text without login or progress data",()=>{
 const swift=read("mobile/ios/GarcilogaWidget/GarcilogaLauncherWidget.swift");
 assert.match(swift,/calendar\.date\(byAdding: \.day/);
 assert.match(swift,/policy: \.atEnd/);
 assert.match(swift,/private var dailyPrompt: String/);
 for(const locale of ['"en"','"pt"','"fr"','"es"'])assert.match(swift,new RegExp(locale));
 assert.match(swift,/widgetURL\(URL\(string: "garciloga:\/\/open"\)\)/);
 assert.doesNotMatch(swift,/session|supabase|authToken|calificaciones|score|refreshToken/);
});
