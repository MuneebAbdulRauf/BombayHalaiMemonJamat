import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import {
  buildFamilyTreeTableRows,
  extractConnectedFamily,
  normalizeMemberNumber,
  normalizePhoneNumber,
  parseMembershipNumberParts,
  type Member,
  type Relationship,
} from "@/lib/family-tree";

type RegisterRequestBody = {
  isSelfMember: boolean;
  selfMemberNumber?: string;
  membershipNumber?: string;
  givenName: string;
  dateOfBirth?: string;
  familyName: string;
  education?: string;
  profession?: string;
  maritalStatus?: string;
  dependentsCount?: string | number | null;
  homeAddress?: string;
  location?: string;
  cellPhone?: string;
  phone?: string;
  nativePlace?: string;
  regNo?: string;
  cardNo?: string;
  gender?: string;
  isFatherMember: boolean;
  fatherName?: string;
  isFatherAlive?: boolean | null;
  fatherMembershipReplaced?: boolean | null;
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
  education?: string | null;
  profession?: string | null;
  marital_status?: string | null;
  dependents_count?: number | null;
  home_address?: string | null;
  location?: string | null;
  is_jamat_member?: boolean;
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

function parseDependentsCount(
  maritalStatus: string | null,
  raw: string | number | null | undefined,
): number | null {
  if (maritalStatus !== "Married") return null;
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.max(0, Math.min(99, Math.trunc(raw))) : null;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed === "10+") return 10;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(99, parsed)) : null;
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
      city: fields.city ?? fields.location ?? null,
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

async function updateMemberAdaptive(
  supabase: SupabaseClient,
  existingMember: Member,
  extendedFields: Record<string, unknown>,
  coreFields: Record<string, unknown>,
): Promise<{ member: Member; extendedSchema: boolean }> {
  const { data, error } = await supabase
    .from("members")
    .update(extendedFields)
    .eq("id", existingMember.id)
    .select("*")
    .single();

  if (!error && data) {
    return { member: data as Member, extendedSchema: true };
  }

  if (isMissingColumnError(error)) {
    const { data: coreData, error: coreError } = await supabase
      .from("members")
      .update(coreFields)
      .eq("id", existingMember.id)
      .select("*")
      .single();

    if (coreError || !coreData) {
      throw new Error(coreError?.message || "Failed to update existing member.");
    }
    return { member: coreData as Member, extendedSchema: false };
  }

  throw new Error(error?.message || "Failed to update existing member.");
}

function pickBestMemberMatch(rows: Member[]): Member {
  return (
    rows.find((item) => item.is_alive !== false && !item.date_of_death) ?? rows[0]
  );
}

async function findMemberByNumber(
  supabase: SupabaseClient,
  memberNumber: string | null,
): Promise<Member | null> {
  if (!memberNumber) return null;

  const { data: exactMatch, error } = await supabase
    .from("members")
    .select("*")
    .ilike("member_number", memberNumber)
    .limit(5);
  if (!error && exactMatch && exactMatch.length > 0) {
    return pickBestMemberMatch(exactMatch as Member[]);
  }

  const spaceFlexible = memberNumber.replace(/\s+/g, "%");
  if (spaceFlexible !== memberNumber) {
    const { data: spaceMatch } = await supabase
      .from("members")
      .select("*")
      .ilike("member_number", spaceFlexible)
      .limit(5);
    if (spaceMatch && spaceMatch.length > 0) {
      return pickBestMemberMatch(spaceMatch as Member[]);
    }
  }

  const regCardOnly = memberNumber.match(/^(\d+)-(\d+)$/);
  if (regCardOnly) {
    const { data: prefixMatch } = await supabase
      .from("members")
      .select("*")
      .ilike("member_number", `${regCardOnly[1]}-${regCardOnly[2]}-%`)
      .limit(5);
    if (prefixMatch && prefixMatch.length > 0) {
      return pickBestMemberMatch(prefixMatch as Member[]);
    }
  }

  return null;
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

async function upsertPrimaryPhone(
  supabase: SupabaseClient,
  memberId: string,
  phoneE164: string,
) {
  await supabase
    .from("member_contacts")
    .update({ is_primary: false })
    .eq("member_id", memberId)
    .neq("phone_e164", phoneE164)
    .eq("is_primary", true);

  const { error } = await supabase.from("member_contacts").upsert(
    {
      member_id: memberId,
      phone_e164: phoneE164,
      is_primary: true,
    },
    { onConflict: "member_id,phone_e164", ignoreDuplicates: false },
  );
  if (error) {
    console.error("Could not upsert member phone contact:", error.message);
  }
}

export async function POST(request: NextRequest) {
  let body: RegisterRequestBody;
  try {
    body = (await request.json()) as RegisterRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid submission payload." },
      { status: 400 },
    );
  }

  const isSelfMember = Boolean(body.isSelfMember);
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
  const education = body.education?.trim() || null;
  const profession = body.profession?.trim() || null;
  const maritalStatus = body.maritalStatus?.trim() || null;
  const dependentsCount = parseDependentsCount(
    maritalStatus,
    body.dependentsCount,
  );
  const homeAddress = body.homeAddress?.trim() || null;
  const location = body.location?.trim() || null;
  const rawPhone = (body.cellPhone ?? body.phone ?? "").trim();
  const normalizedPhone = normalizePhoneNumber(rawPhone);

  if (!givenName || !familyName) {
    return NextResponse.json(
      { error: "Name of Member and Surname are required." },
      { status: 400 },
    );
  }

  const selfNumber = isSelfMember
    ? normalizeMemberNumber(body.selfMemberNumber ?? body.membershipNumber)
    : null;

  if (isSelfMember && !selfNumber) {
    return NextResponse.json(
      { error: "Enter your Jamat Membership No. for Question 1." },
      { status: 400 },
    );
  }

  if (
    maritalStatus === "Married" &&
    (body.dependentsCount === null ||
      body.dependentsCount === undefined ||
      String(body.dependentsCount).trim() === "")
  ) {
    return NextResponse.json(
      { error: "Select # of Dependents when Marital Status is Married." },
      { status: 400 },
    );
  }

  const isFatherMember = Boolean(body.isFatherMember);
  const fatherName = body.fatherName?.trim() || null;
  const fatherMemberNumber = normalizeMemberNumber(body.fatherMemberNumber);
  const isFatherAlive =
    typeof body.isFatherAlive === "boolean" ? body.isFatherAlive : null;
  const fatherMembershipReplaced =
    typeof body.fatherMembershipReplaced === "boolean"
      ? body.fatherMembershipReplaced
      : null;

  if (isFatherMember) {
    if (isFatherAlive === null) {
      return NextResponse.json(
        { error: "Select whether your father is Alive or Deceased in Question 2." },
        { status: 400 },
      );
    }
    if (isFatherAlive === false && fatherMembershipReplaced === null) {
      return NextResponse.json(
        {
          error:
            "Select whether your father's membership # was replaced in Question 2.",
        },
        { status: 400 },
      );
    }
    if (!fatherName) {
      return NextResponse.json(
        { error: "Enter your Father's Name in Question 2." },
        { status: 400 },
      );
    }
    if (
      (isFatherAlive || fatherMembershipReplaced === true) &&
      !fatherMemberNumber
    ) {
      return NextResponse.json(
        { error: "Enter your father's Membership No. in Question 2." },
        { status: 400 },
      );
    }
  }

  const isGrandfatherMember = Boolean(body.isGrandfatherMember);
  const grandfatherName = body.grandfatherName?.trim() || null;
  const grandfatherMemberNumber = normalizeMemberNumber(
    body.grandfatherMemberNumber,
  );

  if (isGrandfatherMember && !grandfatherName) {
    return NextResponse.json(
      { error: "Enter your Grandfather's Name in Question 3." },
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
          "Supabase server credentials are not configured. Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to save member records.",
      },
      { status: 503 },
    );
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let extendedSchema = true;

  try {
    // 1. Resolve or create Grandfather (Question 3)
    let grandfatherRecord: Member | null = await findMemberByNumber(
      supabase,
      grandfatherMemberNumber,
    );

    if (!grandfatherRecord && isGrandfatherMember && grandfatherName) {
      const gfParts = parseMembershipNumberParts(grandfatherMemberNumber);
      const gfRes = await insertMemberAdaptive(supabase, {
        member_number: grandfatherMemberNumber,
        given_name: grandfatherName,
        family_name: familyName,
        gender: "male",
        city: gfParts.nativePlace || nativePlace,
        reg_no: gfParts.regNo,
        card_no: gfParts.cardNo,
        is_alive: true,
        is_jamat_member: true,
      });
      grandfatherRecord = gfRes.member;
      extendedSchema = extendedSchema && gfRes.extendedSchema;
    }

    // 2. Resolve or create Father (Question 2)
    let fatherRecord: Member | null = await findMemberByNumber(
      supabase,
      fatherMemberNumber,
    );

    if (fatherRecord && isFatherAlive === false) {
      await supabase
        .from("members")
        .update({ is_alive: false })
        .eq("id", fatherRecord.id);
    }

    if (!fatherRecord && isFatherMember && fatherName) {
      const fatherParts = parseMembershipNumberParts(fatherMemberNumber);
      const fatherRes = await insertMemberAdaptive(supabase, {
        member_number: fatherMemberNumber,
        given_name: fatherName,
        family_name: familyName,
        gender: "male",
        city: fatherParts.nativePlace || nativePlace,
        reg_no: fatherParts.regNo,
        card_no: fatherParts.cardNo,
        father_name: grandfatherName,
        grandfather_member_number: grandfatherMemberNumber,
        is_alive: isFatherAlive ?? true,
        is_jamat_member: true,
      });
      fatherRecord = fatherRes.member;
      extendedSchema = extendedSchema && fatherRes.extendedSchema;
    }

    if (grandfatherRecord && fatherRecord) {
      await ensureRelationship(
        supabase,
        grandfatherRecord.id,
        fatherRecord.id,
        "father",
      );
    }

    // 3. Match existing member (when Q1 = Yes) or create new member record
    const applicantParts = parseMembershipNumberParts(selfNumber);
    const effectiveRegNo = regNo || applicantParts.regNo;
    const effectiveCardNo = cardNo || applicantParts.cardNo;
    const effectiveCity =
      nativePlace || applicantParts.nativePlace || location;
    const replacedNumber =
      isFatherMember &&
      isFatherAlive === false &&
      fatherMembershipReplaced === true
        ? fatherMemberNumber
        : null;

    let applicantRecord: Member | null = null;
    let matchedExisting = false;

    if (isSelfMember && selfNumber) {
      applicantRecord = await findMemberByNumber(supabase, selfNumber);
      matchedExisting = Boolean(applicantRecord);
    }

    if (applicantRecord) {
      const updateResult = await updateMemberAdaptive(
        supabase,
        applicantRecord,
        {
          given_name: givenName || applicantRecord.given_name,
          family_name: familyName || applicantRecord.family_name,
          date_of_birth: dateOfBirth || applicantRecord.date_of_birth,
          city: applicantRecord.city || effectiveCity || location,
          gender: gender ?? applicantRecord.gender,
          reg_no: effectiveRegNo || applicantRecord.reg_no || null,
          card_no: effectiveCardNo || applicantRecord.card_no || null,
          father_name: fatherName || applicantRecord.father_name || null,
          grandfather_name:
            grandfatherName || applicantRecord.grandfather_name || null,
          father_member_number:
            fatherMemberNumber || applicantRecord.father_member_number || null,
          grandfather_member_number:
            grandfatherMemberNumber ||
            applicantRecord.grandfather_member_number ||
            null,
          replaced_member_number:
            replacedNumber || applicantRecord.replaced_member_number || null,
          education: education ?? applicantRecord.education ?? null,
          profession: profession ?? applicantRecord.profession ?? null,
          marital_status: maritalStatus ?? applicantRecord.marital_status ?? null,
          dependents_count:
            maritalStatus === "Single"
              ? 0
              : (dependentsCount ?? applicantRecord.dependents_count ?? null),
          home_address: homeAddress ?? applicantRecord.home_address ?? null,
          location: location ?? applicantRecord.location ?? null,
          is_jamat_member: true,
        },
        {
          given_name: givenName || applicantRecord.given_name,
          family_name: familyName || applicantRecord.family_name,
          date_of_birth: dateOfBirth || applicantRecord.date_of_birth,
          city: applicantRecord.city || effectiveCity || location,
          gender: gender ?? applicantRecord.gender,
        },
      );
      applicantRecord = updateResult.member;
      extendedSchema = extendedSchema && updateResult.extendedSchema;
    } else {
      const applicantRes = await insertMemberAdaptive(supabase, {
        member_number: selfNumber,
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
        education,
        profession,
        marital_status: maritalStatus,
        dependents_count: maritalStatus === "Single" ? 0 : dependentsCount,
        home_address: homeAddress,
        location,
        is_jamat_member: isSelfMember,
      });
      applicantRecord = applicantRes.member;
      extendedSchema = extendedSchema && applicantRes.extendedSchema;
    }

    if (fatherRecord && applicantRecord) {
      await ensureRelationship(
        supabase,
        fatherRecord.id,
        applicantRecord.id,
        "father",
      );
    }

    if (normalizedPhone && applicantRecord) {
      await upsertPrimaryPhone(supabase, applicantRecord.id, normalizedPhone);
    }

    // Best-effort log into registration_requests if extended schema exists
    if (extendedSchema) {
      const { error: reqErr } = await supabase
        .from("registration_requests")
        .insert({
          given_name: givenName,
          family_name: familyName,
          father_member_number: fatherMemberNumber,
          grandfather_member_number: grandfatherMemberNumber,
          father_name: fatherName,
          grandfather_name: grandfatherName,
          is_self_member: isSelfMember,
          is_father_member: isFatherMember,
          is_father_alive: isFatherAlive,
          father_membership_replaced: Boolean(fatherMembershipReplaced),
          is_grandfather_member: isGrandfatherMember,
          reg_no: effectiveRegNo,
          card_no: effectiveCardNo,
          membership_number: selfNumber,
          date_of_birth: dateOfBirth,
          city: effectiveCity,
          applicant_phone_e164: normalizedPhone,
          education,
          profession,
          marital_status: maritalStatus,
          dependents_count: maritalStatus === "Single" ? 0 : dependentsCount,
          home_address: homeAddress,
          location,
          status: "approved",
          created_member_id: applicantRecord.id,
        });
      if (reqErr && isMissingColumnError(reqErr)) {
        extendedSchema = false;
      }
    }

    // Best-effort family_code recalculation in DB for future Phase 2 directory
    if (extendedSchema) {
      const allRelationships: Relationship[] = [];
      const pageSize = 1000;
      for (let offset = 0; ; offset += pageSize) {
        const { data: relBatch, error: relError } = await supabase
          .from("family_relationships")
          .select("parent_member_id, child_member_id, relationship_type")
          .order("id", { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (relError || !relBatch || relBatch.length === 0) break;
        allRelationships.push(...(relBatch as Relationship[]));
        if (relBatch.length < pageSize) break;
      }

      const { memberIds, relationships } = extractConnectedFamily(
        applicantRecord.id,
        allRelationships,
      );

      if (memberIds.length > 0) {
        const { data: connectedBatch } = await supabase
          .from("members")
          .select("*")
          .in("id", memberIds);

        if (connectedBatch && connectedBatch.length > 0) {
          const tableRows = buildFamilyTreeTableRows(
            connectedBatch as Member[],
            relationships,
          );
          await Promise.all(
            tableRows.map((row) =>
              supabase
                .from("members")
                .update({ family_code: row.familyCode })
                .eq("id", row.member.id),
            ),
          );
        }
      }
    }

    // Privacy-safe response: return ONLY what the submitter entered plus
    // whether their Membership No. matched an existing record. Never return
    // other members' records or unsubmitted DB fields.
    return NextResponse.json({
      mode: "supabase",
      matchedExisting,
      extendedSchema,
      submitted: {
        isSelfMember,
        memberNumber: selfNumber,
        givenName,
        familyName,
        dateOfBirth,
        education,
        profession,
        maritalStatus,
        dependentsCount: maritalStatus === "Single" ? 0 : dependentsCount,
        homeAddress,
        location,
        cellPhone: normalizedPhone,
        isFatherMember,
        fatherName,
        isFatherAlive,
        fatherMembershipReplaced,
        fatherMemberNumber,
        isGrandfatherMember,
        grandfatherName,
        grandfatherMemberNumber,
      },
    });
  } catch (registerError) {
    const message =
      registerError instanceof Error
        ? registerError.message
        : "Unable to save member record.";
    console.error("Phase 1 member submission failed:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
