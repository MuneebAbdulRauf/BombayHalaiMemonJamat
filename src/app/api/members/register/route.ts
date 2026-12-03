import { createClient } from "@supabase/supabase-js";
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
import {
  hashMemberPassword,
  signMemberSessionToken,
} from "@/lib/member-auth";
import {
  ensureRelationship,
  findMemberByNumber,
  insertMemberAdaptive,
  isMissingColumnError,
  isMissingTableError,
  parseDependentsCount,
  toMemberProfile,
  updateMemberAdaptive,
  upsertPrimaryPhone,
} from "@/lib/member-profile";

type RegisterRequestBody = {
  isSelfMember: boolean;
  selfMemberNumber?: string;
  givenName: string;
  dateOfBirth?: string;
  familyName: string;
  education?: string;
  profession?: string;
  maritalStatus?: string;
  dependentsCount?: string | number | null;
  city?: string;
  location?: string;
  homeAddress?: string;
  cellPhone?: string;
  isFatherMember?: boolean | null;
  fatherName?: string;
  isFatherAlive?: boolean | null;
  fatherMembershipReplaced?: boolean | null;
  hasFatherMemberNumber?: boolean | null;
  fatherMemberNumber?: string;
  isGrandfatherMember?: boolean | null;
  grandfatherName?: string;
  isGrandfatherAlive?: boolean | null;
  grandfatherMembershipReplaced?: boolean | null;
  hasGrandfatherMemberNumber?: boolean | null;
  grandfatherMemberNumber?: string;
  password?: string;
  confirmPassword?: string;
};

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

  if (body.isSelfMember !== true) {
    return NextResponse.json(
      {
        error:
          "Please contact the Bombay Halai Memon Jamat office to obtain your membership number before registering online.",
      },
      { status: 400 },
    );
  }

  const selfNumber = normalizeMemberNumber(body.selfMemberNumber);
  if (!selfNumber) {
    return NextResponse.json(
      { error: "Enter a valid Membership No." },
      { status: 400 },
    );
  }

  const givenName = body.givenName?.trim() ?? "";
  const familyName = body.familyName?.trim() ?? "";
  const dateOfBirth = body.dateOfBirth?.trim() || null;
  const education = body.education?.trim() || null;
  const profession = body.profession?.trim() || null;
  const maritalStatus = body.maritalStatus?.trim() || null;
  const dependentsCount = parseDependentsCount(
    maritalStatus,
    body.dependentsCount,
  );
  const residenceCity =
    body.city === "Karachi" || body.city === "Lahore" ? body.city : null;
  const location =
    residenceCity === "Karachi" ? body.location?.trim() || null : null;
  const homeAddress = body.homeAddress?.trim() || null;
  const normalizedPhone = normalizePhoneNumber(body.cellPhone ?? "");

  if (
    !givenName ||
    !familyName ||
    !dateOfBirth ||
    !education ||
    !profession ||
    !maritalStatus ||
    !residenceCity ||
    !homeAddress ||
    !normalizedPhone
  ) {
    return NextResponse.json(
      { error: "Please complete all required member information fields." },
      { status: 400 },
    );
  }

  if (residenceCity === "Karachi" && !location) {
    return NextResponse.json(
      { error: "Please select your Karachi area." },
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

  if (typeof body.isFatherMember !== "boolean") {
    return NextResponse.json(
      { error: "Please answer whether your father is a member of the Jamat." },
      { status: 400 },
    );
  }

  const isFatherMember = body.isFatherMember;
  const fatherName = body.fatherName?.trim() || null;
  const isFatherAlive =
    typeof body.isFatherAlive === "boolean" ? body.isFatherAlive : null;
  const fatherMembershipReplaced =
    typeof body.fatherMembershipReplaced === "boolean"
      ? body.fatherMembershipReplaced
      : null;
  const hasFatherMemberNumber =
    typeof body.hasFatherMemberNumber === "boolean"
      ? body.hasFatherMemberNumber
      : null;
  const fatherMemberNumber = hasFatherMemberNumber
    ? normalizeMemberNumber(body.fatherMemberNumber)
    : null;

  if (isFatherMember) {
    if (!fatherName) {
      return NextResponse.json(
        { error: "Enter your Father's Name." },
        { status: 400 },
      );
    }
    if (isFatherAlive === null) {
      return NextResponse.json(
        { error: "Select whether your father is Alive or Deceased." },
        { status: 400 },
      );
    }
    if (isFatherAlive === false && fatherMembershipReplaced === null) {
      return NextResponse.json(
        { error: "Select whether your father's membership # is replaced." },
        { status: 400 },
      );
    }
    if (hasFatherMemberNumber === null) {
      return NextResponse.json(
        { error: "Select whether you have your father's Membership No." },
        { status: 400 },
      );
    }
    if (hasFatherMemberNumber && !fatherMemberNumber) {
      return NextResponse.json(
        { error: "Enter a valid Father's Membership No." },
        { status: 400 },
      );
    }
  }

  if (typeof body.isGrandfatherMember !== "boolean") {
    return NextResponse.json(
      {
        error: "Please answer whether your grandfather is a member of the Jamat.",
      },
      { status: 400 },
    );
  }

  const isGrandfatherMember = body.isGrandfatherMember;
  const grandfatherName = body.grandfatherName?.trim() || null;
  const isGrandfatherAlive =
    typeof body.isGrandfatherAlive === "boolean"
      ? body.isGrandfatherAlive
      : null;
  const grandfatherMembershipReplaced =
    typeof body.grandfatherMembershipReplaced === "boolean"
      ? body.grandfatherMembershipReplaced
      : null;
  const hasGrandfatherMemberNumber =
    typeof body.hasGrandfatherMemberNumber === "boolean"
      ? body.hasGrandfatherMemberNumber
      : null;
  const grandfatherMemberNumber = hasGrandfatherMemberNumber
    ? normalizeMemberNumber(body.grandfatherMemberNumber)
    : null;

  if (isGrandfatherMember) {
    if (!grandfatherName) {
      return NextResponse.json(
        { error: "Enter your Grandfather's Name." },
        { status: 400 },
      );
    }
    if (isGrandfatherAlive === null) {
      return NextResponse.json(
        { error: "Select whether your grandfather is Alive or Deceased." },
        { status: 400 },
      );
    }
    if (isGrandfatherAlive === false && grandfatherMembershipReplaced === null) {
      return NextResponse.json(
        { error: "Select whether your grandfather's membership # is replaced." },
        { status: 400 },
      );
    }
    if (hasGrandfatherMemberNumber === null) {
      return NextResponse.json(
        { error: "Select whether you have your grandfather's Membership No." },
        { status: 400 },
      );
    }
    if (hasGrandfatherMemberNumber && !grandfatherMemberNumber) {
      return NextResponse.json(
        { error: "Enter a valid Grandfather's Membership No." },
        { status: 400 },
      );
    }
  }

  const password = body.password ?? "";
  const confirmPassword = body.confirmPassword ?? "";
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Create a password between 8 and 128 characters." },
      { status: 400 },
    );
  }
  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: "Password and Confirm Password do not match." },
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
    // Check if self member already exists and already has a password claimed
    let applicantRecord: Member | null = await findMemberByNumber(
      supabase,
      selfNumber,
    );
    const matchedExisting = Boolean(applicantRecord);

    if (applicantRecord) {
      const { data: existingCred, error: credCheckErr } = await supabase
        .from("member_credentials")
        .select("member_id")
        .eq("member_id", applicantRecord.id)
        .maybeSingle();

      if (credCheckErr) {
        if (isMissingTableError(credCheckErr)) {
          return NextResponse.json(
            {
              error:
                "Database migration required: run supabase/migrations/20261203010000_member_credentials_and_lineage_status.sql in Supabase SQL Editor first.",
            },
            { status: 503 },
          );
        }
        throw new Error(credCheckErr.message);
      }

      if (existingCred) {
        return NextResponse.json(
          {
            alreadyClaimed: true,
            error:
              "This membership number already has a password set. Please sign in with your Membership No. and password to view or update your details.",
          },
          { status: 409 },
        );
      }
    }

    // 1. Resolve or create Grandfather (Question 3)
    let grandfatherRecord: Member | null = await findMemberByNumber(
      supabase,
      grandfatherMemberNumber,
    );

    if (grandfatherRecord && isGrandfatherAlive === false) {
      await supabase
        .from("members")
        .update({ is_alive: false })
        .eq("id", grandfatherRecord.id);
    }

    if (!grandfatherRecord && isGrandfatherMember && grandfatherName) {
      const gfParts = parseMembershipNumberParts(grandfatherMemberNumber);
      const gfRes = await insertMemberAdaptive(supabase, {
        member_number: grandfatherMemberNumber,
        given_name: grandfatherName,
        family_name: familyName,
        gender: "male",
        city: gfParts.nativePlace || null,
        reg_no: gfParts.regNo,
        card_no: gfParts.cardNo,
        is_alive: isGrandfatherAlive ?? true,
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
        city: fatherParts.nativePlace || null,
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

    // 3. Update matched member or insert newly allotted member number
    const applicantParts = parseMembershipNumberParts(selfNumber);
    const effectiveRegNo = applicantParts.regNo;
    const effectiveCardNo = applicantParts.cardNo;
    const effectiveNativePlace = applicantParts.nativePlace;
    const replacedFatherNumber =
      isFatherMember &&
      isFatherAlive === false &&
      fatherMembershipReplaced === true
        ? fatherMemberNumber
        : null;
    const replacedGrandfatherNumber =
      isGrandfatherMember &&
      isGrandfatherAlive === false &&
      grandfatherMembershipReplaced === true
        ? grandfatherMemberNumber
        : null;
    const storedLocation =
      residenceCity === "Lahore" ? "Lahore" : location;

    if (applicantRecord) {
      const updateResult = await updateMemberAdaptive(
        supabase,
        applicantRecord,
        {
          given_name: givenName,
          family_name: familyName,
          date_of_birth: dateOfBirth,
          city: applicantRecord.city || effectiveNativePlace || residenceCity,
          reg_no: effectiveRegNo || applicantRecord.reg_no || null,
          card_no: effectiveCardNo || applicantRecord.card_no || null,
          father_name: fatherName,
          grandfather_name: grandfatherName,
          father_member_number: fatherMemberNumber,
          grandfather_member_number: grandfatherMemberNumber,
          replaced_member_number: replacedFatherNumber,
          is_grandfather_alive: isGrandfatherMember ? isGrandfatherAlive : null,
          grandfather_membership_replaced: Boolean(grandfatherMembershipReplaced),
          grandfather_replaced_member_number: replacedGrandfatherNumber,
          education,
          profession,
          marital_status: maritalStatus,
          dependents_count:
            maritalStatus === "Single" ? 0 : dependentsCount,
          home_address: homeAddress,
          location: storedLocation,
          residence_city: residenceCity,
          is_jamat_member: true,
        },
        {
          given_name: givenName,
          family_name: familyName,
          date_of_birth: dateOfBirth,
          city: applicantRecord.city || effectiveNativePlace || residenceCity,
        },
      );
      applicantRecord = updateResult.member;
      extendedSchema = extendedSchema && updateResult.extendedSchema;
    } else {
      const applicantRes = await insertMemberAdaptive(supabase, {
        member_number: selfNumber,
        given_name: givenName,
        family_name: familyName,
        date_of_birth: dateOfBirth,
        city: effectiveNativePlace || residenceCity,
        reg_no: effectiveRegNo,
        card_no: effectiveCardNo,
        father_name: fatherName,
        grandfather_name: grandfatherName,
        father_member_number: fatherMemberNumber,
        grandfather_member_number: grandfatherMemberNumber,
        is_alive: true,
        replaced_member_number: replacedFatherNumber,
        is_grandfather_alive: isGrandfatherMember ? isGrandfatherAlive : null,
        grandfather_membership_replaced: Boolean(grandfatherMembershipReplaced),
        grandfather_replaced_member_number: replacedGrandfatherNumber,
        education,
        profession,
        marital_status: maritalStatus,
        dependents_count: maritalStatus === "Single" ? 0 : dependentsCount,
        home_address: homeAddress,
        location: storedLocation,
        residence_city: residenceCity,
        is_jamat_member: true,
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

    // 4. Save member password hash securely in member_credentials
    const passwordHash = hashMemberPassword(password);
    const { error: credInsertErr } = await supabase
      .from("member_credentials")
      .upsert(
        {
          member_id: applicantRecord.id,
          password_hash: passwordHash,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "member_id" },
      );

    if (credInsertErr) {
      if (isMissingTableError(credInsertErr)) {
        return NextResponse.json(
          {
            error:
              "Member profile saved, but database migration 20261203010000_member_credentials_and_lineage_status.sql is required in Supabase SQL Editor to store your password.",
          },
          { status: 503 },
        );
      }
      throw new Error(credInsertErr.message);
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
          is_self_member: true,
          is_father_member: isFatherMember,
          is_father_alive: isFatherAlive,
          father_membership_replaced: Boolean(fatherMembershipReplaced),
          is_grandfather_member: isGrandfatherMember,
          is_grandfather_alive: isGrandfatherAlive,
          grandfather_membership_replaced: Boolean(grandfatherMembershipReplaced),
          reg_no: effectiveRegNo,
          card_no: effectiveCardNo,
          membership_number: selfNumber,
          date_of_birth: dateOfBirth,
          city: effectiveNativePlace || residenceCity,
          residence_city: residenceCity,
          applicant_phone_e164: normalizedPhone,
          education,
          profession,
          marital_status: maritalStatus,
          dependents_count: maritalStatus === "Single" ? 0 : dependentsCount,
          home_address: homeAddress,
          location: storedLocation,
          status: "approved",
          created_member_id: applicantRecord.id,
        });
      if (reqErr && isMissingColumnError(reqErr)) {
        extendedSchema = false;
      }
    }

    // Best-effort family_code maintenance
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

    const token = signMemberSessionToken({
      memberId: applicantRecord.id,
      memberNumber: applicantRecord.member_number,
    });

    const profile = toMemberProfile(applicantRecord, {
      primaryPhone: normalizedPhone,
      isFatherAlive,
      isFatherMember,
      isGrandfatherMember,
    });

    return NextResponse.json({
      mode: "supabase",
      matchedExisting,
      extendedSchema,
      token,
      profile,
    });
  } catch (registerError) {
    const message =
      registerError instanceof Error
        ? registerError.message
        : "Unable to save member record.";
    console.error("Member registration/update failed:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
