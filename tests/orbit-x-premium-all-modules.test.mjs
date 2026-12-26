import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderMobileTabs} from './helpers/render-mobile-tabs.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=read('app/orbit-x-premium-all-modules-20261028.css');
const shell=read('app/components/vivo-shell.tsx');
const nav=read('app/components/mobile-tabs.tsx');

test('mobile bottom dock contains four functional destinations, no duplicate settings',()=>{
  for(const locale of ['es','en','pt','fr']){
    const html=renderMobileTabs({locale,prismaActive:true,coursesEnabled:true,roleTrainingActive:true});
    assert.equal((html.match(/<a /g)??[]).length,3);
    for(const path of ['/inicio?vista=alumno','/courses','/positions'])
      assert.ok(html.includes('href="'+path+'"'),path);
    assert.ok(!html.includes('href="/profile"'));
  }
  assert.match(nav,/const showTeams=Boolean\(orgId&&teamTabAllowed\)/);
  assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css,/safe-area-inset-bottom/);
});

test('avatar menu retains direct profile destination and organization navigation',()=>{
  assert.match(shell,/className="vivo-mobile-profile-shortcut" href="\/profile"/);
  assert.match(shell,/ProfileAvatar name=\{name\} version=\{avatarVersion\} userId=\{userId\}/);
  assert.match(shell,/groups\.map\(\(g\) => \(/);
  assert.match(shell,/teamTabAllowed=\{Boolean\(team\)\}/);
});

test('shared premium layer covers cards, buttons, inputs, reading disclosures and a11y',()=>{
  for(const token of ['.card','.gx-panel','.inicio-card','.gx-dashboard-widget',
    '.published-course-card','.gx-mission','.btn','.gx-button',
    'textarea','select','details.oxp-disclosure','details.oxp-intro',
    'prefers-reduced-motion','forced-colors','focus-visible'])
    assert.ok(css.includes(token),token);
  assert.match(read('app/layout.tsx'),/import "\.\/orbit-x-premium-all-modules-20261028\.css"/);
  assert.doesNotMatch(css,/\.public-site :is\(\.btn/);
});

test('academia, routes and analytics show concise summaries without losing protected content',()=>{
  const courses=read('app/courses/page.tsx');
  const routes=read('app/positions/page.tsx');
  const training=read('app/role-training/page.tsx');
  const analytics=read('app/analytics/analytics-screen.tsx');
  assert.match(courses,/oxp-empty/);
  assert.match(courses,/Leer no acredita competencias ni emite certificados/);
  assert.match(routes,/className="oxp-disclosure"/);
  assert.match(training,/Cuenta Faro · datos de referencia para las prácticas/);
  assert.match(training,/TRAINING_NOTICE/);
  assert.match(analytics,/Filtros y alcance del análisis/);
  assert.match(analytics,/aria-label="Cambiar alcance"/);
});

test('regression: green CTAs derive accessible text in both themes and custom palettes',()=>{
  const home=read('app/inicio/orbit-action-hub.module.css');
  const orbit=read('app/components/orbit-surface.module.css');
  const contrast=read('app/orbit-x-mobile-contrast-stability-20261029.css');
  const provider=read('app/components/appearance-provider.tsx');
  assert.match(home,/\.prismaPanel>a\{[^}]*color:var\(--user-accent-foreground,#fff\)/);
  assert.match(home,/\.actionButton\{[\s\S]*?color:var\(--user-accent-foreground,#fff\)/);
  assert.doesNotMatch(home,/data-appearance="dark"\) \.prismaPanel>a\{color:#09/);
  assert.doesNotMatch(home,/data-appearance="dark"\) \.actionButton\{color:#09/);
  assert.match(orbit,/--orbit-cta-ink:var\(--user-accent-foreground,#fff\)/);
  assert.doesNotMatch(orbit,/--orbit-cta-ink:var\(--vivo-positive-text/);
  assert.doesNotMatch(orbit,/--orbit-accent:var\(--vivo-positive\)/);
  assert.match(provider,/contrastRatio\(accent, requestedButtonText\) >= 4\.5/);
  assert.match(contrast,/\.orbit-competency-actions > a\.orbit-competency-primary/);
  assert.match(contrast,/color:var\(--user-accent-foreground,#fff\) !important/);
  assert.doesNotMatch(contrast,/not\(\[data-appearance="dark"\]\)/);
});

test('regression: mobile Support is a fifth dock action instead of covering card text',()=>{
  const launcher=read('app/components/support-launcher.tsx');
  const tabs=read('app/components/mobile-tabs.tsx');
  const style=read('app/orbit-x-mobile-contrast-stability-20261029.css');
  assert.match(tabs,/className="gx-support-dock-slot"/);
  assert.match(launcher,/createPortal\(triggerButton,mobileDock\)/);
  assert.match(launcher,/querySelector\('\.gx-support-dock-slot'\)/);
  assert.match(style,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(style,/\.gx-support-dock-slot > button\.gx-support-trigger/);
  assert.match(style,/position:static !important/);
  assert.match(style,/\[hidden\]\{/);
});

test('specific Prisma launcher stays white on brand green in light, dark and Android',()=>{
  const home=read('app/inicio/orbit-home.tsx');
  const css=read('app/inicio/orbit-action-hub.module.css');
  assert.match(home,/data-orbit-cta="prisma" className=\{hub\.prismaLaunch\}/);
  assert.match(css,/\.prismaPanel>a\.prismaLaunch/);
  assert.match(css,/background:#09634d !important/);
  assert.match(css,/color:#fff !important/);
  assert.match(css,/-webkit-text-fill-color:#fff/);
});
test('login and registration use the same Orbit X access surface with genuine signup validation',()=>{
  const page=read('app/(public)/login/page.tsx');
  const layout=read('app/(public)/login/layout.tsx');
  const css=read('app/(public)/login/login-orbit-x.css');
  assert.match(layout,/import "\.\/login-orbit-x\.css"/);
  assert.match(page,/public-login-orbit/);
  assert.match(page,/confirm_password/);
  assert.match(page,/password !== confirmPassword/);
  assert.match(page,/eligible|eligibilityConfirmed/);
  assert.match(page,/legalAccepted/);
  assert.match(page,/supabase\.auth\.signUp/);
  assert.match(page,/\/api\/auth\/login/);
  // Rediseño fase 2: colores desde tokens --gui-* y componentes de app/ui (movimiento reducido y alto contraste viven en ui.css).
  assert.match(page,/from "\.\.\/\.\.\/ui"/);
  assert.match(css,/var\(--gui-surface\)/);
  assert.doesNotMatch(css,/#[0-9a-fA-F]{3,8}\b/);
  const ui=read('app/ui/ui.css');
  assert.match(ui,/prefers-reduced-motion/);
  assert.match(ui,/forced-colors/);
});


test('Prisma Comenzar mi historia stays legible on the deep green button',()=>{
  const css=read('app/components/detroid-player.css');
  const player=read('app/components/detroid-player.tsx');
  assert.match(player,/className="detroid-start-button"/);
  assert.match(css,/\.detroid-player \.detroid-start-button\{/);
  assert.match(css,/background:#09634d !important;\s*color:#ffffff !important;/);
  assert.match(css,/-webkit-text-fill-color:#ffffff/);
  assert.match(css,/\.detroid-start-button svg\{flex:none;color:inherit;stroke:currentColor\}/);
  assert.doesNotMatch(css,/background:var\(--vivo-positive,#5fe0bc\);color:#08271d/);
  const luminance=hex=>{
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
      .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
    return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
  };
  const dark=luminance('#09634d'),white=luminance('#ffffff');
  assert.ok((white+0.05)/(dark+0.05)>=4.5);
  // The alternate mint-filled CTA intentionally keeps dark ink on a LIGHT
  // background. Do not blanket-force white text on every green surface.
  const starter=read('app/components/p0/prisma-starter-dashboard.module.css');
  assert.match(starter,/\.primary\{background:#b7f9d4;color:#053b2b\}/);
});
