import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

const invalidCredentials = () =>
  NextResponse.json(
    { error: "The registration number or password is incorrect. Contact the administrator if you need a temporary password." },
    { status: 401 },
  );

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !publishableKey || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Member access is not configured yet. Please contact the Jamat administrator." },
      { status: 503 },
    );
  }

  let memberNumber: string;
  let password: string;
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
    memberNumber = body.memberNumber.trim().toUpperCase();
    password = body.password;
  } catch {
    return invalidCredentials();
  }

  if (
    !memberNumber ||
    memberNumber.length > 40 ||
    memberNumber.includes("%") ||
    memberNumber.includes("_") ||
    !password ||
    password.length > 128
  ) {
    return invalidCredentials();
  }

  const adminClient = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: member, error: memberError } = await adminClient
    .from("members")
    .select("id")
    .ilike("member_number", memberNumber)
    .maybeSingle();

  if (memberError) {
    console.error("Could not check the requested member number", memberError.message);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 },
    );
  }
  if (!member) return invalidCredentials();

  const { data: contact, error: contactError } = await adminClient
    .from("member_contacts")
    .select("phone_e164")
    .eq("member_id", member.id)
    .eq("is_primary", true)
    .maybeSingle();

  if (contactError) {
    console.error("Could not find the primary member contact", contactError.message);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 },
    );
  }
  if (!contact) return invalidCredentials();

  const response = NextResponse.json({ authenticated: true });
  const authClient = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error: signInError } = await authClient.auth.signInWithPassword({
    phone: contact.phone_e164,
    password,
  });

  if (signInError) return invalidCredentials();
  return response;
}
