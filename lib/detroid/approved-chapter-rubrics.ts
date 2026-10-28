import type {ChapterRubricDefinition} from './chapter-rubric-types.ts';
import {CHAPTER_RUBRICS} from './chapter-rubrics.ts';
/** Owner approval on 2026-10-28 covers these exact 23 hashes, never future proposals. */
const APPROVED_BINDINGS=[
  {
    "scenarioId": "detroid-ch02-discovery",
    "version": 2,
    "hash": "004b329c724f82cbb83fb3b966a955678c8c0f54cc57df540a76b6f5fe52c40f"
  },
  {
    "scenarioId": "detroid-ch03-evidence",
    "version": 2,
    "hash": "4084e06a2159e331607988ddb6dbf12f507911bf0abcd8c8f660c79efeeba058"
  },
  {
    "scenarioId": "detroid-ch04-root-causes",
    "version": 2,
    "hash": "60639e9e3f66542b16be2856a64e337e1582144c451dfafefcfb84f23218ed5a"
  },
  {
    "scenarioId": "detroid-ch05-rival-hypotheses",
    "version": 2,
    "hash": "91dfdf08fa625235fbbbbf1d074812f7238e42426693e14207ba7aa1892c2f8f"
  },
  {
    "scenarioId": "detroid-ch06-diagnostic-test",
    "version": 2,
    "hash": "c8f3ea81ee4bf36abbdd537209e4d9b5749ead4645e91d6783643923eeeca384"
  },
  {
    "scenarioId": "detroid-ch07-impact-urgency",
    "version": 2,
    "hash": "172897dd3b28bb5467e582063a8ac96111e2ea7f53a04269a8934242ecd98bb2"
  },
  {
    "scenarioId": "detroid-ch08-capacity-commitments",
    "version": 2,
    "hash": "574b3a5dd7e54eb6be6aa8f93627c8f067c62f67bb5946a750cf53c9e3bb7145"
  },
  {
    "scenarioId": "detroid-ch09-defensible-plan",
    "version": 2,
    "hash": "a828df14857e38e39eba7fc4623837742c70da779c32bd97afd435d3475627b5"
  },
  {
    "scenarioId": "detroid-ch10-solution-readiness",
    "version": 2,
    "hash": "48fca63914705c72e94507cf20b0d5ead73a0886dd4b583ebca63dd2e62ad483"
  },
  {
    "scenarioId": "detroid-ch11-quality-delivery",
    "version": 2,
    "hash": "9497e8451d63346f4e4a722f507e1000324d15ba740816a2c25f695a5f7f957a"
  },
  {
    "scenarioId": "detroid-ch12-verify-results",
    "version": 2,
    "hash": "452af26779f015df6dacf741d9188cfd122bfbb3d14596b554d0614c71d56dee"
  },
  {
    "scenarioId": "detroid-ch13-dependencies",
    "version": 2,
    "hash": "4fc5c914f4ee5d61316cd8eeb3e86cc5c72b24fbd361d8d6a368025045836cdd"
  },
  {
    "scenarioId": "detroid-ch14-scope-negotiation",
    "version": 2,
    "hash": "2d349b733a7022eadea6a50737a0ff073b7d5d7e66234f03ace92d80a6e83dca"
  },
  {
    "scenarioId": "detroid-ch15-communicate-agreements",
    "version": 2,
    "hash": "f05773f72ecf7b6fac3b6986853ef08b0bf48a66f61a2999d99d52a1fc026df5"
  },
  {
    "scenarioId": "detroid-ch16-impact-identification",
    "version": 2,
    "hash": "1c86f5a2d948622b710c1a40f22e078d4f94fb9fb155ef0da9608489572f1952"
  },
  {
    "scenarioId": "detroid-ch17-recovery",
    "version": 2,
    "hash": "696b2ae2f9b6ea0d8f018f5d003801372cb4be53a7c351b2677fc602fe5afeb4"
  },
  {
    "scenarioId": "detroid-ch18-change-process",
    "version": 2,
    "hash": "c11de23a6feddac6e3ea43ff93338d75dcf7c9c0eeb7ec1ee81a5f6262dd7477"
  },
  {
    "scenarioId": "detroid-ch19-interests-evidence",
    "version": 2,
    "hash": "cdff4cb4125c67cabfb32b5818f5c9b870b2f694d4698fa0965e5cc3c8cb5306"
  },
  {
    "scenarioId": "detroid-ch20-bridge-case",
    "version": 2,
    "hash": "5fae4c163435833c4f28d6e6cb045200c1de6d8315d82271dbab9efb23349463"
  },
  {
    "scenarioId": "detroid-ch21-review-exploration",
    "version": 2,
    "hash": "3256f7c7120e7d6743a3e88129a84894dc289f919a3be79e7990ea2f26c57e9b"
  },
  {
    "scenarioId": "detroid-ch22-integrative-project",
    "version": 2,
    "hash": "b2d19dc318ae8b2e8053fb48d5a450f26b4333d05185a450dba8a0861a861dc4"
  },
  {
    "scenarioId": "detroid-ch23-unseen-transfer-case",
    "version": 2,
    "hash": "ba7962f6eaf518e37b3dc97d544c30925b358a86fc95fe39aa98c5a805c48f54"
  },
  {
    "scenarioId": "detroid-ch24-development-plan",
    "version": 2,
    "hash": "fbac04f970d12bb337c2ecf9abc99256f3a9ca85d7c184df7425062b975c8ed2"
  }
] as const;
export const APPROVED_CHAPTER_RUBRICS:readonly (ChapterRubricDefinition&{reviewStatus:'approved'})[]=Object.freeze(APPROVED_BINDINGS.map(pin=>{
 const r=CHAPTER_RUBRICS.find(r=>r.mapping.scenarioId===pin.scenarioId&&r.mapping.scenarioVersion===pin.version);
 if(!r||r.bindingHash!==pin.hash)throw Error('APPROVED_RUBRIC_CHANGED');
 return Object.freeze({...r,reviewStatus:'approved' as const});
}));
