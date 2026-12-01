"use client";

import type { FamilyTreeTableRow, Member } from "@/lib/family-tree";

type FamilyTreeTableProps = {
  rows: FamilyTreeTableRow[];
  unlinkedRows?: FamilyTreeTableRow[];
  selectedMember: Member | null;
  selectedMemberId: string;
  canQuickLink?: boolean;
  hasLinkedFather?: boolean;
  linkingId?: string | null;
  onSelectMember: (memberId: string) => void;
  onQuickLink?: (
    targetMember: Member,
    role: "as-father" | "as-child" | "as-sibling",
  ) => void;
  onToggleLinkPanel?: () => void;
};

export function FamilyTreeTable({
  rows,
  unlinkedRows = [],
  selectedMember,
  selectedMemberId,
  canQuickLink = false,
  hasLinkedFather = false,
  linkingId = null,
  onSelectMember,
  onQuickLink,
  onToggleLinkPanel,
}: FamilyTreeTableProps) {
  const combinedRows = [...rows, ...unlinkedRows];
  if (combinedRows.length === 0) {
    return null;
  }

  const selectedLabel = selectedMember
    ? selectedMember.given_name || "selected member"
    : "selected member";

  return (
    <section
      className="relationship-table-card"
      aria-label="Family tree relationship table"
    >
      <div className="relationship-table-card__head">
        <div>
          <span className="eyebrow">FAMILY TREE RELATIONSHIP TABLE</span>
          <h2>Lineage &amp; membership register</h2>
        </div>
        <div className="relationship-table-card__actions">
          <span className="heading-badge">
            <span aria-hidden="true">✦</span> {rows.length} linked ·{" "}
            {unlinkedRows.length > 0
              ? `${unlinkedRows.length} in directory`
              : `${combinedRows.length} ${combinedRows.length === 1 ? "row" : "rows"}`}
          </span>
          {onToggleLinkPanel && (
            <button
              className="button button--outline button--small"
              onClick={onToggleLinkPanel}
              type="button"
            >
              + Link family member
            </button>
          )}
        </div>
      </div>

      <div className="relationship-table-scroll">
        <table className="relationship-table">
          <thead>
            <tr>
              <th scope="col">Family Code</th>
              <th scope="col">Reg. No.</th>
              <th scope="col">Card No.</th>
              <th scope="col">Native Place</th>
              <th scope="col">Membership No.</th>
              <th scope="col">Surname</th>
              <th scope="col">Name</th>
              <th scope="col">Father&apos;s Name</th>
              {canQuickLink && <th scope="col">Family Link</th>}
            </tr>
          </thead>
          <tbody>
            {combinedRows.map((row) => {
              const isSelected = row.member.id === selectedMemberId;
              const isLinked = row.isLinked !== false;
              const isBusy = linkingId === row.member.id;

              return (
                <tr
                  key={row.member.id}
                  className={
                    isSelected
                      ? "relationship-table__row--selected"
                      : !isLinked
                        ? "relationship-table__row--unlinked"
                        : ""
                  }
                >
                  <td className="relationship-table__code">
                    {isLinked ? (
                      <span
                        style={{
                          paddingLeft: `${Math.min(row.depth, 5) * 14}px`,
                        }}
                      >
                        {row.depth > 0 && (
                          <span
                            className="relationship-table__branch"
                            aria-hidden="true"
                          >
                            └{" "}
                          </span>
                        )}
                        <strong>{row.familyCode}</strong>
                      </span>
                    ) : (
                      <span className="relationship-table__badge relationship-table__badge--unlinked">
                        Directory
                      </span>
                    )}
                  </td>
                  <td>{row.regNo || "—"}</td>
                  <td>{row.cardNo || "—"}</td>
                  <td>{row.nativePlace || "—"}</td>
                  <td>
                    <span className="relationship-table__member-no">
                      {row.membershipNo ? (
                        <span>{row.membershipNo}</span>
                      ) : (
                        <span className="relationship-table__muted">
                          Not assigned
                        </span>
                      )}
                      {row.replacedMemberNumber && (
                        <span className="relationship-table__badge">
                          Replaced
                        </span>
                      )}
                    </span>
                  </td>
                  <td>{row.surname || "—"}</td>
                  <td>
                    <button
                      className="relationship-table__name-btn"
                      onClick={() => onSelectMember(row.member.id)}
                      type="button"
                    >
                      {row.name || "Member"}
                      {!row.isAlive && (
                        <span className="relationship-table__badge relationship-table__badge--deceased">
                          Late
                        </span>
                      )}
                    </button>
                  </td>
                  <td>{row.fatherName || "—"}</td>
                  {canQuickLink && (
                    <td>
                      {!isLinked && onQuickLink && row.member.id !== selectedMemberId ? (
                        <div className="relationship-table__link-actions">
                          <button
                            className="button button--outline button--tiny"
                            disabled={Boolean(linkingId)}
                            onClick={() => onQuickLink(row.member, "as-father")}
                            title={`Link ${row.name} as Father of ${selectedLabel}`}
                            type="button"
                          >
                            {isBusy ? "Saving…" : "Set Father"}
                          </button>
                          <button
                            className="button button--outline button--tiny"
                            disabled={Boolean(linkingId)}
                            onClick={() => onQuickLink(row.member, "as-child")}
                            title={`Link ${row.name} as Child of ${selectedLabel}`}
                            type="button"
                          >
                            Set Child
                          </button>
                          {hasLinkedFather && (
                            <button
                              className="button button--outline button--tiny"
                              disabled={Boolean(linkingId)}
                              onClick={() =>
                                onQuickLink(row.member, "as-sibling")
                              }
                              title={`Link ${row.name} under the same father as ${selectedLabel}`}
                              type="button"
                            >
                              Set Sibling
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="relationship-table__muted">
                          {isLinked ? "Linked" : "Selected"}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
