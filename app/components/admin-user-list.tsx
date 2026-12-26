import LocalizedServer from "./localization/server";
import {serverTranslator} from "../../lib/localization/server";
import StateMessage from "./state-message";
import OwnerUserActions from './owner-user-actions';
import { Button, Select } from "../ui";
type User={id:string;email:string;full_name:string|null;role:string;plan_name:string;status:string;billing_status:string|null;stripe_cancel_at_period_end:boolean|null};
export default async function AdminUserList({users,plans,owner,lessons={}}:{users:User[];plans:{id:string|number;name:string}[];owner:boolean;lessons?:Record<string,{verified:number;historical:number}>}) {
  const t=await serverTranslator();
  return <LocalizedServer><section className="card"><h2>Usuarios</h2><div className="admin-users">
    {users.map(u=><article className="admin-user" key={u.id}>
      <div><h3 translate="no">{u.full_name||u.email}</h3>{u.full_name&&<div translate="no">{u.email}</div>}<dl><div><dt>Rol</dt><dd>{u.role}</dd></div><div><dt>Plan</dt><dd>{u.plan_name}</dd></div><div><dt>Facturación</dt><dd>{u.billing_status??'—'}</dd></div><div><dt>Lecciones verificadas</dt><dd>{lessons[u.id]?.verified??0}</dd></div><div><dt>Lecciones históricas</dt><dd>{lessons[u.id]?.historical??0}</dd></div></dl>{u.stripe_cancel_at_period_end&&<p className="muted">Cancela al final del periodo</p>}</div>
      <div className="admin-user-controls"><form action="/api/admin/users/update" method="post" className="admin-user-edit"><input type="hidden" name="user_id" value={u.id}/><Select label="Plan" name="plan_name" defaultValue={String(u.plan_name)} options={[...plans.map((plan) => ({ id: String(plan.name), label: plan.name }))]} /><Select label="Estado de cuenta" name="status" defaultValue={u.status} options={[{ id: "active", label: t("Activo") }, { id: "suspended", label: t("Suspendido") }, { id: "cancelled", label: t("Cancelado") }]} /><Button variant="secondary" type="submit">Guardar</Button></form>{owner&&<OwnerUserActions id={u.id} email={u.email}/>}</div>
    </article>)}
    {!users.length&&<StateMessage kind="empty" title="No hay usuarios para mostrar."/>}
  </div></section></LocalizedServer>;
}
