import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { createAdminSupabase } from "../../../../lib/admin";
import { getLessonLevel, canAccessLevel } from "../../../../lib/access";
import { isTrustedBrowserRequest } from "../../../../lib/security";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { workspaceSandboxEnabled } from "../../../../lib/workspace-sandbox";
import { boundedForm, FORM_LIMIT_BYTES } from "../../../../lib/bounded-form";
import { parseAcademicCheckpointForm } from "../../../../lib/academic-checkpoint-input.mjs";
import { lessonGate } from "../../../../lib/lesson-gate";

export async function POST(req: Request) {
  // Explicit opt-in in local/preview only. Never write to production by default.
  if (process.env.CODEZERO_ACADEMIC_PROGRESS_DRAFT !== "1" || !workspaceSandboxEnabled()) {
    return NextResponse.json({ error: "NOT_ENABLED" }, { status: 404 });
  }
  if (!isTrustedBrowserRequest(req)) return new Response("Invalid request origin", { status: 403 });
  const supabase = await createServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const form = await boundedForm(req, FORM_LIMIT_BYTES).catch(() => null);
  if (!form) return NextResponse.json({ error: "INVALID_FORM" }, { status: 400 });
  const checkpoint = parseAcademicCheckpointForm(form);
  if (!checkpoint) return NextResponse.json({ error: "INVALID_CHECKPOINT" }, { status: 400 });
  const { lessonId, readingPercent } = checkpoint;
  const lesson = await getLessonLevel(lessonId);
  if (!lesson) return NextResponse.json({ error: "LESSON_NOT_FOUND" }, { status: 404 });
  if (!(await canAccessLevel(user.id, lesson.levelNumber))) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  // A level entitlement does not unlock every lesson in that level.
  // Reuse the same server-side prerequisite gate as graded submissions.
  let unlocked: boolean;
  try {
    const gate = await lessonGate(user.id, lessonId, Number(lesson.lesson.level_id));
    unlocked = gate.unlocked;
  } catch {
    // Broken evidence must not be described as zero progress or a locked lesson.
    return NextResponse.json({ error: "ACADEMIC_PROGRESS_UNAVAILABLE" }, { status: 503 });
  }
  if (!unlocked) {
    return NextResponse.json({ error: "LESSON_LOCKED" }, { status: 403 });
  }
  const rate = await consumeRateLimit(`academic-checkpoint:${user.id}`, 30, 60);
  if (!rate.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, {
    status: 429, headers: { "Retry-After": String(rate.retry_after_seconds) },
  });
  // A server-only service client writes the user ID retrieved from Auth.
  // This RPC has NO privileges to complete lessons, grade exams or award certificates.
  const { data, error } = await createAdminSupabase().rpc("record_academic_lesson_checkpoint", {
    p_user: user.id, p_lesson: lessonId, p_percent: readingPercent,
  });
  if (error || typeof data !== "number" || !Number.isInteger(data) ||
      data < readingPercent || data > 99) {
    return NextResponse.json({ error: "CHECKPOINT_NOT_SAVED" }, { status: 503 });
  }
  return NextResponse.json({ saved_percent: data }, {
    headers: { "Cache-Control": "no-store" },
  });
}
