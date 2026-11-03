import Link from 'next/link';
import { notFound } from 'next/navigation';
import { hiringCall } from '../../../../../lib/talent/hiring/server';
export const dynamic = 'force-dynamic';
export default async function Page({
  params,
}: {
  params: Promise<{ organizationId: string; clientId: string }>;
}) {
  const p = await params;
  let rooms: {
    vacancyId: string;
    title: string;
    status: string;
    cancelled: boolean;
  }[];
  try {
    rooms = await hiringCall(
      p.organizationId,
      p.clientId,
      '00000000-0000-4000-8000-000000000000',
      'list',
    );
  } catch {
    notFound();
  }
  return (
    <main style={{ maxWidth: 1000, margin: '3rem auto', padding: 24 }}>
      <p>GARCILOGA TALENT · PORTAL PRIVADO</p>
      <h1>Hiring Room</h1>
      <p>Vacantes y procesos de tu empresa.</p>
      {rooms.length === 0 ? (
        <p>No hay procesos disponibles.</p>
      ) : (
        <ul>
          {rooms.map((r) => (
            <li key={r.vacancyId}>
              <Link
                href={`/talent/hiring/${p.organizationId}/${p.clientId}/${r.vacancyId}`}
              >
                {r.title}
              </Link>{' '}
              · {r.cancelled ? 'Cancelado' : r.status}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
