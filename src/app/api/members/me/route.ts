import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  normalizeMemberNumber,
  normalizePhoneNumber,
  parseMembershipNumberParts,
  type Member,
} from "@/lib/family-tree";
import {
  extractBearerToken,
  verifyMemberSessionToken,
} from "@/lib/member-auth";
import {
  ensureRelationship,
  findMemberByNumber,
  getPrimaryPhone,
  insertMemberAdaptive,
  parseDependentsCount,
  toMemberProfile,
  updateMemberAdaptive,
  upsertPrimaryPhone,
} from "@/lib/member-profile";

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET(request: Request) {
  const token = extractBearerToken(request);
  const session = verifyMemberSessionToken(token);
  if (!session) {
    return NextResponse.json(
      { error: "Sign in to view your member profile." },
      { status: 401 },
    );
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured." },
      { status: 503 },
    );
  }

  const { data: member, error } = await supabase
    .from("members")
    .select("*")
    .eq("id", session.memberId)
    .maybeSingle();

  if (error || !member) {
    return NextResponse.json(
      { error: "Member record not found." },
      { status: 404 },
    );
  }

  const primaryPhone = await getPrimaryPhone(supabase, member.id);
  return NextResponse.json({
    profile: toMemberProfile(member as Member, { primaryPhone }),
  });
}

type UpdateProfileBody = {
  givenName: string;
  familyName: string;
  dateOfBirth: string;
  education: string;
  profession: string;
  maritalStatus: string;
  dependentsCount?: string | number | null;
  city: string;
  location?: string | null;
  homeAddress: string;
  cellPhone: string;
  isFatherMember: boolean;
  fatherName?: string | null;
  isFatherAlive?: boolean | null;
  fatherMembershipReplaced?: boolean | null;
  hasFatherMemberNumber?: boolean | null;
  fatherMemberNumber?: string | null;
  isGrandfatherMember: boolean;
  grandfatherName?: string | null;
  isGrandfatherAlive?: boolean | null;
  grandfatherMembershipReplaced?: boolean | null;
  hasGrandfatherMemberNumber?: boolean | null;
  grandfatherMemberNumber?: string | null;
};

export async function PATCH(request: Request) {
  const token = extractBearerToken(request);
  const session = verifyMemberSessionToken(token);
  if (!session) {
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401 },
    );
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured." },
      { status: 503 },
    );
  }

  let body: UpdateProfileBody;
  try {
    body = (await request.json()) as UpdateProfileBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid update payload." },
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
      { error: "Please complete all required fields." },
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
      { error: "Please select # of Dependents." },
      { status: 400 },
    );
  }

  const isFatherMember = Boolean(body.isFatherMember);
  const fatherName = isFatherMember ? body.fatherName?.trim() || null : null;
  const isFatherAlive =
    isFatherMember && typeof body.isFatherAlive === "boolean"
      ? body.isFatherAlive
      : null;
  const fatherMembershipReplaced =
    isFatherMember &&
    isFatherAlive === false &&
    typeof body.fatherMembershipReplaced === "boolean"
      ? body.fatherMembershipReplaced
      : null;
  const hasFatherMemberNumber =
    isFatherMember && typeof body.hasFatherMemberNumber === "boolean"
      ? body.hasFatherMemberNumber
      : false;
  const fatherMemberNumber = hasFatherMemberNumber
    ? normalizeMemberNumber(body.fatherMemberNumber)
    : null;

  if (isFatherMember) {
    if (!fatherName || isFatherAlive === null) {
      return NextResponse.json(
        { error: "Please complete father's name and alive/deceased status." },
        { status: 400 },
      );
    }
    if (isFatherAlive === false && fatherMembershipReplaced === null) {
      return NextResponse.json(
        { error: "Select whether father's membership # is replaced." },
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

  const isGrandfatherMember = Boolean(body.isGrandfatherMember);
  const grandfatherName = isGrandfatherMember
    ? body.grandfatherName?.trim() || null
    : null;
  const isGrandfatherAlive =
    isGrandfatherMember && typeof body.isGrandfatherAlive === "boolean"
      ? body.isGrandfatherAlive
      : null;
  const grandfatherMembershipReplaced =
    isGrandfatherMember &&
    isGrandfatherAlive === false &&
    typeof body.grandfatherMembershipReplaced === "boolean"
      ? body.grandfatherMembershipReplaced
      : null;
  const hasGrandfatherMemberNumber =
    isGrandfatherMember && typeof body.hasGrandfatherMemberNumber === "boolean"
      ? body.hasGrandfatherMemberNumber
      : false;
  const grandfatherMemberNumber = hasGrandfatherMemberNumber
    ? normalizeMemberNumber(body.grandfatherMemberNumber)
    : null;

  if (isGrandfatherMember) {
    if (!grandfatherName || isGrandfatherAlive === null) {
      return NextResponse.json(
        {
          error:
            "Please complete grandfather's name and alive/deceased status.",
        },
        { status: 400 },
      );
    }
    if (isGrandfatherAlive === false && grandfatherMembershipReplaced === null) {
      return NextResponse.json(
        { error: "Select whether grandfather's membership # is replaced." },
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

  const { data: existingRow, error: fetchErr } = await supabase
    .from("members")
    .select("*")
    .eq("id", session.memberId)
    .maybeSingle();

  if (fetchErr || !existingRow) {
    return NextResponse.json(
      { error: "Member record not found." },
      { status: 404 },
    );
  }

  const existingMember = existingRow as Member;

  try {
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
    }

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
      const fParts = parseMembershipNumberParts(fatherMemberNumber);
      const fRes = await insertMemberAdaptive(supabase, {
        member_number: fatherMemberNumber,
        given_name: fatherName,
        family_name: familyName,
        gender: "male",
        city: fParts.nativePlace || null,
        reg_no: fParts.regNo,
        card_no: fParts.cardNo,
        father_name: grandfatherName,
        grandfather_member_number: grandfatherMemberNumber,
        is_alive: isFatherAlive ?? true,
        is_jamat_member: true,
      });
      fatherRecord = fRes.member;
    }

    if (grandfatherRecord && fatherRecord) {
      await ensureRelationship(
        supabase,
        grandfatherRecord.id,
        fatherRecord.id,
        "father",
      );
    }

    const storedLocation =
      residenceCity === "Lahore" ? "Lahore" : location;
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

    const updated = await updateMemberAdaptive(
      supabase,
      existingMember,
      {
        given_name: givenName,
        family_name: familyName,
        date_of_birth: dateOfBirth,
        education,
        profession,
        marital_status: maritalStatus,
        dependents_count: maritalStatus === "Single" ? 0 : dependentsCount,
        home_address: homeAddress,
        location: storedLocation,
        residence_city: residenceCity,
        father_name: fatherName,
        grandfather_name: grandfatherName,
        father_member_number: fatherMemberNumber,
        grandfather_member_number: grandfatherMemberNumber,
        replaced_member_number: replacedFatherNumber,
        is_grandfather_alive: isGrandfatherMember ? isGrandfatherAlive : null,
        grandfather_membership_replaced: Boolean(grandfatherMembershipReplaced),
        grandfather_replaced_member_number: replacedGrandfatherNumber,
      },
      {
        given_name: givenName,
        family_name: familyName,
        date_of_birth: dateOfBirth,
      },
    );

    if (fatherRecord) {
      await ensureRelationship(
        supabase,
        fatherRecord.id,
        updated.member.id,
        "father",
      );
    }

    await upsertPrimaryPhone(supabase, updated.member.id, normalizedPhone);

    return NextResponse.json({
      extendedSchema: updated.extendedSchema,
      profile: toMemberProfile(updated.member, {
        primaryPhone: normalizedPhone,
        isFatherAlive,
        isFatherMember,
        isGrandfatherMember,
      }),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to update profile.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
