import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

// Compile the actual Kotlin Palette type and color reader, not a copied
// implementation. Android's getColor/R resources are the only substitutes.
const native=readFileSync(new URL('../mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt',import.meta.url),'utf8');
function extract(start,end){
 const i=native.indexOf(start),j=native.indexOf(end,i);
 assert.ok(i>=0&&j>i,'Native Kotlin color boundary not found: '+start);
 return native.slice(i,j);
}
const palette=extract('    private class Palette(', '\n\n    companion object');
const reader=extract('    private fun readNativePalette()', '\n\n    override fun onCreate');
const colors=['ink','canvas','canvasEnd','text','muted','action','onAction','coral','surfaceDay','surfaceNight'];
for(const key of colors)assert.match(reader,new RegExp(key+' = getColor\\(R\\.color\\.garciloga_'));
const ids=['ink','canvas','canvas_end','text','muted','action','on_action','coral','surface_day','surface_night'];
const colorConsts=ids.map((id,i)=>' const val garciloga_'+id+' = '+(i+1)).join('\n');
const accessor='listOf('+colors.map(key=>'p.'+key).join(',')+')';
const kotlin=[
 'object R { object color {',
 colorConsts,
 '} }',
 'class ColorHost {',
 ' var modeOffset=0',
 ' fun getColor(resource:Int)=resource+modeOffset',
 palette,
 reader,
 ' fun sample():List<Int>{val p=readNativePalette(); return '+accessor+'}',
 '}',
 'fun main(){',
 ' val h=ColorHost()',
 ' check(h.sample()==(1..10).toList())',
 ' h.modeOffset=100',
 ' check(h.sample()==(101..110).toList())',
 ' h.modeOffset=0',
 ' check(h.sample()==(1..10).toList())',
 ' println("KOTLIN_PALETTE_PASS=3")',
 '}'
].join('\n');

test('F3 native Kotlin palette recompiles and follows light/dark resource changes',t=>{
 const cc=spawnSync('kotlinc',['-version'],{encoding:'utf8',timeout:30000});
 if(cc.error?.code==='ENOENT'){t.skip('BLOCKED: Kotlin compiler unavailable');return}
 assert.equal(cc.status,0,cc.stderr);
 const j=spawnSync('java',['-version'],{encoding:'utf8',timeout:30000});
 if(j.error?.code==='ENOENT'){t.skip('BLOCKED: Java runtime unavailable');return}
 assert.equal(j.status,0,j.stderr);
 const dir=mkdtempSync(join(tmpdir(),'garciloga-f3-palette-'));
 try{
  const input=join(dir,'PaletteSmoke.kt'),jar=join(dir,'PaletteSmoke.jar');
  writeFileSync(input,kotlin);
  const compile=spawnSync('kotlinc',[input,'-include-runtime','-d',jar],{
   encoding:'utf8',timeout:110000,maxBuffer:2*1024*1024
  });
  assert.equal(compile.status,0,'Kotlin palette compilation failed: '+compile.stderr);
  const run=spawnSync('java',['-jar',jar],{encoding:'utf8',timeout:15000});
  assert.equal(run.status,0,'Kotlin palette validation failed: '+run.stderr);
  assert.match(run.stdout,/KOTLIN_PALETTE_PASS=3/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
