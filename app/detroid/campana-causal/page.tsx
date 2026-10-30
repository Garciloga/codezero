import {translatedMetadata} from '../../../lib/localization/metadata';
import {notFound, redirect} from 'next/navigation';
import {causalCampaignOrganizations, prismaCausalEnabled, PUBLISHED_CAMPAIGNS} from '../../../lib/detroid/causal-campaign-server';
import CausalCampaignPlayer from '../../components/detroid/causal-campaign-player';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return translatedMetadata({title: 'Campaña causal Prisma · Garciloga', robots: {index: false, follow: false}}); }
export default async function CausalCampaignPage() {
  if (!prismaCausalEnabled()) notFound();
  const organizations = await causalCampaignOrganizations();
  if (organizations === null) redirect('/login');
  return <main className="wrap"><CausalCampaignPlayer organizations={organizations} campaigns={PUBLISHED_CAMPAIGNS}/></main>;
}
