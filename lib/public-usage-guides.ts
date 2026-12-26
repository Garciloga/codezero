/**
 * Public usage-guide index. One file per audience under lib/usage-guides/.
 * Adding a guide here also publishes it in app/sitemap.ts (so Nara can cite it).
 * See lib/usage-guides/types.ts for the authoring rules.
 */
import type {UsageGuide} from './usage-guides/types.ts';
import {employeeGuides} from './usage-guides/employee.ts';
import {learningGuides} from './usage-guides/learning.ts';
import {leaderGuides} from './usage-guides/leaders.ts';
import {adminGuides} from './usage-guides/admin.ts';
import {careerGuides} from './usage-guides/careers.ts';
import {performanceGuides} from './usage-guides/performance.ts';
import {businessGuides} from './usage-guides/business.ts';
import {screeningGuides} from './usage-guides/screening.ts';

export type {UsageGuide,UsageGuideAudience} from './usage-guides/types.ts';
export const usageGuides:UsageGuide[]=[
 ...employeeGuides,
 ...learningGuides,
 ...leaderGuides,
 ...adminGuides,
 ...careerGuides,
 ...performanceGuides,...businessGuides,...screeningGuides
];
export const usageGuide=(slug:string)=>usageGuides.find(g=>g.slug===slug)??null;
/** Plain text of a guide page, in the order the public page renders it. */
export function usageGuideText(g:UsageGuide):string{
 return [g.title,g.summary,'Preguntas frecuentes',
  ...g.faqs.map(f=>f.q+' '+f.a),
  ...g.sections.flatMap(s=>[s.heading,...(s.steps??[]),...(s.paragraphs??[])])].join('\n');
}
