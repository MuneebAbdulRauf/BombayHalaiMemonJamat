import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import {
  buildFamilyTreeTableRows,
  extractConnectedFamily,
  normalizeMemberNumber,
  parseMembershipNumberParts,
  type Member,
  type Post,
  type Relationship,
} from "@/lib/family-tree";

type LinkRequestBody = {
  rootMemberId: string;
  parentMemberId?: string;
  childMemberId?: string;
  relationshipType?: "father" | "mother" | "parent";
  otherMemberNumber?: string;
  createParent?: {
    givenName: string;
    familyName: string;
    city?: string | null;
    memberNumber?: string | null;
    isAlive?: boolean;
  };
  linkSiblingIds?: string[];
};

function isMissingColumnError(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    Boolean(error.message?.includes("column"))
  );
}

function buildUnassignedNumber(seed: string): string {
  const clean =
    seed.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 10) || "MEMBER";
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `UNASSIGNED-${clean}-${rand}`;
}

async function createParentMemberAdaptive(
  supabase: SupabaseClient,
  input: {
    givenName: string;
    familyName: string;
    city?: string | null;
    memberNumber?: string | null;
    isAlive?: boolean;
  },
): Promise<Member> {
  const parsed = parseMembershipNumberParts(input.memberNumber);
  const extendedPayload = {
    member_number: input.memberNumber || null,
    given_name: input.givenName,
    family_name: input.familyName,
    gender: "male",
    city: input.city || parsed.nativePlace || null,
    reg_no: parsed.regNo,
    card_no: parsed.cardNo,
    is_alive: input.isAlive ?? true,
  };

  const { data, error } = await supabase
    .from("members")
    .insert(extendedPayload)
    .select("*")
    .single();

  if (!error && data) {
    return data as Member;
  }

  if (isMissingColumnError(error)) {
    const corePayload = {
      member_number:
        input.memberNumber || buildUnassignedNumber(input.givenName),
      given_name: input.givenName,
      family_name: input.familyName,
      gender: "male",
      city: input.city || parsed.nativePlace || null,
    };
    const retry = await supabase
      .from("members")
      .insert(corePayload)
      .select("*")
      .single();
    if (!retry.error && retry.data) return retry.data as Member;

    const retryUnique = await supabase
      .from("members")
      .insert({
        ...corePayload,
        member_number: buildUnassignedNumber(input.givenName),
      })
      .select("*")
      .single();
    if (retryUnique.error || !retryUnique.data) {
      throw new Error(retryUnique.error?.message || "Failed to create parent record.");
    }
    return retryUnique.data as Member;
  }

  const retryUnique = await supabase
    .from("members")
    .insert({
      ...extendedPayload,
      member_number: buildUnassignedNumber(input.givenName),
    })
    .select("*")
    .single();
  if (retryUnique.error || !retryUnique.data) {
    throw new Error(retryUnique.error?.message || "Failed to create parent record.");
  }
  return retryUnique.data as Member;
}

async function buildFamilyGraphResponse(
  supabase: SupabaseClient,
  rootMemberId: string,
) {
  const { data: rootRow, error: rootError } = await supabase
    .from("members")
    .select("*")
    .eq("id", rootMemberId)
    .single();

  if (rootError || !rootRow) {
    throw new Error("Selected member record could not be found.");
  }

  const rootMember = rootRow as Member;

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

  const { memberIds, relationships } = extractConnectedFamily(
    rootMember.id,
    allRelationships,
  );
  const connectedIdSet = new Set(memberIds);

  const connectedMembers: Member[] = [];
  for (let i = 0; i < memberIds.length; i += 200) {
    const chunk = memberIds.slice(i, i + 200);
    const { data: batch, error: batchError } = await supabase
      .from("members")
      .select("*")
      .in("id", chunk);
    if (batchError) throw batchError;
    if (batch) connectedMembers.push(...(batch as Member[]));
  }

  // Recompute and persist family_code when column exists
  const tableRows = buildFamilyTreeTableRows(connectedMembers, relationships);
  const codeById = new Map(tableRows.map((row) => [row.member.id, row.familyCode]));
  if (connectedMembers.length > 0) {
    const probe = await supabase
      .from("members")
      .update({ family_code: codeById.get(rootMember.id) ?? "F-01" })
      .eq("id", rootMember.id);
    if (!probe.error) {
      await Promise.all(
        tableRows
          .filter((row) => row.member.id !== rootMember.id)
          .map((row) =>
            supabase
              .from("members")
              .update({ family_code: row.familyCode })
              .eq("id", row.member.id),
          ),
      );
      connectedMembers.forEach((m) => {
        m.family_code = codeById.get(m.id) ?? m.family_code;
      });
    }
  }

  // Fetch same-family unlinked members from members table
  const sameFamilyMap = new Map<string, Member>();
  const normalizedFamily = rootMember.family_name?.trim();
  const normalizedCity = rootMember.city?.trim();
  if (normalizedFamily) {
    let query = supabase
      .from("members")
      .select("*")
      .ilike("family_name", normalizedFamily);
    if (normalizedCity) {
      query = query.ilike("city", normalizedCity);
    }
    const { data: sameMatches } = await query.limit(100);
    for (const row of (sameMatches ?? []) as Member[]) {
      if (!connectedIdSet.has(row.id)) sameFamilyMap.set(row.id, row);
    }
    if (sameFamilyMap.size === 0 && normalizedCity) {
      const { data: fallbackMatches } = await supabase
        .from("members")
        .select("*")
        .ilike("family_name", normalizedFamily)
        .limit(50);
      for (const row of (fallbackMatches ?? []) as Member[]) {
        if (!connectedIdSet.has(row.id)) sameFamilyMap.set(row.id, row);
      }
    }
  }

  const sameFamilyRaw = [...sameFamilyMap.values()];
  const allContactIds = [
    ...new Set([...memberIds, ...sameFamilyRaw.map((m) => m.id)]),
  ];
  const phoneByMemberId = new Map<string, string>();
  try {
    for (let i = 0; i < allContactIds.length; i += 200) {
      const chunk = allContactIds.slice(i, i + 200);
      const { data: contacts } = await supabase
        .from("member_contacts")
        .select("member_id, phone_e164, is_primary")
        .in("member_id", chunk)
        .eq("is_primary", true);
      for (const c of contacts ?? []) {
        if (c.member_id && c.phone_e164) {
          phoneByMemberId.set(c.member_id, c.phone_e164);
        }
      }
    }
  } catch {
    // Optional contacts
  }

  const enrich = (item: Member): Member => ({
    ...item,
    given_name: item.given_name ?? "",
    family_name: item.family_name ?? "",
    primary_phone: phoneByMemberId.get(item.id) ?? null,
  });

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

  const enrichedConnected = connectedMembers.map(enrich);
  const refreshedRoot =
    enrichedConnected.find((m) => m.id === rootMember.id) ?? enrich(rootMember);

  return {
    mode: "supabase" as const,
    member: refreshedRoot,
    members: enrichedConnected,
    sameFamilyMembers: sameFamilyRaw
      .map(enrich)
      .sort(
        (a, b) =>
          (a.member_number ?? "").localeCompare(b.member_number ?? "") ||
          (a.given_name ?? "").localeCompare(b.given_name ?? ""),
      ),
    relationships,
    totalRelationshipsInDb: allRelationships.length,
    posts,
  };
}

export async function POST(request: NextRequest) {
  let body: LinkRequestBody;
  try {
    body = (await request.json()) as LinkRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid link payload." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json(
      {
        error:
          "Supabase service role key is required to save family relationships.",
      },
      { status: 503 },
    );
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const relationshipType = body.relationshipType ?? "father";

  try {
    let parentId = body.parentMemberId?.trim() || "";
    let childId = body.childMemberId?.trim() || "";

    if (body.createParent) {
      const given = body.createParent.givenName?.trim();
      const family = body.createParent.familyName?.trim();
      if (!given || !family) {
        return NextResponse.json(
          { error: "Parent Name and Surname are required." },
          { status: 400 },
        );
      }
      const createdParent = await createParentMemberAdaptive(supabase, {
        givenName: given,
        familyName: family,
        city: body.createParent.city,
        memberNumber: normalizeMemberNumber(body.createParent.memberNumber),
        isAlive: body.createParent.isAlive,
      });
      parentId = createdParent.id;
      childId = childId || body.rootMemberId;
    } else if (body.otherMemberNumber) {
      const normalizedOther = normalizeMemberNumber(body.otherMemberNumber);
      if (!normalizedOther) {
        return NextResponse.json(
          { error: "Enter a valid membership number to link." },
          { status: 400 },
        );
      }
      const { data: foundOther, error: findError } = await supabase
        .from("members")
        .select("*")
        .ilike("member_number", normalizedOther)
        .limit(5);
      if (findError || !foundOther?.length) {
        return NextResponse.json(
          {
            error: `No member found in Supabase with number ${normalizedOther}.`,
          },
          { status: 404 },
        );
      }
      const excludeId = parentId || childId || body.rootMemberId;
      const typedMatches = foundOther as Member[];
      const nonSelfMatches = typedMatches.filter((item) => item.id !== excludeId);
      const preferredList = nonSelfMatches.length > 0 ? nonSelfMatches : typedMatches;
      const picked =
        preferredList.find(
          (item) => item.is_alive !== false && !item.date_of_death,
        ) ?? preferredList[0];
      const otherId = picked.id;
      if (!parentId) parentId = otherId;
      if (!childId) childId = otherId;
    }

    if (!parentId || !childId || parentId === childId) {
      return NextResponse.json(
        { error: "Choose two distinct members to link." },
        { status: 400 },
      );
    }

    const { error: upsertError } = await supabase
      .from("family_relationships")
      .upsert(
        {
          parent_member_id: parentId,
          child_member_id: childId,
          relationship_type: relationshipType,
        },
        { onConflict: "parent_member_id,child_member_id", ignoreDuplicates: false },
      );

    if (upsertError) {
      throw new Error(upsertError.message);
    }

    if (Array.isArray(body.linkSiblingIds) && body.linkSiblingIds.length > 0) {
      const extraRows = body.linkSiblingIds
        .filter((id) => id && id !== parentId && id !== childId)
        .map((id) => ({
          parent_member_id: parentId,
          child_member_id: id,
          relationship_type: "father" as const,
        }));
      if (extraRows.length > 0) {
        await supabase.from("family_relationships").upsert(extraRows, {
          onConflict: "parent_member_id,child_member_id",
          ignoreDuplicates: true,
        });
      }
    }

    const graph = await buildFamilyGraphResponse(supabase, body.rootMemberId);
    return NextResponse.json(graph);
  } catch (linkError) {
    const message =
      linkError instanceof Error
        ? linkError.message
        : "Unable to save family relationship.";
    console.error("Failed to link family relationship:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  let body: {
    rootMemberId: string;
    parentMemberId: string;
    childMemberId: string;
  };
  try {
    body = (await request.json()) as {
      rootMemberId: string;
      parentMemberId: string;
      childMemberId: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json(
      { error: "Supabase service role key is required." },
      { status: 503 },
    );
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { error } = await supabase
      .from("family_relationships")
      .delete()
      .eq("parent_member_id", body.parentMemberId)
      .eq("child_member_id", body.childMemberId);
    if (error) throw new Error(error.message);

    const graph = await buildFamilyGraphResponse(supabase, body.rootMemberId);
    return NextResponse.json(graph);
  } catch (unlinkError) {
    const message =
      unlinkError instanceof Error
        ? unlinkError.message
        : "Unable to remove relationship link.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
