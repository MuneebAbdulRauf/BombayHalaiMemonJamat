"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { demoMembers } from "@/lib/demo-family";
import {
  normalizeMemberNumber,
  normalizePhoneNumber,
} from "@/lib/family-tree";
import type { MemberProfile } from "@/lib/member-profile";
import {
  RegistrationForm,
  type DemoSubmitPayload,
  type RegistrationSuccessResult,
} from "@/components/RegistrationForm";
import { MemberProfileView } from "@/components/MemberProfileView";

type EntryTab = "register" | "sign-in";

type DemoAccount = {
  password: string;
  profile: MemberProfile;
};

export function PortalClient() {
  const [activeTab, setActiveTab] = useState<EntryTab>("register");
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);

  // Member sign-in state
  const [signInNumber, setSignInNumber] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [signInBusy, setSignInBusy] = useState(false);

  // Demo mode preview account registry in memory
  const [demoAccounts, setDemoAccounts] = useState<Record<string, DemoAccount>>(
    {},
  );

  const [isDemoView, setIsDemoView] = useState(
    process.env.NEXT_PUBLIC_DEMO_MODE === "true",
  );
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean | null>(
    null,
  );
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const demoParam = params.get("demo");

    if (demoParam) {
      void Promise.resolve().then(() => {
        if (!active) return;
        setIsDemoView(true);
      });
    }

    void (async () => {
      try {
        const res = await fetch("/api/members/lookup");
        if (res.ok && active) {
          const status = (await res.json()) as {
            configured?: boolean;
            demoMode?: boolean;
          };
          if (!active) return;
          setSupabaseConfigured(Boolean(status.configured));
          if (status.demoMode) setIsDemoView(true);
        }
      } catch {
        // Best-effort status check
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  function handleRegistrationSuccess(result: RegistrationSuccessResult) {
    setSessionToken(result.token);
    setProfile(result.profile);
    setError("");
    setNotice(
      result.extendedSchema === false
        ? "Member saved and password created. Run the SQL migrations in Supabase SQL Editor to enable all profile columns."
        : result.matchedExisting
          ? "Existing Jamat record updated and password set. You are now signed in."
          : "Member record created and password set. You are now signed in.",
    );
  }

  function handleDemoRegistration(payload: DemoSubmitPayload) {
    const normalizedSelf = normalizeMemberNumber(payload.selfMemberNumber);
    if (!normalizedSelf) {
      setError("Enter a valid Membership No.");
      return;
    }

    if (demoAccounts[normalizedSelf]) {
      setError(
        "This membership number already has a password set. Sign in to view or update your details.",
      );
      return;
    }

    const matchedExisting = demoMembers.some(
      (item) => item.member_number?.toUpperCase() === normalizedSelf,
    );
    const parsedDependents =
      payload.maritalStatus === "Married"
        ? payload.dependentsCount === "10+"
          ? 10
          : Number.parseInt(payload.dependentsCount || "0", 10)
        : null;

    const createdProfile: MemberProfile = {
      id: `demo-${normalizedSelf}`,
      memberNumber: normalizedSelf,
      givenName: payload.givenName,
      familyName: payload.familyName,
      dateOfBirth: payload.dateOfBirth || null,
      education: payload.education || null,
      profession: payload.profession || null,
      maritalStatus: payload.maritalStatus || null,
      dependentsCount:
        parsedDependents !== null && Number.isFinite(parsedDependents)
          ? parsedDependents
          : null,
      city: payload.city,
      location: payload.city === "Karachi" ? payload.location || null : null,
      nativePlace: null,
      homeAddress: payload.homeAddress || null,
      cellPhone: normalizePhoneNumber(payload.cellPhone),
      isFatherMember: payload.isFatherMember,
      fatherName: payload.fatherName || null,
      isFatherAlive: payload.isFatherAlive,
      fatherMembershipReplaced: payload.fatherMembershipReplaced,
      fatherMemberNumber: normalizeMemberNumber(payload.fatherMemberNumber),
      isGrandfatherMember: payload.isGrandfatherMember,
      grandfatherName: payload.grandfatherName || null,
      isGrandfatherAlive: payload.isGrandfatherAlive,
      grandfatherMembershipReplaced: payload.grandfatherMembershipReplaced,
      grandfatherMemberNumber: normalizeMemberNumber(
        payload.grandfatherMemberNumber,
      ),
    };

    setDemoAccounts((prev) => ({
      ...prev,
      [normalizedSelf]: {
        password: payload.password,
        profile: createdProfile,
      },
    }));

    handleRegistrationSuccess({
      mode: "demo",
      matchedExisting,
      extendedSchema: true,
      token: `demo-token-${normalizedSelf}`,
      profile: createdProfile,
    });
  }

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const normalized = normalizeMemberNumber(signInNumber);
    if (!normalized || !signInPassword) {
      setError("Enter both your Membership No. and password.");
      return;
    }

    if (isDemoView) {
      const account = demoAccounts[normalized];
      if (!account || account.password !== signInPassword) {
        setError(
          "Incorrect Membership No. or password. Complete the registration form first to set your password.",
        );
        return;
      }
      setSessionToken(`demo-token-${normalized}`);
      setProfile(account.profile);
      setSignInPassword("");
      setNotice("Signed in to your member profile.");
      return;
    }

    setSignInBusy(true);
    try {
      const response = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          memberNumber: normalized,
          password: signInPassword,
        }),
      });
      const data = (await response.json()) as {
        authenticated?: boolean;
        token?: string;
        profile?: MemberProfile;
        error?: string;
      };
      if (!response.ok || !data.authenticated || !data.token || !data.profile) {
        throw new Error(data.error ?? "Unable to sign in.");
      }
      setSessionToken(data.token);
      setProfile(data.profile);
      setSignInPassword("");
      setNotice("Signed in to your member profile.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setSignInBusy(false);
    }
  }

  function handleSignOut() {
    setSessionToken(null);
    setProfile(null);
    setError("");
    setNotice("You have signed out.");
    setActiveTab("sign-in");
  }

  return (
    <main className="site-shell">
      <header className="topbar">
        <Link
          className="brand"
          href="/"
          aria-label="Bombay Halai Memon Jamat home"
        >
          <Image
            alt="Bombay Halai Memon Jamat Karachi emblem"
            className="brand__logo"
            height={50}
            priority
            src="/BHMJ%20Karachi%20Emblem%20Logo.png"
            width={50}
          />
          <span className="brand__name">Bombay Halai Memon Jamat</span>
        </Link>
        <div className="topbar__right">
          {profile ? (
            <button
              className="button button--outline button--small"
              onClick={handleSignOut}
              type="button"
            >
              Sign out
            </button>
          ) : (
            <button
              className="button button--outline button--small"
              onClick={() => {
                setError("");
                setNotice("");
                setActiveTab(activeTab === "register" ? "sign-in" : "register");
              }}
              type="button"
            >
              {activeTab === "register"
                ? "Member sign in"
                : "Update / register"}
            </button>
          )}
        </div>
      </header>

      {profile && sessionToken ? (
        <MemberProfileView
          isDemoMode={isDemoView}
          onDemoPasswordUpdate={(newPwd) => {
            const key = profile.memberNumber?.toUpperCase();
            if (key && demoAccounts[key]) {
              setDemoAccounts((prev) => ({
                ...prev,
                [key]: { ...prev[key], password: newPwd },
              }));
            }
            setError("");
            setNotice("Your password has been updated.");
          }}
          onDemoProfileUpdate={(updated) => {
            const key = updated.memberNumber?.toUpperCase();
            if (key && demoAccounts[key]) {
              setDemoAccounts((prev) => ({
                ...prev,
                [key]: { ...prev[key], profile: updated },
              }));
            }
            setProfile(updated);
            setError("");
            setNotice("Your member details have been updated.");
          }}
          onDismissError={() => setError("")}
          onDismissNotice={() => setNotice("")}
          onProfileUpdated={(updated, msg) => {
            setProfile(updated);
            setError("");
            setNotice(msg);
          }}
          onSignOut={handleSignOut}
          portalError={error}
          portalNotice={notice}
          profile={profile}
          sessionToken={sessionToken}
        />
      ) : (
        <div className="entry-layout">
          <section className="welcome-panel">
            <div className="welcome-panel__content">
              <span className="eyebrow">MEMBER DIRECTORY &amp; PORTAL</span>
              <h1>
                Updating our Jamat <em>directory together.</em>
              </h1>
              <p>
                Verify your existing Jamat membership number or enter your newly
                allotted registration number so your household details stay
                accurate and up to date.
              </p>
              <div className="welcome-points">
                <div>
                  <span className="welcome-points__icon">✓</span>
                  <span>
                    <strong>Search &amp; verify your card</strong>
                    <small>
                      Type the start of your registration number to select your
                      card, or enter your full newly allotted Membership No.
                    </small>
                  </span>
                </div>
                <div>
                  <span className="welcome-points__icon">▣</span>
                  <span>
                    <strong>Private password access</strong>
                    <small>
                      Set your password at the end of the form so only you can
                      sign in to view and edit your details.
                    </small>
                  </span>
                </div>
                <div>
                  <span className="welcome-points__icon">✦</span>
                  <span>
                    <strong>Family tree coming next</strong>
                    <small>
                      Your father and grandfather lineage details are saved now;
                      the family tree will be shown in Phase 2.
                    </small>
                  </span>
                </div>
              </div>
            </div>
            <div className="welcome-panel__foot">
              A place to remember where we come from.
            </div>
          </section>

          <section className="entry-panel">
            {error && (
              <div
                className="notice notice--inline notice--entry notice--entry-wide notice--error"
                role="alert"
              >
                <span>{error}</span>
                <button
                  aria-label="Dismiss error"
                  className="notice__close"
                  onClick={() => setError("")}
                  type="button"
                >
                  ×
                </button>
              </div>
            )}
            {notice && (
              <div
                className="notice notice--inline notice--entry notice--entry-wide notice--success"
                role="status"
              >
                <span>{notice}</span>
                <button
                  aria-label="Dismiss notice"
                  className="notice__close"
                  onClick={() => setNotice("")}
                  type="button"
                >
                  ×
                </button>
              </div>
            )}

            {supabaseConfigured === false && !isDemoView && (
              <div className="setup-notice setup-notice--wide">
                <strong>Supabase database not connected yet</strong>
                <span>
                  Configure <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code>SUPABASE_SERVICE_ROLE_KEY</code> to save submissions
                  into Supabase.
                </span>
              </div>
            )}

            <div className="auth-card auth-card--wide">
              <div className="entry-tabs" role="tablist">
                <button
                  aria-selected={activeTab === "register"}
                  className={`entry-tab${activeTab === "register" ? " entry-tab--active" : ""}`}
                  onClick={() => {
                    setError("");
                    setNotice("");
                    setActiveTab("register");
                  }}
                  role="tab"
                  type="button"
                >
                  Update / Register Details
                </button>
                <button
                  aria-selected={activeTab === "sign-in"}
                  className={`entry-tab${activeTab === "sign-in" ? " entry-tab--active" : ""}`}
                  onClick={() => {
                    setError("");
                    setNotice("");
                    setActiveTab("sign-in");
                  }}
                  role="tab"
                  type="button"
                >
                  Member Sign In
                </button>
              </div>

              {activeTab === "register" ? (
                <RegistrationForm
                  isDemoMode={isDemoView}
                  onDemoRegister={handleDemoRegistration}
                  onSuccess={handleRegistrationSuccess}
                  onSwitchToSignIn={(num) => {
                    if (num) setSignInNumber(num);
                    setError("");
                    setNotice("");
                    setActiveTab("sign-in");
                  }}
                />
              ) : (
                <form className="form-stack" onSubmit={handleSignIn}>
                  <div className="auth-card__top">
                    <span className="eyebrow">MEMBER SIGN IN</span>
                    <h2>View or edit your profile</h2>
                    <p>
                      Sign in with your Membership No. and the password you
                      created at the end of the member form.
                    </p>
                  </div>
                  <label>
                    Membership No.
                    <input
                      autoComplete="username"
                      onChange={(e) => setSignInNumber(e.target.value)}
                      placeholder="e.g. 1234-001-City"
                      required
                      value={signInNumber}
                    />
                  </label>
                  <label>
                    Password
                    <input
                      autoComplete="current-password"
                      onChange={(e) => setSignInPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      type="password"
                      value={signInPassword}
                    />
                  </label>
                  <button
                    className="button button--primary button--full"
                    disabled={signInBusy}
                    type="submit"
                  >
                    {signInBusy ? "Signing in…" : "Sign in to view profile"}{" "}
                    <span aria-hidden="true">→</span>
                  </button>
                </form>
              )}
            </div>

            <div className="entry-panel__footer">
              Bombay Halai Memon Jamat <span>·</span> Family. Community.
              Belonging.
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
