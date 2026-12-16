import { creditPacks, screeningCheckoutMode } from "../../lib/screening/credits-checkout";
import { money } from "../../lib/screening/model";
import { st } from "../../lib/screening/i18n";
import { ActionForm } from "./ui";
import { buyCreditsAction } from "./credits-actions";
import s from "../desempeno/desempeno.module.css";

/** Compra de créditos con Stripe Checkout. Sin Prices configurados por el propietario no ofrece nada. */
export async function BuyCredits({ locale, dl, clients, from, notice }: {
  locale: string; dl: string; clients: { id: string; label: string }[]; from: "billing" | "portal"; notice?: string;
}) {
  const t = (v: string) => st(locale, v);
  const mode = screeningCheckoutMode();
  const packs = await creditPacks().catch(() => []);
  return (
    <section className={s.panel}>
      <h2>{t("Comprar créditos")}</h2>
      {notice === "ok" && <p className={s.okText} role="status">{t("Pago recibido. Los créditos se acreditan en cuanto Stripe confirma el cobro.")}</p>}
      {notice === "cancelada" && <p className={s.muted} role="status">{t("Compra cancelada. No se realizó ningún cobro.")}</p>}
      {!mode || !packs.length ? <p className={s.empty}>{t("El pago en línea aún no está disponible: el propietario debe configurar los paquetes y precios en Stripe.")}</p> : (
        <>
          {mode === "test" && <p className={s.callout}>{t("Modo prueba de Stripe: no se realizan cobros reales.")}</p>}
          <ActionForm action={buyCreditsAction} submit="Pagar con Stripe" hidden={{ from, ...(clients.length === 1 ? { clientId: clients[0].id } : {}) }} fields={[
            ...(clients.length === 1 ? [] : [{ name: "clientId", label: "Cliente", type: "select" as const, required: true, options: clients }]),
            { name: "priceId", label: "Paquete", type: "select" as const, required: true,
              options: packs.map(p => ({ id: p.priceId, label: `${p.credits} ${t("créditos")} · ${money(p.amountCents, p.currency, dl)}${p.label ? " · " + p.label : ""}` })) },
          ]} />
          <p className={s.muted}>{t("Los créditos se acreditan solo cuando Stripe confirma el pago. Un reembolso total revierte los créditos que no se hayan usado.")}</p>
        </>
      )}
    </section>
  );
}
