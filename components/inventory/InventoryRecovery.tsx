"use client";
import LocalizedClient from "../../app/components/localization/client";
import { useEffect, useState } from "react";
import { useInventoryRpc } from "../../lib/inventory/use-rpc";
import {
  hasCatalog,
  unlockCatalog,
  type CaptureCatalog,
} from "../../lib/inventory/offline-catalog";
import { useInventoryLanguage } from "../../lib/inventory/language";
import { CapturePanel } from "./InventoryOffline";
export function InventoryRecovery() {
  const [available, setAvailable] = useState(false),
    [catalog, setCatalog] = useState<CaptureCatalog | null>(null),
    [error, setError] = useState(false);
  const t = useInventoryLanguage();
  useEffect(() => {
    try {
      setAvailable(location.pathname === "/inventario" && hasCatalog());
    } catch {
      setAvailable(false);
    }
    const lock = () => {
      if (document.hidden) setCatalog(null);
    };
    document.addEventListener("visibilitychange", lock);
    return () => document.removeEventListener("visibilitychange", lock);
  }, []);
  if (!available) return null;
  return (
    <LocalizedClient><section className="my-3 rounded-xl border p-3">
      <h2>Inventory 360°</h2>
      {catalog ? (
        <>
          <p translate="no">{catalog.name}</p>
          <Recovered catalog={catalog} />
          <button onClick={() => setCatalog(null)}>{t("Bloquear")}</button>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              secret = String(new FormData(form).get("secret"));
            form.reset();
            try {
              setCatalog(await unlockCatalog(secret));
              setError(false);
            } catch {
              setError(true);
            }
          }}
        >
          <input
            type="password"
            required
            minLength={12}
            autoComplete="off"
            placeholder={t("Clave local")}
            name="secret"
          />
          <button>{t("Desbloquear captura")}</button>
          {error && <p role="alert">{t("No se pudo abrir el catálogo")}</p>}
        </form>
      )}
    </section></LocalizedClient>
  );
}
function Recovered({ catalog }: { catalog: CaptureCatalog }) {
  const rpc = useInventoryRpc();
  return <CapturePanel rpc={rpc} catalog={catalog} recovered />;
}
