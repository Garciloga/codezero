"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  messages,
  offerLabels,
  type Locale,
} from "../../../../lib/talent/hiring/i18n.ts";
import type {
  OfferAction,
  OfferTerms,
} from "../../../../lib/talent/hiring/contracts.ts";
import "./hiring.css";
import { Button } from "../../../ui";
type Option = { id: string; label: string };
type Catalog = {
  vacancies: Option[];
  applications: Option[];
  rooms: Option[];
  offers: Option[];
};
function ReferenceSelect({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: Option[];
}) {
  return (
    <label>
      {label}
      <select aria-label={label} name={name} required defaultValue="">
        <option value="">—</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
type Card = {
  source: string;
  sourceId: string;
  sourceVersion: string;
  rubricVersion: string;
  provenance: string;
  humanReviewer: string;
  limits: string[];
  score?: number;
  coverage?: number;
};
type Room = {
  roomId: string;
  finalists: {
    applicationId: string;
    candidate: string;
    feedback: string | null;
    evidence: Card[];
  }[];
};
type Offer = {
  id: string;
  applicationId: string;
  status: string;
  version: number;
  termsVersion: number;
  terms: OfferTerms | null;
};
export default function Workbench({
  organizationId, candidateOnly=false, embedded=false,
}: {
  organizationId: string;
  candidateOnly?: boolean;
  embedded?: boolean;
}) {
  const [locale, setLocale] = useState<Locale>("es"),
    [candidate, setCandidate] = useState(true),
    [roomId, setRoomId] = useState(""),
    [offerId, setOfferId] = useState(""),
    [catalog, setCatalog] = useState<Catalog>({
      vacancies: [],
      applications: [],
      rooms: [],
      offers: [],
    }),
    [room, setRoom] = useState<Room | null>(null),
    [offer, setOffer] = useState<Offer | null>(null),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const pending = useRef<unknown>(null),
    generation = useRef(0);
  const t = messages[locale];
  const call = useCallback(
    async (body: unknown) => {
      const r = await fetch(
        `/api/talent/${encodeURIComponent(organizationId)}/hiring`,
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(5000),
        },
      );
      const result = await r.json();
      if (!r.ok) throw Error(result.code);
      return result.data;
    },
    [organizationId],
  );
  const refresh = useCallback(async () => {
    const g = ++generation.current;
    // Keep drafts mounted during successful refreshes; clear on denial or timeout.
    try {
      const [r, o, c] = await Promise.all([
        roomId && !candidate ? call({ kind: "room-read", roomId }) : null,
        offerId ? call({ kind: "offer-read", offerId, candidate }) : null,
        call({ kind: "catalog", candidate }),
      ]);
      if (g === generation.current) {
        setRoom(r);
        setOffer(o);
        setCatalog(c);
      }
    } catch {
      if (g === generation.current) {
        setRoom(null);
        setOffer(null);
        setCatalog({ vacancies: [], applications: [], rooms: [], offers: [] });
        setStatus(t.error);
      }
    }
  }, [call, roomId, offerId, candidate, t.error]);
  useEffect(() => {
    void refresh();
    const hide = () => {
      generation.current++;
      setRoom(null);
      setOffer(null);
    };
    const visibility = () => {
      if (document.hidden) hide();
      else void refresh();
    };
    const timer = setInterval(() => void refresh(), 15000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    return () => {
      generation.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
    };
  }, [refresh]);
  async function mutate(body: unknown, retry = false) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    if (!retry) pending.current = body;
    try {
      const result = await call(body);
      pending.current = null;
      setStatus(
        t.saved + (result?.committeeId ? ` ${result.committeeId}` : ""),
      );
      await refresh();
    } catch {
      setRoom(null);
      setOffer(null);
      setStatus(t.error);
    } finally {
      setBusy(false);
    }
  }
  function form(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    return new FormData(e.currentTarget);
  }
  const val = (f: FormData, k: string) => String(f.get(k) ?? "");
  function offerAction(
    action: OfferAction,
    reason: string,
    terms?: OfferTerms,
  ) {
    if (!offer) return;
    void mutate({
      kind: "offer",
      command: {
        offerId: offer.id,
        applicationId: offer.applicationId,
        requestId: crypto.randomUUID(),
        expectedVersion: offer.version,
        termsVersion: offer.termsVersion,
        action,
        reason,
        ...(terms ? { terms } : {}),
      },
    });
  }
  const Container=embedded?"section":"main";
  return (
    <Container className="hiring-workbench" lang={locale}>
      <a href="#hiring-content">{t.title}</a>
      <header>
        <h1>{t.title}</h1>
        <select
          aria-label="Language"
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
        >
          {Object.keys(messages).map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </header>
      <nav aria-label={t.title}>
        {!candidateOnly&&<a href="#finalists">{t.room}</a>}
        <a href="#offers">{t.offers}</a>
        {!candidateOnly&&<a href={`/talent/${organizationId}/assessment`}>{t.committee}</a>}
      </nav>
      <p>{t.notice}</p>
      {!candidateOnly&&<label>
        <input
          type="checkbox"
          checked={candidate}
          onChange={(e) => {
            generation.current++;
            setCandidate(e.target.checked);
            setOffer(null);
            setRoom(null);
          }}
        />
        {t.candidate}
      </label>}
      <p role="status" aria-live="polite">
        {status}
      </p>
      {pending.current ? (
        <Button variant="secondary" disabled={busy} onClick={() => void mutate(pending.current, true)}>
          {t.retry}
        </Button>
      ) : null}
      <div id="hiring-content" aria-busy={busy}>
        {!candidate ? (
          <section id="finalists">
            <h2>{t.room}</h2>
            <form
              onSubmit={(e) => {
                form(e);
                void refresh();
              }}
            >
              <label>
                {t.roomId}
                <select
                  aria-label={t.roomId}
                  required
                  value={roomId}
                  onChange={(e) => {
                    setRoomId(e.target.value);
                    setRoom(null);
                  }}
                >
                  <option value="">—</option>
                  {catalog.rooms.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <Button variant="secondary" type="submit">{t.open}</Button>
            </form>
            <form
              onSubmit={async (e) => {
                const f = form(e);
                setBusy(true);
                try {
                  const r = await call({
                    kind: "room",
                    command: {
                      action: "create",
                      vacancyId: val(f, "vacancyId"),
                    },
                  });
                  setRoomId(r.roomId);
                  setStatus(t.saved);
                } catch {
                  setStatus(t.error);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <ReferenceSelect
                name="vacancyId"
                label={t.vacancyId}
                options={catalog.vacancies}
              />
              <Button variant="secondary" type="submit" disabled={busy}>{t.create}</Button>
            </form>
            {room ? (
              <>
                <form
                  onSubmit={(e) => {
                    const f = form(e);
                    void mutate({
                      kind: "room",
                      command: {
                        action: "finalist",
                        roomId,
                        applicationId: val(f, "applicationId"),
                        position: Number(f.get("position")),
                      },
                    });
                  }}
                >
                  <ReferenceSelect
                    name="applicationId"
                    label={t.applicationId}
                    options={catalog.applications}
                  />
                  <label>
                    {t.position}
                    <input
                      name="position"
                      type="number"
                      min="1"
                      max="100"
                      required
                    />
                  </label>
                  <Button variant="secondary" type="submit" disabled={busy}>{t.add}</Button>
                </form>
                <form
                  onSubmit={(e) => {
                    const f = form(e);
                    void mutate({
                      kind: "room",
                      command: {
                        action: "access",
                        roomId,
                        userId: val(f, "userId"),
                        enabled: f.get("enabled") === "on",
                      },
                    });
                  }}
                >
                  <fieldset>
                    <legend>{t.scope}</legend>
                    <label>
                      {t.user}
                      <input name="userId" required />
                    </label>
                    <label>
                      <input type="checkbox" name="enabled" />
                      {t.grant}
                    </label>
                    <Button variant="secondary" type="submit" disabled={busy}>{t.save}</Button>
                  </fieldset>
                </form>
                {room.finalists.map((f) => (
                  <article key={f.applicationId}>
                    <h3>{f.candidate}</h3>
                    <p>
                      {f.applicationId} · {f.feedback}
                    </p>
                    <h4>{t.evidence}</h4>
                    {f.evidence.map((c) => (
                      <dl key={c.sourceId}>
                        <dt>{t.source}</dt>
                        <dd>
                          {c.source} · {c.sourceId}
                        </dd>
                        <dt>{t.version}</dt>
                        <dd>
                          {c.sourceVersion} · {c.rubricVersion}
                        </dd>
                        <dt>{t.evidence}</dt>
                        <dd>
                          {c.score ?? "—"}{" "}
                          {c.coverage === undefined
                            ? ""
                            : `${Math.round(c.coverage * 100)}%`}
                        </dd>
                        <dt>{t.review}</dt>
                        <dd>{c.humanReviewer}</dd>
                        <dt>{t.source}</dt>
                        <dd>{c.provenance}</dd>
                        <dd>{c.limits.join(" ")}</dd>
                      </dl>
                    ))}
                  </article>
                ))}
                <form
                  onSubmit={(e) => {
                    const f = form(e);
                    void mutate({
                      kind: "committee",
                      roomId,
                      revisionId: val(f, "revisionId"),
                      recommendation: val(f, "recommendation"),
                      reason: val(f, "reason"),
                    });
                  }}
                >
                  <fieldset>
                    <legend>{t.committee}</legend>
                    <label>
                      {t.revision}
                      <input required name="revisionId" />
                    </label>
                    <label>
                      {t.opinion}
                      <select name="recommendation">
                        <option value="advance">{t.advance}</option>
                        <option value="hold">{t.hold}</option>
                        <option value="request_evidence">
                          {t.request_evidence}
                        </option>
                        <option value="decline">{t.declineDecision}</option>
                      </select>
                    </label>
                    <label>
                      {t.reason}
                      <textarea required maxLength={4000} name="reason" />
                    </label>
                    <Button variant="secondary" type="submit" disabled={busy}>{t.opinion}</Button>
                  </fieldset>
                </form>
                <form
                  onSubmit={(e) => {
                    const f = form(e);
                    void mutate({
                      kind: "room",
                      command: {
                        action: "decision",
                        roomId,
                        applicationId: val(f, "applicationId"),
                        committeeId: val(f, "committeeId"),
                        decision: val(f, "decision"),
                        reason: val(f, "reason"),
                      },
                    });
                  }}
                >
                  <fieldset>
                    <legend>{t.decision}</legend>
                    <ReferenceSelect
                      name="applicationId"
                      label={t.applicationId}
                      options={catalog.applications}
                    />
                    <label>
                      {t.committeeId}
                      <input name="committeeId" required />
                    </label>
                    <label>
                      {t.decision}
                      <select name="decision">
                        <option value="advance">{t.advance}</option>
                        <option value="hold">{t.hold}</option>
                        <option value="decline">{t.declineDecision}</option>
                      </select>
                    </label>
                    <label>
                      {t.reason}
                      <textarea name="reason" required maxLength={4000} />
                    </label>
                    <Button variant="secondary" type="submit" disabled={busy}>{t.decision}</Button>
                  </fieldset>
                </form>
              </>
            ) : (
              <p>{t.empty}</p>
            )}
          </section>
        ) : candidateOnly ? null : (
          <section>
            <h2>{t.evidence}</h2>
            <form
              onSubmit={(e) => {
                const f = form(e);
                void mutate({
                  kind: "room",
                  command: {
                    action: "grant",
                    roomId: val(f, "roomId"),
                    applicationId: val(f, "applicationId"),
                    source: val(f, "source"),
                    sourceId: val(f, "sourceId"),
                    expiresAt: new Date(val(f, "expiresAt")).toISOString(),
                  },
                });
              }}
            >
              <ReferenceSelect
                name="roomId"
                label={t.roomId}
                options={catalog.rooms}
              />
              <ReferenceSelect
                name="applicationId"
                label={t.applicationId}
                options={catalog.applications}
              />
              <label>
                {t.source}
                <select name="source">
                  <option>05</option>
                  <option>06</option>
                </select>
              </label>
              <label>
                {t.sourceId}
                <input name="sourceId" required />
              </label>
              <label>
                {t.expiry}
                <input name="expiresAt" type="datetime-local" required />
              </label>
              <Button variant="secondary" type="submit" disabled={busy}>{t.grantEvidence}</Button>
            </form>
            <form
              onSubmit={(e) => {
                const f = form(e);
                void mutate({
                  kind: "room",
                  command: {
                    action: "revoke",
                    roomId: val(f, "roomId"),
                    applicationId: val(f, "applicationId"),
                    presentationId: val(f, "presentationId"),
                  },
                });
              }}
            >
              {["roomId", "applicationId", "presentationId"].map((k) => (
                <label key={k}>
                  {t[k as "roomId"]}
                  <input required name={k} />
                </label>
              ))}
              <Button variant="secondary" type="submit" disabled={busy}>{t.revokeEvidence}</Button>
            </form>
          </section>
        )}
        <section id="offers">
          <h2>{t.offers}</h2>
          <form
            onSubmit={(e) => {
              form(e);
              void refresh();
            }}
          >
            <label>
              {t.offerId}
              <select
                aria-label={t.offerId}
                required
                value={offerId}
                onChange={(e) => {
                  setOfferId(e.target.value);
                  setOffer(null);
                }}
              >
                <option value="">—</option>
                {catalog.offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="secondary" type="submit">{t.open}</Button>
          </form>
          {offer ? (
            <article>
              <h3>
                {t.terms} · {t.version} {offer.termsVersion}
              </h3>
              <p>{offerLabels[locale][offer.status]}</p>
              {offer.terms ? (
                <>
                  <p>
                    {new Intl.NumberFormat(locale, {
                      style: "currency",
                      currency: offer.terms.currency,
                    }).format(offer.terms.salary_cents / 100)}
                  </p>
                  <p>
                    {offer.terms.start_date} · {offer.terms.expires_at}
                  </p>
                  <p className="conditions">{offer.terms.conditions}</p>
                  <p>
                    {t.legal}: {offer.terms.legal_version}
                  </p>
                </>
              ) : null}
              <form
                onSubmit={(e) => {
                  const f = form(e);
                  const action = (
                    e.nativeEvent as SubmitEvent
                  ).submitter?.getAttribute("value") as OfferAction;
                  offerAction(action, val(f, "reason"));
                }}
              >
                <label>
                  {t.reason}
                  <textarea name="reason" required maxLength={4000} />
                </label>
                {(candidate
                  ? ["accept", "decline"]
                  : ["review", "authorize", "publish", "withdraw", "expire"]
                ).map((action) => (
                  <Button variant="secondary" type="submit" key={action} name="action" value={action} disabled={busy || (candidate && offer.status !== "sent")}>
                    {t[action as "accept"]}
                  </Button>
                ))}
              </form>
            </article>
          ) : (
            <p>{t.empty}</p>
          )}
          {!candidate ? (
            <form
              onSubmit={(e) => {
                const f = form(e);
                const id = offer?.id ?? crypto.randomUUID();
                setOfferId(id);
                void mutate({
                  kind: "offer",
                  command: {
                    offerId: id,
                    applicationId: val(f, "applicationId"),
                    requestId: crypto.randomUUID(),
                    expectedVersion: offer?.version ?? 0,
                    termsVersion: offer?.termsVersion ?? 0,
                    action: "revise",
                    reason: val(f, "reason"),
                    terms: {
                      salary_cents: Number(f.get("salary")),
                      currency: val(f, "currency"),
                      start_date: val(f, "start"),
                      expires_at: val(f, "expiry") + ":00Z",
                      conditions: val(f, "conditions"),
                      legal_version: val(f, "legal"),
                    },
                  },
                });
              }}
            >
              <fieldset>
                <legend>{t.save}</legend>
                <ReferenceSelect
                  name="applicationId"
                  label={t.applicationId}
                  options={catalog.applications}
                />
                <label>
                  {t.salary}
                  <input
                    name="salary"
                    required
                    type="number"
                    min="0"
                    step="1"
                  />
                </label>
                <label>
                  {t.currency}
                  <input
                    name="currency"
                    required
                    pattern="[A-Z]{3}"
                    defaultValue="MXN"
                  />
                </label>
                <label>
                  {t.start}
                  <input name="start" required type="date" />
                </label>
                <label>
                  {t.expiry}
                  <input name="expiry" required type="datetime-local" />
                </label>
                <label>
                  {t.conditions}
                  <textarea name="conditions" maxLength={12000} />
                </label>
                <label>
                  {t.legal}
                  <input name="legal" required maxLength={120} />
                </label>
                <label>
                  {t.reason}
                  <textarea name="reason" required maxLength={4000} />
                </label>
                <Button variant="secondary" type="submit" disabled={busy}>{t.save}</Button>
              </fieldset>
            </form>
          ) : null}
        </section>
      </div>
      <Button variant="secondary" disabled={busy} onClick={() => void refresh()}>
        {t.refresh}
      </Button>
    </Container>
  );
}
