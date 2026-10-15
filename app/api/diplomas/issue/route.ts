import { NextResponse } from "next/server";
import { workspaceUser } from "../../../../lib/workspace-server";
import { createAdminSupabase } from "../../../../lib/admin";
import { workspaceEnabled, trustedWorkspaceMutation } from "../../../../lib/workspace-sandbox";
import { issueWorkspaceDiploma } from "../../../../lib/workspace-diploma-issuer";
import { boundedForm, FORM_LIMIT_BYTES } from "../../../../lib/bounded-form";
export async function POST(req: Request) {
  if (!workspaceEnabled()) return new Response(null,{status:404});
  if (!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)) return new Response(null,{status:403});
  const context = await workspaceUser();
  if (!context) return new Response(null,{status:401});
  const form = await boundedForm(req, FORM_LIMIT_BYTES).catch(() => null);
  if (!form) return new Response(null, { status: 413 });
  const values = form.getAll("level");
  if (values.length !== 1 || typeof values[0] !== "string" || !/^([1-9]|1[0-5])$/.test(values[0])) return new Response(null,{status:400});
  const level = Number(values[0]);
  const result = await issueWorkspaceDiploma({ env: process.env, createClient: createAdminSupabase, userId: context.user.id, level });
  return NextResponse.redirect(new URL(`/diplomas/${level}${result.status === "issued" ? "" : "?saved=failed"}`,process.env.NEXT_PUBLIC_APP_URL ?? req.url),303);
}
