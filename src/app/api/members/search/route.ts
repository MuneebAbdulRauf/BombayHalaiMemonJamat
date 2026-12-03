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

  if (cleaned.length < 2 || cleaned.length > 40) {
    return NextResponse.json({ results: [] });
  }

  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const qLower = cleaned.toLowerCase();
    const results: MemberSearchItem[] = demoMembers
      .filter(
        (m) =>
          m.member_number &&
          !isPlaceholderMemberNumber(m.member_number) &&
          m.member_number.toLowerCase().includes(qLower),
      )
      .slice(0, 10)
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

  const { data: prefixMatches, error: prefixErr } = await supabase
    .from("members")
    .select("id, member_number, given_name, family_name, city")
    .ilike("member_number", `${cleaned}%`)
    .not("member_number", "ilike", "UNASSIGNED-%")
    .order("member_number", { ascending: true })
    .limit(10);

  if (prefixErr) {
    return NextResponse.json({ results: [] }, { status: 500 });
  }

  const combined = new Map<string, MemberSearchItem>();
  for (const row of prefixMatches ?? []) {
    if (!row.member_number || isPlaceholderMemberNumber(row.member_number)) {
      continue;
    }
    combined.set(row.id, {
      id: row.id,
      memberNumber: row.member_number,
      givenName: row.given_name ?? "",
      familyName: row.family_name ?? "",
      city: row.city ?? null,
      hasPassword: false,
    });
  }

  if (combined.size < 10) {
    const { data: containsMatches } = await supabase
      .from("members")
      .select("id, member_number, given_name, family_name, city")
      .ilike("member_number", `%${cleaned}%`)
      .not("member_number", "ilike", "UNASSIGNED-%")
      .order("member_number", { ascending: true })
      .limit(10);

    for (const row of containsMatches ?? []) {
      if (
        combined.has(row.id) ||
        !row.member_number ||
        isPlaceholderMemberNumber(row.member_number)
      ) {
        continue;
      }
      combined.set(row.id, {
        id: row.id,
        memberNumber: row.member_number,
        givenName: row.given_name ?? "",
        familyName: row.family_name ?? "",
        city: row.city ?? null,
        hasPassword: false,
      });
      if (combined.size >= 10) break;
    }
  }

  const results = [...combined.values()];

  if (results.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { data: credRows, error: credErr } = await supabase
      .from("member_credentials")
      .select("member_id")
      .in(
        "member_id",
        results.map((r) => r.id),
      );
    if (!credErr && credRows) {
      const claimedSet = new Set(credRows.map((c) => c.member_id));
      for (const item of results) {
        item.hasPassword = claimedSet.has(item.id);
      }
    }
  }

  return NextResponse.json({ results });
}
