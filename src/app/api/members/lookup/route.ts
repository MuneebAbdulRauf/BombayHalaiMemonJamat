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
      { error: "Enter a valid membership number (for example 0727-043-Datha)." },
      { status: 400 },
    );
  }

  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    const matches = demoMembers.filter(
      (item) => item.member_number?.toUpperCase() === memberNumber,
    );
    const member =
      matches.find((item) => item.is_alive !== false && !item.date_of_death) ??
      matches[0];
    if (!member) {
      return NextResponse.json(
        { error: "Demo membership number not found. Try 0727-043-Datha or DEMO-000001." },
        { status: 404 },
      );
    }
    const { memberIds, relationships } = extractConnectedFamily(
      member.id,
      demoRelationships,
    );
    const idSet = new Set(memberIds);
    const members = demoMembers.filter((item) => idSet.has(item.id));
    return NextResponse.json({
      mode: "demo",
      member,
      members,
      relationships,
      totalRelationshipsInDb: demoRelationships.length,
      posts: [] as Post[],
    });
  }

  const { url, key } = getSupabaseServerConfig();
  if (!url || !key) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to look up live member records.",
      },
      { status: 503 },
    );
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const initialLookup = await supabase
    .from("members")
    .select("*")
    .ilike("member_number", memberNumber)
    .limit(10);
  let matchingMembers = initialLookup.data;
  const memberError = initialLookup.error;

  if (!memberError && (!matchingMembers || matchingMembers.length === 0)) {
    const spaceFlexiblePattern = memberNumber.replace(/\s+/g, "%");
    if (spaceFlexiblePattern !== memberNumber) {
      const retrySpace = await supabase
        .from("members")
        .select("*")
        .ilike("member_number", spaceFlexiblePattern)
        .limit(10);
      if (!retrySpace.error && retrySpace.data?.length) {
        matchingMembers = retrySpace.data;
      }
    }
  }

  if (!memberError && (!matchingMembers || matchingMembers.length === 0)) {
    const regCardOnly = memberNumber.match(/^(\d+)-(\d+)$/);
    if (regCardOnly) {
      const retryPrefix = await supabase
        .from("members")
        .select("*")
        .ilike("member_number", `${regCardOnly[1]}-${regCardOnly[2]}-%`)
        .limit(10);
      if (!retryPrefix.error && retryPrefix.data?.length) {
        matchingMembers = retryPrefix.data;
      }
    }
  }

  if (memberError) {
    console.error("Failed to look up membership number:", memberError.message);
    return NextResponse.json(
      { error: "Unable to look up membership number right now. Please try again." },
      { status: 500 },
    );
  }

  if (!matchingMembers || matchingMembers.length === 0) {
    return NextResponse.json(
      { error: `No member found with membership number ${memberNumber}.` },
      { status: 404 },
    );
  }

  const candidates = matchingMembers as Member[];
  const member =
    candidates.find((item) => item.is_alive !== false && !item.date_of_death) ??
    candidates[0];

  try {
    const allRelationships: Relationship[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data: relBatch, error: relError } = await supabase
        .from("family_relationships")
        .select("parent_member_id, child_member_id, relationship_type")
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (relError) throw relError;
      if (!relBatch || relBatch.length === 0) break;
      allRelationships.push(...(relBatch as Relationship[]));
      if (relBatch.length < pageSize) break;
    }

    const combinedIds = new Set<string>();
    const combinedRelMap = new Map<string, Relationship>();

    for (const candidate of candidates) {
      const { memberIds, relationships } = extractConnectedFamily(
        candidate.id,
        allRelationships,
      );
      memberIds.forEach((id) => combinedIds.add(id));
      relationships.forEach((rel) =>
        combinedRelMap.set(`${rel.parent_member_id}:${rel.child_member_id}`, rel),
      );
    }

    const memberIds = [...combinedIds];
    const relationships = [...combinedRelMap.values()];
    const connectedMembers: Member[] = [];

    for (let i = 0; i < memberIds.length; i += 200) {
      const chunk = memberIds.slice(i, i + 200);
      const { data: memberBatch, error: batchError } = await supabase
        .from("members")
        .select("*")
        .in("id", chunk);

      if (batchError) throw batchError;
      if (memberBatch) connectedMembers.push(...(memberBatch as Member[]));
    }

    connectedMembers.sort(
      (a, b) =>
        (a.family_name ?? "").localeCompare(b.family_name ?? "") ||
        (a.given_name ?? "").localeCompare(b.given_name ?? ""),
    );

    // Find other directory records in the members table sharing the same surname (+ native place)
    const sameFamilyMap = new Map<string, Member>();
    const normalizedFamily = member.family_name?.trim();
    const normalizedCity = member.city?.trim();

    if (normalizedFamily) {
      let query = supabase
        .from("members")
        .select("*")
        .ilike("family_name", normalizedFamily);

      if (normalizedCity) {
        query = query.ilike("city", normalizedCity);
      }

      const { data: sameCityMatches } = await query.limit(100);
      for (const row of (sameCityMatches ?? []) as Member[]) {
        if (!combinedIds.has(row.id)) {
          sameFamilyMap.set(row.id, row);
        }
      }

      if (sameFamilyMap.size === 0 && normalizedCity) {
        const { data: sameSurnameMatches } = await supabase
          .from("members")
          .select("*")
          .ilike("family_name", normalizedFamily)
          .limit(50);
        for (const row of (sameSurnameMatches ?? []) as Member[]) {
          if (!combinedIds.has(row.id)) {
            sameFamilyMap.set(row.id, row);
          }
        }
      }
    }

    const sameFamilyRaw = [...sameFamilyMap.values()];
    const allContactMemberIds = [
      ...new Set([...memberIds, ...sameFamilyRaw.map((item) => item.id)]),
    ];

    const phoneByMemberId = new Map<string, string>();
    try {
      for (let i = 0; i < allContactMemberIds.length; i += 200) {
        const chunk = allContactMemberIds.slice(i, i + 200);
        const { data: contactsData } = await supabase
          .from("member_contacts")
          .select("member_id, phone_e164, is_primary")
          .in("member_id", chunk)
          .eq("is_primary", true);

        for (const contact of contactsData ?? []) {
          if (contact.member_id && contact.phone_e164) {
            phoneByMemberId.set(contact.member_id, contact.phone_e164);
          }
        }
      }
    } catch {
      // Optional contacts lookup
    }

    const enrichedMember: Member = {
      ...member,
      given_name: member.given_name ?? "",
      family_name: member.family_name ?? "",
      primary_phone: phoneByMemberId.get(member.id) ?? null,
    };

    const enrichedMembers: Member[] = (
      connectedMembers.length > 0 ? connectedMembers : [member]
    ).map((item) => ({
      ...item,
      given_name: item.given_name ?? "",
      family_name: item.family_name ?? "",
      primary_phone: phoneByMemberId.get(item.id) ?? null,
    }));

    const sameFamilyMembers: Member[] = sameFamilyRaw
      .map((item) => ({
        ...item,
        given_name: item.given_name ?? "",
        family_name: item.family_name ?? "",
        primary_phone: phoneByMemberId.get(item.id) ?? null,
      }))
      .sort(
        (a, b) =>
          (a.member_number ?? "").localeCompare(b.member_number ?? "") ||
          (a.given_name ?? "").localeCompare(b.given_name ?? ""),
      );

    let posts: Post[] = [];
    try {
      const { data: postsData } = await supabase
        .from("community_posts")
        .select("id, title, body, category, created_at")
        .eq("published", true)
        .order("created_at", { ascending: false });
      posts = (postsData ?? []) as Post[];
    } catch {
      posts = [];
    }

    return NextResponse.json({
      mode: "supabase",
      member: enrichedMember,
      members: enrichedMembers,
      sameFamilyMembers,
      relationships,
      totalRelationshipsInDb: allRelationships.length,
      posts,
    });
  } catch (lookupError) {
    const message =
      lookupError instanceof Error ? lookupError.message : "Unknown database error";
    console.error("Failed to load connected family tree:", message);
    return NextResponse.json(
      { error: "Unable to load the family tree for this membership number." },
      { status: 500 },
    );
  }
}
