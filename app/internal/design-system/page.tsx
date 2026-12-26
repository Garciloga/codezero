import { notFound, redirect } from 'next/navigation';
import LocalizedContent from '../../components/localization/server';
import { internalCenterEnabled } from '../../../lib/internal-feature';
import { getServerUser } from '../../../lib/supabase-server';
import { getInternalAccess } from '../../../lib/internal-access';
import Showcase from './showcase';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sistema de diseño · Garciloga', robots: { index: false, follow: false } };

/** Internal living reference of the UI system: staff and owner only. */
export default async function DesignSystemPage() {
  if (!internalCenterEnabled()) notFound();
  const auth = await getServerUser();
  if (auth.error || !auth.data.user) redirect('/login');
  const access = await getInternalAccess(auth.data.user.id);
  if (!access.owner && !access.staff) notFound();
  return <LocalizedContent><Showcase /></LocalizedContent>;
}
