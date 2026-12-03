"use client";

import { useEffect, useState, type FormEvent } from "react";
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
import {
  MembershipSearchInput,
  type MembershipSuggestion,
} from "@/components/MembershipSearchInput";

export type RegistrationSuccessResult = {
  mode: "supabase" | "demo";
  matchedExisting: boolean;
  extendedSchema?: boolean;
  token: string;
  profile: MemberProfile;
};

export type DemoSubmitPayload = {
  isSelfMember: true;
  selfMemberNumber: string;
  givenName: string;
  dateOfBirth: string;
  familyName: string;
  education: string;
  profession: string;
  maritalStatus: string;
  dependentsCount: string;
  city: "Karachi" | "Lahore";
  location: string;
  homeAddress: string;
  cellPhone: string;
  isFatherMember: boolean;
  fatherName: string;
  isFatherAlive: boolean | null;
  fatherMembershipReplaced: boolean | null;
  hasFatherMemberNumber: boolean | null;
  fatherMemberNumber: string;
  isGrandfatherMember: boolean;
  grandfatherName: string;
  isGrandfatherAlive: boolean | null;
  grandfatherMembershipReplaced: boolean | null;
  hasGrandfatherMemberNumber: boolean | null;
  grandfatherMemberNumber: string;
  password: string;
  confirmPassword: string;
};

type RegistrationFormProps = {
  isDemoMode: boolean;
  onSuccess: (result: RegistrationSuccessResult) => void;
  onDemoRegister: (payload: DemoSubmitPayload) => void;
  onSwitchToSignIn: (memberNumber?: string) => void;
};

export function RegistrationForm({
  isDemoMode,
  onSuccess,
  onDemoRegister,
  onSwitchToSignIn,
}: RegistrationFormProps) {
  // Question 1: Are you a member of the Jamat? (unselected on initial load)
  const [isSelfMember, setIsSelfMember] = useState<boolean | null>(null);
  const [selfMemberNumber, setSelfMemberNumber] = useState("");
  const [claimedNoticeNumber, setClaimedNoticeNumber] = useState<string | null>(
    null,
  );

  // Member profile fields
  const [givenName, setGivenName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [surnameOptions, setSurnameOptions] =
    useState<string[]>(DEFAULT_SURNAMES);
  const [selectedSurname, setSelectedSurname] = useState("");
  const [customSurname, setCustomSurname] = useState("");
  const [selectedEducation, setSelectedEducation] = useState("");
  const [customEducation, setCustomEducation] = useState("");
  const [profession, setProfession] = useState<"" | "Service" | "Business">("");
  const [maritalStatus, setMaritalStatus] = useState<"" | "Married" | "Single">(
    "",
  );
  const [dependentsCount, setDependentsCount] = useState("");
  const [selectedCity, setSelectedCity] = useState<"" | "Karachi" | "Lahore">(
    "",
  );
  const [selectedLocation, setSelectedLocation] = useState("");
  const [customLocation, setCustomLocation] = useState("");
  const [homeAddress, setHomeAddress] = useState("");
  const [cellPhone, setCellPhone] = useState("");

  // Question 2: Is your father a member of the Jamat? (explicitly required)
  const [isFatherMember, setIsFatherMember] = useState<boolean | null>(null);
  const [fatherName, setFatherName] = useState("");
  const [isFatherAlive, setIsFatherAlive] = useState<boolean | null>(null);
  const [fatherMembershipReplaced, setFatherMembershipReplaced] = useState<
    boolean | null
  >(null);
  const [hasFatherMemberNumber, setHasFatherMemberNumber] = useState<
    boolean | null
  >(null);
  const [fatherMemberNumber, setFatherMemberNumber] = useState("");

  // Question 3: Is your grandfather a member of the Jamat? (explicitly required)
  const [isGrandfatherMember, setIsGrandfatherMember] = useState<
    boolean | null
  >(null);
  const [grandfatherName, setGrandfatherName] = useState("");
  const [isGrandfatherAlive, setIsGrandfatherAlive] = useState<boolean | null>(
    null,
  );
  const [grandfatherMembershipReplaced, setGrandfatherMembershipReplaced] =
    useState<boolean | null>(null);
  const [hasGrandfatherMemberNumber, setHasGrandfatherMemberNumber] = useState<
    boolean | null
  >(null);
  const [grandfatherMemberNumber, setGrandfatherMemberNumber] = useState("");

  // Account Password at the end of the form
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [maxDob, setMaxDob] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        setMaxDob(new Date().toISOString().split("T")[0]);
      }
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
        // Fallback to DEFAULT_SURNAMES
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function handleSelfSuggestion(item: MembershipSuggestion) {
    setClaimedNoticeNumber(item.hasPassword ? item.memberNumber : null);
  }

  function handleFatherSuggestion(item: MembershipSuggestion) {
    const full = [item.givenName, item.familyName].filter(Boolean).join(" ");
    if (!fatherName.trim() && full) {
      setFatherName(item.givenName || full);
    }
  }

  function handleGrandfatherSuggestion(item: MembershipSuggestion) {
    const full = [item.givenName, item.familyName].filter(Boolean).join(" ");
    if (!grandfatherName.trim() && full) {
      setGrandfatherName(item.givenName || full);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!isSelfMember) {
      setError(
        "Please contact the Bombay Halai Memon Jamat office to receive your membership number.",
      );
      return;
    }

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
        : "";

    if (!selfMemberNumber.trim()) {
      setError("Please enter your Membership No.");
      return;
    }
    if (!givenName.trim()) {
      setError("Please enter Name of Member.");
      return;
    }
    if (!dateOfBirth.trim()) {
      setError("Please select Date of Birth.");
      return;
    }
    if (!resolvedSurname) {
      setError("Please select or enter Surname.");
      return;
    }
    if (!resolvedEducation) {
      setError(
        selectedEducation === "Other"
          ? "Please specify your Education in the Other box."
          : "Please select Education.",
      );
      return;
    }
    if (!profession) {
      setError("Please choose Profession (Service or Business).");
      return;
    }
    if (!maritalStatus) {
      setError("Please choose Marital Status (Married or Single).");
      return;
    }
    if (maritalStatus === "Married" && !dependentsCount) {
      setError("Please select # of Dependents.");
      return;
    }
    if (!selectedCity) {
      setError("Please choose City (Karachi or Lahore).");
      return;
    }
    if (selectedCity === "Karachi" && !resolvedLocation) {
      setError(
        selectedLocation === "Other"
          ? "Please specify your Karachi area in the Other box."
          : "Please select your Karachi area.",
      );
      return;
    }
    if (!homeAddress.trim()) {
      setError("Please enter Home Address.");
      return;
    }
    if (!cellPhone.trim()) {
      setError("Please enter Cell Phone No.");
      return;
    }

    if (isFatherMember === null) {
      setError("Please answer Question 2: Is your father a member of the Jamat?");
      return;
    }
    if (isFatherMember) {
      if (!fatherName.trim()) {
        setError("Please enter your Father's Name in Question 2.");
        return;
      }
      if (isFatherAlive === null) {
        setError("Please select whether your father is Alive or Deceased.");
        return;
      }
      if (isFatherAlive === false && fatherMembershipReplaced === null) {
        setError(
          "Please select whether your father's membership # is replaced.",
        );
        return;
      }
      if (hasFatherMemberNumber === null) {
        setError(
          "Please select whether you have your father's Membership No.",
        );
        return;
      }
      if (hasFatherMemberNumber && !fatherMemberNumber.trim()) {
        setError("Please enter your father's Membership No.");
        return;
      }
    }

    if (isGrandfatherMember === null) {
      setError(
        "Please answer Question 3: Is your grandfather a member of the Jamat?",
      );
      return;
    }
    if (isGrandfatherMember) {
      if (!grandfatherName.trim()) {
        setError("Please enter your Grandfather's Name in Question 3.");
        return;
      }
      if (isGrandfatherAlive === null) {
        setError(
          "Please select whether your grandfather is Alive or Deceased.",
        );
        return;
      }
      if (
        isGrandfatherAlive === false &&
        grandfatherMembershipReplaced === null
      ) {
        setError(
          "Please select whether your grandfather's membership # is replaced.",
        );
        return;
      }
      if (hasGrandfatherMemberNumber === null) {
        setError(
          "Please select whether you have your grandfather's Membership No.",
        );
        return;
      }
      if (hasGrandfatherMemberNumber && !grandfatherMemberNumber.trim()) {
        setError("Please enter your grandfather's Membership No.");
        return;
      }
    }

    if (password.length < 8 || password.length > 128) {
      setError("Please create a password between 8 and 128 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    const payload: DemoSubmitPayload = {
      isSelfMember: true,
      selfMemberNumber: selfMemberNumber.trim(),
      givenName: givenName.trim(),
      dateOfBirth: dateOfBirth.trim(),
      familyName: resolvedSurname,
      education: resolvedEducation,
      profession,
      maritalStatus,
      dependentsCount: maritalStatus === "Married" ? dependentsCount : "",
      city: selectedCity,
      location: resolvedLocation,
      homeAddress: homeAddress.trim(),
      cellPhone: cellPhone.trim(),
      isFatherMember,
      fatherName: isFatherMember ? fatherName.trim() : "",
      isFatherAlive: isFatherMember ? isFatherAlive : null,
      fatherMembershipReplaced:
        isFatherMember && isFatherAlive === false
          ? fatherMembershipReplaced
          : null,
      hasFatherMemberNumber: isFatherMember ? hasFatherMemberNumber : null,
      fatherMemberNumber:
        isFatherMember && hasFatherMemberNumber ? fatherMemberNumber.trim() : "",
      isGrandfatherMember,
      grandfatherName: isGrandfatherMember ? grandfatherName.trim() : "",
      isGrandfatherAlive: isGrandfatherMember ? isGrandfatherAlive : null,
      grandfatherMembershipReplaced:
        isGrandfatherMember && isGrandfatherAlive === false
          ? grandfatherMembershipReplaced
          : null,
      hasGrandfatherMemberNumber: isGrandfatherMember
        ? hasGrandfatherMemberNumber
        : null,
      grandfatherMemberNumber:
        isGrandfatherMember && hasGrandfatherMemberNumber
          ? grandfatherMemberNumber.trim()
          : "",
      password,
      confirmPassword,
    };

    if (isDemoMode) {
      onDemoRegister(payload);
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/members/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = (await response.json()) as RegistrationSuccessResult & {
        error?: string;
        alreadyClaimed?: boolean;
      };

      if (!response.ok || !result.profile || !result.token) {
        if (result.alreadyClaimed) {
          setClaimedNoticeNumber(selfMemberNumber.trim());
        }
        throw new Error(result.error ?? "Unable to save member details.");
      }

      onSuccess(result);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to save member details.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="registration-form" onSubmit={handleSubmit}>
      <div className="auth-card__top">
        <span className="eyebrow">MEMBER DIRECTORY UPDATE</span>
        <h2>Member information &amp; lineage form</h2>
        <p>
          Verify your Jamat Membership No. (or enter your newly allotted
          membership number), complete all required fields, and set a password
          to view or edit your record anytime.
        </p>
      </div>

      {error && (
        <div className="notice notice--inline notice--error" role="alert">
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

      {/* Question 1 */}
      <fieldset className="question-box">
        <legend>1. Are you a member of the Jamat?</legend>
        <div className="choice-row">
          <button
            aria-pressed={isSelfMember === true}
            className={`choice-pill${isSelfMember === true ? " choice-pill--active" : ""}`}
            onClick={() => {
              setIsSelfMember(true);
              setError("");
            }}
            type="button"
          >
            Yes
          </button>
          <button
            aria-pressed={isSelfMember === false}
            className={`choice-pill${isSelfMember === false ? " choice-pill--active" : ""}`}
            onClick={() => {
              setIsSelfMember(false);
              setError("");
            }}
            type="button"
          >
            No
          </button>
        </div>

        {isSelfMember === false && (
          <div className="contact-jamat-box" role="status">
            <strong>Please contact Jamat</strong>
            <p>
              New Jamat memberships and registration numbers are issued by the
              office first. Please contact the Bombay Halai Memon Jamat office
              to obtain your membership number before completing this form.
            </p>
          </div>
        )}

        {isSelfMember === true && (
          <div className="question-window">
            <div className="registration-grid">
              <div className="field-group registration-field--full">
                <label className="field-group__label" htmlFor="self-member-no">
                  Membership No.
                </label>
                <MembershipSearchInput
                  id="self-member-no"
                  isDemoMode={isDemoMode}
                  onChange={(next) => {
                    setSelfMemberNumber(next);
                    if (claimedNoticeNumber) setClaimedNoticeNumber(null);
                  }}
                  onSelectSuggestion={handleSelfSuggestion}
                  placeholder="e.g. 1234-001-City (type part of your Reg. No. to search)"
                  required
                  value={selfMemberNumber}
                />
                <small className="field-helper">
                  Type the start of your registration number (e.g. 1234) to pick
                  your card from the directory, or enter your full newly
                  allotted Membership No. if it does not appear.
                </small>
                {claimedNoticeNumber && (
                  <div className="claimed-banner">
                    <span>
                      Membership <strong>{claimedNoticeNumber}</strong> already
                      has a password set.
                    </span>
                    <button
                      className="button button--outline button--small"
                      onClick={() => onSwitchToSignIn(claimedNoticeNumber)}
                      type="button"
                    >
                      Sign in instead
                    </button>
                  </div>
                )}
              </div>

              <label>
                Name of Member
                <input
                  onChange={(e) => setGivenName(e.target.value)}
                  placeholder="e.g. Ahmed Ali"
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
                    placeholder="Enter surname"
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
                    if (e.target.value !== "Other") {
                      setCustomEducation("");
                    }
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
                        if (option === "Single") {
                          setDependentsCount("");
                        }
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
                      if (e.target.value !== "Other") {
                        setCustomLocation("");
                      }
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
                    placeholder="Enter Karachi area"
                    required
                    value={customLocation}
                  />
                </label>
              )}

              <label className="registration-field--full">
                Home Address
                <input
                  onChange={(e) => setHomeAddress(e.target.value)}
                  placeholder="e.g. House 12, Street 4, Block A"
                  required
                  value={homeAddress}
                />
              </label>

              <label className="registration-field--full">
                Cell Phone No.
                <input
                  onChange={(e) => setCellPhone(e.target.value)}
                  placeholder="e.g. 0300-0000000"
                  required
                  type="tel"
                  value={cellPhone}
                />
              </label>
            </div>
          </div>
        )}
      </fieldset>

      {isSelfMember === true && (
        <>
          {/* Question 2: Father */}
          <fieldset className="question-box">
            <legend>2. Is your father a member of the Jamat?</legend>
            <div className="choice-row">
              <button
                aria-pressed={isFatherMember === true}
                className={`choice-pill${isFatherMember === true ? " choice-pill--active" : ""}`}
                onClick={() => setIsFatherMember(true)}
                type="button"
              >
                Yes
              </button>
              <button
                aria-pressed={isFatherMember === false}
                className={`choice-pill${isFatherMember === false ? " choice-pill--active" : ""}`}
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

            {isFatherMember && (
              <div className="question-window">
                <div className="registration-grid">
                  <label className="registration-field--full">
                    Father&apos;s Name
                    <input
                      onChange={(e) => setFatherName(e.target.value)}
                      placeholder="e.g. Ali Hasan"
                      required
                      value={fatherName}
                    />
                  </label>
                </div>

                <div className="question-sub">
                  <span>Is your father alive or deceased?</span>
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
                </div>

                {isFatherAlive === false && (
                  <div className="question-sub">
                    <span>Is your father&apos;s membership # replaced?</span>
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
                  <span>Do you have your father&apos;s Membership No.?</span>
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
                  <div className="field-group">
                    <label
                      className="field-group__label"
                      htmlFor="father-member-no"
                    >
                      {isFatherAlive === false &&
                      fatherMembershipReplaced === true
                        ? "Father's Replaced Membership No."
                        : "Father's Membership No."}
                    </label>
                    <MembershipSearchInput
                      id="father-member-no"
                      isDemoMode={isDemoMode}
                      onChange={setFatherMemberNumber}
                      onSelectSuggestion={handleFatherSuggestion}
                      placeholder="e.g. 1234-001-City"
                      required
                      value={fatherMemberNumber}
                    />
                  </div>
                )}
              </div>
            )}
          </fieldset>

          {/* Question 3: Grandfather */}
          <fieldset className="question-box">
            <legend>3. Is your grandfather a member of the Jamat?</legend>
            <div className="choice-row">
              <button
                aria-pressed={isGrandfatherMember === true}
                className={`choice-pill${isGrandfatherMember === true ? " choice-pill--active" : ""}`}
                onClick={() => setIsGrandfatherMember(true)}
                type="button"
              >
                Yes
              </button>
              <button
                aria-pressed={isGrandfatherMember === false}
                className={`choice-pill${isGrandfatherMember === false ? " choice-pill--active" : ""}`}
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

            {isGrandfatherMember && (
              <div className="question-window">
                <div className="registration-grid">
                  <label className="registration-field--full">
                    Grandfather&apos;s Name
                    <input
                      onChange={(e) => setGrandfatherName(e.target.value)}
                      placeholder="e.g. Hasan Raza"
                      required
                      value={grandfatherName}
                    />
                  </label>
                </div>

                <div className="question-sub">
                  <span>Is your grandfather alive or deceased?</span>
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
                </div>

                {isGrandfatherAlive === false && (
                  <div className="question-sub">
                    <span>
                      Is your grandfather&apos;s membership # replaced?
                    </span>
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
                        aria-pressed={grandfatherMembershipReplaced === false}
                        className={`choice-pill${grandfatherMembershipReplaced === false ? " choice-pill--active" : ""}`}
                        onClick={() => setGrandfatherMembershipReplaced(false)}
                        type="button"
                      >
                        No
                      </button>
                    </div>
                  </div>
                )}

                <div className="question-sub">
                  <span>
                    Do you have your grandfather&apos;s Membership No.?
                  </span>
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
                  <div className="field-group">
                    <label
                      className="field-group__label"
                      htmlFor="grandfather-member-no"
                    >
                      {isGrandfatherAlive === false &&
                      grandfatherMembershipReplaced === true
                        ? "Grandfather's Replaced Membership No."
                        : "Grandfather's Membership No."}
                    </label>
                    <MembershipSearchInput
                      id="grandfather-member-no"
                      isDemoMode={isDemoMode}
                      onChange={setGrandfatherMemberNumber}
                      onSelectSuggestion={handleGrandfatherSuggestion}
                      placeholder="e.g. 1234-001-City"
                      required
                      value={grandfatherMemberNumber}
                    />
                  </div>
                )}
              </div>
            )}
          </fieldset>

          {/* Account Password Setup */}
          <fieldset className="question-box">
            <legend>4. Set your account password</legend>
            <p className="field-helper">
              Set a password so you can sign in anytime to view, update, and
              edit your member details.
            </p>
            <div className="registration-grid">
              <label>
                Create Password
                <input
                  autoComplete="new-password"
                  minLength={8}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
              </label>
              <label>
                Confirm Password
                <input
                  autoComplete="new-password"
                  minLength={8}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                />
              </label>
            </div>
            <label className="password-toggle">
              <input
                checked={showPassword}
                onChange={(e) => setShowPassword(e.target.checked)}
                type="checkbox"
              />
              <span>Show passwords</span>
            </label>
          </fieldset>

          <div className="registration-actions">
            <button
              className="button button--primary button--full"
              disabled={busy}
              type="submit"
            >
              {busy
                ? "Saving details & creating password…"
                : "Save details & set password"}{" "}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </>
      )}
    </form>
  );
}
