"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  formatMemberDate,
  parseMembershipNumberParts,
} from "@/lib/family-tree";
import {
  CITY_OPTIONS,
  DEFAULT_SURNAMES,
  DEPENDENTS_OPTIONS,
  EDUCATION_OPTIONS,
  KARACHI_AREA_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  PROFESSION_OPTIONS,
} from "@/lib/jamat-options";
import type { MemberProfile } from "@/lib/member-profile";
import { MembershipSearchInput } from "@/components/MembershipSearchInput";

type DashboardTab = "profile" | "edit" | "family-tree" | "password";

type MemberProfileViewProps = {
  profile: MemberProfile;
  sessionToken: string;
  isDemoMode: boolean;
  portalNotice?: string;
  portalError?: string;
  onDismissNotice?: () => void;
  onDismissError?: () => void;
  onProfileUpdated: (profile: MemberProfile, message: string) => void;
  onDemoProfileUpdate?: (profile: MemberProfile) => void;
  onDemoPasswordUpdate?: (newPassword: string) => void;
  onSignOut: () => void;
};

export function MemberProfileView({
  profile,
  sessionToken,
  isDemoMode,
  portalNotice,
  portalError,
  onDismissNotice,
  onDismissError,
  onProfileUpdated,
  onDemoProfileUpdate,
  onDemoPasswordUpdate,
}: MemberProfileViewProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("profile");
  const [surnameOptions, setSurnameOptions] =
    useState<string[]>(DEFAULT_SURNAMES);

  // Edit state
  const [givenName, setGivenName] = useState(profile.givenName);
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth ?? "");
  const [selectedSurname, setSelectedSurname] = useState(profile.familyName);
  const [customSurname, setCustomSurname] = useState("");
  const [selectedEducation, setSelectedEducation] = useState("");
  const [customEducation, setCustomEducation] = useState("");
  const [profession, setProfession] = useState<string>(
    profile.profession ?? "",
  );
  const [maritalStatus, setMaritalStatus] = useState<string>(
    profile.maritalStatus ?? "",
  );
  const [dependentsCount, setDependentsCount] = useState<string>(
    profile.dependentsCount === 10
      ? "10+"
      : profile.dependentsCount !== null &&
          profile.dependentsCount !== undefined
        ? String(profile.dependentsCount)
        : "",
  );
  const [selectedCity, setSelectedCity] = useState<"" | "Karachi" | "Lahore">(
    profile.city === "Karachi" || profile.city === "Lahore"
      ? profile.city
      : "",
  );
  const [selectedLocation, setSelectedLocation] = useState("");
  const [customLocation, setCustomLocation] = useState("");
  const [homeAddress, setHomeAddress] = useState(profile.homeAddress ?? "");
  const [cellPhone, setCellPhone] = useState(profile.cellPhone ?? "");

  const [isFatherMember, setIsFatherMember] = useState(profile.isFatherMember);
  const [fatherName, setFatherName] = useState(profile.fatherName ?? "");
  const [isFatherAlive, setIsFatherAlive] = useState<boolean | null>(
    profile.isFatherAlive,
  );
  const [fatherMembershipReplaced, setFatherMembershipReplaced] = useState<
    boolean | null
  >(profile.fatherMembershipReplaced);
  const [hasFatherMemberNumber, setHasFatherMemberNumber] = useState<
    boolean | null
  >(
    profile.isFatherMember
      ? Boolean(profile.fatherMemberNumber)
      : null,
  );
  const [fatherMemberNumber, setFatherMemberNumber] = useState(
    profile.fatherMemberNumber ?? "",
  );

  const [isGrandfatherMember, setIsGrandfatherMember] = useState(
    profile.isGrandfatherMember,
  );
  const [grandfatherName, setGrandfatherName] = useState(
    profile.grandfatherName ?? "",
  );
  const [isGrandfatherAlive, setIsGrandfatherAlive] = useState<boolean | null>(
    profile.isGrandfatherAlive,
  );
  const [grandfatherMembershipReplaced, setGrandfatherMembershipReplaced] =
    useState<boolean | null>(profile.grandfatherMembershipReplaced);
  const [hasGrandfatherMemberNumber, setHasGrandfatherMemberNumber] = useState<
    boolean | null
  >(
    profile.isGrandfatherMember
      ? Boolean(profile.grandfatherMemberNumber)
      : null,
  );
  const [grandfatherMemberNumber, setGrandfatherMemberNumber] = useState(
    profile.grandfatherMemberNumber ?? "",
  );

  // Password change state
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const [maxDob, setMaxDob] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setMaxDob(new Date().toISOString().split("T")[0]);
    });
    void (async () => {
      try {
        const res = await fetch("/api/members/options");
        if (!res.ok || !active) return;
        const data = (await res.json()) as { surnames?: string[] };
        if (active && Array.isArray(data.surnames) && data.surnames.length > 0) {
          setSurnameOptions(data.surnames);
        }
      } catch {
        // Fallback to defaults
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function openEditTab() {
    setError("");
    setGivenName(profile.givenName);
    setDateOfBirth(profile.dateOfBirth ?? "");

    const inSurnameList = surnameOptions.some(
      (s) => s.toLowerCase() === profile.familyName.toLowerCase(),
    );
    if (inSurnameList) {
      const matched =
        surnameOptions.find(
          (s) => s.toLowerCase() === profile.familyName.toLowerCase(),
        ) ?? profile.familyName;
      setSelectedSurname(matched);
      setCustomSurname("");
    } else if (profile.familyName) {
      setSelectedSurname("__OTHER__");
      setCustomSurname(profile.familyName);
    } else {
      setSelectedSurname("");
      setCustomSurname("");
    }

    const edu = profile.education ?? "";
    if (!edu) {
      setSelectedEducation("");
      setCustomEducation("");
    } else if (EDUCATION_OPTIONS.includes(edu) && edu !== "Other") {
      setSelectedEducation(edu);
      setCustomEducation("");
    } else {
      setSelectedEducation("Other");
      setCustomEducation(edu === "Other" ? "" : edu);
    }

    setProfession(profile.profession ?? "");
    setMaritalStatus(profile.maritalStatus ?? "");
    setDependentsCount(
      profile.dependentsCount === 10
        ? "10+"
        : profile.dependentsCount !== null &&
            profile.dependentsCount !== undefined
          ? String(profile.dependentsCount)
          : "",
    );

    const cityVal =
      profile.city === "Karachi" || profile.city === "Lahore"
        ? profile.city
        : "";
    setSelectedCity(cityVal);
    const loc = profile.location ?? "";
    if (!loc || cityVal === "Lahore") {
      setSelectedLocation("");
      setCustomLocation("");
    } else if (KARACHI_AREA_OPTIONS.includes(loc) && loc !== "Other") {
      setSelectedLocation(loc);
      setCustomLocation("");
    } else {
      setSelectedLocation("Other");
      setCustomLocation(loc === "Other" ? "" : loc);
    }

    setHomeAddress(profile.homeAddress ?? "");
    setCellPhone(profile.cellPhone ?? "");

    setIsFatherMember(profile.isFatherMember);
    setFatherName(profile.fatherName ?? "");
    setIsFatherAlive(profile.isFatherAlive);
    setFatherMembershipReplaced(profile.fatherMembershipReplaced);
    setHasFatherMemberNumber(
      profile.isFatherMember ? Boolean(profile.fatherMemberNumber) : null,
    );
    setFatherMemberNumber(profile.fatherMemberNumber ?? "");

    setIsGrandfatherMember(profile.isGrandfatherMember);
    setGrandfatherName(profile.grandfatherName ?? "");
    setIsGrandfatherAlive(profile.isGrandfatherAlive);
    setGrandfatherMembershipReplaced(profile.grandfatherMembershipReplaced);
    setHasGrandfatherMemberNumber(
      profile.isGrandfatherMember
        ? Boolean(profile.grandfatherMemberNumber)
        : null,
    );
    setGrandfatherMemberNumber(profile.grandfatherMemberNumber ?? "");

    setActiveTab("edit");
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const resolvedSurname =
      selectedSurname === "__OTHER__"
        ? customSurname.trim()
        : selectedSurname.trim();
    const resolvedEducation =
      selectedEducation === "Other"
        ? customEducation.trim()
        : selectedEducation.trim();
    const resolvedLocation =
      selectedCity === "Karachi"
        ? selectedLocation === "Other"
          ? customLocation.trim()
          : selectedLocation.trim()
        : null;

    if (
      !givenName.trim() ||
      !dateOfBirth.trim() ||
      !resolvedSurname ||
      !resolvedEducation ||
      !profession ||
      !maritalStatus ||
      !selectedCity ||
      !homeAddress.trim() ||
      !cellPhone.trim()
    ) {
      setError("Please complete all required member fields.");
      return;
    }

    if (selectedCity === "Karachi" && !resolvedLocation) {
      setError("Please select or specify your Karachi area.");
      return;
    }

    if (maritalStatus === "Married" && !dependentsCount) {
      setError("Please select # of Dependents.");
      return;
    }

    if (isFatherMember) {
      if (!fatherName.trim() || isFatherAlive === null) {
        setError("Please complete Father's Name and Alive/Deceased status.");
        return;
      }
      if (isFatherAlive === false && fatherMembershipReplaced === null) {
        setError("Please select whether Father's membership # is replaced.");
        return;
      }
      if (hasFatherMemberNumber === null) {
        setError("Please choose Yes or No for Father's Membership No.");
        return;
      }
      if (hasFatherMemberNumber && !fatherMemberNumber.trim()) {
        setError("Please enter Father's Membership No.");
        return;
      }
    }

    if (isGrandfatherMember) {
      if (!grandfatherName.trim() || isGrandfatherAlive === null) {
        setError(
          "Please complete Grandfather's Name and Alive/Deceased status.",
        );
        return;
      }
      if (
        isGrandfatherAlive === false &&
        grandfatherMembershipReplaced === null
      ) {
        setError(
          "Please select whether Grandfather's membership # is replaced.",
        );
        return;
      }
      if (hasGrandfatherMemberNumber === null) {
        setError("Please choose Yes or No for Grandfather's Membership No.");
        return;
      }
      if (hasGrandfatherMemberNumber && !grandfatherMemberNumber.trim()) {
        setError("Please enter Grandfather's Membership No.");
        return;
      }
    }

    const payload = {
      givenName: givenName.trim(),
      familyName: resolvedSurname,
      dateOfBirth: dateOfBirth.trim(),
      education: resolvedEducation,
      profession,
      maritalStatus,
      dependentsCount: maritalStatus === "Married" ? dependentsCount : null,
      city: selectedCity,
      location: resolvedLocation,
      homeAddress: homeAddress.trim(),
      cellPhone: cellPhone.trim(),
      isFatherMember,
      fatherName: isFatherMember ? fatherName.trim() : null,
      isFatherAlive: isFatherMember ? isFatherAlive : null,
      fatherMembershipReplaced:
        isFatherMember && isFatherAlive === false
          ? fatherMembershipReplaced
          : null,
      hasFatherMemberNumber: isFatherMember ? hasFatherMemberNumber : false,
      fatherMemberNumber:
        isFatherMember && hasFatherMemberNumber
          ? fatherMemberNumber.trim()
          : null,
      isGrandfatherMember,
      grandfatherName: isGrandfatherMember ? grandfatherName.trim() : null,
      isGrandfatherAlive: isGrandfatherMember ? isGrandfatherAlive : null,
      grandfatherMembershipReplaced:
        isGrandfatherMember && isGrandfatherAlive === false
          ? grandfatherMembershipReplaced
          : null,
      hasGrandfatherMemberNumber: isGrandfatherMember
        ? hasGrandfatherMemberNumber
        : false,
      grandfatherMemberNumber:
        isGrandfatherMember && hasGrandfatherMemberNumber
          ? grandfatherMemberNumber.trim()
          : null,
    };

    if (isDemoMode && onDemoProfileUpdate) {
      const parsedDeps =
        maritalStatus === "Married"
          ? dependentsCount === "10+"
            ? 10
            : Number.parseInt(dependentsCount, 10)
          : null;
      const updatedDemo: MemberProfile = {
        ...profile,
        givenName: payload.givenName,
        familyName: payload.familyName,
        dateOfBirth: payload.dateOfBirth,
        education: payload.education,
        profession: payload.profession,
        maritalStatus: payload.maritalStatus,
        dependentsCount: Number.isFinite(parsedDeps) ? parsedDeps : null,
        city: payload.city,
        location: payload.location,
        homeAddress: payload.homeAddress,
        cellPhone: payload.cellPhone,
        isFatherMember: payload.isFatherMember,
        fatherName: payload.fatherName,
        isFatherAlive: payload.isFatherAlive,
        fatherMembershipReplaced: payload.fatherMembershipReplaced,
        fatherMemberNumber: payload.fatherMemberNumber,
        isGrandfatherMember: payload.isGrandfatherMember,
        grandfatherName: payload.grandfatherName,
        isGrandfatherAlive: payload.isGrandfatherAlive,
        grandfatherMembershipReplaced: payload.grandfatherMembershipReplaced,
        grandfatherMemberNumber: payload.grandfatherMemberNumber,
      };
      onDemoProfileUpdate(updatedDemo);
      setActiveTab("profile");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/members/me", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as {
        profile?: MemberProfile;
        error?: string;
      };
      if (!response.ok || !data.profile) {
        throw new Error(data.error ?? "Unable to update profile.");
      }
      setActiveTab("profile");
      onProfileUpdated(data.profile, "Your member details have been updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (newPassword.length < 8 || newPassword.length > 128) {
      setError("Enter a new password between 8 and 128 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    if (isDemoMode && onDemoPasswordUpdate) {
      onDemoPasswordUpdate(newPassword);
      setNewPassword("");
      setConfirmNewPassword("");
      setActiveTab("profile");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          password: newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      const data = (await response.json()) as {
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Unable to update password.");
      }
      setNewPassword("");
      setConfirmNewPassword("");
      setActiveTab("profile");
      onProfileUpdated(
        profile,
        data.message ?? "Your password has been updated.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update password.",
      );
    } finally {
      setBusy(false);
    }
  }

  const safeGiven = profile.givenName?.trim() || "Member";
  const safeFamily = profile.familyName?.trim() || "";
  const fullName = [safeGiven, safeFamily].filter(Boolean).join(" ");
  const initials =
    `${safeGiven.charAt(0)}${safeFamily.charAt(0) || safeGiven.charAt(1) || ""}`.toUpperCase();
  const parsed = parseMembershipNumberParts(profile.memberNumber);

  const headingCopy: Record<
    DashboardTab,
    { eyebrow: string; title: string; subtitle: string }
  > = {
    profile: {
      eyebrow: "MEMBER PROFILE",
      title: fullName,
      subtitle:
        "View your saved Jamat directory record or open Edit & Update to keep your household details current.",
    },
    edit: {
      eyebrow: "UPDATE DETAILS",
      title: "Edit & update profile",
      subtitle:
        "Update your personal, city/area, contact, or father and grandfather lineage information.",
    },
    "family-tree": {
      eyebrow: "FAMILY TREE",
      title: "Family Tree",
      subtitle:
        "Interactive family tree visualization and household links are hidden for now and will launch in Phase 2.",
    },
    password: {
      eyebrow: "ACCOUNT SECURITY",
      title: "Change password",
      subtitle:
        "Update the password you use to sign in to your private member dashboard.",
    },
  };

  const activeHeading = headingCopy[activeTab];

  return (
    <div className="workspace">
      <aside className="sidebar" aria-label="Member dashboard navigation">
        <div className="sidebar__eyebrow">MEMBER DASHBOARD</div>
        <button
          className={`nav-item${activeTab === "profile" ? " nav-item--active" : ""}`}
          onClick={() => {
            setError("");
            setActiveTab("profile");
          }}
          type="button"
        >
          <span className="nav-item__icon" aria-hidden="true">
            ◉
          </span>
          <span>Profile view</span>
        </button>
        <button
          className={`nav-item${activeTab === "edit" ? " nav-item--active" : ""}`}
          onClick={openEditTab}
          type="button"
        >
          <span className="nav-item__icon" aria-hidden="true">
            ✎
          </span>
          <span>Edit &amp; update</span>
        </button>
        <button
          className={`nav-item${activeTab === "family-tree" ? " nav-item--active" : ""}`}
          onClick={() => {
            setError("");
            setActiveTab("family-tree");
          }}
          type="button"
        >
          <span className="nav-item__icon" aria-hidden="true">
            ✦
          </span>
          <span>Family tree</span>
          <span className="nav-item__tag">Phase 2</span>
        </button>
        <button
          className={`nav-item${activeTab === "password" ? " nav-item--active" : ""}`}
          onClick={() => {
            setError("");
            setActiveTab("password");
          }}
          type="button"
        >
          <span className="nav-item__icon" aria-hidden="true">
            ▣
          </span>
          <span>Change password</span>
        </button>

        <div className="sidebar__foot">
          <span className="sidebar__avatar" aria-hidden="true">
            {initials}
          </span>
          <div>
            <strong>{fullName}</strong>
            <small>{profile.memberNumber || "Registered member"}</small>
          </div>
        </div>
      </aside>

      <section className="main-panel">
        {(portalError || error) && (
          <div className="notice notice--inline notice--error" role="alert">
            <span>{error || portalError}</span>
            <button
              aria-label="Dismiss error"
              className="notice__close"
              onClick={() => {
                setError("");
                onDismissError?.();
              }}
              type="button"
            >
              ×
            </button>
          </div>
        )}

        {portalNotice && (
          <div className="notice notice--inline notice--success" role="status">
            <span>{portalNotice}</span>
            <button
              aria-label="Dismiss notice"
              className="notice__close"
              onClick={() => onDismissNotice?.()}
              type="button"
            >
              ×
            </button>
          </div>
        )}

        <div className="page-heading">
          <div>
            <span className="eyebrow">{activeHeading.eyebrow}</span>
            <h1>{activeHeading.title}</h1>
            <p>{activeHeading.subtitle}</p>
          </div>
          <span className="heading-badge">
            <span aria-hidden="true">✦</span>{" "}
            {profile.memberNumber || "Jamat Member"}
          </span>
        </div>

        {activeTab === "profile" && (
          <>
            <section
              aria-label="Member profile details"
              className="member-details"
            >
              <div className="member-details__header">
                <div className="member-details__identity">
                  <span className="member-details__avatar" aria-hidden="true">
                    {initials}
                  </span>
                  <div>
                    <span className="eyebrow">DIRECTORY RECORD</span>
                    <h2>{fullName}</h2>
                    <p className="member-details__subtitle">
                      {profile.memberNumber ? (
                        <>
                          Membership number{" "}
                          <strong>{profile.memberNumber}</strong>
                        </>
                      ) : (
                        <>Membership number not assigned yet</>
                      )}
                      {profile.city ? <> · {profile.city}</> : null}
                    </p>
                  </div>
                </div>
                <div className="member-details__actions">
                  <button
                    className="button button--primary button--small"
                    onClick={openEditTab}
                    type="button"
                  >
                    Edit &amp; update details
                  </button>
                  <button
                    className="button button--outline button--small"
                    onClick={() => {
                      setError("");
                      setActiveTab("password");
                    }}
                    type="button"
                  >
                    Change password
                  </button>
                </div>
              </div>

              <dl className="member-details__grid">
                <div className="member-details__item">
                  <dt>Membership No.</dt>
                  <dd>{profile.memberNumber || "Not assigned"}</dd>
                </div>
                {parsed.regNo && (
                  <div className="member-details__item">
                    <dt>Reg. No.</dt>
                    <dd>{parsed.regNo}</dd>
                  </div>
                )}
                {parsed.cardNo && (
                  <div className="member-details__item">
                    <dt>Card No.</dt>
                    <dd>{parsed.cardNo}</dd>
                  </div>
                )}
                {profile.nativePlace && (
                  <div className="member-details__item">
                    <dt>Native Place</dt>
                    <dd>{profile.nativePlace}</dd>
                  </div>
                )}
                <div className="member-details__item">
                  <dt>Name of Member</dt>
                  <dd>{profile.givenName}</dd>
                </div>
                <div className="member-details__item">
                  <dt>Surname</dt>
                  <dd>{profile.familyName}</dd>
                </div>
                <div className="member-details__item">
                  <dt>Date of Birth</dt>
                  <dd>{formatMemberDate(profile.dateOfBirth)}</dd>
                </div>
                <div className="member-details__item">
                  <dt>Education</dt>
                  <dd>{profile.education || "Not recorded"}</dd>
                </div>
                <div className="member-details__item">
                  <dt>Profession</dt>
                  <dd>{profile.profession || "Not recorded"}</dd>
                </div>
                <div className="member-details__item">
                  <dt>Marital Status</dt>
                  <dd>{profile.maritalStatus || "Not recorded"}</dd>
                </div>
                {profile.maritalStatus === "Married" && (
                  <div className="member-details__item">
                    <dt># of Dependents</dt>
                    <dd>
                      {profile.dependentsCount === 10
                        ? "10+"
                        : String(profile.dependentsCount ?? 0)}
                    </dd>
                  </div>
                )}
                <div className="member-details__item">
                  <dt>City</dt>
                  <dd>{profile.city || "Not recorded"}</dd>
                </div>
                {profile.city === "Karachi" && (
                  <div className="member-details__item">
                    <dt>Area (Karachi)</dt>
                    <dd>{profile.location || "Not recorded"}</dd>
                  </div>
                )}
                <div className="member-details__item">
                  <dt>Cell Phone No.</dt>
                  <dd>{profile.cellPhone || "Not recorded"}</dd>
                </div>
                <div className="member-details__item submission-grid__full">
                  <dt>Home Address</dt>
                  <dd>{profile.homeAddress || "Not recorded"}</dd>
                </div>
                <div className="member-details__item submission-grid__full">
                  <dt>Father (Jamat Member)</dt>
                  <dd>
                    {profile.isFatherMember
                      ? [
                          profile.fatherName,
                          profile.fatherMemberNumber || "No membership #",
                          profile.isFatherAlive === false
                            ? profile.fatherMembershipReplaced
                              ? "Deceased · Membership # Replaced"
                              : "Deceased"
                            : "Alive",
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : "No"}
                  </dd>
                </div>
                <div className="member-details__item submission-grid__full">
                  <dt>Grandfather (Jamat Member)</dt>
                  <dd>
                    {profile.isGrandfatherMember
                      ? [
                          profile.grandfatherName,
                          profile.grandfatherMemberNumber || "No membership #",
                          profile.isGrandfatherAlive === false
                            ? profile.grandfatherMembershipReplaced
                              ? "Deceased · Membership # Replaced"
                              : "Deceased"
                            : "Alive",
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : "No"}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="empty-state" aria-label="Family tree status">
              <span className="empty-state__icon" aria-hidden="true">
                ✦
              </span>
              <span className="eyebrow">FAMILY TREE</span>
              <h2>Phase 2 Coming Soon</h2>
              <p>
                Your father and grandfather lineage answers are safely stored.
                The interactive family tree dashboard is hidden for now and will
                be released in Phase 2.
              </p>
            </section>
          </>
        )}

        {activeTab === "edit" && (
          <div className="register-workspace-wrap">
            <form className="registration-form" onSubmit={handleSaveEdit}>
              <div className="question-box">
                <legend>Edit personal details</legend>
                <div className="registration-grid">
                  <label>
                    Name of Member
                    <input
                      onChange={(e) => setGivenName(e.target.value)}
                      required
                      value={givenName}
                    />
                  </label>
                  <label>
                    Date of Birth
                    <input
                      max={maxDob || undefined}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      required
                      type="date"
                      value={dateOfBirth}
                    />
                  </label>
                  <label>
                    Surname
                    <select
                      onChange={(e) => setSelectedSurname(e.target.value)}
                      required
                      value={selectedSurname}
                    >
                      <option value="">Select surname…</option>
                      {surnameOptions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                      <option value="__OTHER__">Other (specify below)</option>
                    </select>
                  </label>
                  {selectedSurname === "__OTHER__" && (
                    <label>
                      Specify Surname
                      <input
                        onChange={(e) => setCustomSurname(e.target.value)}
                        required
                        value={customSurname}
                      />
                    </label>
                  )}
                  <label>
                    Education
                    <select
                      onChange={(e) => {
                        setSelectedEducation(e.target.value);
                        if (e.target.value !== "Other") setCustomEducation("");
                      }}
                      required
                      value={selectedEducation}
                    >
                      <option value="">Select education…</option>
                      {EDUCATION_OPTIONS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedEducation === "Other" && (
                    <label>
                      Specify Education
                      <input
                        onChange={(e) => setCustomEducation(e.target.value)}
                        placeholder="Enter qualification or degree"
                        required
                        value={customEducation}
                      />
                    </label>
                  )}
                  <div className="field-group">
                    <span className="field-group__label">Profession</span>
                    <div className="choice-row">
                      {PROFESSION_OPTIONS.map((option) => (
                        <button
                          aria-pressed={profession === option}
                          className={`choice-pill${profession === option ? " choice-pill--active" : ""}`}
                          key={option}
                          onClick={() => setProfession(option)}
                          type="button"
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="field-group">
                    <span className="field-group__label">Marital Status</span>
                    <div className="choice-row">
                      {MARITAL_STATUS_OPTIONS.map((option) => (
                        <button
                          aria-pressed={maritalStatus === option}
                          className={`choice-pill${maritalStatus === option ? " choice-pill--active" : ""}`}
                          key={option}
                          onClick={() => {
                            setMaritalStatus(option);
                            if (option === "Single") setDependentsCount("");
                          }}
                          type="button"
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                  {maritalStatus === "Married" && (
                    <label>
                      # of Dependents
                      <select
                        onChange={(e) => setDependentsCount(e.target.value)}
                        required
                        value={dependentsCount}
                      >
                        <option value="">Select dependents…</option>
                        {DEPENDENTS_OPTIONS.map((count) => (
                          <option key={count} value={count}>
                            {count}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="field-group">
                    <span className="field-group__label">City</span>
                    <div className="choice-row">
                      {CITY_OPTIONS.map((city) => (
                        <button
                          aria-pressed={selectedCity === city}
                          className={`choice-pill${selectedCity === city ? " choice-pill--active" : ""}`}
                          key={city}
                          onClick={() => {
                            setSelectedCity(city);
                            if (city === "Lahore") {
                              setSelectedLocation("");
                              setCustomLocation("");
                            }
                          }}
                          type="button"
                        >
                          {city}
                        </button>
                      ))}
                    </div>
                  </div>
                  {selectedCity === "Karachi" && (
                    <label>
                      Area (Karachi)
                      <select
                        onChange={(e) => {
                          setSelectedLocation(e.target.value);
                          if (e.target.value !== "Other") setCustomLocation("");
                        }}
                        required
                        value={selectedLocation}
                      >
                        <option value="">Select Karachi area…</option>
                        {KARACHI_AREA_OPTIONS.map((area) => (
                          <option key={area} value={area}>
                            {area}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {selectedCity === "Karachi" && selectedLocation === "Other" && (
                    <label>
                      Specify Karachi Area
                      <input
                        onChange={(e) => setCustomLocation(e.target.value)}
                        required
                        value={customLocation}
                      />
                    </label>
                  )}
                  <label className="registration-field--full">
                    Home Address
                    <input
                      onChange={(e) => setHomeAddress(e.target.value)}
                      required
                      value={homeAddress}
                    />
                  </label>
                  <label className="registration-field--full">
                    Cell Phone No.
                    <input
                      onChange={(e) => setCellPhone(e.target.value)}
                      required
                      type="tel"
                      value={cellPhone}
                    />
                  </label>
                </div>
              </div>

              <div className="question-box">
                <legend>Father &amp; Grandfather details</legend>
                <div className="question-sub">
                  <span>Is your father a member of the Jamat?</span>
                  <div className="choice-row">
                    <button
                      aria-pressed={isFatherMember}
                      className={`choice-pill${isFatherMember ? " choice-pill--active" : ""}`}
                      onClick={() => setIsFatherMember(true)}
                      type="button"
                    >
                      Yes
                    </button>
                    <button
                      aria-pressed={!isFatherMember}
                      className={`choice-pill${!isFatherMember ? " choice-pill--active" : ""}`}
                      onClick={() => {
                        setIsFatherMember(false);
                        setIsFatherAlive(null);
                        setFatherMembershipReplaced(null);
                        setHasFatherMemberNumber(null);
                        setFatherName("");
                        setFatherMemberNumber("");
                      }}
                      type="button"
                    >
                      No
                    </button>
                  </div>
                </div>
                {isFatherMember && (
                  <div className="question-window">
                    <div className="registration-grid">
                      <label className="registration-field--full">
                        Father&apos;s Name
                        <input
                          onChange={(e) => setFatherName(e.target.value)}
                          required
                          value={fatherName}
                        />
                      </label>
                    </div>
                    <div className="choice-row">
                      <button
                        aria-pressed={isFatherAlive === true}
                        className={`choice-pill${isFatherAlive === true ? " choice-pill--active" : ""}`}
                        onClick={() => {
                          setIsFatherAlive(true);
                          setFatherMembershipReplaced(null);
                        }}
                        type="button"
                      >
                        Alive
                      </button>
                      <button
                        aria-pressed={isFatherAlive === false}
                        className={`choice-pill${isFatherAlive === false ? " choice-pill--active" : ""}`}
                        onClick={() => {
                          setIsFatherAlive(false);
                          setFatherMembershipReplaced(null);
                        }}
                        type="button"
                      >
                        Deceased
                      </button>
                    </div>
                    {isFatherAlive === false && (
                      <div className="question-sub">
                        <span>Is father&apos;s membership # replaced?</span>
                        <div className="choice-row">
                          <button
                            aria-pressed={fatherMembershipReplaced === true}
                            className={`choice-pill${fatherMembershipReplaced === true ? " choice-pill--active" : ""}`}
                            onClick={() => setFatherMembershipReplaced(true)}
                            type="button"
                          >
                            Yes, replaced
                          </button>
                          <button
                            aria-pressed={fatherMembershipReplaced === false}
                            className={`choice-pill${fatherMembershipReplaced === false ? " choice-pill--active" : ""}`}
                            onClick={() => setFatherMembershipReplaced(false)}
                            type="button"
                          >
                            No
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="question-sub">
                      <span>Do you have father&apos;s Membership No.?</span>
                      <div className="choice-row">
                        <button
                          aria-pressed={hasFatherMemberNumber === true}
                          className={`choice-pill${hasFatherMemberNumber === true ? " choice-pill--active" : ""}`}
                          onClick={() => setHasFatherMemberNumber(true)}
                          type="button"
                        >
                          Yes
                        </button>
                        <button
                          aria-pressed={hasFatherMemberNumber === false}
                          className={`choice-pill${hasFatherMemberNumber === false ? " choice-pill--active" : ""}`}
                          onClick={() => {
                            setHasFatherMemberNumber(false);
                            setFatherMemberNumber("");
                          }}
                          type="button"
                        >
                          No
                        </button>
                      </div>
                    </div>
                    {hasFatherMemberNumber === true && (
                      <MembershipSearchInput
                        isDemoMode={isDemoMode}
                        onChange={setFatherMemberNumber}
                        placeholder="e.g. 1234-001-City"
                        required
                        value={fatherMemberNumber}
                      />
                    )}
                  </div>
                )}

                <div className="question-sub" style={{ marginTop: "8px" }}>
                  <span>Is your grandfather a member of the Jamat?</span>
                  <div className="choice-row">
                    <button
                      aria-pressed={isGrandfatherMember}
                      className={`choice-pill${isGrandfatherMember ? " choice-pill--active" : ""}`}
                      onClick={() => setIsGrandfatherMember(true)}
                      type="button"
                    >
                      Yes
                    </button>
                    <button
                      aria-pressed={!isGrandfatherMember}
                      className={`choice-pill${!isGrandfatherMember ? " choice-pill--active" : ""}`}
                      onClick={() => {
                        setIsGrandfatherMember(false);
                        setIsGrandfatherAlive(null);
                        setGrandfatherMembershipReplaced(null);
                        setHasGrandfatherMemberNumber(null);
                        setGrandfatherName("");
                        setGrandfatherMemberNumber("");
                      }}
                      type="button"
                    >
                      No
                    </button>
                  </div>
                </div>
                {isGrandfatherMember && (
                  <div className="question-window">
                    <div className="registration-grid">
                      <label className="registration-field--full">
                        Grandfather&apos;s Name
                        <input
                          onChange={(e) => setGrandfatherName(e.target.value)}
                          required
                          value={grandfatherName}
                        />
                      </label>
                    </div>
                    <div className="choice-row">
                      <button
                        aria-pressed={isGrandfatherAlive === true}
                        className={`choice-pill${isGrandfatherAlive === true ? " choice-pill--active" : ""}`}
                        onClick={() => {
                          setIsGrandfatherAlive(true);
                          setGrandfatherMembershipReplaced(null);
                        }}
                        type="button"
                      >
                        Alive
                      </button>
                      <button
                        aria-pressed={isGrandfatherAlive === false}
                        className={`choice-pill${isGrandfatherAlive === false ? " choice-pill--active" : ""}`}
                        onClick={() => {
                          setIsGrandfatherAlive(false);
                          setGrandfatherMembershipReplaced(null);
                        }}
                        type="button"
                      >
                        Deceased
                      </button>
                    </div>
                    {isGrandfatherAlive === false && (
                      <div className="question-sub">
                        <span>Is grandfather&apos;s membership # replaced?</span>
                        <div className="choice-row">
                          <button
                            aria-pressed={grandfatherMembershipReplaced === true}
                            className={`choice-pill${grandfatherMembershipReplaced === true ? " choice-pill--active" : ""}`}
                            onClick={() => setGrandfatherMembershipReplaced(true)}
                            type="button"
                          >
                            Yes, replaced
                          </button>
                          <button
                            aria-pressed={
                              grandfatherMembershipReplaced === false
                            }
                            className={`choice-pill${grandfatherMembershipReplaced === false ? " choice-pill--active" : ""}`}
                            onClick={() =>
                              setGrandfatherMembershipReplaced(false)
                            }
                            type="button"
                          >
                            No
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="question-sub">
                      <span>Do you have grandfather&apos;s Membership No.?</span>
                      <div className="choice-row">
                        <button
                          aria-pressed={hasGrandfatherMemberNumber === true}
                          className={`choice-pill${hasGrandfatherMemberNumber === true ? " choice-pill--active" : ""}`}
                          onClick={() => setHasGrandfatherMemberNumber(true)}
                          type="button"
                        >
                          Yes
                        </button>
                        <button
                          aria-pressed={hasGrandfatherMemberNumber === false}
                          className={`choice-pill${hasGrandfatherMemberNumber === false ? " choice-pill--active" : ""}`}
                          onClick={() => {
                            setHasGrandfatherMemberNumber(false);
                            setGrandfatherMemberNumber("");
                          }}
                          type="button"
                        >
                          No
                        </button>
                      </div>
                    </div>
                    {hasGrandfatherMemberNumber === true && (
                      <MembershipSearchInput
                        isDemoMode={isDemoMode}
                        onChange={setGrandfatherMemberNumber}
                        placeholder="e.g. 1234-001-City"
                        required
                        value={grandfatherMemberNumber}
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="choice-row">
                <button
                  className="button button--primary"
                  disabled={busy}
                  type="submit"
                >
                  {busy ? "Saving changes…" : "Save updated details"}
                </button>
                <button
                  className="button button--outline"
                  onClick={() => {
                    setError("");
                    setActiveTab("profile");
                  }}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {activeTab === "family-tree" && (
          <section className="empty-state" aria-label="Family tree Phase 2">
            <span className="empty-state__icon" aria-hidden="true">
              ✦
            </span>
            <span className="eyebrow">FAMILY TREE</span>
            <h2>Phase 2 Coming Soon</h2>
            <p>
              The interactive family tree and household relationship directory
              are hidden for now and will launch in Phase 2. Your father and
              grandfather lineage details are already saved with your profile.
            </p>
            <div className="choice-row" style={{ marginTop: "18px" }}>
              <button
                className="button button--primary button--small"
                onClick={() => setActiveTab("profile")}
                type="button"
              >
                Back to profile view
              </button>
              <button
                className="button button--outline button--small"
                onClick={openEditTab}
                type="button"
              >
                Edit &amp; update details
              </button>
            </div>
          </section>
        )}

        {activeTab === "password" && (
          <div className="register-workspace-wrap">
            <form className="registration-form" onSubmit={handlePasswordSave}>
              <div className="question-box">
                <legend>Update account password</legend>
                <div className="registration-grid">
                  <label>
                    New Password
                    <input
                      autoComplete="new-password"
                      minLength={8}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      required
                      type={showPasswords ? "text" : "password"}
                      value={newPassword}
                    />
                  </label>
                  <label>
                    Confirm New Password
                    <input
                      autoComplete="new-password"
                      minLength={8}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      required
                      type={showPasswords ? "text" : "password"}
                      value={confirmNewPassword}
                    />
                  </label>
                </div>
                <label className="password-toggle">
                  <input
                    checked={showPasswords}
                    onChange={(e) => setShowPasswords(e.target.checked)}
                    type="checkbox"
                  />
                  <span>Show passwords</span>
                </label>
              </div>
              <div className="choice-row">
                <button
                  className="button button--primary"
                  disabled={busy}
                  type="submit"
                >
                  {busy ? "Updating…" : "Save new password"}
                </button>
                <button
                  className="button button--outline"
                  onClick={() => {
                    setError("");
                    setActiveTab("profile");
                  }}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}
