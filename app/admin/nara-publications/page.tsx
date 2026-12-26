import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "../../../lib/supabase-server";
import { requireOwner } from "../../../lib/admin";
import NaraPublicationsDesk from "../../components/nara-publications-desk";
export const dynamic = "force-dynamic";
export default async function NaraPublicationsPage() {
  if (process.env.GARCILOGA_NARA_QUEUE_ENABLED !== "1") notFound();
  const server=await createServerSupabase();
  const {data:{user}}=await server.auth.getUser();
  if(!user)redirect("/login");
  try{await requireOwner(user.id);}catch{notFound();}
  return <main className="wrap admin-workspace">
    <div className="nav">
      <div><header className="gx-heading"><p className="gx-eyebrow">Solo propietario · Nara Copilot</p><h1>Centro de publicaciones</h1></header></div>
      <a className="btn secondary" href="/admin">Administración</a>
    </div>
    <NaraPublicationsDesk />
  </main>;
}
