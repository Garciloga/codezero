"use client";
import LocalizedClient from "../../components/localization/client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import type {Category} from "../../../lib/expenses/server";
import {Button, Switch, TextField} from "../../ui";
import {NoticeLine, say, send, type Notice} from "../client-tools";
import s from "../../documentos/documentos.module.css";
import g from "../gastos.module.css";

export function ExpenseSettings({org, categories, receiptRequired}: {org: string; categories: Category[]; receiptRequired: boolean}) {
  const router = useRouter(), [busy, setBusy] = useState(false), [notice, setNotice] = useState<Notice | null>(null), [name, setName] = useState(""), [editing, setEditing] = useState<{id: string; name: string} | null>(null);
  async function run(body: Record<string, unknown>, done: string) {
    setBusy(true); setNotice(null);
    const r = await send("/api/v1/expenses/settings", org, body);
    setBusy(false); setNotice(r.ok ? {ok: true, text: done} : {ok: false, text: say(r.data.error)}); router.refresh();
    return r.ok;
  }
  return <LocalizedClient>
    <NoticeLine notice={notice}/>
    <section className={s.panel}><h2>Recibo obligatorio</h2>
      <Switch isSelected={receiptRequired} isDisabled={busy} onChange={flag => void run({action: "receipt_required", flag}, flag ? "Ahora se pide al menos un recibo para enviar." : "El recibo ahora es opcional.")}>Pedir al menos un recibo para enviar un gasto</Switch>
      <p className={s.muted}>Aplica a los envíos nuevos. Los gastos ya enviados no cambian.</p>
    </section>
    <section className={s.panel}><h2>Categorías</h2>
      <p className={s.muted}>Una categoría apagada deja de ofrecerse, pero los gastos que ya la usan la conservan.</p>
      <ul className={s.sigList}>{categories.map(c => <li key={c.id} className={s.sigItem}>
        {editing?.id === c.id ? <form className={g.form} onSubmit={e => { e.preventDefault(); void run({action: "category_rename", categoryId: c.id, name: editing.name}, "Categoría actualizada.").then(ok => { if (ok) setEditing(null); }); }}>
          <TextField label="Nombre de la categoría" value={editing.name} onChange={v => setEditing({id: c.id, name: v})} mark="required" minLength={2} maxLength={60}/>
          <div className={g.actions}><Button type="submit" loading={busy}>Guardar</Button><Button type="button" variant="ghost" onClick={() => setEditing(null)}>Volver</Button></div>
        </form> : <div className={g.bar}>
          <Switch isSelected={c.active} isDisabled={busy} onChange={flag => void run({action: "category_active", categoryId: c.id, flag}, flag ? "Categoría activada." : "Categoría apagada.")}><span translate="no">{c.name}</span></Switch>
          <Button variant="ghost" disabled={busy} onClick={() => setEditing({id: c.id, name: c.name})}>Cambiar nombre</Button>
        </div>}
      </li>)}</ul>
      <form className={g.form} onSubmit={e => { e.preventDefault(); void run({action: "category_create", name}, "Categoría agregada.").then(ok => { if (ok) setName(""); }); }}>
        <TextField label="Nueva categoría" value={name} onChange={setName} mark="required" minLength={2} maxLength={60}/>
        <div className={g.actions}><Button type="submit" variant="secondary" loading={busy}>Agregar categoría</Button></div>
      </form>
    </section>
  </LocalizedClient>;
}
