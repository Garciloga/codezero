import styles from '../free-organizations.module.css';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import LocalizedContent from '../../../components/localization/server';
import '../../../design-system/app-components.css';
import { Button } from "../../../ui";

export const metadata={title:'Aceptar invitación gratuita · Garciloga',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
const messages:Record<string,string>={
 EMAIL_MISMATCH:'Debes entrar con el correo exacto que recibió la invitación y verificarlo.',
 ALREADY_MEMBER:'Ya formas parte de esta organización.',
 FREE_SEAT_LIMIT:'La organización alcanzó el límite de empleados del plan gratuito.',
 INVITATION_UNAVAILABLE:'La invitación venció, fue revocada o ya se utilizó.'
};
export default async function FreeInvitationJoin({searchParams}:{searchParams:Promise<{id?:string;result?:string}>}){
 const {id,result}=await searchParams;
 if(!isUuid(id))notFound();
 const session=await workspaceUser();
 if(!session)return <LocalizedContent><main className={`wrap gx-page gds-app ${styles.page} ${styles.narrow}`}>
  <header className="gx-heading"><p className="gx-eyebrow">Organizaciones gratis · Invitación</p><h1>Invitación a una organización de Garciloga</h1></header>
  <section className="card gds-narrow-card"><p>Inicia sesión con el correo al que se dirigió la invitación. Si no tienes cuenta, regístrate y verifica tu correo. Luego regresa a este enlace.</p>
  <Link className="btn" href={'/login?next='+encodeURIComponent('/organizations/free/join?id='+id)}>Entrar o crear cuenta</Link></section>
 </main></LocalizedContent>;
 const admin=createAdminSupabase();
 const {data:invite,error}=await admin.from('free_organization_invitations')
  .select('organization_id,email,expires_at,accepted_at,revoked_at').eq('id',id).maybeSingle();
 // Migrated invitations retain their UUID and are accepted through the paid-company flow.
 if(invite&&!error){
  const {data:converted}=await admin.from('free_organizations').select('upgraded_organization_id')
   .eq('id',invite.organization_id).maybeSingle();
  if(converted?.upgraded_organization_id)redirect('/teams/join?id='+id);
 }
 const valid=Boolean(!error&&invite&&invite.accepted_at===null&&invite.revoked_at===null&&Date.parse(invite.expires_at)>Date.now());
 const matches=Boolean(valid&&session.user.email_confirmed_at&&session.user.email?.toLowerCase()===invite?.email);
 return <LocalizedContent><main className={`wrap gx-page gds-app ${styles.page} ${styles.narrow}`}>
  <header className="gx-heading"><p className="gx-eyebrow">Organizaciones gratis · Invitación</p><h1>Unirte a una organización gratuita</h1></header>
  {result&&<p role="status" className="gds-callout">{messages[result]??messages.INVITATION_UNAVAILABLE}</p>}
  {!valid?<p className="card gds-narrow-card">Esta invitación no está disponible. Solicita una nueva al responsable.</p>:
   !matches?<p className="card gds-narrow-card">Debes entrar con el correo verificado que recibió esta invitación. Puedes cerrar sesión y entrar con el correcto.</p>:
   <section className="card gds-narrow-card">
    <p>La invitación es para tu cuenta verificada. Podrás consultar el directorio básico de esta organización, sin acceso a módulos empresariales de pago.</p>
    <form action="/api/organizations/free/accept" method="post">
      <input type="hidden" name="invitation_id" value={id}/>
      <Button type="submit">Aceptar invitación</Button>
    </form>
   </section>}
  <p><Link href="/organizations/free">Mis organizaciones gratuitas</Link></p>
 </main></LocalizedContent>;
}
