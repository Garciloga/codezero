import LocalizedServer from "./localization/server";
import Link from 'next/link';
import type {CommunityPost} from '../../lib/social-server';
import { Button, TextArea } from "../ui";
export default function CommunityPostCard({post,thread=false}:{post:CommunityPost;thread?:boolean}){
 return <LocalizedServer><article className="card social-post"><header><strong translate="no">{post.alias}</strong><span className="pill">{post.status==='pending'?'En revisión':post.status==='hidden'?'Oculto':'Publicado'}</span></header>
 {!post.parent_id&&<h2>{thread||post.status!=='approved'?<span translate="no">{post.title}</span>:<Link href={'/community/'+post.id} translate="no">{post.title}</Link>}</h2>}
 <p className="social-body" translate="no">{post.body}</p>{post.locked&&<p>Conversación cerrada.</p>}
 {post.own?<form method="post" action="/api/community"><input type="hidden" name="action" value="remove"/><input type="hidden" name="target" value={post.id}/>{post.parent_id&&<input type="hidden" name="parent" value={post.parent_id}/>}<Button variant="secondary" type="submit">Retirar publicación</Button></form>:post.status==='approved'&&<details><summary>Reportar contenido</summary><form method="post" action="/api/community"><input type="hidden" name="action" value="report"/><input type="hidden" name="target" value={post.id}/>{post.parent_id&&<input type="hidden" name="parent" value={post.parent_id}/>}<TextArea label="Motivo del reporte" name="body" maxLength={1000} minLength={5} isRequired /><Button variant="secondary" type="submit">Enviar reporte</Button></form></details>}
 </article></LocalizedServer>;
}
