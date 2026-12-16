"use client";
/**
 * Generic connected form for Background Screening screens. Every form posts to a server action that
 * calls a SECURITY DEFINER RPC; nothing here decides permissions.
 */
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../components/localization/provider";
import { st } from "../../lib/screening/i18n";
import s from "../desempeno/desempeno.module.css";
import { Button } from "../ui";

export type FormResult = { ok: boolean; error?: string; message?: string; link?: string; redirect?: string; download?: { name: string; content: string; type: string } };
export type FieldSpec = {
  name: string; label: string;
  type?: "text" | "email" | "textarea" | "select" | "date" | "datetime-local" | "number" | "file" | "checkbox" | "color" | "url";
  options?: { id: string; label: string }[]; required?: boolean; max?: number; min?: number; defaultValue?: string;
  multiple?: boolean; accept?: string; hint?: string; step?: string;
};

export function ActionForm({ action, fields, submit, hidden, inline, reset = true, confirm, closable }: {
  action: (fd: FormData) => Promise<FormResult>; fields: FieldSpec[]; submit: string; hidden?: Record<string, string>;
  inline?: boolean; reset?: boolean; confirm?: string; closable?: string;
}) {
  const { locale } = useLanguage();
  const t = (v: string) => st(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<FormResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(!closable);
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>{t(closable!)}</Button>;
  return (
    <form className={inline ? s.inline : s.cycleForm} onSubmit={e => {
      e.preventDefault();
      if (pending) return;
      if (confirm && !window.confirm(t(confirm))) return;
      const form = e.currentTarget;
      const fd = new FormData(form);
      start(async () => {
        setResult(null); setCopied(false);
        const r = await action(fd);
        setResult(r);
        if (r.ok && r.redirect && /^https:\/\/checkout\.stripe\.com\//.test(r.redirect)) { window.location.assign(r.redirect); return; }
        if (r.ok) {
          if (r.download) {
            const url = URL.createObjectURL(new Blob([r.download.content], { type: r.download.type }));
            const a = document.createElement("a"); a.href = url; a.download = r.download.name; a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
          }
          if (reset) form.reset();
          router.refresh();
        }
      });
    }}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {fields.map(f => <Field key={f.name} f={f} t={t} />)}
      <div className={s.actions}>
        <Button type="submit" disabled={pending}>{pending ? t("Guardando…") : t(submit)}</Button>
        {closable && <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>{t("Cancelar")}</Button>}
      </div>
      {result && !result.ok && <p role="alert" className={s.danger}>{t(result.error ?? "No se pudo completar la acción.")}</p>}
      {result?.ok && result.message && <p role="status" className={s.okText}>{t(result.message)}</p>}
      {result?.ok && result.link && (
        <div className={s.callout} role="status">
          <p className={s.num} style={{ wordBreak: "break-all" }}>{result.link}</p>
          <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(result.link!); setCopied(true); } catch { setCopied(false); } }}>
            {copied ? t("Copiado") : t("Copiar enlace")}
          </Button>
        </div>
      )}
    </form>
  );
}

function Field({ f, t }: { f: FieldSpec; t: (v: string) => string }) {
  const id = "sf-" + f.name;
  const label = <span>{t(f.label)}{f.required ? " *" : ""}</span>;
  if (f.type === "checkbox") return (
    <label className={s.option} htmlFor={id}><input id={id} type="checkbox" name={f.name} value="1" defaultChecked={f.defaultValue === "1"} /> {t(f.label)}</label>
  );
  return (
    <label className={s.label} htmlFor={id}>
      {label}
      {f.type === "textarea" ? (
        <textarea id={id} className={s.textarea} name={f.name} required={f.required} maxLength={f.max} defaultValue={f.defaultValue} rows={3} />
      ) : f.type === "select" ? (
        <select id={id} className={s.input} name={f.name} required={f.required} defaultValue={f.defaultValue} multiple={f.multiple} size={f.multiple ? Math.min(8, f.options?.length ?? 4) : undefined}>
          {!f.required && !f.multiple && <option value="">{t("— Seleccionar —")}</option>}
          {f.options?.map(o => <option key={o.id} value={o.id}>{t(o.label)}</option>)}
        </select>
      ) : (
        <input id={id} className={s.input} name={f.name} type={f.type ?? "text"} required={f.required} maxLength={f.type === "number" ? undefined : f.max}
          max={f.type === "number" ? f.max : undefined} min={f.min} step={f.step} defaultValue={f.defaultValue} accept={f.accept} />
      )}
      {f.hint && <small className={s.muted}>{t(f.hint)}</small>}
    </label>
  );
}

/** One-click action (with optional confirmation). */
export function ActionButton({ action, hidden, label, confirm, variant = "secondary" }: {
  action: (fd: FormData) => Promise<FormResult>; hidden: Record<string, string>; label: string; confirm?: string; variant?: "primary" | "secondary";
}) {
  const { locale } = useLanguage();
  const t = (v: string) => st(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span>
      <Button variant={variant} disabled={pending} onClick={() => {
        if (confirm && !window.confirm(t(confirm))) return;
        const fd = new FormData();
        for (const [k, v] of Object.entries(hidden)) fd.set(k, v);
        start(async () => { setError(""); const r = await action(fd); if (!r.ok) setError(r.error ?? ""); else router.refresh(); });
      }}>{pending ? t("Procesando…") : t(label)}</Button>
      {error && <span role="alert" className={s.danger}> {t(error)}</span>}
    </span>
  );
}
