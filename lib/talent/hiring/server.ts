import "server-only";
import { createAdminSupabase } from "../../admin";
import { getServerUser } from "../../supabase-server";
import { uuid, validateCommand, reason } from "./contracts.ts";
import { simulationCard } from "./adapters.ts";

async function actor() {
  // Never accept actor, organization role, or candidate identity from the request body.
  const {
    data: { user },
  } = await getServerUser();
  if (!user) throw Error("TALENT_FORBIDDEN");
  return user.id;
}
function enabled(kind: "room" | "offer") {
  if (
    process.env.TALENT_ENABLED !== "1" ||
    process.env.TALENT_HIRING_ENABLED !== "1"
  )
    throw Error("TALENT_DISABLED");
  const disabled = new Set(
    (process.env.TALENT_FLAGS_DISABLED ?? "").split(",").map((x) => x.trim()),
  );
  if (
    disabled.has("talent.core") ||
    disabled.has(kind === "room" ? "talent.shortlists" : "talent.offers") ||
    (kind === "room" && disabled.has("talent.assessments"))
  )
    throw Error("TALENT_DISABLED");
}
async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await createAdminSupabase().rpc(name, args);
  if (error)
    throw Error(
      error.code === "23505"
        ? "TALENT_IDEMPOTENCY_CONFLICT"
        : (error.message.match(/TALENT_[A-Z_]+/)?.[0] ??
            "TALENT_DATABASE_ERROR"),
    );
  return data;
}
export async function offerCommand(org: string, input: unknown) {
  enabled("offer");
  const c = validateCommand(input);
  return rpc("talent07_offer_command", {
    p_org: uuid(org),
    p_actor: await actor(),
    p_command: c,
  });
}
export async function readOffer(org: string, id: string, candidate = true) {
  enabled("offer");
  return rpc("talent07_read_offer", {
    p_org: uuid(org),
    p_actor: await actor(),
    p_offer: uuid(id),
    p_candidate: candidate,
  });
}
export async function hiringCatalog(org: string, candidate = true) {
  enabled(candidate ? "offer" : "room");
  const result = await rpc("talent07_catalog", {
    p_org: uuid(org),
    p_actor: await actor(),
    p_candidate: candidate,
  });
  if (
    (process.env.TALENT_FLAGS_DISABLED ?? "")
      .split(",")
      .map((x) => x.trim())
      .includes("talent.offers")
  )
    result.offers = [];
  return result;
}
export async function roomCommand(org: string, input: Record<string, unknown>) {
  enabled("room");
  const actions = [
    "create",
    "access",
    "finalist",
    "grant",
    "revoke",
    "decision",
    "read",
  ];
  if (!actions.includes(String(input.action)))
    throw Error("TALENT_INVALID_INPUT");
  const command: Record<string, unknown> = { action: input.action };
  for (const k of [
    "roomId",
    "vacancyId",
    "applicationId",
    "userId",
    "sourceId",
    "presentationId",
    "committeeId",
  ])
    if (input[k] !== undefined) command[k] = uuid(input[k]);
  if (input.action === "decision") {
    command.decision = input.decision;
    command.reason = reason(input.reason);
  }
  if (input.action === "access") {
    if (typeof input.enabled !== "boolean") throw Error("TALENT_INVALID_INPUT");
    command.enabled = input.enabled;
  }
  if (input.action === "finalist") {
    if (!Number.isInteger(input.position)) throw Error("TALENT_INVALID_INPUT");
    command.position = input.position;
  }
  if (input.action === "grant") {
    command.source = input.source;
    command.expiresAt = input.expiresAt;
  }
  return rpc("talent07_room_command", {
    p_org: uuid(org),
    p_actor: await actor(),
    p_input: command,
  });
}
export async function readRoom(org: string, id: string) {
  const access = { action: "read", roomId: id };
  const room = await roomCommand(org, access);
  const db = createAdminSupabase();
  // SQL returns only live, granularly authorized references. No source row is sent raw.
  for (const finalist of room.finalists) {
    finalist.evidence = [];
    for (const p of finalist.presentations) {
      if (p.source === "06") {
        const { data, error } = await db
          .from("talent_assessments")
          .select("id,organization_id,application_id,author_id,notes")
          .eq("organization_id", org)
          .eq("id", p.sourceId)
          .single();
        if (error || !data) throw Error("TALENT_NOT_FOUND");
        finalist.evidence.push(
          simulationCard(
            { organizationId: org, applicationId: finalist.applicationId },
            data,
          ),
        );
      } else {
        // Import the existing report adapter; front 05 remains the evaluation authority.
        const { report } = await import("../assessment/domain.ts");
        const { data: rev, error } = await db
          .from("talent05_revisions")
          .select("id,run_id,version,created_by,review")
          .eq("organization_id", org)
          .eq("id", p.sourceId)
          .single();
        if (error || !rev || rev.review.status !== "human_validated")
          throw Error("TALENT_FORBIDDEN");
        const { data: run } = await db
          .from("talent05_runs")
          .select("application_id,rubric_id")
          .eq("organization_id", org)
          .eq("id", rev.run_id)
          .single();
        if (!run || run.application_id !== finalist.applicationId)
          throw Error("TALENT_FORBIDDEN");
        const { data: rubric } = await db
          .from("talent05_rubrics")
          .select("definition")
          .eq("organization_id", org)
          .eq("id", run.rubric_id)
          .single();
        if (!rubric) throw Error("TALENT_NOT_FOUND");
        const r = report(rubric.definition, rev.review);
        finalist.evidence.push({
          source: "05",
          sourceId: rev.id,
          sourceVersion: rev.version,
          rubricVersion: r.rubricVersion,
          provenance: r.sourceDigest,
          humanReviewer: rev.created_by,
          score: r.score,
          coverage: r.coverage,
          competencies: r.competencies,
          limits: [
            "Human reviewed; no automatic hiring decision.",
            `Editorial review: ${rubric.definition.editorialReview}`,
          ],
          synthetic: false,
        });
      }
    }
    delete finalist.presentations;
  }
  // Recheck after source reads. Revocation during assembly invalidates the entire response.
  const fresh = await roomCommand(org, access);
  const oldRefs = room.finalists.map(
    (f: {
      applicationId: string;
      evidence: { source: string; sourceId: string }[];
    }) => [f.applicationId, f.evidence.map((e) => [e.source, e.sourceId])],
  );
  const newRefs = fresh.finalists.map(
    (f: {
      applicationId: string;
      presentations: { source: string; sourceId: string }[];
    }) => [f.applicationId, f.presentations.map((e) => [e.source, e.sourceId])],
  );
  if (JSON.stringify(oldRefs) !== JSON.stringify(newRefs))
    throw Error("TALENT_FORBIDDEN");
  return room;
}
export async function committeeOpinion(
  org: string,
  input: Record<string, unknown>,
) {
  const room = await roomCommand(org, { action: "read", roomId: input.roomId });
  const revision = uuid(input.revisionId);
  if (
    !room.finalists.some(
      (f: { presentations: { source: string; sourceId: string }[] }) =>
        f.presentations.some(
          (p) => p.source === "05" && p.sourceId === revision,
        ),
    )
  )
    throw Error("TALENT_FORBIDDEN");
  // Reuse the append-only committee, its permissions, audit author and rationale.
  const { committeeVote } = await import("../assessment/server.ts");
  return {
    committeeId: await committeeVote(
      org,
      revision,
      String(input.recommendation),
      reason(input.reason),
    ),
  };
}
