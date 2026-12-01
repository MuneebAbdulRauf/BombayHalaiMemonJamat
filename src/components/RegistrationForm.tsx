"use client";

import { useState, type FormEvent } from "react";
import type { Member, Post, Relationship } from "@/lib/family-tree";

export type RegistrationResult = {
  mode: "supabase" | "demo";
  member: Member;
  members: Member[];
  sameFamilyMembers?: Member[];
  relationships: Relationship[];
  totalRelationshipsInDb?: number;
  posts: Post[];
  extendedSchema?: boolean;
};

type RegistrationFormProps = {
  isDemoMode: boolean;
  onSuccess: (result: RegistrationResult) => void;
  onCancel?: () => void;
  onDemoRegister?: (payload: {
    givenName: string;
    familyName: string;
    nativePlace: string;
    regNo: string;
    cardNo: string;
    membershipNumber: string;
    gender: string;
    dateOfBirth: string;
    phone: string;
    isSelfMember: boolean;
    selfMemberNumber: string;
    isFatherMember: boolean;
    fatherName: string;
    isFatherAlive: boolean | null;
    fatherMembershipReplaced: boolean;
    fatherMemberNumber: string;
    isGrandfatherMember: boolean;
    grandfatherName: string;
    grandfatherMemberNumber: string;
  }) => void;
};

export function RegistrationForm({
  isDemoMode,
  onSuccess,
  onCancel,
  onDemoRegister,
}: RegistrationFormProps) {
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [nativePlace, setNativePlace] = useState("");
  const [regNo, setRegNo] = useState("");
  const [cardNo, setCardNo] = useState("");
  const [membershipNumber, setMembershipNumber] = useState("");
  const [gender, setGender] = useState("male");
  const [phone, setPhone] = useState("");

  // Question 1: R U the member of Jamat?
  const [isSelfMember, setIsSelfMember] = useState<boolean>(false);
  const [selfMemberNumber, setSelfMemberNumber] = useState("");

  // Question 2: R your father is the member of jamat?
  const [isFatherMember, setIsFatherMember] = useState<boolean>(false);
  const [fatherName, setFatherName] = useState("");
  const [isFatherAlive, setIsFatherAlive] = useState<boolean | null>(null);
  const [fatherMembershipReplaced, setFatherMembershipReplaced] =
    useState<boolean>(false);
  const [fatherMemberNumber, setFatherMemberNumber] = useState("");

  // Question 3: R your grand father is the member of jamat?
  const [isGrandfatherMember, setIsGrandfatherMember] = useState<boolean>(false);
  const [grandfatherName, setGrandfatherName] = useState("");
  const [grandfatherMemberNumber, setGrandfatherMemberNumber] = useState("");

  const [lookupHint, setLookupHint] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const composedSuggestion =
    regNo.trim() && cardNo.trim() && nativePlace.trim()
      ? `${regNo.trim()}-${cardNo.trim()}-${nativePlace.trim()}`
      : "";

  async function verifyExistingMember(
    key: "self" | "father" | "grandfather",
    numberToCheck: string,
  ) {
    const trimmed = numberToCheck.trim();
    if (!trimmed) {
      setLookupHint((prev) => ({
        ...prev,
        [key]: "Enter a membership number first to check.",
      }));
      return;
    }

    setLookupHint((prev) => ({ ...prev, [key]: "Checking…" }));
    try {
      const response = await fetch("/api/members/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ memberNumber: trimmed }),
      });
      const payload = (await response.json()) as {
        member?: Member;
        error?: string;
      };
      if (!response.ok || !payload.member) {
        setLookupHint((prev) => ({
          ...prev,
          [key]: payload.error ?? "Not found in members table.",
        }));
        return;
      }

      const found = payload.member;
      setLookupHint((prev) => ({
        ...prev,
        [key]: `Found: ${found.given_name} ${found.family_name}${found.city ? ` (${found.city})` : ""}`,
      }));

      if (key === "self") {
        if (!givenName && found.given_name) setGivenName(found.given_name);
        if (!familyName && found.family_name) setFamilyName(found.family_name);
        if (!nativePlace && found.city) setNativePlace(found.city);
        if (!membershipNumber && found.member_number) {
          setMembershipNumber(found.member_number);
        }
        if (found.reg_no && !regNo) setRegNo(found.reg_no);
        if (found.card_no && !cardNo) setCardNo(found.card_no);
        if (found.primary_phone && !phone) setPhone(found.primary_phone);
      } else if (key === "father") {
        if (!fatherName && found.given_name) setFatherName(found.given_name);
        if (!familyName && found.family_name) setFamilyName(found.family_name);
        if (!nativePlace && found.city) setNativePlace(found.city);
      } else if (key === "grandfather") {
        if (!grandfatherName && found.given_name) setGrandfatherName(found.given_name);
        if (!familyName && found.family_name) setFamilyName(found.family_name);
      }
    } catch {
      setLookupHint((prev) => ({
        ...prev,
        [key]: "Unable to verify right now.",
      }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!givenName.trim() || !familyName.trim()) {
      setError("Please enter Name and Surname.");
      return;
    }

    if (isSelfMember && !selfMemberNumber.trim()) {
      setError("Please enter your Jamat Membership No. for Question 1.");
      return;
    }

    if (isFatherMember) {
      if (!fatherName.trim()) {
        setError("Please enter your Father's Name for Question 2.");
        return;
      }
      if (isFatherAlive === null) {
        setError("Please choose whether your father is Alive or Deceased in Question 2.");
        return;
      }
      if ((isFatherAlive || fatherMembershipReplaced) && !fatherMemberNumber.trim()) {
        setError("Please enter your father's Membership No. for Question 2.");
        return;
      }
    }

    if (isGrandfatherMember && !grandfatherName.trim()) {
      setError("Please enter your Grandfather's Name for Question 3.");
      return;
    }

    const effectiveMembershipNo =
      membershipNumber.trim() || composedSuggestion;

    if (isDemoMode && onDemoRegister) {
      onDemoRegister({
        givenName: givenName.trim(),
        familyName: familyName.trim(),
        nativePlace: nativePlace.trim(),
        regNo: regNo.trim(),
        cardNo: cardNo.trim(),
        membershipNumber: effectiveMembershipNo,
        gender,
        dateOfBirth: "",
        phone: phone.trim(),
        isSelfMember,
        selfMemberNumber: selfMemberNumber.trim(),
        isFatherMember,
        fatherName: fatherName.trim(),
        isFatherAlive,
        fatherMembershipReplaced,
        fatherMemberNumber: fatherMemberNumber.trim(),
        isGrandfatherMember,
        grandfatherName: grandfatherName.trim(),
        grandfatherMemberNumber: grandfatherMemberNumber.trim(),
      });
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/members/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          givenName: givenName.trim(),
          familyName: familyName.trim(),
          nativePlace: nativePlace.trim(),
          regNo: regNo.trim(),
          cardNo: cardNo.trim(),
          membershipNumber: effectiveMembershipNo,
          gender,
          dateOfBirth: "",
          phone: phone.trim(),
          isSelfMember,
          selfMemberNumber: selfMemberNumber.trim(),
          isFatherMember,
          fatherName: fatherName.trim(),
          isFatherAlive,
          fatherMembershipReplaced,
          fatherMemberNumber: fatherMemberNumber.trim(),
          isGrandfatherMember,
          grandfatherName: grandfatherName.trim(),
          grandfatherMemberNumber: grandfatherMemberNumber.trim(),
        }),
      });

      const payload = (await response.json()) as RegistrationResult & {
        error?: string;
      };

      if (!response.ok || !payload.member) {
        throw new Error(payload.error ?? "Unable to complete registration.");
      }

      onSuccess(payload);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to complete registration.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="registration-form" onSubmit={handleSubmit}>
      {onCancel && (
        <button className="back-link" onClick={onCancel} type="button">
          ← Back to membership lookup
        </button>
      )}

      <div className="auth-card__top">
        <span className="eyebrow">MEMBER REGISTRATION FORM</span>
        <h2>Register member &amp; lineage</h2>
        <p>
          Enter member details and answer the three Jamat lineage questions to
          link your record into the family tree.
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

      <div className="registration-section">
        <div className="registration-section__title">Lineage summary</div>
        <div className="registration-grid">
          <label>
            Name
            <input
              onChange={(e) => setGivenName(e.target.value)}
              placeholder="e.g. Muhammad Asif"
              required
              value={givenName}
            />
          </label>
          <label>
            Surname
            <input
              onChange={(e) => setFamilyName(e.target.value)}
              placeholder="e.g. Kasmani"
              required
              value={familyName}
            />
          </label>
          <label>
            Native Place
            <input
              onChange={(e) => setNativePlace(e.target.value)}
              placeholder="e.g. Datha or Savar Kundla"
              value={nativePlace}
            />
          </label>
          <label>
            Reg. No.
            <input
              onChange={(e) => setRegNo(e.target.value)}
              placeholder="e.g. 0727"
              value={regNo}
            />
          </label>
          <label>
            Card No.
            <input
              onChange={(e) => setCardNo(e.target.value)}
              placeholder="e.g. 043"
              value={cardNo}
            />
          </label>
          <label>
            <span>Membership No. <span className="optional">(optional)</span></span>
            <input
              onChange={(e) => setMembershipNumber(e.target.value)}
              placeholder={composedSuggestion || "e.g. 0727-043-Datha"}
              value={membershipNumber}
            />
          </label>
          <label>
            F. Name (Father&apos;s Name)
            <input
              onChange={(e) => setFatherName(e.target.value)}
              placeholder="e.g. Qasim Suleman"
              value={fatherName}
            />
          </label>
          <label>
            <span>Father Membership No. <span className="optional">(if any)</span></span>
            <input
              onChange={(e) => setFatherMemberNumber(e.target.value)}
              placeholder="e.g. 0727-043-Datha"
              value={fatherMemberNumber}
            />
          </label>
          <label>
            Grand Father Name
            <input
              onChange={(e) => setGrandfatherName(e.target.value)}
              placeholder="e.g. Suleman Haji Moosa"
              value={grandfatherName}
            />
          </label>
          <label>
            <span>Grandfather Membership No. <span className="optional">(if any)</span></span>
            <input
              onChange={(e) => setGrandfatherMemberNumber(e.target.value)}
              placeholder="e.g. 0101-010-Datha"
              value={grandfatherMemberNumber}
            />
          </label>
          <label>
            Gender
            <select
              onChange={(e) => setGender(e.target.value)}
              value={gender}
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            <span>Primary Phone <span className="optional">(optional)</span></span>
            <input
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +923001234567"
              type="tel"
              value={phone}
            />
          </label>
        </div>
      </div>

      <fieldset className="question-box">
        <legend>1. Are you a member of the Jamat?</legend>
        <div className="choice-row">
          <button
            aria-pressed={isSelfMember}
            className={`choice-pill${isSelfMember ? " choice-pill--active" : ""}`}
            onClick={() => setIsSelfMember(true)}
            type="button"
          >
            Yes
          </button>
          <button
            aria-pressed={!isSelfMember}
            className={`choice-pill${!isSelfMember ? " choice-pill--active" : ""}`}
            onClick={() => setIsSelfMember(false)}
            type="button"
          >
            No
          </button>
        </div>

        {isSelfMember && (
          <div className="question-window">
            <div className="registration-grid">
              <label>
                Your Name
                <input
                  onChange={(e) => setGivenName(e.target.value)}
                  placeholder="Your full given name"
                  required
                  value={givenName}
                />
              </label>
              <label>
                Your Membership No.
                <div className="input-with-action">
                  <input
                    onChange={(e) => setSelfMemberNumber(e.target.value)}
                    placeholder="e.g. 0727-043-Datha"
                    required
                    value={selfMemberNumber}
                  />
                  <button
                    className="button button--outline button--small"
                    onClick={() => verifyExistingMember("self", selfMemberNumber)}
                    type="button"
                  >
                    Check
                  </button>
                </div>
              </label>
            </div>
            {lookupHint.self && (
              <p className="question-hint">{lookupHint.self}</p>
            )}
          </div>
        )}
      </fieldset>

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
              setFatherMembershipReplaced(false);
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
                    setFatherMembershipReplaced(false);
                  }}
                  type="button"
                >
                  Alive
                </button>
                <button
                  aria-pressed={isFatherAlive === false}
                  className={`choice-pill${isFatherAlive === false ? " choice-pill--active" : ""}`}
                  onClick={() => setIsFatherAlive(false)}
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
                    aria-pressed={fatherMembershipReplaced}
                    className={`choice-pill${fatherMembershipReplaced ? " choice-pill--active" : ""}`}
                    onClick={() => setFatherMembershipReplaced(true)}
                    type="button"
                  >
                    Yes, replaced
                  </button>
                  <button
                    aria-pressed={!fatherMembershipReplaced}
                    className={`choice-pill${!fatherMembershipReplaced ? " choice-pill--active" : ""}`}
                    onClick={() => setFatherMembershipReplaced(false)}
                    type="button"
                  >
                    No
                  </button>
                </div>
              </div>
            )}

            {isFatherAlive !== null && (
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
                  {isFatherAlive === false && fatherMembershipReplaced
                    ? "Father's Replaced Membership No."
                    : "Father's Membership No."}
                  <div className="input-with-action">
                    <input
                      onChange={(e) => setFatherMemberNumber(e.target.value)}
                      placeholder="e.g. 0727-043-Datha"
                      required={isFatherAlive || fatherMembershipReplaced}
                      value={fatherMemberNumber}
                    />
                    <button
                      className="button button--outline button--small"
                      onClick={() =>
                        verifyExistingMember("father", fatherMemberNumber)
                      }
                      type="button"
                    >
                      Check
                    </button>
                  </div>
                </label>
              </div>
            )}
            {lookupHint.father && (
              <p className="question-hint">{lookupHint.father}</p>
            )}
          </div>
        )}
      </fieldset>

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
            onClick={() => setIsGrandfatherMember(false)}
            type="button"
          >
            No
          </button>
        </div>

        {isGrandfatherMember && (
          <div className="question-window">
            <div className="registration-grid">
              <label>
                Grandfather Name
                <input
                  onChange={(e) => setGrandfatherName(e.target.value)}
                  placeholder="e.g. Suleman Haji Moosa"
                  required
                  value={grandfatherName}
                />
              </label>
              <label>
                <span>Grandfather Membership No. <span className="optional">(if known)</span></span>
                <div className="input-with-action">
                  <input
                    onChange={(e) => setGrandfatherMemberNumber(e.target.value)}
                    placeholder="e.g. 0101-010-Datha"
                    value={grandfatherMemberNumber}
                  />
                  <button
                    className="button button--outline button--small"
                    onClick={() =>
                      verifyExistingMember(
                        "grandfather",
                        grandfatherMemberNumber,
                      )
                    }
                    type="button"
                  >
                    Check
                  </button>
                </div>
              </label>
            </div>
            {lookupHint.grandfather && (
              <p className="question-hint">{lookupHint.grandfather}</p>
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
          {busy
            ? "Saving member & building family tree…"
            : "Save member & show family tree"}{" "}
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </form>
  );
}
