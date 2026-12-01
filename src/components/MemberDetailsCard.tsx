"use client";

import { formatGender, formatMemberDate, type Member } from "@/lib/family-tree";

type MemberDetailsCardProps = {
  member: Member;
  isRootMember: boolean;
  rootMemberNumber: string;
  totalMembers: number;
  totalGenerations: number;
  onResetToRoot: () => void;
};

export function MemberDetailsCard({
  member,
  isRootMember,
  rootMemberNumber,
  totalMembers,
  totalGenerations,
  onResetToRoot,
}: MemberDetailsCardProps) {
  const initials = `${member.given_name.charAt(0)}${member.family_name.charAt(0)}`.toUpperCase();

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
            </span>
            <h2>
              {member.given_name} {member.family_name}
            </h2>
            <p className="member-details__subtitle">
              Membership number <strong>{member.member_number}</strong>
              {!isRootMember && rootMemberNumber ? (
                <> · Connected to {rootMemberNumber}</>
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
              Back to {rootMemberNumber}
            </button>
          )}
        </div>
      </div>

      <dl className="member-details__grid">
        <div className="member-details__item">
          <dt>Membership number</dt>
          <dd>{member.member_number}</dd>
        </div>
        <div className="member-details__item">
          <dt>Full name</dt>
          <dd>
            {member.given_name} {member.family_name}
          </dd>
        </div>
        <div className="member-details__item">
          <dt>Gender</dt>
          <dd>{formatGender(member.gender)}</dd>
        </div>
        <div className="member-details__item">
          <dt>Date of birth</dt>
          <dd>{formatMemberDate(member.date_of_birth)}</dd>
        </div>
        {member.date_of_death && (
          <div className="member-details__item">
            <dt>Date of death</dt>
            <dd>{formatMemberDate(member.date_of_death)}</dd>
          </div>
        )}
        <div className="member-details__item">
          <dt>City / Native place</dt>
          <dd>{member.city || "Not recorded"}</dd>
        </div>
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
