import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  extractBearerToken,
  hashMemberPassword,
  verifyMemberSessionToken,
} from "@/lib/member-auth";
import { isMissingTableError } from "@/lib/member-profile";

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Password changes are not configured yet." },
      { status: 503 },
    );
  }

  const token = extractBearerToken(request);
  const session = verifyMemberSessionToken(token);
  if (!session) {
    return NextResponse.json(
      { error: "Sign in again before changing your password." },
      { status: 401 },
    );
  }

  let password = "";
  let confirmPassword = "";
  try {
    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("password" in body) ||
      typeof body.password !== "string"
    ) {
      return NextResponse.json(
        { error: "Enter a new password with at least 8 characters." },
        { status: 400 },
      );
    }
    password = body.password;
    confirmPassword =
      "confirmPassword" in body && typeof body.confirmPassword === "string"
        ? body.confirmPassword
        : password;
  } catch {
    return NextResponse.json(
      { error: "Enter a new password with at least 8 characters." },
      { status: 400 },
    );
  }

  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Enter a new password between 8 and 128 characters." },
      { status: 400 },
    );
  }
  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: "Password and confirmation do not match." },
      { status: 400 },
    );
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const passwordHash = hashMemberPassword(password);
  const { error } = await supabase.from("member_credentials").upsert(
    {
      member_id: session.memberId,
      password_hash: passwordHash,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "member_id" },
  );

  if (error) {
    if (isMissingTableError(error)) {
      return NextResponse.json(
        {
          error:
            "Database migration required: run supabase/migrations/20261203010000_member_credentials_and_lineage_status.sql in Supabase SQL Editor.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Unable to update your password. Please try again." },
      { status: 500 },
    );
  }

  return NextResponse.json({ message: "Your password has been updated." });
}
