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

type RegisterRequestBody = {
  givenName: string;
  familyName: string;
  nativePlace?: string;
  regNo?: string;
  cardNo?: string;
  membershipNumber?: string;
  gender?: string;
  dateOfBirth?: string;
  phone?: string;
  isSelfMember: boolean;
  selfMemberNumber?: string;
  isFatherMember: boolean;
  fatherName?: string;
  isFatherAlive?: boolean | null;
  fatherMembershipReplaced?: boolean;
  fatherMemberNumber?: string;
  isGrandfatherMember: boolean;
  grandfatherName?: string;
  grandfatherMemberNumber?: string;
};

type MemberInsertFields = {
  member_number: string | null;
  given_name: string;
  family_name: string;
  gender?: string | null;
  date_of_birth?: string | null;
  city?: string | null;
  family_code?: string | null;
  reg_no?: string | null;
  card_no?: string | null;
  father_name?: string | null;
  grandfather_name?: string | null;
  father_member_number?: string | null;
  grandfather_member_number?: string | null;
  is_alive?: boolean;
  replaced_member_number?: string | null;
};

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    Boolean(error.message?.includes("column"))
  );
}

function isNullOrUniqueNumberError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "23502" || error.code === "23505" || error.code === "23514";
}

function buildUnassignedNumber(seed: string): string {
  const clean = seed.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 10) || "MEMBER";
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `UNASSIGNED-${clean}-${rand}`;
}

async function insertMemberAdaptive(
  supabase: SupabaseClient,
  fields: MemberInsertFields,
): Promise<{ member: Member; extendedSchema: boolean }> {
  const extendedPayload = { ...fields };
  const { data, error } = await supabase
    .from("members")
    .insert(extendedPayload)
    .select("*")
    .single();

  if (!error && data) {
    return { member: data as Member, extendedSchema: true };
  }

  if (isMissingColumnError(error)) {
    const corePayload = {
      member_number:
        fields.member_number || buildUnassignedNumber(fields.given_name),
      given_name: fields.given_name,
      family_name: fields.family_name,
      gender: fields.gender ?? null,
      date_of_birth: fields.date_of_birth ?? null,
      city: fields.city ?? null,
    };

    const retry = await supabase
      .from("members")
      .insert(corePayload)
      .select("*")
      .single();

    if (retry.error && isNullOrUniqueNumberError(retry.error)) {
      const retryUnique = await supabase
        .from("members")
        .insert({
          ...corePayload,
          member_number: buildUnassignedNumber(fields.given_name),
        })
        .select("*")
        .single();
      if (retryUnique.error || !retryUnique.data) {
        throw new Error(retryUnique.error?.message || "Failed to insert member.");
      }
      return { member: retryUnique.data as Member, extendedSchema: false };
    }

    if (retry.error || !retry.data) {
      throw new Error(retry.error?.message || "Failed to insert member.");
    }
    return { member: retry.data as Member, extendedSchema: false };
  }

  if (isNullOrUniqueNumberError(error)) {
    const retryUnique = await supabase
      .from("members")
      .insert({
        ...extendedPayload,
        member_number: buildUnassignedNumber(fields.given_name),
      })
      .select("*")
      .single();
    if (retryUnique.error || !retryUnique.data) {
      throw new Error(retryUnique.error?.message || "Failed to insert member.");
    }
    return { member: retryUnique.data as Member, extendedSchema: true };
  }

  throw new Error(error?.message || "Failed to insert member.");
}

async function findMemberByNumber(
  supabase: SupabaseClient,
  memberNumber: string | null,
): Promise<Member | null> {
  if (!memberNumber) return null;
  const { data, error } = await supabase
    .from("members")
    .select("*")
    .ilike("member_number", memberNumber)
    .limit(5);
  if (error || !data || data.length === 0) return null;
  const list = data as Member[];
  return (
    list.find((item) => item.is_alive !== false && !item.date_of_death) ?? list[0]
  );
}

async function ensureRelationship(
  supabase: SupabaseClient,
  parentId: string,
  childId: string,
  relationshipType: "father" | "mother" | "parent",
) {
  if (parentId === childId) return;
  const { error } = await supabase.from("family_relationships").upsert(
    {
      parent_member_id: parentId,
      child_member_id: childId,
      relationship_type: relationshipType,
    },
    { onConflict: "parent_member_id,child_member_id", ignoreDuplicates: true },
  );
  if (error) {
    console.error("Could not link family relationship:", error.message);
  }
}

export async function POST(request: NextRequest) {
  let body: RegisterRequestBody;
  try {
    body = (await request.json()) as RegisterRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid registration payload." },
      { status: 400 },
    );
  }

  const givenName = body.givenName?.trim() ?? "";
  const familyName = body.familyName?.trim() ?? "";
  const nativePlace = body.nativePlace?.trim() || null;
  const regNo = body.regNo?.trim() || null;
  const cardNo = body.cardNo?.trim() || null;
  const gender =
    body.gender && ["male", "female", "other"].includes(body.gender)
      ? body.gender
      : null;
  const dateOfBirth = body.dateOfBirth?.trim() || null;
  const phone = body.phone?.trim() || null;

  if (!givenName || !familyName) {
    return NextResponse.json(
      { error: "Member Name and Surname are required." },
      { status: 400 },
    );
  }

  const selfNumber = body.isSelfMember
    ? normalizeMemberNumber(body.selfMemberNumber)
    : normalizeMemberNumber(body.membershipNumber);

  if (body.isSelfMember && !selfNumber) {
    return NextResponse.json(
      { error: "Enter your Jamat Membership No. for Question 1." },
      { status: 400 },
    );
  }

  const fatherName = body.fatherName?.trim() || null;
  const fatherMemberNumber = normalizeMemberNumber(body.fatherMemberNumber);
  const isFatherAlive =
    typeof body.isFatherAlive === "boolean" ? body.isFatherAlive : null;
  const fatherMembershipReplaced = Boolean(body.fatherMembershipReplaced);

  if (body.isFatherMember) {
    if (!fatherName) {
      return NextResponse.json(
        { error: "Enter your Father's Name for Question 2." },
        { status: 400 },
      );
    }
    if (isFatherAlive === null) {
      return NextResponse.json(
        { error: "Select whether your father is alive or deceased in Question 2." },
        { status: 400 },
      );
    }
    if ((isFatherAlive || fatherMembershipReplaced) && !fatherMemberNumber) {
      return NextResponse.json(
        { error: "Enter your father's Membership No. in Question 2." },
        { status: 400 },
      );
    }
  }

  const grandfatherName = body.grandfatherName?.trim() || null;
  const grandfatherMemberNumber = normalizeMemberNumber(
    body.grandfatherMemberNumber,
  );

  if (body.isGrandfatherMember && !grandfatherName) {
    return NextResponse.json(
      { error: "Enter your Grandfather's Name for Question 3." },
      { status: 400 },
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Supabase server credentials are not configured. Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to register members in Supabase.",
      },
      { status: 503 },
    );
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let extendedSchema = true;

  try {
    // 1. Resolve or create Grandfather (if provided)
    let grandfatherRecord: Member | null = await findMemberByNumber(
      supabase,
      grandfatherMemberNumber,
    );

    if (!grandfatherRecord && (body.isGrandfatherMember || grandfatherName)) {
      const gfParts = parseMembershipNumberParts(grandfatherMemberNumber);
      const gfRes = await insertMemberAdaptive(supabase, {
        member_number: grandfatherMemberNumber,
        given_name: grandfatherName!,
        family_name: familyName,
        gender: "male",
        city: gfParts.nativePlace || nativePlace,
        reg_no: gfParts.regNo,
        card_no: gfParts.cardNo,
        is_alive: true,
      });
      grandfatherRecord = gfRes.member;
      extendedSchema = extendedSchema && gfRes.extendedSchema;
    }

    // 2. Resolve or create Father (if provided)
    let fatherRecord: Member | null = await findMemberByNumber(
      supabase,
      fatherMemberNumber,
    );

    if (fatherRecord && isFatherAlive === false) {
      // Best-effort mark father deceased if column exists
      await supabase
        .from("members")
        .update({ is_alive: false })
        .eq("id", fatherRecord.id);
    }

    if (!fatherRecord && (body.isFatherMember || fatherName)) {
      const fatherParts = parseMembershipNumberParts(fatherMemberNumber);
      const fatherRes = await insertMemberAdaptive(supabase, {
        member_number: fatherMemberNumber,
        given_name: fatherName!,
        family_name: familyName,
        gender: "male",
        city: fatherParts.nativePlace || nativePlace,
        reg_no: fatherParts.regNo,
        card_no: fatherParts.cardNo,
        father_name: grandfatherName,
        grandfather_member_number: grandfatherMemberNumber,
        is_alive: isFatherAlive ?? true,
      });
      fatherRecord = fatherRes.member;
      extendedSchema = extendedSchema && fatherRes.extendedSchema;
    }

    if (grandfatherRecord && fatherRecord) {
      await ensureRelationship(supabase, grandfatherRecord.id, fatherRecord.id, "father");
    }

    // 3. Resolve or create Applicant member
    const composedNumber =
      selfNumber ||
      (regNo && cardNo && nativePlace
        ? `${regNo}-${cardNo}-${nativePlace}`
        : null) ||
      (body.isFatherMember &&
      isFatherAlive === false &&
      fatherMembershipReplaced &&
      fatherMemberNumber
        ? fatherMemberNumber
        : null);

    const applicantParts = parseMembershipNumberParts(composedNumber);
    const effectiveRegNo = regNo || applicantParts.regNo;
    const effectiveCardNo = cardNo || applicantParts.cardNo;
    const effectiveCity = nativePlace || applicantParts.nativePlace;
    const replacedNumber =
      body.isFatherMember && isFatherAlive === false && fatherMembershipReplaced
        ? fatherMemberNumber
        : null;

    let applicantRecord: Member | null = null;
    if (body.isSelfMember && selfNumber) {
      applicantRecord = await findMemberByNumber(supabase, selfNumber);
    }

    if (applicantRecord) {
      const { data: updatedData, error: updateError } = await supabase
        .from("members")
        .update({
          given_name: givenName,
          family_name: familyName,
          city: effectiveCity,
          gender: gender ?? applicantRecord.gender,
          date_of_birth: dateOfBirth ?? applicantRecord.date_of_birth,
          reg_no: effectiveRegNo,
          card_no: effectiveCardNo,
          father_name: fatherName,
          grandfather_name: grandfatherName,
          father_member_number: fatherMemberNumber,
          grandfather_member_number: grandfatherMemberNumber,
          replaced_member_number: replacedNumber,
        })
        .eq("id", applicantRecord.id)
        .select("*")
        .single();

      if (!updateError && updatedData) {
        applicantRecord = updatedData as Member;
      } else if (isMissingColumnError(updateError)) {
        extendedSchema = false;
        const { data: coreUpdated } = await supabase
          .from("members")
          .update({
            given_name: givenName,
            family_name: familyName,
            city: effectiveCity,
            gender: gender ?? applicantRecord.gender,
            date_of_birth: dateOfBirth ?? applicantRecord.date_of_birth,
          })
          .eq("id", applicantRecord.id)
          .select("*")
          .single();
        if (coreUpdated) applicantRecord = coreUpdated as Member;
      }
    } else {
      const applicantRes = await insertMemberAdaptive(supabase, {
        member_number: composedNumber,
        given_name: givenName,
        family_name: familyName,
        gender,
        date_of_birth: dateOfBirth,
        city: effectiveCity,
        reg_no: effectiveRegNo,
        card_no: effectiveCardNo,
        father_name: fatherName,
        grandfather_name: grandfatherName,
        father_member_number: fatherMemberNumber,
        grandfather_member_number: grandfatherMemberNumber,
        is_alive: true,
        replaced_member_number: replacedNumber,
      });
      applicantRecord = applicantRes.member;
      extendedSchema = extendedSchema && applicantRes.extendedSchema;
    }

    if (fatherRecord && applicantRecord) {
      await ensureRelationship(supabase, fatherRecord.id, applicantRecord.id, "father");
    }

    if (phone && applicantRecord) {
      await supabase.from("member_contacts").upsert(
        {
          member_id: applicantRecord.id,
          phone_e164: phone,
          is_primary: true,
        },
        { onConflict: "member_id,phone_e164", ignoreDuplicates: false },
      );
    }

    // Best-effort log into registration_requests if extended schema exists
    if (extendedSchema) {
      await supabase.from("registration_requests").insert({
        given_name: givenName,
        family_name: familyName,
        father_member_number: fatherMemberNumber,
        grandfather_member_number: grandfatherMemberNumber,
        father_name: fatherName,
        grandfather_name: grandfatherName,
        is_self_member: body.isSelfMember,
        is_father_member: body.isFatherMember,
        is_father_alive: isFatherAlive,
        father_membership_replaced: fatherMembershipReplaced,
        is_grandfather_member: body.isGrandfatherMember,
        reg_no: effectiveRegNo,
        card_no: effectiveCardNo,
        membership_number: composedNumber,
        date_of_birth: dateOfBirth,
        city: effectiveCity,
        applicant_phone_e164: phone,
        status: "approved",
        created_member_id: applicantRecord.id,
      });
    }

    // 4. Fetch connected family graph & assign hierarchical family_code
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
      applicantRecord.id,
      allRelationships,
    );

    const { data: connectedBatch, error: connectedError } = await supabase
      .from("members")
      .select("*")
      .in("id", memberIds);

    if (connectedError) throw connectedError;

    const connectedMembers = (connectedBatch ?? []) as Member[];

    if (extendedSchema) {
      const tableRows = buildFamilyTreeTableRows(connectedMembers, relationships);
      await Promise.all(
        tableRows.map((row) =>
          supabase
            .from("members")
            .update({ family_code: row.familyCode })
            .eq("id", row.member.id),
        ),
      );
      const codeMap = new Map(tableRows.map((row) => [row.member.id, row.familyCode]));
      connectedMembers.forEach((item) => {
        item.family_code = codeMap.get(item.id) ?? item.family_code;
      });
      applicantRecord.family_code =
        codeMap.get(applicantRecord.id) ?? applicantRecord.family_code;
    }

    const connectedIdSet = new Set(memberIds);
    const sameFamilyMap = new Map<string, Member>();
    if (familyName) {
      let sfQuery = supabase
        .from("members")
        .select("*")
        .ilike("family_name", familyName);
      if (effectiveCity) {
        sfQuery = sfQuery.ilike("city", effectiveCity);
      }
      const { data: sfMatches } = await sfQuery.limit(100);
      for (const row of (sfMatches ?? []) as Member[]) {
        if (!connectedIdSet.has(row.id)) sameFamilyMap.set(row.id, row);
      }
    }

    const { data: postsData } = await supabase
      .from("community_posts")
      .select("id, title, body, category, created_at")
      .eq("published", true)
      .order("created_at", { ascending: false });

    return NextResponse.json({
      mode: "supabase",
      extendedSchema,
      member: {
        ...applicantRecord,
        primary_phone: phone ?? null,
      },
      members: connectedMembers,
      sameFamilyMembers: [...sameFamilyMap.values()],
      relationships,
      totalRelationshipsInDb: allRelationships.length,
      posts: (postsData ?? []) as Post[],
    });
  } catch (registerError) {
    const message =
      registerError instanceof Error
        ? registerError.message
        : "Unable to register member.";
    console.error("Member registration failed:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
