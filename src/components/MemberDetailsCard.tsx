"use client";

import {
  formatGender,
  formatMemberDate,
  isPlaceholderMemberNumber,
  parseMembershipNumberParts,
  type Member,
} from "@/lib/family-tree";

type MemberDetailsCardProps = {
  member: Member;
  familyCode?: string;
  resolvedFatherName?: string;
  isRootMember: boolean;
  rootMemberLabel: string;
  totalMembers: number;
  totalGenerations: number;
  onResetToRoot: () => void;
};

export function MemberDetailsCard({
  member,
  familyCode,
  resolvedFatherName,
  isRootMember,
  rootMemberLabel,
  totalMembers,
  totalGenerations,
  onResetToRoot,
}: MemberDetailsCardProps) {
  const safeGiven = member.given_name?.trim() || "Member";
  const safeFamily = member.family_name?.trim() || "";
  const initials = `${safeGiven.charAt(0)}${safeFamily.charAt(0) || safeGiven.charAt(1) || ""}`.toUpperCase();
  const displayNumber = isPlaceholderMemberNumber(member.member_number)
    ? null
    : member.member_number;
  const parsed = parseMembershipNumberParts(displayNumber);
  const regNo = member.reg_no || parsed.regNo;
  const cardNo = member.card_no || parsed.cardNo;
  const nativePlace = member.city || parsed.nativePlace;
  const fatherName = member.father_name || resolvedFatherName || null;

  return (
    <section className="member-details" aria-label="Selected member details">
      <div className="member-details__header">
        <div className="member-details__identity">
          <span className="member-details__avatar" aria-hidden="true">
            {initials}
          </span>
          <div>
            <span className="eyebrow">
              {isRootMember ? "LOOKUP RECORD" : "SELECTED FAMILY MEMBER"}
              {familyCode ? ` · ${familyCode}` : ""}
            </span>
            <h2>
              {[safeGiven, safeFamily].filter(Boolean).join(" ")}
            </h2>
            <p className="member-details__subtitle">
              {displayNumber ? (
                <>
                  Membership number <strong>{displayNumber}</strong>
                </>
              ) : (
                <>Membership number not assigned yet</>
              )}
              {!isRootMember && rootMemberLabel ? (
                <> · Connected to {rootMemberLabel}</>
              ) : null}
            </p>
          </div>
        </div>
        <div className="member-details__actions">
          <span className="heading-badge">
            <span aria-hidden="true">✦</span> {totalMembers}{" "}
            {totalMembers === 1 ? "member" : "members"} · {totalGenerations}{" "}
            {totalGenerations === 1 ? "generation" : "generations"}
          </span>
          {!isRootMember && (
            <button
              className="button button--outline button--small"
              onClick={onResetToRoot}
              type="button"
            >
              Back to {rootMemberLabel}
            </button>
          )}
        </div>
      </div>

      <dl className="member-details__grid">
        {familyCode && (
          <div className="member-details__item">
            <dt>Family Code</dt>
            <dd>{familyCode}</dd>
          </div>
        )}
        <div className="member-details__item">
          <dt>Membership number</dt>
          <dd>{displayNumber || "Not assigned"}</dd>
        </div>
        {regNo && (
          <div className="member-details__item">
            <dt>Reg. No.</dt>
            <dd>{regNo}</dd>
          </div>
        )}
        {cardNo && (
          <div className="member-details__item">
            <dt>Card No.</dt>
            <dd>{cardNo}</dd>
          </div>
        )}
        <div className="member-details__item">
          <dt>Full name</dt>
          <dd>
            {member.given_name} {member.family_name}
          </dd>
        </div>
        {fatherName && (
          <div className="member-details__item">
            <dt>Father&apos;s name</dt>
            <dd>{fatherName}</dd>
          </div>
        )}
        <div className="member-details__item">
          <dt>Native Place</dt>
          <dd>{nativePlace || "Not recorded"}</dd>
        </div>
        <div className="member-details__item">
          <dt>Gender</dt>
          <dd>{formatGender(member.gender)}</dd>
        </div>
        <div className="member-details__item">
          <dt>Date of birth</dt>
          <dd>{formatMemberDate(member.date_of_birth)}</dd>
        </div>
        {(member.date_of_death || member.is_alive === false) && (
          <div className="member-details__item">
            <dt>Status</dt>
            <dd>
              {member.date_of_death
                ? `Deceased (${formatMemberDate(member.date_of_death)})`
                : "Deceased"}
            </dd>
          </div>
        )}
        {member.replaced_member_number && (
          <div className="member-details__item">
            <dt>Replaced father #</dt>
            <dd>{member.replaced_member_number}</dd>
          </div>
        )}
        {member.primary_phone && (
          <div className="member-details__item">
            <dt>Primary phone</dt>
            <dd>{member.primary_phone}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
