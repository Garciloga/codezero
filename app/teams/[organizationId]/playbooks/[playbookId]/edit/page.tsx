import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../../components/localization/server';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {playbooksEnabled} from '../../../../../../lib/company-playbooks';
import {playbookContext} from '../../../../../../lib/company-playbooks-server';
import PlaybookForm from '../../playbook-form';
import {buttonClass} from '../../../../../ui';
import styles from '../../playbooks.module.css';
import {PLAYBOOK_ERRORS} from '../../errors';
import "../../../../../design-system/tokens.css";
import "../../../../../design-system/app-components.css";
export const dynamic='force-dynamic';
export default async function EditPlaybook({params,searchParams}:{params:Promise<{organizationId:string;playbookId:string}>;searchParams:Promise<{error?:string}>}){
 const {organizationId:org,playbookId:id}=await params;if(!isUuid(org)||!isUuid(id)||!playbooksEnabled())notFound();
 const c=await playbookContext(org);if(!c)redirect('/dashboard');if(!c.editor)redirect(`/teams/${org}/playbooks/${id}`);
 const p=c.playbooks.find(x=>x.id===id);if(!p||!p.content)notFound();
 const q=await searchParams;
 return <LocalizedContent><main className={`wrap playbook-edit gds-app ${styles.page}`}><header className={`gx-heading ${styles.header}`}><p className="gx-eyebrow">{c.organization.name}</p><h1>Editar playbook</h1></header>
  {p.state==='published'&&<p role="note">Al guardar, el playbook vuelve a borrador. Cuando lo publiques de nuevo, el equipo deberá leer la nueva versión.</p>}
  {q.error&&<p role="alert">{PLAYBOOK_ERRORS[q.error]??PLAYBOOK_ERRORS.SAVE_FAILED}</p>}
  <PlaybookForm org={org} playbookId={id} content={p.content}/>
  <p><Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}/playbooks/${id}`}>Cancelar</Link></p>
 </main></LocalizedContent>;
}
