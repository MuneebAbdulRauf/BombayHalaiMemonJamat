import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { normalizeMemberNumber } from "@/lib/family-tree";
import {
  signMemberSessionToken,
  verifyMemberPassword,
} from "@/lib/member-auth";
import {
  findMemberByNumber,
  getPrimaryPhone,
  isMissingTableError,
  toMemberProfile,
} from "@/lib/member-profile";

const invalidCredentials = () =>
  NextResponse.json(
    {
      error:
        "Incorrect Membership No. or password. If you have not set a password yet, use the registration form first.",
    },
    { status: 401 },
  );

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    return NextResponse.json(
      {
        error:
          "Member sign-in is not configured yet. Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
      },
      { status: 503 },
    );
  }

  let memberNumber: string | null = null;
  let password = "";
  try {
    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("memberNumber" in body) ||
      typeof body.memberNumber !== "string" ||
      !("password" in body) ||
      typeof body.password !== "string"
    ) {
      return invalidCredentials();
    }
    memberNumber = normalizeMemberNumber(body.memberNumber);
    password = body.password;
  } catch {
    return invalidCredentials();
  }

  if (!memberNumber || !password || password.length > 128) {
    return invalidCredentials();
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const member = await findMemberByNumber(supabase, memberNumber);
  if (!member) {
    return invalidCredentials();
  }

  const { data: cred, error: credErr } = await supabase
    .from("member_credentials")
    .select("password_hash")
    .eq("member_id", member.id)
    .maybeSingle();

  if (credErr) {
    if (isMissingTableError(credErr)) {
      return NextResponse.json(
        {
          error:
            "Database migration required: run supabase/migrations/20261203010000_member_credentials_and_lineage_status.sql in Supabase SQL Editor.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 },
    );
  }

  if (!cred || !verifyMemberPassword(password, cred.password_hash)) {
    return invalidCredentials();
  }

  const primaryPhone = await getPrimaryPhone(supabase, member.id);
  const token = signMemberSessionToken({
    memberId: member.id,
    memberNumber: member.member_number,
  });

  return NextResponse.json({
    authenticated: true,
    token,
    profile: toMemberProfile(member, { primaryPhone }),
  });
}
