import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {EMPTY_COURSE} from '../../../../../lib/course-editorial';
import {playbooksEnabled} from '../../../../../lib/company-playbooks';
import {playbookContext} from '../../../../../lib/company-playbooks-server';
import PlaybookForm from '../playbook-form';
import {buttonClass} from '../../../../ui';
import styles from '../playbooks.module.css';
import {PLAYBOOK_ERRORS} from '../errors';
import "../../../../design-system/tokens.css";
import "../../../../design-system/app-components.css";
export const dynamic='force-dynamic';
export default async function NewPlaybook({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{error?:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org)||!playbooksEnabled())notFound();
 const c=await playbookContext(org);if(!c)redirect('/dashboard');if(!c.editor)redirect(`/teams/${org}/playbooks`);
 const q=await searchParams;
 return <LocalizedContent><main className={`wrap playbook-edit gds-app ${styles.page}`}><header className={`gx-heading ${styles.header}`}><p className="gx-eyebrow">{c.organization.name}</p><h1>Nuevo playbook</h1></header>
  {q.error&&<p role="alert">{PLAYBOOK_ERRORS[q.error]??PLAYBOOK_ERRORS.SAVE_FAILED}</p>}
  <PlaybookForm org={org} content={EMPTY_COURSE}/>
  <p><Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}/playbooks`}>Volver a playbooks</Link></p>
 </main></LocalizedContent>;
}
