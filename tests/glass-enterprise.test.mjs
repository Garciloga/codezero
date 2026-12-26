import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {glassEffects} from '../lib/glass-enterprise.ts';
test('glass uses modest effects with unknown hardware or touch and removes blending for accessibility/save-data',()=>{
 assert.equal(glassEffects({}),'subtle');assert.equal(glassEffects({memory:8,cores:8}),'full');for(const hint of [{memory:2,cores:8},{memory:8,cores:2},{memory:8,cores:8,coarse:true}])assert.equal(glassEffects(hint),'subtle');for(const hint of [{reducedTransparency:true},{highContrast:true},{forcedColors:true},{saveData:true}])assert.equal(glassEffects({...hint,memory:8,cores:8}),'opaque');
});
const source=fs.readFileSync('public/theme-init.js','utf8');
function firstPaint({hour=12,mode,systemDark=false,blocked=false,server}={}){const root={dataset:{appearanceKey:'account',...(server?{appearance:server}:{})}},meta={content:null,setAttribute(k,v){this[k]=v;}};class LocalDate extends Date{getHours(){return hour;}}
 vm.runInNewContext(source,{document:{documentElement:root,querySelectorAll:()=>[meta]},localStorage:{getItem:()=>{if(blocked)throw Error('Storage denied');return mode?JSON.stringify({mode}):null;}},matchMedia:()=>({matches:systemDark}),Date:LocalDate});return {mode:root.dataset.appearance,chrome:meta.content};}
test('scheduled first paint uses local boundaries; manual and server selections remain authoritative',()=>{
 for(const [hour,expected]of [[7,'dark'],[8,'light'],[18,'light'],[19,'dark']])assert.equal(firstPaint({mode:'schedule',hour}).mode,expected);
 assert.equal(firstPaint({mode:'dark',hour:12}).mode,'dark');assert.equal(firstPaint({mode:'light',hour:1}).mode,'light');assert.equal(firstPaint({mode:'dark',server:'light'}).mode,'light');assert.equal(firstPaint({server:'dark'}).chrome,'#0B1512');
});
test('denied storage still sets system theme and chrome before hydration',()=>{
 assert.deepEqual(firstPaint({blocked:true,systemDark:true}),{mode:'dark',chrome:'#0B1512'});assert.deepEqual(firstPaint({blocked:true,systemDark:false}),{mode:'light',chrome:'#F6F5F0'});
});
