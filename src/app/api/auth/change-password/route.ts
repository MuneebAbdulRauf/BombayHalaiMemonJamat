import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !publishableKey || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Password changes are not configured yet. Please contact the Jamat administrator." },
      { status: 503 },
    );
  }

  const authorization = request.headers.get("authorization");
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return NextResponse.json({ error: "Sign in again before changing your password." }, { status: 401 });
  }

  let password: string;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || !("password" in body) || typeof body.password !== "string") {
      return NextResponse.json({ error: "Enter a new password with at least 12 characters." }, { status: 400 });
    }
    password = body.password;
  } catch {
    return NextResponse.json({ error: "Enter a new password with at least 12 characters." }, { status: 400 });
  }

  if (password.length < 12 || password.length > 128) {
    return NextResponse.json({ error: "Enter a new password with at least 12 characters." }, { status: 400 });
  }

  const authClient = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser(accessToken);

  if (userError || !userData.user) {
    return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  }

  const adminClient = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: passwordError } = await adminClient.auth.admin.updateUserById(userData.user.id, {
    password,
  });

  if (passwordError) {
    console.error("Could not update the signed-in user's password", passwordError.message);
    return NextResponse.json({ error: "Unable to update your password. Please try again." }, { status: 400 });
  }

  const { error: statusError } = await adminClient
    .from("password_change_requirements")
    .upsert(
      { user_id: userData.user.id, must_change_password: false, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );

  if (statusError) {
    console.error("Could not update the password-change requirement", statusError.message);
    return NextResponse.json(
      { error: "Your password was changed, but account setup could not be completed. Contact the administrator." },
      { status: 500 },
    );
  }

  return NextResponse.json({ message: "Your password has been updated." });
}
