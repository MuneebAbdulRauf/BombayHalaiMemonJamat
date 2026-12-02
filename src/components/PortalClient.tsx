"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { demoMembers } from "@/lib/demo-family";
import {
  formatMemberDate,
  normalizeMemberNumber,
  normalizePhoneNumber,
} from "@/lib/family-tree";
import {
  RegistrationForm,
  type DemoSubmitPayload,
  type RegistrationResult,
} from "@/components/RegistrationForm";

export function PortalClient() {
  const [submissionResult, setSubmissionResult] =
    useState<RegistrationResult | null>(null);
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

  function handleRegistrationSuccess(result: RegistrationResult) {
    setSubmissionResult(result);
    setError("");
    setNotice(
      result.extendedSchema === false
        ? "Member saved, but new profile columns are missing in Supabase. Run supabase/migrations/20261202010000_phase1_member_profile_fields.sql in Supabase SQL Editor."
        : result.matchedExisting
          ? "Existing Jamat member record matched and updated."
          : "New member record added to the directory.",
    );
  }

  function handleDemoRegistration(payload: DemoSubmitPayload) {
    const normalizedSelf = payload.isSelfMember
      ? normalizeMemberNumber(payload.selfMemberNumber)
      : null;
    const matchedExisting = Boolean(
      normalizedSelf &&
        demoMembers.some(
          (item) => item.member_number?.toUpperCase() === normalizedSelf,
        ),
    );
    const parsedDependents =
      payload.maritalStatus === "Married"
        ? payload.dependentsCount === "10+"
          ? 10
          : Number.parseInt(payload.dependentsCount || "0", 10)
        : 0;

    handleRegistrationSuccess({
      mode: "demo",
      matchedExisting,
      extendedSchema: true,
      submitted: {
        isSelfMember: payload.isSelfMember,
        memberNumber: normalizedSelf,
        givenName: payload.givenName,
        familyName: payload.familyName,
        dateOfBirth: payload.dateOfBirth || null,
        education: payload.education || null,
        profession: payload.profession || null,
        maritalStatus: payload.maritalStatus || null,
        dependentsCount: Number.isFinite(parsedDependents)
          ? parsedDependents
          : null,
        homeAddress: payload.homeAddress || null,
        location: payload.location || null,
        cellPhone: normalizePhoneNumber(payload.cellPhone),
        isFatherMember: payload.isFatherMember,
        fatherName: payload.fatherName || null,
        isFatherAlive: payload.isFatherAlive,
        fatherMembershipReplaced: payload.fatherMembershipReplaced,
        fatherMemberNumber: normalizeMemberNumber(payload.fatherMemberNumber),
        isGrandfatherMember: payload.isGrandfatherMember,
        grandfatherName: payload.grandfatherName || null,
        grandfatherMemberNumber: normalizeMemberNumber(
          payload.grandfatherMemberNumber,
        ),
      },
    });
  }

  function resetForm() {
    setSubmissionResult(null);
    setError("");
    setNotice("");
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
            height={54}
            priority
            src="/BHMJ%20Karachi%20Emblem%20Logo.png"
            width={54}
          />
          <span className="brand__name">
            Bombay Halai
            <br />
            Memon Jamat
          </span>
        </Link>
        <div className="topbar__right">
          <span className="privacy-label">
            <span aria-hidden="true">●</span>{" "}
            {isDemoView ? "Phase 1 form preview" : "Phase 1 member intake"}
          </span>
        </div>
      </header>

      <div className="entry-layout">
        <section className="welcome-panel">
          <div className="welcome-panel__content">
            <span className="eyebrow">PHASE 1 · DIRECTORY UPDATE</span>
            <h1>
              Updating our Jamat <em>directory together.</em>
            </h1>
            <p>
              Help us update existing Bombay Halai Memon Jamat member records
              and register new family members so every household is accurately
              represented.
            </p>
            <div className="welcome-points">
              <div>
                <span className="welcome-points__icon">✓</span>
                <span>
                  <strong>Update existing Jamat records</strong>
                  <small>
                    Already a member? Enter your Membership No. to match your
                    record and add updated contact and household details.
                  </small>
                </span>
              </div>
              <div>
                <span className="welcome-points__icon">+</span>
                <span>
                  <strong>Register new members</strong>
                  <small>
                    Not registered yet? Choose &ldquo;No&rdquo; on Question 1 to
                    add your profile and link father or grandfather records.
                  </small>
                </span>
              </div>
              <div>
                <span className="welcome-points__icon">▣</span>
                <span>
                  <strong>Private by design</strong>
                  <small>
                    Public membership lookup is paused during Phase 1 so member
                    details remain protected while the directory is updated.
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
                <code>SUPABASE_SERVICE_ROLE_KEY</code> to save submissions into
                Supabase.
              </span>
            </div>
          )}

          <div className="auth-card auth-card--wide">
            {!submissionResult ? (
              <RegistrationForm
                isDemoMode={isDemoView}
                onDemoRegister={handleDemoRegistration}
                onSuccess={handleRegistrationSuccess}
              />
            ) : (
              <div className="submission-summary">
                <div className="auth-card__top">
                  <span className="eyebrow">SUBMISSION CONFIRMED</span>
                  <h2>
                    {submissionResult.matchedExisting
                      ? "Existing record updated"
                      : "New member recorded"}
                  </h2>
                  <p>
                    {submissionResult.matchedExisting
                      ? "Your Membership No. matched an existing Jamat record and your updated profile details have been saved."
                      : "Your member profile and lineage answers have been recorded in the Jamat directory."}
                  </p>
                </div>

                <div className="submission-badge-row">
                  <span
                    className={`submission-badge${
                      submissionResult.matchedExisting
                        ? " submission-badge--matched"
                        : ""
                    }`}
                  >
                    {submissionResult.matchedExisting
                      ? "Matched & updated existing member"
                      : "Created new member record"}
                  </span>
                  {submissionResult.mode === "demo" && (
                    <span className="submission-badge submission-badge--demo">
                      Preview mode (not saved to live DB)
                    </span>
                  )}
                </div>

                <dl className="member-details__grid submission-grid">
                  <div className="member-details__item">
                    <dt>Jamat Member</dt>
                    <dd>
                      {submissionResult.submitted.isSelfMember ? "Yes" : "No"}
                    </dd>
                  </div>
                  {submissionResult.submitted.memberNumber && (
                    <div className="member-details__item">
                      <dt>Membership No.</dt>
                      <dd>{submissionResult.submitted.memberNumber}</dd>
                    </div>
                  )}
                  <div className="member-details__item">
                    <dt>Name of Member</dt>
                    <dd>{submissionResult.submitted.givenName}</dd>
                  </div>
                  <div className="member-details__item">
                    <dt>Surname</dt>
                    <dd>{submissionResult.submitted.familyName}</dd>
                  </div>
                  <div className="member-details__item">
                    <dt>Date of Birth</dt>
                    <dd>
                      {formatMemberDate(submissionResult.submitted.dateOfBirth)}
                    </dd>
                  </div>
                  <div className="member-details__item">
                    <dt>Education</dt>
                    <dd>
                      {submissionResult.submitted.education || "Not recorded"}
                    </dd>
                  </div>
                  <div className="member-details__item">
                    <dt>Profession</dt>
                    <dd>
                      {submissionResult.submitted.profession || "Not recorded"}
                    </dd>
                  </div>
                  <div className="member-details__item">
                    <dt>Marital Status</dt>
                    <dd>
                      {submissionResult.submitted.maritalStatus ||
                        "Not recorded"}
                    </dd>
                  </div>
                  {submissionResult.submitted.maritalStatus === "Married" && (
                    <div className="member-details__item">
                      <dt># of Dependents</dt>
                      <dd>
                        {submissionResult.submitted.dependentsCount === 10
                          ? "10+"
                          : String(
                              submissionResult.submitted.dependentsCount ?? 0,
                            )}
                      </dd>
                    </div>
                  )}
                  <div className="member-details__item">
                    <dt>Location</dt>
                    <dd>
                      {submissionResult.submitted.location || "Not recorded"}
                    </dd>
                  </div>
                  <div className="member-details__item">
                    <dt>Cell Phone No.</dt>
                    <dd>
                      {submissionResult.submitted.cellPhone || "Not recorded"}
                    </dd>
                  </div>
                  <div className="member-details__item submission-grid__full">
                    <dt>Home Address</dt>
                    <dd>
                      {submissionResult.submitted.homeAddress || "Not recorded"}
                    </dd>
                  </div>
                  {submissionResult.submitted.isFatherMember && (
                    <div className="member-details__item submission-grid__full">
                      <dt>Father (Jamat Member)</dt>
                      <dd>
                        {[
                          submissionResult.submitted.fatherName,
                          submissionResult.submitted.fatherMemberNumber,
                          submissionResult.submitted.isFatherAlive === false
                            ? submissionResult.submitted.fatherMembershipReplaced
                              ? "Deceased · Membership # Replaced"
                              : "Deceased"
                            : "Alive",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </dd>
                    </div>
                  )}
                  {submissionResult.submitted.isGrandfatherMember && (
                    <div className="member-details__item submission-grid__full">
                      <dt>Grandfather (Jamat Member)</dt>
                      <dd>
                        {[
                          submissionResult.submitted.grandfatherName,
                          submissionResult.submitted.grandfatherMemberNumber,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="registration-actions">
                  <button
                    className="button button--primary button--full"
                    onClick={resetForm}
                    type="button"
                  >
                    Submit another member
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="entry-panel__footer">
            Bombay Halai Memon Jamat <span>·</span> Family. Community.
            Belonging.
          </div>
        </section>
      </div>
    </main>
  );
}
