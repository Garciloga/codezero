import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {personalDetroidSession} from '../../../lib/detroid/server';
import {conversationEnabled} from '../../../lib/prisma-conversation/model';
import {conversationSaveEnabled} from '../../../lib/prisma-conversation/attempts';
import {CONVERSATIONS} from '../../../lib/prisma-conversation/catalog';
import {localeContext} from '../../../lib/localization/server';
import {prismaConversationCopy} from '../../../lib/localization/prisma-conversation';
import {competencyProvenanceCopy} from '../../../lib/localization/competency-provenance';
import ConversationPlayer from './player';
import styles from './page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Conversaciones · Prisma · Garciloga',robots:{index:false,follow:false}};
export default async function ConversationsPage(){
 if(!conversationEnabled())notFound();
 const session=await personalDetroidSession();if(!session)redirect('/login');
 const {locale}=await localeContext(),t=prismaConversationCopy(locale);
 const items=CONVERSATIONS.map(c=>({id:c.id,title:c.title[locale],brief:c.brief[locale],cast:c.cast.map(x=>({name:x.name,role:x.role}))}));
 return <main className={`wrap ${styles.page}`} lang={locale}>
  <header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p></header>
  <ConversationPlayer items={items} copy={t} names={competencyProvenanceCopy(locale).names} locale={locale} saveEnabled={conversationSaveEnabled()}/>
  <footer className={styles.footnote}><p>{t.simulation}</p><p>{t.privacy}</p><Link prefetch={false} href="/detroid">{t.back}</Link></footer>
 </main>;
}
