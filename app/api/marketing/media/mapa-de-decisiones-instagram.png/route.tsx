import {renderOrganicMarketingAsset} from '../../../../../lib/marketing/organic-creative';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){return renderOrganicMarketingAsset('instagram');}
