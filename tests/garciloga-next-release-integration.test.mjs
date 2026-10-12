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
