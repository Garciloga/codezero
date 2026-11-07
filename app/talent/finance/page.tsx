import Link from 'next/link';
import { notFound } from 'next/navigation';
import { readFinance } from '../../../lib/talent/finance/server';
import FinanceConsole, { type FinanceData } from './finance-console';
export const dynamic = 'force-dynamic';
export default async function TalentFinance({ searchParams }: { searchParams: Promise<{ organization?: string }> }) {
  const org = (await searchParams).organization;
  if (!org) return <main className="wrap"><section className="gds-empty"><h1>Recruitment Finance</h1><p>Selecciona una empresa desde tu espacio Talent.</p><Link className="btn secondary" href="/teams">Ir a mis empresas</Link></section></main>;
  let data;
  try { data = await readFinance(org); } catch { notFound(); }
  return <FinanceConsole organization={org} initial={data as unknown as FinanceData} />;
}
