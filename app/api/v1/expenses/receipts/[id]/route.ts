import {NextResponse} from "next/server";
import {documentsActor, failureResponse, isFailure} from "../../../../../../lib/employee-documents/server";
import {downloadReceipt} from "../../../../../../lib/expenses/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET — comprueba acceso, registra la descarga y redirige a un enlace de 60 s que siempre descarga el archivo. */
export async function GET(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const a = await documentsActor(req, new URL(req.url).searchParams.get("organizationId"), {mutating: false, rate: ["expense-receipt-download", 300]});
  if ("error" in a) return a.error;
  const r = await downloadReceipt(a, id);
  if (isFailure(r)) return failureResponse(r);
  const res = NextResponse.redirect(r.url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
