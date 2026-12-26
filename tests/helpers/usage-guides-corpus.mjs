import {usageGuides,usageGuideText} from '../../lib/public-usage-guides.ts';
import {siteAnswerTrained} from '../../lib/nara/site-retrieval-v2.mjs';

export const GUIDE_ORIGIN='https://garciloga.com/guias/';
/** The guides exactly as the crawler would index them: one public page per guide. */
export const guidePages=usageGuides.map(g=>({url:GUIDE_ORIGIN+g.slug,title:g.title+' · Garciloga',text:usageGuideText(g)}));
export const guideUrl=slug=>GUIDE_ORIGIN+slug;
export const ask=question=>siteAnswerTrained(guidePages,question);
