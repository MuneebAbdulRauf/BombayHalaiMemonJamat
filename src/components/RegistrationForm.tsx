"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  DEFAULT_SURNAMES,
  DEPENDENTS_OPTIONS,
  EDUCATION_OPTIONS,
  KARACHI_AREA_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  PROFESSION_OPTIONS,
} from "@/lib/jamat-options";

export type Phase1SubmissionSummary = {
  isSelfMember: boolean;
  memberNumber: string | null;
  givenName: string;
  familyName: string;
  dateOfBirth: string | null;
  education: string | null;
  profession: string | null;
  maritalStatus: string | null;
  dependentsCount: number | null;
  homeAddress: string | null;
  location: string | null;
  cellPhone: string | null;
  isFatherMember: boolean;
  fatherName: string | null;
  isFatherAlive: boolean | null;
  fatherMembershipReplaced: boolean | null;
  fatherMemberNumber: string | null;
  isGrandfatherMember: boolean;
  grandfatherName: string | null;
  grandfatherMemberNumber: string | null;
};

export type RegistrationResult = {
  mode: "supabase" | "demo";
  matchedExisting: boolean;
  extendedSchema?: boolean;
  submitted: Phase1SubmissionSummary;
};

export type DemoSubmitPayload = {
  isSelfMember: boolean;
  selfMemberNumber: string;
  givenName: string;
  dateOfBirth: string;
  familyName: string;
  education: string;
  profession: string;
  maritalStatus: string;
  dependentsCount: string;
  homeAddress: string;
  location: string;
  cellPhone: string;
  isFatherMember: boolean;
  fatherName: string;
  isFatherAlive: boolean | null;
  fatherMembershipReplaced: boolean | null;
  fatherMemberNumber: string;
  isGrandfatherMember: boolean;
  grandfatherName: string;
  grandfatherMemberNumber: string;
};

type RegistrationFormProps = {
  isDemoMode: boolean;
  onSuccess: (result: RegistrationResult) => void;
  onDemoRegister?: (payload: DemoSubmitPayload) => void;
};

export function RegistrationForm({
  isDemoMode,
  onSuccess,
  onDemoRegister,
}: RegistrationFormProps) {
  // Question 1: R U the member of Jamat?
  const [isSelfMember, setIsSelfMember] = useState<boolean>(true);
  const [selfMemberNumber, setSelfMemberNumber] = useState("");
  const [givenName, setGivenName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [surnameOptions, setSurnameOptions] = useState<string[]>(DEFAULT_SURNAMES);
  const [selectedSurname, setSelectedSurname] = useState("");
  const [customSurname, setCustomSurname] = useState("");
  const [education, setEducation] = useState("");
  const [profession, setProfession] = useState<"" | "Service" | "Business">("");
  const [maritalStatus, setMaritalStatus] = useState<"" | "Married" | "Single">("");
  const [dependentsCount, setDependentsCount] = useState("");
  const [homeAddress, setHomeAddress] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [customLocation, setCustomLocation] = useState("");
  const [cellPhone, setCellPhone] = useState("");

  // Question 2: R your father is the member of jamat?
  const [isFatherMember, setIsFatherMember] = useState<boolean>(false);
  const [isFatherAlive, setIsFatherAlive] = useState<boolean | null>(null);
  const [fatherMembershipReplaced, setFatherMembershipReplaced] =
    useState<boolean | null>(null);
  const [fatherName, setFatherName] = useState("");
  const [fatherMemberNumber, setFatherMemberNumber] = useState("");

  // Question 3: R your grand father is the member of jamat?
  const [isGrandfatherMember, setIsGrandfatherMember] = useState<boolean>(false);
  const [grandfatherName, setGrandfatherName] = useState("");
  const [grandfatherMemberNumber, setGrandfatherMemberNumber] = useState("");

  const [checkHint, setCheckHint] = useState<Record<string, string>>({});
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

  async function verifyMembershipNumberExists(
    key: "self" | "father" | "grandfather",
    numberToCheck: string,
  ) {
    const trimmed = numberToCheck.trim();
    if (!trimmed) {
      setCheckHint((prev) => ({
        ...prev,
        [key]: "Enter a membership number first to check.",
      }));
      return;
    }

    setCheckHint((prev) => ({ ...prev, [key]: "Checking registry…" }));
    try {
      const response = await fetch("/api/members/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ memberNumber: trimmed, checkOnly: true }),
      });
      const payload = (await response.json()) as {
        exists?: boolean;
        error?: string;
      };
      if (!response.ok) {
        setCheckHint((prev) => ({
          ...prev,
          [key]: payload.error ?? "Unable to check right now.",
        }));
        return;
      }

      setCheckHint((prev) => ({
        ...prev,
        [key]: payload.exists
          ? key === "self"
            ? "Membership # matched in Jamat directory — submitting will update this record."
            : "Membership # matched in Jamat directory."
          : key === "self"
            ? "Membership # not found yet — submitting will create a new record."
            : "Membership # not found yet — a new lineage entry will be added on submit.",
      }));
    } catch {
      setCheckHint((prev) => ({
        ...prev,
        [key]: "Unable to check membership number right now.",
      }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const resolvedSurname =
      selectedSurname === "__OTHER__"
        ? customSurname.trim()
        : selectedSurname.trim();
    const resolvedLocation =
      selectedLocation === "Other"
        ? customLocation.trim() || "Other"
        : selectedLocation.trim();

    if (isSelfMember && !selfMemberNumber.trim()) {
      setError("Please enter your Membership No. for Question 1.");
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
    if (!education.trim()) {
      setError("Please select Education.");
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
    if (!homeAddress.trim()) {
      setError("Please enter Home Address.");
      return;
    }
    if (!resolvedLocation) {
      setError("Please select Location (Karachi Area).");
      return;
    }
    if (!cellPhone.trim()) {
      setError("Please enter Cell Phone No.");
      return;
    }

    if (isFatherMember) {
      if (isFatherAlive === null) {
        setError("Please choose whether your father is Alive or Deceased in Question 2.");
        return;
      }
      if (isFatherAlive === false && fatherMembershipReplaced === null) {
        setError(
          "Please choose whether your father's membership # was replaced in Question 2.",
        );
        return;
      }
      if (!fatherName.trim()) {
        setError("Please enter your Father's Name in Question 2.");
        return;
      }
      if (
        (isFatherAlive || fatherMembershipReplaced === true) &&
        !fatherMemberNumber.trim()
      ) {
        setError("Please enter your father's Membership No. in Question 2.");
        return;
      }
    }

    if (isGrandfatherMember && !grandfatherName.trim()) {
      setError("Please enter your Grandfather's Name in Question 3.");
      return;
    }

    const payload: DemoSubmitPayload = {
      isSelfMember,
      selfMemberNumber: isSelfMember ? selfMemberNumber.trim() : "",
      givenName: givenName.trim(),
      dateOfBirth: dateOfBirth.trim(),
      familyName: resolvedSurname,
      education: education.trim(),
      profession,
      maritalStatus,
      dependentsCount: maritalStatus === "Married" ? dependentsCount : "",
      homeAddress: homeAddress.trim(),
      location: resolvedLocation,
      cellPhone: cellPhone.trim(),
      isFatherMember,
      fatherName: isFatherMember ? fatherName.trim() : "",
      isFatherAlive: isFatherMember ? isFatherAlive : null,
      fatherMembershipReplaced:
        isFatherMember && isFatherAlive === false
          ? fatherMembershipReplaced
          : null,
      fatherMemberNumber: isFatherMember ? fatherMemberNumber.trim() : "",
      isGrandfatherMember,
      grandfatherName: isGrandfatherMember ? grandfatherName.trim() : "",
      grandfatherMemberNumber: isGrandfatherMember
        ? grandfatherMemberNumber.trim()
        : "",
    };

    if (isDemoMode && onDemoRegister) {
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

      const result = (await response.json()) as RegistrationResult & {
        error?: string;
      };

      if (!response.ok || !result.submitted) {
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

  const showFatherFields =
    isFatherMember &&
    (isFatherAlive === true ||
      (isFatherAlive === false && fatherMembershipReplaced !== null));

  return (
    <form className="registration-form" onSubmit={handleSubmit}>
      <div className="auth-card__top">
        <span className="eyebrow">PHASE 1 · MEMBER DIRECTORY UPDATE</span>
        <h2>Member information &amp; lineage form</h2>
        <p>
          Complete your details below. Existing Jamat members are matched by
          Membership No. to update their record, and new members are added
          directly to the directory.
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
            aria-pressed={isSelfMember}
            className={`choice-pill${isSelfMember ? " choice-pill--active" : ""}`}
            onClick={() => {
              setIsSelfMember(true);
              setCheckHint((prev) => ({ ...prev, self: "" }));
            }}
            type="button"
          >
            Yes (Existing Member)
          </button>
          <button
            aria-pressed={!isSelfMember}
            className={`choice-pill${!isSelfMember ? " choice-pill--active" : ""}`}
            onClick={() => {
              setIsSelfMember(false);
              setSelfMemberNumber("");
              setCheckHint((prev) => ({ ...prev, self: "" }));
            }}
            type="button"
          >
            No (New Member)
          </button>
        </div>

        <div className="question-window">
          <div className="registration-grid">
            {isSelfMember && (
              <label className="registration-field--full">
                Membership No.
                <div className="input-with-action">
                  <input
                    onChange={(e) => {
                      setSelfMemberNumber(e.target.value);
                      if (checkHint.self) {
                        setCheckHint((prev) => ({ ...prev, self: "" }));
                      }
                    }}
                    placeholder="e.g. 0727-043-Datha or 0127-127-Savar Kundla"
                    required={isSelfMember}
                    value={selfMemberNumber}
                  />
                  <button
                    className="button button--outline button--small"
                    onClick={() =>
                      verifyMembershipNumberExists("self", selfMemberNumber)
                    }
                    type="button"
                  >
                    Check #
                  </button>
                </div>
                {checkHint.self && (
                  <small className="question-hint">{checkHint.self}</small>
                )}
              </label>
            )}

            <label>
              Name of Member
              <input
                onChange={(e) => setGivenName(e.target.value)}
                placeholder="e.g. Muhammad Asif"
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
                onChange={(e) => setEducation(e.target.value)}
                required
                value={education}
              >
                <option value="">Select education…</option>
                {EDUCATION_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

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

            <label className="registration-field--full">
              Home Address
              <input
                onChange={(e) => setHomeAddress(e.target.value)}
                placeholder="House / Flat #, Street, Block / Sector"
                required
                value={homeAddress}
              />
            </label>

            <label>
              Location (Karachi Area)
              <select
                onChange={(e) => setSelectedLocation(e.target.value)}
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

            {selectedLocation === "Other" && (
              <label>
                Specify Area / City
                <input
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder="Enter area or city"
                  required
                  value={customLocation}
                />
              </label>
            )}

            <label>
              Cell Phone No.
              <input
                onChange={(e) => setCellPhone(e.target.value)}
                placeholder="e.g. 0300-1234567 or +923001234567"
                required
                type="tel"
                value={cellPhone}
              />
            </label>
          </div>
        </div>
      </fieldset>

      {/* Question 2 */}
      <fieldset className="question-box">
        <legend>2. Is your father a member of the Jamat?</legend>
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
              setFatherName("");
              setFatherMemberNumber("");
              setCheckHint((prev) => ({ ...prev, father: "" }));
            }}
            type="button"
          >
            No
          </button>
        </div>

        {isFatherMember && (
          <div className="question-window">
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

            {showFatherFields && (
              <div className="registration-grid">
                <label>
                  Father&apos;s Name
                  <input
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder="e.g. Qasim Suleman"
                    required
                    value={fatherName}
                  />
                </label>
                <label>
                  {isFatherAlive === false && fatherMembershipReplaced === true ? (
                    "Replaced Membership No."
                  ) : isFatherAlive === false ? (
                    <span>
                      Father&apos;s Membership No.{" "}
                      <span className="optional">(if known)</span>
                    </span>
                  ) : (
                    "Father's Membership No."
                  )}
                  <div className="input-with-action">
                    <input
                      onChange={(e) => {
                        setFatherMemberNumber(e.target.value);
                        if (checkHint.father) {
                          setCheckHint((prev) => ({ ...prev, father: "" }));
                        }
                      }}
                      placeholder="e.g. 0727-043-Datha"
                      required={
                        isFatherAlive === true || fatherMembershipReplaced === true
                      }
                      value={fatherMemberNumber}
                    />
                    <button
                      className="button button--outline button--small"
                      onClick={() =>
                        verifyMembershipNumberExists("father", fatherMemberNumber)
                      }
                      type="button"
                    >
                      Check #
                    </button>
                  </div>
                </label>
              </div>
            )}
            {checkHint.father && (
              <p className="question-hint">{checkHint.father}</p>
            )}
          </div>
        )}
      </fieldset>

      {/* Question 3 */}
      <fieldset className="question-box">
        <legend>3. Is your grandfather a member of the Jamat?</legend>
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
              setGrandfatherName("");
              setGrandfatherMemberNumber("");
              setCheckHint((prev) => ({ ...prev, grandfather: "" }));
            }}
            type="button"
          >
            No
          </button>
        </div>

        {isGrandfatherMember && (
          <div className="question-window">
            <div className="registration-grid">
              <label>
                Grandfather&apos;s Name
                <input
                  onChange={(e) => setGrandfatherName(e.target.value)}
                  placeholder="e.g. Suleman Haji Moosa"
                  required
                  value={grandfatherName}
                />
              </label>
              <label>
                <span>
                  Grandfather&apos;s Membership No.{" "}
                  <span className="optional">(if known)</span>
                </span>
                <div className="input-with-action">
                  <input
                    onChange={(e) => {
                      setGrandfatherMemberNumber(e.target.value);
                      if (checkHint.grandfather) {
                        setCheckHint((prev) => ({ ...prev, grandfather: "" }));
                      }
                    }}
                    placeholder="e.g. 0101-010-Datha"
                    value={grandfatherMemberNumber}
                  />
                  <button
                    className="button button--outline button--small"
                    onClick={() =>
                      verifyMembershipNumberExists(
                        "grandfather",
                        grandfatherMemberNumber,
                      )
                    }
                    type="button"
                  >
                    Check #
                  </button>
                </div>
              </label>
            </div>
            {checkHint.grandfather && (
              <p className="question-hint">{checkHint.grandfather}</p>
            )}
          </div>
        )}
      </fieldset>

      <div className="registration-actions">
        <button
          className="button button--primary button--full"
          disabled={busy}
          type="submit"
        >
          {busy ? "Saving member record…" : "Submit & update directory"}{" "}
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </form>
  );
}
