import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const route=readFileSync(new URL("../app/api/decisions/step/route.ts",import.meta.url),"utf8");
const player=readFileSync(new URL("../app/components/advanced-assessment-player.tsx",import.meta.url),"utf8");

test("both feedback generators remain and require separate explicit flags",()=>{
 assert.match(route,/GARCILOGA_ASSESSMENT_FEEDBACK===\"1\"/);
 assert.match(route,/GARCILOGA_ASSESSMENT_DEBRIEF===\"1\"/);
 assert.match(route,/buildDevelopmentFeedback\(state\)/);
 assert.match(route,/buildAssessmentDebrief\(state\)/);
 assert.match(player,/AssessmentDevelopmentReport/);
 assert.match(player,/AssessmentDebriefView/);
});

test("assessment endpoint keeps origin, authentication and rate limits",()=>{
 assert.match(route,/trustedWorkspaceMutation/);
 assert.match(route,/advancedLearner/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/Cache-Control.*no-store/);
});

const roleHome=readFileSync(new URL("../app/inicio/page.tsx",import.meta.url),"utf8");
test("new role home remains disabled by default, after authentication check",()=>{
 assert.match(roleHome,/if \(!user\) redirect\('\/login'\)/);
 assert.match(roleHome,/GARCILOGA_ROLE_HOME !== '1'/);
 assert.match(roleHome,/redirect\('\/dashboard'\)/);
});

const technicalExam=readFileSync(new URL("../app/learn/[level]/exam/page.tsx",import.meta.url),"utf8");
const positionsPage=readFileSync(new URL("../app/positions/page.tsx",import.meta.url),"utf8");
test("all advanced exam debrief views use the same default-off gate",()=>{
 assert.match(technicalExam,/GARCILOGA_ASSESSMENT_DEBRIEF===\"1\"/);
 assert.match(positionsPage,/GARCILOGA_ASSESSMENT_DEBRIEF==='1'/);
 assert.match(technicalExam,/TechnicalExamFollowup/);
 assert.match(positionsPage,/PositionExamDebrief/);
});
