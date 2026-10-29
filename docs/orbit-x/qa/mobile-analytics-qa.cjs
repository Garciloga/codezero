const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {load,React,dom,vendor,override}=require('./source-runtime.cjs');
let currentLocale='es';
const messages=Object.fromEntries(['en','pt','fr'].map(locale=>[locale,require('../../../lib/localization/'+locale+'-client-extension.json')]));
override('./localization/provider',{useLanguage:()=>({locale:currentLocale,t:text=>messages[currentLocale]?.[text]??text})});
const base=path.resolve(__dirname,'../../..');
const Heatmap=load(base+'/app/components/orbit-heatmap.tsx').default;
const Mobility=load(base+'/app/components/orbit-mobility.tsx').default;
const Activity=load(base+'/app/components/orbit-activity-charts.tsx').default;
const Trends=load(base+'/app/components/orbit-business-trends.tsx').default;
const Chart=load(base+'/app/components/orbit-chart.tsx').default;
const {personalMobility}=load(base+'/lib/orbit-analytics-view.ts');
const checks=[];const check=async(label,fn)=>{await fn();checks.push({label,status:'PASS'});};
const cells=[{key:'communication',name:'Comunicación QA',count:3,level:3,expected:2},{key:'data',name:'Datos QA',count:1,level:null,expected:3}];
const dest=[{key:'new-role',title:'Destino QA',expected:{communication:4,data:0}}];
const renderHeat=(props={})=>dom.renderToStaticMarkup(React.createElement(Heatmap,{cells,...props}));
const renderMob=(props={})=>dom.renderToStaticMarkup(React.createElement(Mob,{data:personalMobility(cells,true),cells,destinations:dest,...props}));

(async()=>{
 await check('Heatmap keeps desktop semantic table and independent mobile card list',()=>{
  const html=renderHeat();
  assert.match(html,/<table/);assert.match(html,/aria-label="Mi mapa de competencias en tarjetas"/);
  assert.match(html,/Comunicación QA/);assert.match(html,/Sin evidencia suficiente/);
  assert.match(html,/data-level="empty"/);assert.ok(!html.includes('PRIVATE_PEER'));
 });
 await check('Heatmap does not invent a level for a missing observation',()=>{
  const html=renderHeat({cells:[{key:'data',name:'Sin evidencia QA',count:1,level:null,expected:0}]});
  assert.match(html,/Sin evidencia suficiente/);assert.ok(!html.includes('aria-label="Sin evidencia QA: 0\/4'));
 });
 await check('Mobility keeps accessible desktop table and mobile description list',()=>{
  const html=renderMob();
  assert.match(html,/<table/);assert.match(html,/mobilityCards/);
  assert.match(html,/<dl>/);assert.match(html,/Comunicación QA/);assert.match(html,/No evaluable/);
  assert.ok(!html.includes('PRIVATE_PEER'));
 });
 await check('English, Portuguese and French render translated controls without altering personal evidence',()=>{
  for(const [locale,expectedHeading] of [['en','My competency heatmap'],['pt','Meu mapa de competências'],['fr','Ma carte thermique des compétences']]){
   currentLocale=locale;
   const heat=renderHeat(),mob=renderMob();
   assert.ok(heat.includes(expectedHeading),locale+': heatmap heading');
   assert.ok(heat.includes(messages[locale]['Sin evidencia suficiente']),locale+': unknown evidence');
   assert.ok(mob.includes(messages[locale]['Puesto de referencia']),locale+': reference role label');
   assert.ok(mob.includes(messages[locale]['Objetivos y brechas observadas']),locale+': mobility heading');
   assert.ok(heat.includes('Comunicación QA')&&mob.includes('Comunicación QA'),locale+': personal skill names are never translated');
   assert.ok(mob.includes('3/4'),locale+': level is unchanged');
  }
  currentLocale='es';
 });
 await check('Activity panels translate canonical labels without rewriting private skill names or inventing zero buckets',()=>{
  currentLocale='en';
  const html=dom.renderToStaticMarkup(React.createElement(Activity,{
   parts:[{key:'completed',label:'Completadas',value:1},{key:'pending',label:'Pendientes',value:2}],
   total:3,groups:[{key:'communication',label:'Comunicación QA',completed:1,pending:2},{key:'unclassified',label:'Sin clasificación canónica',completed:0,pending:0}]
  }));
  assert.ok(html.includes('My activity status'));
  assert.ok(html.includes('Completed')&&html.includes('Pending'));
  assert.ok(html.includes('Comunicación QA'),'authorized competency name stays unchanged');
  assert.ok(html.includes('Not classified in the canonical model'));
  assert.ok(!html.includes('NaN%'),'empty buckets do not yield invalid widths');
  currentLocale='es';
 });
 await check('Enterprise trend selectors translate only the authorized fixed BI metric labels',()=>{
  currentLocale='fr';
  const html=dom.renderToStaticMarkup(React.createElement(Trends,{data:{
   measures:[{key:'activity_events',label:'Eventos de actividad',unit:'eventos',kind:'flow'}],
   trend:[{day:'2026-10-01',values:{activity_events:2}}],
  }}));
  assert.ok(html.includes('Indicateur de tendance'));
  assert.ok(html.includes("Événements d'activité"));
  assert.ok(html.includes('Évolution quotidienne'));
  assert.ok(html.includes('2026-10-01'),'authorized date is unmodified');
  currentLocale='es';
 });

 await check('Chart SVG and accessible table share sanitized readings and keep real zero',()=>{
  currentLocale='en';
  const html=dom.renderToStaticMarkup(React.createElement(Chart,{
   title:'QA trend',unit:'events',max:0,points:[
    {label:'valid-zero',value:0},{label:'bad-nan',value:NaN},
    {label:'bad-infinity',value:Infinity},{label:'bad-negative',value:-3},
    {label:'valid-positive',value:4}
   ]
  }));
  assert.ok(html.includes('QA trend'));
  assert.ok(!html.includes('NaN')&&!html.includes('Infinity'),'SVG must not contain invalid numbers');
  assert.ok(html.includes('No data'),'invalid values are missing, not zero');
  assert.ok(html.includes('0 events'),'a valid zero remains visible');
  assert.ok(html.includes('View chart data'),'chart disclosure is localized');
  assert.ok(!/d="[^"]*(?:NaN|Infinity)/.test(html),'SVG path must remain finite');
  currentLocale='es';
 });
 await check('Mobility disables its destination filter when the personal source is absent',()=>{
  const html=renderMob({data:null});
  assert.match(html,/Sin datos disponibles para comparar objetivos/);assert.ok(!html.includes('objetivos observados alcanzados'));
 });
 const {parseHTML}=await import(require('node:url').pathToFileURL(path.resolve(process.env.ORBIT_QA_VENDOR_DIR,'linkedom.mjs')).href);
 const {window}=parseHTML('<html><body><main id="root"></main></body></html>');
 Object.assign(global,{window,document:window.document,HTMLElement:window.HTMLElement,Element:window.Element,Node:window.Node});
 window.HTMLElement.prototype.showModal=function(){this.open=true;this.setAttribute('open','');};
 window.HTMLElement.prototype.close=function(){this.open=false;this.removeAttribute('open');this.dispatchEvent(new window.Event('close'));};
 window.HTMLElement.prototype.focus=function(){document.focusedElement=this;};
 const client=vendor('client'),mount=document.getElementById('root'),ui=client.createRoot(mount);
 const flush=()=>new Promise(resolve=>setTimeout(resolve,15));
 const render=async element=>{ui.render(element);await flush();await flush();};
 await check('Opening a mobile heatmap tile uses the SAME current personal data',async()=>{
  await render(React.createElement(Heatmap,{cells}));
  const tile=mount.querySelector('ul[aria-label="Mi mapa de competencias en tarjetas"] button');
  assert.ok(tile);tile.dispatchEvent(new window.Event('click',{bubbles:true,cancelable:true}));
  await flush();
  const dialog=mount.querySelector('dialog');
  assert.ok(dialog?.open);
  assert.match(dialog.textContent,/Comunicación QA/);assert.match(dialog.textContent,/3\/4/);
 });
 await check('An updated scope replaces inspector facts rather than retaining stale snapshots',async()=>{
  const next=cells.map(c=>c.key==='communication'?{...c,level:1,count:4}:c);
  await render(React.createElement(Heatmap,{cells:next}));
  const dialog=mount.querySelector('dialog');
  assert.ok(dialog?.open);
  assert.match(dialog.textContent,/1\/4/);assert.ok(!dialog.textContent.includes('Nivel: 3/4'));
 });
 await check('Removing a selected competency closes its dialog and removes its facts',async()=>{
  await render(React.createElement(Heatmap,{cells:[]}));
  const dialog=mount.querySelector('dialog');assert.ok(!dialog?.open);
  assert.ok(!dialog.textContent.includes('Comunicación QA'));assert.match(dialog.textContent,/ya no pertenece al filtro/);
 });
 await check('Destination selection does not add new reads or change the assigned target',async()=>{
  await render(React.createElement(Mobility,{data:personalMobility(cells,true),cells,destinations:dest}));
  const select=mount.querySelector('select');assert.ok(select);
  select.value='new-role';select.dispatchEvent(new window.Event('change',{bubbles:true}));
  await flush();
  assert.match(mount.textContent,/Destino QA/);
  assert.match(mount.textContent,/Perfil editorial de referencia/);
  assert.equal(cells[0].expected,2);
 });
 ui.unmount();
 fs.writeFileSync(path.resolve(__dirname,'../mobile-analytics-qa.json'),JSON.stringify({
  scope:'Synthetic authorized personal DTOs; actual React SSR/ReactDOM in LinkeDOM. No real browser layout, sessions, RLS, Next build or Android.',
  checks
 },null,2)+'\n');
 console.log(JSON.stringify({pass:checks.length,fail:0}));
})().catch(error=>{console.error(error);process.exitCode=1;});
