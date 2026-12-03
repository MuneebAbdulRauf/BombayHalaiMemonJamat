import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isPlaceholderMemberNumber,
  parseMembershipNumberParts,
  type Member,
} from "./family-tree";

export type MemberProfile = {
  id: string;
  memberNumber: string | null;
  givenName: string;
  familyName: string;
  dateOfBirth: string | null;
  education: string | null;
  profession: string | null;
  maritalStatus: string | null;
  dependentsCount: number | null;
  city: string | null;
  location: string | null;
  nativePlace: string | null;
  homeAddress: string | null;
  cellPhone: string | null;
  isFatherMember: boolean;
  fatherName: string | null;
  isFatherAlive: boolean | null;
  fatherMembershipReplaced: boolean | null;
  fatherMemberNumber: string | null;
  isGrandfatherMember: boolean;
  grandfatherName: string | null;
  isGrandfatherAlive: boolean | null;
  grandfatherMembershipReplaced: boolean | null;
  grandfatherMemberNumber: string | null;
};

export type MemberInsertFields = {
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
  residence_city?: string | null;
  is_jamat_member?: boolean;
  is_grandfather_alive?: boolean | null;
  grandfather_membership_replaced?: boolean;
  grandfather_replaced_member_number?: string | null;
};

export function isMissingColumnError(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    Boolean(error.message?.includes("column"))
  );
}

export function isMissingTableError(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.includes("does not exist")) ||
    Boolean(error.message?.includes("Could not find the table"))
  );
}

export function isNullOrUniqueNumberError(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "23502" || error.code === "23505" || error.code === "23514"
  );
}

export function buildUnassignedNumber(seed: string): string {
  const clean =
    seed.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 10) || "MEMBER";
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `UNASSIGNED-${clean}-${rand}`;
}

export function parseDependentsCount(
  maritalStatus: string | null,
  raw: string | number | null | undefined,
): number | null {
  if (maritalStatus !== "Married") return null;
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw)
      ? Math.max(0, Math.min(99, Math.trunc(raw)))
      : null;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed === "10+") return 10;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(99, parsed)) : null;
}

export function toMemberProfile(
  member: Member,
  options?: {
    primaryPhone?: string | null;
    isFatherAlive?: boolean | null;
    isFatherMember?: boolean;
    isGrandfatherMember?: boolean;
  },
): MemberProfile {
  const displayNumber = isPlaceholderMemberNumber(member.member_number)
    ? null
    : member.member_number;
  const parsedParts = parseMembershipNumberParts(displayNumber);

  const rawCity = member.residence_city?.trim() || null;
  const rawLocation = member.location?.trim() || null;
  const resolvedCity =
    rawCity ||
    (rawLocation === "Lahore"
      ? "Lahore"
      : rawLocation
        ? "Karachi"
        : member.city === "Karachi" || member.city === "Lahore"
          ? member.city
          : null);
  const resolvedLocation =
    resolvedCity === "Lahore"
      ? null
      : rawLocation === "Lahore"
        ? null
        : rawLocation;

  const hasFatherInfo = Boolean(
    options?.isFatherMember ||
      member.father_name ||
      member.father_member_number,
  );
  const hasGrandfatherInfo = Boolean(
    options?.isGrandfatherMember ||
      member.grandfather_name ||
      member.grandfather_member_number,
  );

  return {
    id: member.id,
    memberNumber: displayNumber,
    givenName: member.given_name,
    familyName: member.family_name,
    dateOfBirth: member.date_of_birth ?? null,
    education: member.education ?? null,
    profession: member.profession ?? null,
    maritalStatus: member.marital_status ?? null,
    dependentsCount:
      member.marital_status === "Married"
        ? (member.dependents_count ?? null)
        : null,
    city: resolvedCity,
    location: resolvedLocation,
    nativePlace:
      parsedParts.nativePlace ||
      (member.city && member.city !== "Karachi" && member.city !== "Lahore"
        ? member.city
        : null),
    homeAddress: member.home_address ?? null,
    cellPhone: options?.primaryPhone ?? member.primary_phone ?? null,
    isFatherMember: hasFatherInfo,
    fatherName: member.father_name ?? null,
    isFatherAlive: hasFatherInfo
      ? (options?.isFatherAlive ?? (member.replaced_member_number ? false : true))
      : null,
    fatherMembershipReplaced: hasFatherInfo
      ? Boolean(member.replaced_member_number)
      : null,
    fatherMemberNumber: member.father_member_number ?? null,
    isGrandfatherMember: hasGrandfatherInfo,
    grandfatherName: member.grandfather_name ?? null,
    isGrandfatherAlive: hasGrandfatherInfo
      ? (member.is_grandfather_alive ??
        (member.grandfather_membership_replaced ? false : true))
      : null,
    grandfatherMembershipReplaced: hasGrandfatherInfo
      ? Boolean(member.grandfather_membership_replaced)
      : null,
    grandfatherMemberNumber: member.grandfather_member_number ?? null,
  };
}

export function pickBestMemberMatch(rows: Member[]): Member {
  return (
    rows.find((item) => item.is_alive !== false && !item.date_of_death) ??
    rows[0]
  );
}

export async function findMemberByNumber(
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

export async function insertMemberAdaptive(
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
      city: fields.city ?? fields.residence_city ?? fields.location ?? null,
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
        throw new Error(
          retryUnique.error?.message || "Failed to insert member.",
        );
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
      throw new Error(
        retryUnique.error?.message || "Failed to insert member.",
      );
    }
    return { member: retryUnique.data as Member, extendedSchema: true };
  }

  throw new Error(error?.message || "Failed to insert member.");
}

export async function updateMemberAdaptive(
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
      throw new Error(
        coreError?.message || "Failed to update existing member.",
      );
    }
    return { member: coreData as Member, extendedSchema: false };
  }

  throw new Error(error?.message || "Failed to update existing member.");
}

export async function ensureRelationship(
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

export async function upsertPrimaryPhone(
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

export async function getPrimaryPhone(
  supabase: SupabaseClient,
  memberId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("member_contacts")
    .select("phone_e164")
    .eq("member_id", memberId)
    .order("is_primary", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.phone_e164 ?? null;
}
