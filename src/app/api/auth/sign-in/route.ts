import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const invalidMemberNumber = () =>
  NextResponse.json(
    { error: "The registration number was not found." },
    { status: 401 },
  );

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Member access is not configured yet. Please contact the Jamat administrator." },
      { status: 503 },
    );
  }

  let memberNumber: string;
  try {
    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
 !("memberNumber" in body) ||
      typeof body.memberNumber !== "string"
    ) {
      return invalidMemberNumber();
    }
    memberNumber = body.memberNumber.trim().toUpperCase();
  } catch {
    return invalidMemberNumber();
  }

  if (!memberNumber || memberNumber.length > 40) {
    return invalidMemberNumber();
  }

  const adminClient = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: member, error: memberError } = await adminClient
    .from("members")
    .select("*")
    .ilike("member_number", memberNumber)
    .maybeSingle();

  if (memberError) {
    console.error("Could not check the requested member number", memberError.message);
    return NextResponse.json(
      { error: "Unable to open the portal right now. Please try again." },
      { status: 500 },
    );
  }
  if (!member) return invalidMemberNumber();

  const [membersResult, relationshipsResult, postsResult] = await Promise.all([
    adminClient.from("members").select("*").order("family_name"),
    adminClient.from("family_relationships").select("parent_member_id, child_member_id, relationship_type"),
    adminClient.from("community_posts").select("id, title, body, category, created_at").eq("published", true).order("created_at", { ascending: false }),
  ]);

  if (membersResult.error || relationshipsResult.error || postsResult.error) {
    return NextResponse.json(
      { error: "Unable to load the member portal right now. Please try again." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    member,
    members: membersResult.data ?? [],
    relationships: relationshipsResult.data ?? [],
    posts: postsResult.data ?? [],
  });
}
