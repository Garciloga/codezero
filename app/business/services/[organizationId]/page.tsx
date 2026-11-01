import {renderModule} from '../../../../lib/features/business-intelligence/ui/page-loader';
export const dynamic = 'force-dynamic';
export default async function Page({params, searchParams}: {params: Promise<{organizationId: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>}) {
 const {organizationId} = await params; const sp = await searchParams;
 return renderModule(organizationId, 'services', typeof sp.status === 'string' ? sp.status.slice(0, 60) : undefined);
}
