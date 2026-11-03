import { notFound } from 'next/navigation';
import { hiringCall } from '../../../../../../lib/talent/hiring/server';
import type { Room } from '../../../../../../lib/talent/hiring/types';
import Portal from './portal';
export const dynamic = 'force-dynamic';
export default async function Page({
  params,
}: {
  params: Promise<{
    organizationId: string;
    clientId: string;
    vacancyId: string;
  }>;
}) {
  const p = await params;
  let room: Room;
  try {
    room = (await hiringCall(
      p.organizationId,
      p.clientId,
      p.vacancyId,
    )) as Room;
  } catch {
    notFound();
  }
  return (
    <Portal
      initial={room}
      endpoint={`/api/talent/hiring/${p.organizationId}/${p.clientId}/${p.vacancyId}`}
      back={`/talent/hiring/${p.organizationId}/${p.clientId}`}
    />
  );
}
