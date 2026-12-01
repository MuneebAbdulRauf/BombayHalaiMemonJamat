import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { demoMembers, demoRelationships } from "@/lib/demo-family";
import {
  extractConnectedFamily,
  normalizeMemberNumber,
  type Member,
  type Post,
  type Relationship,
} from "@/lib/family-tree";

function getSupabaseServerConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return { url, key };
}

export async function GET() {
  const { url, key } = getSupabaseServerConfig();
  return NextResponse.json({
    configured: Boolean(url && key),
    demoMode: process.env.NEXT_PUBLIC_DEMO_MODE === "true",
  });
}

export async function POST(request: NextRequest) {
  let rawNumber: unknown;
  try {
    const body: unknown = await request.json();
    if (typeof body === "object" && body !== null && "memberNumber" in body) {
      rawNumber = body.memberNumber;
    }
  } catch {
    return NextResponse.json(
      { error: "Enter a valid membership number." },
      { status: 400 },
    );
  }

  const memberNumber = normalizeMemberNumber(rawNumber);
  if (!memberNumber) {
    return NextResponse.json(
      { error: "Enter a valid membership number (for example BHM-000123)." },
      { status: 400 },
    );
  }

  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const member = demoMembers.find(
      (item) => item.member_number.toUpperCase() === memberNumber,
    );
    if (!member) {
      return NextResponse.json(
        { error: "Demo membership number not found. Try DEMO-000001." },
        { status: 404 },
      );
    }
    const { memberIds, relationships } = extractConnectedFamily(member.id, demoRelationships);
    const idSet = new Set(memberIds);
    const members = demoMembers.filter((item) => idSet.has(item.id));
    return NextResponse.json({
      mode: "demo",
      member,
      members,
      relationships,
      posts: [] as Post[],
    });
  }

  const { url, key } = getSupabaseServerConfig();
  if (!url || !key) {
    return NextResponse.json(
      {
        configured: false,
        error: "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to look up live member records.",
      },
      { status: 503 },
    );
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: memberData, error: memberError } = await supabase
    .from("members")
    .select("id, member_number, given_name, family_name, gender, date_of_birth, date_of_death, city, created_at")
    .ilike("member_number", memberNumber)
    .maybeSingle();

  if (memberError) {
    console.error("Failed to look up membership number:", memberError.message);
    return NextResponse.json(
      { error: "Unable to look up membership number right now. Please try again." },
      { status: 500 },
    );
  }

  if (!memberData) {
    return NextResponse.json(
      { error: `No member found with membership number ${memberNumber}.` },
      { status: 404 },
    );
  }

  const member = memberData as Member;

  try {
    const allRelationships: Relationship[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data: relBatch, error: relError } = await supabase
        .from("family_relationships")
        .select("parent_member_id, child_member_id, relationship_type")
        .range(offset, offset + pageSize - 1);

      if (relError) throw relError;
      if (!relBatch || relBatch.length === 0) break;
      allRelationships.push(...(relBatch as Relationship[]));
      if (relBatch.length < pageSize) break;
    }

    const { memberIds, relationships } = extractConnectedFamily(member.id, allRelationships);
    const connectedMembers: Member[] = [];

    for (let i = 0; i < memberIds.length; i += 200) {
      const chunk = memberIds.slice(i, i + 200);
      const { data: memberBatch, error: batchError } = await supabase
        .from("members")
        .select("id, member_number, given_name, family_name, gender, date_of_birth, date_of_death, city, created_at")
        .in("id", chunk);

      if (batchError) throw batchError;
      if (memberBatch) connectedMembers.push(...(memberBatch as Member[]));
    }

    connectedMembers.sort(
      (a, b) =>
        a.family_name.localeCompare(b.family_name) ||
        a.given_name.localeCompare(b.given_name),
    );

    const { data: postsData } = await supabase
      .from("community_posts")
      .select("id, title, body, category, created_at")
      .eq("published", true)
      .order("created_at", { ascending: false });

    return NextResponse.json({
      mode: "supabase",
      member,
      members: connectedMembers,
      relationships,
      posts: (postsData ?? []) as Post[],
    });
  } catch (lookupError) {
    const message = lookupError instanceof Error ? lookupError.message : "Unknown database error";
    console.error("Failed to load connected family tree:", message);
    return NextResponse.json(
      { error: "Unable to load the family tree for this membership number." },
      { status: 500 },
    );
  }
}
