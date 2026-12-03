import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { demoMembers } from "@/lib/demo-family";
import { isPlaceholderMemberNumber } from "@/lib/family-tree";

export type MemberSearchItem = {
  id: string;
  memberNumber: string;
  givenName: string;
  familyName: string;
  city: string | null;
  hasPassword: boolean;
};

export async function GET(request: NextRequest) {
  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const cleaned = rawQuery.trim().replace(/[%_]/g, "");

  if (cleaned.length < 1 || cleaned.length > 40) {
    return NextResponse.json({ results: [] });
  }

  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const qLower = cleaned.toLowerCase();
    const results: MemberSearchItem[] = demoMembers
      .filter(
        (m) =>
          m.member_number &&
          !isPlaceholderMemberNumber(m.member_number) &&
          m.member_number.toLowerCase().startsWith(qLower),
      )
      .sort((a, b) =>
        (a.member_number ?? "").localeCompare(b.member_number ?? ""),
      )
      .map((m) => ({
        id: m.id,
        memberNumber: m.member_number!,
        givenName: m.given_name,
        familyName: m.family_name,
        city: m.city ?? null,
        hasPassword: false,
      }));
    return NextResponse.json({ results });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return NextResponse.json({ results: [], configured: false });
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const PAGE_SIZE = 1000;
  const MAX_RESULTS = 10000;
  const results: MemberSearchItem[] = [];

  for (let offset = 0; offset < MAX_RESULTS; offset += PAGE_SIZE) {
    const { data: batch, error: batchErr } = await supabase
      .from("members")
      .select("id, member_number, given_name, family_name, city")
      .ilike("member_number", `${cleaned}%`)
      .not("member_number", "ilike", "UNASSIGNED-%")
      .order("member_number", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (batchErr) {
      return NextResponse.json({ results: [] }, { status: 500 });
    }

    const rows = batch ?? [];
    for (const row of rows) {
      if (!row.member_number || isPlaceholderMemberNumber(row.member_number)) {
        continue;
      }
      results.push({
        id: row.id,
        memberNumber: row.member_number,
        givenName: row.given_name ?? "",
        familyName: row.family_name ?? "",
        city: row.city ?? null,
        hasPassword: false,
      });
    }

    if (rows.length < PAGE_SIZE) {
      break;
    }
  }

  if (results.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const claimedSet = new Set<string>();
    const CHUNK_SIZE = 200;
    for (let i = 0; i < results.length; i += CHUNK_SIZE) {
      const chunkIds = results.slice(i, i + CHUNK_SIZE).map((r) => r.id);
      const { data: credRows, error: credErr } = await supabase
        .from("member_credentials")
        .select("member_id")
        .in("member_id", chunkIds);
      if (credErr) {
        break;
      }
      for (const c of credRows ?? []) {
        claimedSet.add(c.member_id);
      }
    }
    if (claimedSet.size > 0) {
      for (const item of results) {
        item.hasPassword = claimedSet.has(item.id);
      }
    }
  }

  return NextResponse.json({ results });
}
