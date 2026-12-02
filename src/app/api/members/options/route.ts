import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { DEFAULT_SURNAMES } from "@/lib/jamat-options";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const surnameMap = new Map<string, string>();
  for (const s of DEFAULT_SURNAMES) {
    surnameMap.set(s.toLowerCase(), s);
  }

  if (url && key && process.env.NEXT_PUBLIC_DEMO_MODE !== "true") {
    try {
      const supabase = createClient(url, key, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const pageSize = 1000;
      for (let offset = 0; offset < 5000; offset += pageSize) {
        const { data, error } = await supabase
          .from("members")
          .select("family_name")
          .not("family_name", "is", null)
          .range(offset, offset + pageSize - 1);

        if (error || !data || data.length === 0) break;

        for (const row of data) {
          const raw =
            typeof row.family_name === "string"
              ? row.family_name.trim().replace(/\s+/g, " ")
              : "";
          if (!raw || raw.toLowerCase() === "unknown" || raw.toLowerCase() === "demo") {
            continue;
          }
          const keyLower = raw.toLowerCase();
          if (!surnameMap.has(keyLower)) {
            surnameMap.set(keyLower, raw);
          }
        }

        if (data.length < pageSize) break;
      }
    } catch {
      // Fall back to curated defaults if Supabase is temporarily unreachable
    }
  }

  const surnames = [...surnameMap.values()].sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" }),
  );

  return NextResponse.json({
    configured: Boolean(url && key),
    surnames,
  });
}
