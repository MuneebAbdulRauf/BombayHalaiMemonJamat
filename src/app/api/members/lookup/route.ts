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

  if (!checkOnly) {
    return NextResponse.json(
      {
        error:
          "Direct profile lookup requires signing in with your Membership No. and password.",
      },
      { status: 403 },
    );
  }

  const memberNumber = normalizeMemberNumber(rawNumber);
  if (!memberNumber) {
    return NextResponse.json(
      { error: "Enter a valid membership number (for example 1234-001-City)." },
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

  return NextResponse.json({ exists: false });
}
