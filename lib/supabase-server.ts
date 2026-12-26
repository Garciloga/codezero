import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { cache } from "react";

export const createServerSupabase = cache(async function createServerSupabase() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      // A stalled Auth/Data API connection must not hold a page for the
      // platform's five-minute function limit. Every request has its own budget.
      global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000) }) },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Cookie writes can be unavailable in Server Components.
          }
        },
      },
    }
  );
});


// React cache is scoped to a render request, never shared between users.
export const getServerUser = cache(async () => (await createServerSupabase()).auth.getUser());
