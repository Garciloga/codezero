import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {smartWelcomeDecision,smartWelcomeCopy} from '../lib/smart-welcome.ts';
const src=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('new learner sees an actual route action and never an invented percentage',()=>{
 const plan=smartWelcomeDecision({view:'personal',positionTitle:null,pickPositionHref:'/positions?organization_id=abc',routeProgress:null});
 assert.deepEqual(plan,{reason:'choose-route',href:'/positions?organization_id=abc',metric:null});
 const unknown=smartWelcomeDecision({view:'personal',learningUnavailable:true,positionTitle:null,routeProgress:null});
 assert.equal(unknown.reason,'unknown-route');assert.equal(unknown.metric,null);
});
test('learner with actual progress resumes; finished lessons do not imply certification',()=>{
 const ongoing=smartWelcomeDecision({view:'personal',positionTitle:'Customer Success',nextHref:'/positions?position=customer_success&item=intro',routeProgress:0,unread:2});
 assert.equal(ongoing.reason,'resume');assert.equal(ongoing.metric,0);assert.match(ongoing.href,/item=intro/);
 const completed=smartWelcomeDecision({view:'personal',positionTitle:'Customer Success',nextHref:'/positions',routeProgress:100});
 assert.equal(completed.reason,'finish-route');assert.equal(completed.href,'/radar-profesional');
});
test('saved goal changes the recommendation but cannot unlock team access',()=>{
 const career=smartWelcomeDecision({view:'personal',goal:'career',positionTitle:'Customer Success',routeProgress:50});
 assert.equal(career.href,'/radar-profesional');
 const forbidden=smartWelcomeDecision({view:'personal',goal:'team',canViewTeam:false,positionTitle:null,pickPositionHref:'/positions'});
 assert.equal(forbidden.reason,'choose-route');
 const authorized=smartWelcomeDecision({view:'personal',goal:'team',canViewTeam:true,positionTitle:null});
 assert.equal(authorized.href,'/inicio?vista=manager');
});
test('missing evidence remains unknown and notification count is based on real data',()=>{
 const unread=smartWelcomeDecision({view:'personal',positionTitle:'Some role',routeProgress:null,unread:3});
 assert.deepEqual(unread,{reason:'notices',href:'/notifications',metric:3});
 const noReading=smartWelcomeDecision({view:'personal',positionTitle:'Some role',routeProgress:null,learningUnavailable:true,unread:null});
 assert.equal(noReading.metric,null);assert.equal(noReading.reason,'unknown-route');
 const unsafe=smartWelcomeDecision({view:'personal',positionTitle:'Some role',routeProgress:22,nextHref:'//evil.example'});
 assert.equal(unsafe.href,'/positions');
});
test('manager sees only scoped team metrics; unavailable never becomes zero',()=>{
 const base='/teams/123e4567-e89b-12d3-a456-426614174000';
 const pending=smartWelcomeDecision({view:'team',teamBase:base,teamPending:4,teamMembers:7});
 assert.deepEqual(pending,{reason:'team-pending',href:base+'/assign',metric:4});
 const unavailable=smartWelcomeDecision({view:'team',teamBase:base,teamUnavailable:true,teamMembers:0,teamPending:0});
 assert.equal(unavailable.reason,'team-unavailable');assert.equal(unavailable.metric,null);
 const fake=smartWelcomeDecision({view:'team',teamBase:'/teams/not-a-uuid',teamPending:3});
 assert.equal(fake.href,'/inicio?vista=manager');
 const empty=smartWelcomeDecision({view:'team',teamBase:base,teamPending:0,teamMembers:0});
 assert.equal(empty.reason,'team-start');
});
test('platform view is separately permissioned and empty stats never pretend to be unavailable',()=>{
 assert.deepEqual(smartWelcomeDecision({view:'platform',organizations:0}),{reason:'platform-start',href:'/admin/clients',metric:0});
 assert.equal(smartWelcomeDecision({view:'platform',organizations:null}).reason,'platform-unavailable');
 assert.equal(smartWelcomeDecision({view:'platform',organizations:12}).reason,'platform-overview');
});
test('four locales have a safe, actionable recommendation for every reason',()=>{
 const cases=['choose-route','resume','finish-route','career','notices','skills','unknown-route','team-pending','team-overview','team-unavailable','team-start','platform-overview','platform-unavailable','platform-start'];
 for(const locale of ['es','en','pt','fr'])for(const reason of cases){
  const t=smartWelcomeCopy(locale,reason);
  assert.ok(t.title.length>5 && t.detail.length>5 && t.action.length>4);
 }
});
test('existing device-only welcome remains voluntary and role-aware',()=>{
 const wizard=src('app/components/orbit-welcome-wizard.tsx');
 const orbit=src('app/inicio/orbit-home.tsx');
 const team=src('app/inicio/orbit-team-home.tsx');
 const platform=src('app/inicio/orbit-platform-home.tsx');
 const homepage=src('app/inicio/page.tsx');
 assert.match(wizard,/welcome:v3:'\+userId/);
 assert.match(wizard,/localStorage\.setItem/);
 assert.match(wizard,/setOpen\(requested\)/);
 assert.match(wizard,/createPortal\(<dialog/);
 assert.match(wizard,/window\.dispatchEvent\(new Event\('garciloga:welcome:updated'\)\)/);
 assert.match(wizard,/onClick=\{dismiss\}/);
 assert.doesNotMatch(wizard,/setOpen\(!value\?\.completed\)/);
 assert.match(wizard,/signals\.canViewTeam/);
 assert.match(wizard,/smartWelcomeDecision/);
 assert.doesNotMatch(wizard,/requestPermission|POST_NOTIFICATIONS|\.subscribe\(|createAdminSupabase|fetch\(/);
 assert.match(orbit,/OrbitWelcomeWizard userId=\{userId\}/);
 assert.match(team,/SmartWelcomeBrief/);assert.match(platform,/SmartWelcomeBrief/);
 assert.match(homepage,/data\.canViewTeam=views\.includes\('manager'\)/);
 assert.doesNotMatch(team,/createAdminSupabase|\.from\(|fetch\(/);
 assert.doesNotMatch(platform,/createAdminSupabase|\.from\(|fetch\(/);
});

test('mobile orientation moves shortcuts into the avatar menu and hides the completed welcome',()=>{
 const home=src('app/inicio/page.tsx');
 const shell=src('app/components/vivo-shell.tsx');
 const menu=src('app/components/onboarding-navigation.tsx');
 const styles=src('app/mobile-orientation-fix-20261102.css');
 const baseline=src('app/mi-diagnostico/page.tsx');
 const journey=src('app/primeros-pasos/page.tsx');
 const guides=src('app/components/intro-guides.tsx');
 assert.match(home,/IntroDesktopLinks userId=\{user\.id\}/);
 assert.match(shell,/OnboardingNavigation userId=\{userId\}/);
 assert.match(shell,/IntroMobileMenu userId=\{userId\}/);
 assert.match(guides,/Mi recorrido inicial/);assert.match(guides,/Mi punto de partida/);
 assert.doesNotMatch(menu,/href="\/primeros-pasos"|href="\/mi-diagnostico"/);
 assert.match(menu,/welcomePending&&/);
 assert.match(menu,/saved\?\.completed/);
 assert.match(styles,/\.garciloga-orientation-page/);
 assert.match(baseline,/garciloga-orientation-page/);
 assert.match(journey,/garciloga-orientation-page/);
});


test('approved mobile mockup has a four-step welcome card that disappears when completed',()=>{
 const wizard=src('app/components/orbit-welcome-wizard.tsx');
 const cardStyle=src('app/components/orbit-welcome-wizard.module.css');
 const menu=src('app/components/onboarding-navigation.tsx');
 const menuStyle=src('app/mobile-orientation-fix-20261102.css');
 assert.match(wizard,/!completed&&!cardHidden&&<section className=\{styles\.welcomeCard\}/);
 assert.match(wizard,/Tus primeros pasos/);
 assert.match(wizard,/className=\{styles\.welcomeLandscape\}/);
 assert.match(wizard,/STEPS\.map\(\(item,i\)/);
 assert.match(wizard,/setCompleted\(true\)/);
 assert.match(wizard,/onClick=\{\(\)=>setOpen\(true\)\}/);
 assert.match(wizard,/step===STEPS\.length-1\?complete\(\)/);
 const guide=src('app/components/intro-guides.tsx');
 assert.match(menu,/LineIcon kind="task"/);
 assert.match(guide,/icon:'route'/);
 assert.match(guide,/icon:'map'/);
 assert.match(menuStyle,/gx-onboarding-pending-pill/);
 assert.match(cardStyle,/\.welcomeLandscape/);
 assert.match(cardStyle,/\.welcomeProgressActive/);
 assert.doesNotMatch(wizard,/onClick=\{finish\}>/);
});
