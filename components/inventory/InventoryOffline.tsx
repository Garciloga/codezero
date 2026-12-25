"use client";
import LocalizedClient from "../../app/components/localization/client";
import { useInventoryLanguage } from "../../lib/inventory/language";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  InventoryRpc,
  WorkspaceSnapshot,
} from "../../lib/inventory/workspace.mjs";
import {
  inventoryQueue,
  type PendingMovement,
} from "../../lib/inventory/offline";
import {
  createInventoryFlowTransport,
  type FlowRow,
} from "../../lib/inventory/flow-transport.mjs";
import { buildFlowCommand } from "../../lib/inventory/flow-fields.mjs";
import { toBaseUnits } from "../../lib/inventory/lots.mjs";
import {
  protectCatalog,
  forgetCatalog,
  type CaptureCatalog,
} from "../../lib/inventory/offline-catalog";
import { InventoryScanner } from "./InventoryScanner";

export function InventoryOffline({
  actor,
  rpc,
  snapshot,
}: {
  actor: string;
  rpc: InventoryRpc;
  snapshot: WorkspaceSnapshot;
}) {
  return (
    <CapturePanel
      rpc={rpc}
      catalog={{
        actor,
        org: snapshot.access.organization_id,
        location: snapshot.location.id,
        name: snapshot.location.name,
        scope: snapshot.scope.scope,
        products: snapshot.products,
        counts: [],
      }}
    />
  );
}
export function CapturePanel({
  rpc,
  catalog,
  recovered = false,
}: {
  rpc: InventoryRpc;
  catalog: CaptureCatalog;
  recovered?: boolean;
}) {
  const t = useInventoryLanguage();
  const { actor, org, location: loc, scope } = catalog;
  const queue = useRef<Awaited<ReturnType<typeof inventoryQueue>> | null>(null);
  const running = useRef(false);
  const [pending, setPending] = useState<PendingMovement[]>([]),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("receive"),
    [id, setId] = useState(""),
    [quantity, setQuantity] = useState(""),
    [reason, setReason] = useState("");
  const [counts, setCounts] = useState<FlowRow[]>(catalog.counts),
    [ready, setReady] = useState(false);
  const sync = useCallback(
    async (item?: PendingMovement, discard?: string) => {
      const q = queue.current;
      if (!q || running.current) return;
      running.current = true;
      setBusy(true);
      try {
        if (item) await q.add(item);
        if (discard) await q.remove(discard);
        const before = await q.list();
        setPending(before);
        if (item) {
          setQuantity("");
          setLotCode("");
          setReason("");
        }
        if (!navigator.onLine) {
          setStatus(t("Sin conexión"));
          return;
        }
        const code = await q.sync(rpc);
        setPending(await q.list());
        setStatus(
          code
            ? "Pendiente · " + code
            : before.length
              ? t("Confirmado por el servidor")
              : t("En línea"),
        );
      } catch {
        setStatus(
          t("No se pudo verificar la cola. Revisa conexión y almacenamiento."),
        );
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [rpc],
  );
  useEffect(() => {
    let active = true;
    const retry = () => {
      void sync();
    };
    inventoryQueue(actor, org, scope, loc)
      .then((q) => {
        if (!active) {
          q.close();
          return;
        }
        queue.current = q;
        setReady(true);
        retry();
      })
      .catch(() => setStatus(t("Almacenamiento cifrado no disponible")));
    void createInventoryFlowTransport(rpc, org)
      .read(loc, scope, "counts", { limit: 100 })
      .then((r) => {
        if (active) setCounts(r.items.filter((c) => c.can_submit));
      })
      .catch(() => {});
    window.addEventListener("online", retry);
    window.addEventListener("offline", retry);
    const timer = setInterval(() => {
      if (navigator.onLine && queue.current)
        void queue.current
          .list()
          .then((rows) => {
            if (active && rows.length) retry();
          })
          .catch(() => {});
    }, 60000);
    return () => {
      active = false;
      window.removeEventListener("online", retry);
      window.removeEventListener("offline", retry);
      clearInterval(timer);
      queue.current?.close();
      queue.current = null;
    };
  }, [actor, org, scope, loc, rpc, sync]);
  const products = catalog.products;
  const [lotCode, setLotCode] = useState("");
  const needsLot =
    mode !== "count" && products.find((p) => p.value === id)?.tracksLots;
  function capture() {
    try {
      const product = products.find((p) => p.value === id),
        row = counts.find((c) => c.id === id);
      const base = { id: crypto.randomUUID(), created: Date.now() };
      if (mode === "count") {
        if (!row || pending.some((p) => p.fields.session_id === row.id))
          throw Error();
        const cmd = buildFlowCommand(
          "count_submit",
          { locationId: loc, canOperate: true, destinationIds: [], row },
          { quantity },
        );
        void sync({
          ...base,
          kind: "count_submit",
          label: row.product_name + " · " + quantity,
          fields: cmd.fields,
        });
      } else {
        if (!product || !reason.trim() || (needsLot && !lotCode.trim()))
          throw Error();
        void sync({
          ...base,
          kind: "stock",
          label:
            product.label +
            " · " +
            mode +
            " " +
            quantity +
            (needsLot ? " · " + lotCode.trim() : ""),
          fields: {
            product_id: id,
            ...(needsLot ? { lot_code: lotCode.trim() } : {}),
            location_id: loc,
            kind: mode,
            quantity: toBaseUnits(quantity, product.unitScale),
            reason: reason.trim(),
          },
        });
      }
    } catch {
      setStatus(t("Revisa selección, cantidad y motivo."));
    }
  }
  return (
    <LocalizedClient><details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer">
        {t("Captura provisional")} · {pending.length} {t("pendientes")} ·{" "}
        {status}
      </summary>
      {!recovered && (
        <form
          className="my-2 flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              secret = String(new FormData(form).get("secret"));
            form.reset();
            try {
              if (!navigator.serviceWorker?.controller) throw Error();
              await protectCatalog({ ...catalog, products, counts }, secret);
              setStatus(t("Catálogo cifrado"));
            } catch {
              setStatus(t("No se pudo preparar el catálogo sin conexión"));
            }
          }}
        >
          <input
            className="rounded-lg border p-2"
            type="password"
            name="secret"
            minLength={12}
            required
            autoComplete="new-password"
            placeholder={t("Clave local de 12 caracteres o más")}
          />
          <button>{t("Preparar para abrir sin red")}</button>
          <button
            type="button"
            onClick={() => {
              forgetCatalog();
              setStatus(t("Catálogo local eliminado"));
            }}
          >
            {t("Eliminar catálogo local")}
          </button>
        </form>
      )}
      <p>
        {t(
          "Solo se confirma al validar en el servidor. Mantén abierta la ubicación. Usa el código exacto de un lote registrado.",
        )}
      </p>
      {mode !== "count" && (
        <InventoryScanner
          organizationId={org}
          allowAsset={false}
          cameraHref={
            "/inventario?" +
            new URLSearchParams({
              empresa: org,
              escanear: "1",
              alcance: scope,
              ubicacion: loc,
            })
          }
          onAsset={() => setStatus(t("Se requiere SKU"))}
          onSearch={(sku) => {
            const match = products.find(
              (p) => p.label.endsWith(" · " + sku) || p.value === sku,
            );
            setId(match?.value ?? "");
            setLotCode("");
            setStatus(match ? match.label : t("SKU no disponible"));
          }}
        />
      )}
      <fieldset
        disabled={!ready || busy}
        className="flex flex-wrap gap-2 [&>*]:max-w-full [&>*]:rounded-lg [&>*]:border [&>*]:p-2"
      >
        <select
          aria-label="Operación"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setId("");
            setLotCode("");
          }}
        >
          <option value="receive">{t("Entrada")}</option>
          <option value="consume">{t("Salida")}</option>
          <option value="count">{t("Conteo abierto")}</option>
        </select>
        <select
          aria-label="Selección"
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setLotCode("");
          }}
        >
          <option value="">{t("Seleccionar")}</option>
          {mode === "count"
            ? counts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.product_name} · {c.id}
                </option>
              ))
            : products.map((p) => (
                <option translate="no" key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
        </select>
        {needsLot && (
          <input
            maxLength={100}
            placeholder={t("Código de lote")}
            value={lotCode}
            onChange={(e) => setLotCode(e.target.value)}
          />
        )}
        <input
          inputMode="decimal"
          placeholder={t("Cantidad")}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        {mode !== "count" && (
          <input
            placeholder={t("Motivo")}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
        <button onClick={capture}>{t("Guardar provisional")}</button>
        <button onClick={() => void sync()}>{t("Sincronizar")}</button>
      </fieldset>
      {pending.map((p, i) => (
        <p key={p.id}>
          <span translate="no">{p.label}</span> · {new Date(p.created).toLocaleString()}{" "}
          {i === 0 &&
            ["23514", "22023", "42501"].some((code) =>
              status.endsWith(code),
            ) && (
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "¿Descartar el registro rechazado para volver a capturarlo?",
                      ),
                    )
                  )
                    void sync(undefined, p.id);
                }}
              >
                {t("Descartar rechazo")}
              </button>
            )}
        </p>
      ))}
    </details></LocalizedClient>
  );
}
