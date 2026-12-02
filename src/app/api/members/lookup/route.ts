import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { demoMembers } from "@/lib/demo-family";
import { normalizeMemberNumber } from "@/lib/family-tree";

function getSupabaseServerConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return { url, key };
}

export async function GET() {
  const { url, key } = getSupabaseServerConfig();
  return NextResponse.json({
    configured: Boolean(url && key),
    demoMode: process.env.NEXT_PUBLIC_DEMO_MODE === "true",
    lookupHidden: true,
  });
}

export async function POST(request: NextRequest) {
  let rawNumber: unknown;
  let checkOnly = false;
  try {
    const body: unknown = await request.json();
    if (typeof body === "object" && body !== null) {
      if ("memberNumber" in body) rawNumber = body.memberNumber;
      if ("checkOnly" in body) checkOnly = Boolean(body.checkOnly);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 },
    );
  }

  // Public member login & full-profile lookup is hidden in Phase 1 so no one
  // can view another member's private details using only a membership number.
  if (!checkOnly) {
    return NextResponse.json(
      {
        error:
          "Member lookup is temporarily disabled while Phase 1 directory updates are collected.",
      },
      { status: 403 },
    );
  }

  const memberNumber = normalizeMemberNumber(rawNumber);
  if (!memberNumber) {
    return NextResponse.json(
      { error: "Enter a valid membership number (for example 0727-043-Datha)." },
      { status: 400 },
    );
  }

  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const exists = demoMembers.some(
      (item) => item.member_number?.toUpperCase() === memberNumber,
    );
    return NextResponse.json({ exists });
  }

  const { url, key } = getSupabaseServerConfig();
  if (!url || !key) {
    return NextResponse.json(
      {
        configured: false,
        exists: false,
      },
      { status: 503 },
    );
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: exactMatch, error } = await supabase
    .from("members")
    .select("id")
    .ilike("member_number", memberNumber)
    .limit(1);

  if (error) {
    return NextResponse.json({ exists: false }, { status: 500 });
  }

  if (exactMatch && exactMatch.length > 0) {
    return NextResponse.json({ exists: true });
  }

  const spaceFlexible = memberNumber.replace(/\s+/g, "%");
  if (spaceFlexible !== memberNumber) {
    const { data: spaceMatch } = await supabase
      .from("members")
      .select("id")
      .ilike("member_number", spaceFlexible)
      .limit(1);
    if (spaceMatch && spaceMatch.length > 0) {
      return NextResponse.json({ exists: true });
    }
  }

  const regCardOnly = memberNumber.match(/^(\d+)-(\d+)$/);
  if (regCardOnly) {
    const { data: prefixMatch } = await supabase
      .from("members")
      .select("id")
      .ilike("member_number", `${regCardOnly[1]}-${regCardOnly[2]}-%`)
      .limit(1);
    if (prefixMatch && prefixMatch.length > 0) {
      return NextResponse.json({ exists: true });
    }
  }

  return NextResponse.json({ exists: false });
}
