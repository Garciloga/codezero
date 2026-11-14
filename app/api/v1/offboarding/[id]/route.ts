import {addTask, cancelRun, completeRun, failureResponse, isFailure, json, offboardingActor, readBody, resolveTask, shareRun} from "../../../../../lib/offboarding/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/offboarding/{id}
 *   {organizationId, action:"resolve_task", taskId, to:"DONE"|"SKIPPED"|"PENDING", note?}  — la persona solo marca como hechas las suyas
 *   {organizationId, action:"add_task", title, area, dueOn, required?, description?}        — solo gestión
 *   {organizationId, action:"share"} | {action:"complete"} | {action:"cancel"}               — solo gestión
 */
export async function POST(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const body = await readBody(req);
  if (!body) return json({error: "INVALID_BODY"}, 400);
  const actor = await offboardingActor(req, body.organizationId, {mutating: true, rate: ["offboarding-update", 240]});
  if ("error" in actor) return actor.error;
  let r;
  switch (body.action) {
    case "resolve_task": r = await resolveTask(actor, id, body.taskId, body.to, body.note); break;
    case "add_task": r = await addTask(actor, id, {title: body.title, area: body.area, dueOn: body.dueOn, required: body.required, description: body.description}); break;
    case "share": r = await shareRun(actor, id); break;
    case "complete": r = await completeRun(actor, id); break;
    case "cancel": r = await cancelRun(actor, id); break;
    default: return json({error: "INVALID_ACTION"}, 422);
  }
  return isFailure(r) ? failureResponse(r) : json(r);
}
