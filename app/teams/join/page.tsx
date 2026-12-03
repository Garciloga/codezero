import styles from '../teams-entry.module.css';
import { translatedMetadata } from '../../../lib/localization/metadata';
import LocalizedContent from "../../components/localization/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { workspaceEnabled, isUuid } from "../../../lib/workspace-sandbox";
import { workspaceUser } from "../../../lib/workspace-server";
import { Button, TextField } from "../../ui";
export async function generateMetadata() { return translatedMetadata({title:"Incorporarme a un equipo",robots:{index:false,follow:false}}); }
export default async function JoinPage({searchParams}: {searchParams:Promise<{id?:string}>}) {
  if (!workspaceEnabled()) notFound();
  const {id} = await searchParams;
  if (!isUuid(id)) notFound();
  const context = await workspaceUser();
  if (!context) return <LocalizedContent><main className={`wrap ${styles.page} ${styles.narrow}`}><header className="gx-heading"><h1>Incorporarme a un equipo</h1></header><p>Inicia sesión con el correo de la invitación y vuelve a abrir este enlace.</p><Link className="btn" href="/login">Iniciar sesión</Link></main></LocalizedContent>;
  return <LocalizedContent><main className={`wrap ${styles.page} ${styles.narrow}`}><header className="gx-heading"><h1>Incorporarme a un equipo</h1></header><p>La invitación debe estar vigente y coincidir con tu correo verificado. Tu contraseña es privada; no se comparte con el manager.</p><form action="/api/teams/accept" method="post"><input type="hidden" name="invitation_id" value={id}/><TextField label="Nombre para tu equipo" name="display_name" maxLength={120} defaultValue={context.profile.full_name ?? ""} isRequired />{" "}<Button type="submit">Aceptar invitación</Button></form></main></LocalizedContent>;
}

