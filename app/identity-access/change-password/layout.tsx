import { redirect } from 'next/navigation';
import { getServerUser } from '../../../lib/supabase-server';

export default async function ChangePasswordLayout({children}: {children: React.ReactNode}) {
  const {data: {user}, error} = await getServerUser();
  if (error || !user) redirect('/login');
  return children;
}
