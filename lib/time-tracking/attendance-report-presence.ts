import type { TtActor } from "./server";

type Session = { work_session_id: string; employee_id: string };
type PunchTimes = { recorded_at_utc: string; received_at_utc: string; iana_timezone: string };
type Entry = PunchTimes & {
  work_session_id: string;
  employee_id: string;
  client_punch_id: string;
  is_offline_sync: boolean;
};
type Presence = { status: string; branch: string | null; verifiedBranchId?: string; entryTimes?: PunchTimes; exitTimes?: PunchTimes };

const BATCH_SIZE = 100;
const MAX_QUERY_ROWS = 1000;
const PROVISIONAL_STATUS: Record<string, string> = {
  PENDING: "Provisional · pendiente de revisión",
  CONFIRMED: "Provisional · revisión confirmada",
  DISPUTED: "Provisional · revisión disputada",
};

function punchKey(row: { employee_id: string; client_punch_id: string }) {
  return row.employee_id + ":" + row.client_punch_id;
}

/** Read existing event evidence without projecting current employee assignments onto old punches. */
export async function loadReportPresence(actor: TtActor, sessions: Session[]) {
  const results = new Map<string, Presence>();
  for (let offset = 0; offset < sessions.length; offset += BATCH_SIZE) {
    const batch = sessions.slice(offset, offset + BATCH_SIZE);
    const owners = new Map(batch.map(row => [row.work_session_id, row.employee_id]));
    const {data:punches,count:punchCount,error:punchError} = await actor.admin.from("tt_time_punches_raw")
      .select("work_session_id,employee_id,client_punch_id,punch_type,recorded_at_utc,received_at_utc,iana_timezone,is_offline_sync", {count:"exact"})
      .eq("organization_id", actor.org).eq("verdict","ACCEPTED").in("punch_type",["CLOCK_IN","CLOCK_OUT"])
      .in("source",["DEVICE","KIOSK"]).in("work_session_id",[...owners.keys()]).limit(MAX_QUERY_ROWS);
    if (punchError || !punches || punchCount !== punches.length) throw Error("ATTENDANCE_PRESENCE_UNAVAILABLE");
    const entries = new Map<string, Entry | null>();
    const exits = new Map<string, PunchTimes | null>();
    for (const punch of punches) {
      if (!punch.work_session_id || owners.get(punch.work_session_id) !== punch.employee_id) continue;
      if (punch.punch_type === "CLOCK_OUT") {
        const { recorded_at_utc, received_at_utc, iana_timezone } = punch;
        exits.set(punch.work_session_id, exits.has(punch.work_session_id) ? null : { recorded_at_utc, received_at_utc, iana_timezone });
      } else if (entries.has(punch.work_session_id)) {
        entries.set(punch.work_session_id, null);
        results.set(punch.work_session_id, { status:"Entrada ambigua", branch:null });
      } else {
        entries.set(punch.work_session_id, { ...punch, work_session_id:punch.work_session_id });
      }
    }
    for (const [id, exitTimes] of exits) {
      if (!exitTimes) continue;
      const presence = results.get(id) ?? {status:"Sin evidencia vinculada",branch:null};
      results.set(id,{...presence,exitTimes});
    }
    const eligible = [...entries.values()].filter((entry): entry is Entry => entry !== null);
    if (!eligible.length) continue;
    const {data:evidence,count:evidenceCount,error:evidenceError} = await actor.admin.from("tt_presence_shield_evidence")
      .select("employee_id,client_punch_id,recorded_at_utc,result,review_status,branch_id,tt_branches!tt_presence_shield_evidence_organization_id_branch_id_fkey(name)", {count:"exact"})
      .eq("organization_id",actor.org).in("employee_id",[...new Set(eligible.map(row => row.employee_id))])
      .in("client_punch_id",[...new Set(eligible.map(row => row.client_punch_id))]).limit(MAX_QUERY_ROWS);
    if (evidenceError || !evidence || evidenceCount !== evidence.length) throw Error("ATTENDANCE_PRESENCE_UNAVAILABLE");
    const evidenceByPunch = new Map(evidence.map(row => [punchKey(row), row]));
    for (const entry of eligible) {
      const { recorded_at_utc, received_at_utc, iana_timezone } = entry;
      const presence: Presence = {
        status:"Sin evidencia vinculada", branch:null, entryTimes:{ recorded_at_utc, received_at_utc, iana_timezone },
        exitTimes:results.get(entry.work_session_id)?.exitTimes,
      };
      results.set(entry.work_session_id, presence);
      const row = evidenceByPunch.get(punchKey(entry));
      if (!row || row.recorded_at_utc !== recorded_at_utc) continue;
      if (row.result === "VERIFIED" && !entry.is_offline_sync) {
        const branch = Array.isArray(row.tt_branches) ? row.tt_branches[0] : row.tt_branches;
        presence.status = "Verificada";
        presence.branch = branch?.name ?? null;
        presence.verifiedBranchId = row.branch_id;
      } else if (row.result === "PROVISIONAL") {
        presence.status = PROVISIONAL_STATUS[row.review_status] ?? "Provisional";
      }
    }
  }
  return results;
}
