import {
  offerCommand,
  readOffer,
  roomCommand,
  readRoom,
  committeeOpinion,
  hiringCatalog,
} from "../../../../../lib/talent/hiring/server.ts";
const headers = {
  "Cache-Control": "no-store, private",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};
export async function POST(
  request: Request,
  { params }: { params: Promise<{ organizationId: string }> },
) {
  try {
    if (![new URL(request.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(request.headers.get("origin")??""))
      return Response.json(
        { code: "TALENT_FORBIDDEN" },
        { status: 403, headers },
      );
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return Response.json(
        { code: "TALENT_INVALID_INPUT" },
        { status: 415, headers },
      );
    const body = await request.text();
    if (body.length > 24000)
      return Response.json(
        { code: "TALENT_INVALID_INPUT" },
        { status: 413, headers },
      );
    const input = JSON.parse(body),
      { organizationId } = await params;
    let data;
    switch (input.kind) {
      case "catalog":
        data = await hiringCatalog(organizationId, input.candidate !== false);
        break;
      case "offer":
        data = await offerCommand(organizationId, input.command);
        break;
      case "offer-read":
        data = await readOffer(
          organizationId,
          input.offerId,
          input.candidate !== false,
        );
        break;
      case "room-read":
        data = await readRoom(organizationId, input.roomId);
        break;
      case "room":
        data = await roomCommand(organizationId, input.command);
        break;
      case "committee":
        data = await committeeOpinion(organizationId, input);
        break;
      default:
        throw Error("TALENT_INVALID_INPUT");
    }
    return Response.json({ data }, { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const code = /^TALENT_[A-Z_]+$/.test(message)
      ? message
      : "TALENT_INVALID_INPUT";
    const status =
      code === "TALENT_DISABLED" || code === "TALENT_NOT_FOUND"
        ? 404
        : code === "TALENT_FORBIDDEN"
          ? 403
          : /CONFLICT|TRANSITION/.test(code)
            ? 409
            : code === "TALENT_DATABASE_ERROR"
              ? 503
              : 400;
    return Response.json({ code }, { status, headers });
  }
}
