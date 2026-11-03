import { intelligenceHandler } from "../../../../lib/talent/intelligence/http";
import { intelligenceDependencies } from "../../../../lib/talent/intelligence/server";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return intelligenceHandler(intelligenceDependencies())(request);
}
export async function POST(request: Request) {
  return intelligenceHandler(intelligenceDependencies())(request);
}
