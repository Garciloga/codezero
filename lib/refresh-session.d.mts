import type { NextRequest, NextResponse } from "next/server";
import type { createServerClient } from "@supabase/ssr";
export function refreshSession(request: NextRequest, nextResponse: typeof NextResponse.next, createClient: typeof createServerClient, url: string, publicKey: string): Promise<NextResponse>;
