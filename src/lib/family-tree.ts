export type Member = {
  id: string;
  member_number: string | null;
  given_name: string;
  family_name: string;
  gender: string | null;
  date_of_birth: string | null;
  date_of_death: string | null;
  city: string | null;
  primary_phone?: string | null;
  family_code?: string | null;
  reg_no?: string | null;
  card_no?: string | null;
  father_name?: string | null;
  grandfather_name?: string | null;
  father_member_number?: string | null;
  grandfather_member_number?: string | null;
  is_alive?: boolean | null;
  replaced_member_number?: string | null;
  education?: string | null;
  profession?: string | null;
  marital_status?: string | null;
  dependents_count?: number | null;
  home_address?: string | null;
  location?: string | null;
  residence_city?: string | null;
  is_jamat_member?: boolean | null;
  is_grandfather_alive?: boolean | null;
  grandfather_membership_replaced?: boolean | null;
  grandfather_replaced_member_number?: string | null;
  created_at?: string;
};

export type Relationship = {
  parent_member_id: string;
  child_member_id: string;
  relationship_type: "father" | "mother" | "parent";
};

export type Post = {
  id: string;
  title: string;
  body: string;
  category: "announcement" | "opportunity" | "event";
  created_at: string;
};

export type ImmediateFamily = {
  parents: Array<{ member: Member; role: Relationship["relationship_type"] }>;
  siblings: Member[];
  children: Member[];
};

export type FamilyTreeTableRow = {
  member: Member;
  familyCode: string;
  depth: number;
  regNo: string;
  cardNo: string;
  nativePlace: string;
  membershipNo: string;
  surname: string;
  name: string;
  fatherName: string;
  isAlive: boolean;
  replacedMemberNumber: string | null;
  isLinked?: boolean;
};

export function normalizeMemberNumber(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ").toUpperCase();
  if (!trimmed || trimmed.length > 40) return null;
  if (trimmed.includes("%") || trimmed.includes("_")) return null;
  return trimmed;
}

export function normalizePhoneNumber(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/[\s()-]/g, "");
  if (!cleaned) return null;
  if (cleaned.startsWith("03") && cleaned.length === 11 && /^\d+$/.test(cleaned)) {
    return `+92${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith("92") && cleaned.length === 12 && /^\d+$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+\d{7,15}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^\d{7,15}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return cleaned;
}

export function parseMembershipNumberParts(memberNumber: string | null | undefined): {
  regNo: string | null;
  cardNo: string | null;
  nativePlace: string | null;
} {
  if (!memberNumber) return { regNo: null, cardNo: null, nativePlace: null };
  const match = memberNumber.trim().match(/^(\d+)-(\d+)-(.+)$/);
  if (!match) return { regNo: null, cardNo: null, nativePlace: null };
  return {
    regNo: match[1],
    cardNo: match[2],
    nativePlace: match[3].trim(),
  };
}

export function isPlaceholderMemberNumber(memberNumber: string | null | undefined): boolean {
  if (!memberNumber) return true;
  return memberNumber.toUpperCase().startsWith("UNASSIGNED-");
}

export function extractConnectedFamily(
  rootMemberId: string,
  allRelationships: Relationship[],
): { memberIds: string[]; relationships: Relationship[] } {
  const adjacency = new Map<string, string[]>();

  for (const rel of allRelationships) {
    const parentNeighbors = adjacency.get(rel.parent_member_id) ?? [];
    parentNeighbors.push(rel.child_member_id);
    adjacency.set(rel.parent_member_id, parentNeighbors);

    const childNeighbors = adjacency.get(rel.child_member_id) ?? [];
    childNeighbors.push(rel.parent_member_id);
    adjacency.set(rel.child_member_id, childNeighbors);
  }

  const visited = new Set<string>([rootMemberId]);
  const queue: string[] = [rootMemberId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = adjacency.get(current) ?? [];
    for (const nextId of neighbors) {
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  const relationships = allRelationships.filter(
    (rel) => visited.has(rel.parent_member_id) && visited.has(rel.child_member_id),
  );

  return {
    memberIds: [...visited],
    relationships,
  };
}

export function getGenerations(
  center: Member,
  members: Member[],
  relationships: Relationship[],
): { generations: Member[][]; centerGenerationIndex: number } {
  const byId = new Map(members.map((member) => [member.id, member]));
  const childrenByParent = new Map<string, string[]>();
  const parentsByChild = new Map<string, string[]>();

  for (const rel of relationships) {
    if (!byId.has(rel.parent_member_id) || !byId.has(rel.child_member_id)) continue;
    const children = childrenByParent.get(rel.parent_member_id) ?? [];
    children.push(rel.child_member_id);
    childrenByParent.set(rel.parent_member_id, children);

    const parents = parentsByChild.get(rel.child_member_id) ?? [];
    parents.push(rel.parent_member_id);
    parentsByChild.set(rel.child_member_id, parents);
  }

  const levelById = new Map<string, number>([[center.id, 0]]);
  const queue: string[] = [center.id];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const currentLevel = levelById.get(currentId)!;

    for (const parentId of parentsByChild.get(currentId) ?? []) {
      if (!levelById.has(parentId)) {
        levelById.set(parentId, currentLevel - 1);
        queue.push(parentId);
      }
    }

    for (const childId of childrenByParent.get(currentId) ?? []) {
      if (!levelById.has(childId)) {
        levelById.set(childId, currentLevel + 1);
        queue.push(childId);
      }
    }
  }

  for (const member of members) {
    if (!levelById.has(member.id)) {
      levelById.set(member.id, 0);
    }
  }

  const grouped = new Map<number, Member[]>();
  for (const [id, level] of levelById.entries()) {
    const member = byId.get(id);
    if (!member) continue;
    const list = grouped.get(level) ?? [];
    list.push(member);
    grouped.set(level, list);
  }

  const sortedLevels = [...grouped.keys()].sort((a, b) => a - b);
  const generations = sortedLevels.map((level) => {
    const list = grouped.get(level)!;
    return list.sort((a, b) => {
      if (a.id === center.id) return -1;
      if (b.id === center.id) return 1;
      if (a.family_code && b.family_code) {
        return compareFamilyCodes(a.family_code, b.family_code);
      }
      return `${a.given_name ?? ""} ${a.family_name ?? ""}`.localeCompare(
        `${b.given_name ?? ""} ${b.family_name ?? ""}`,
      );
    });
  });

  const centerGenerationIndex = sortedLevels.indexOf(0);
  return {
    generations,
    centerGenerationIndex: centerGenerationIndex === -1 ? 0 : centerGenerationIndex,
  };
}

export function compareFamilyCodes(a: string, b: string): number {
  const partsA = a.split("-").map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment));
  const partsB = b.split("-").map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment));
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i += 1) {
    const segA = partsA[i];
    const segB = partsB[i];
    if (segA === undefined) return -1;
    if (segB === undefined) return 1;
    if (typeof segA === "number" && typeof segB === "number") {
      if (segA !== segB) return segA - segB;
    } else {
      const cmp = String(segA).localeCompare(String(segB));
      if (cmp !== 0) return cmp;
    }
  }
  return 0;
}

export function buildFamilyTreeTableRows(
  members: Member[],
  relationships: Relationship[],
): FamilyTreeTableRow[] {
  if (members.length === 0) return [];

  const byId = new Map(members.map((member) => [member.id, member]));
  const childrenByParent = new Map<string, string[]>();
  const parentsByChild = new Map<string, Relationship[]>();

  for (const rel of relationships) {
    if (!byId.has(rel.parent_member_id) || !byId.has(rel.child_member_id)) continue;
    const children = childrenByParent.get(rel.parent_member_id) ?? [];
    if (!children.includes(rel.child_member_id)) {
      children.push(rel.child_member_id);
      childrenByParent.set(rel.parent_member_id, children);
    }

    const parents = parentsByChild.get(rel.child_member_id) ?? [];
    parents.push(rel);
    parentsByChild.set(rel.child_member_id, parents);
  }

  const sortChildren = (ids: string[]) =>
    [...ids].sort((idA, idB) => {
      const mA = byId.get(idA)!;
      const mB = byId.get(idB)!;
      if (mA.family_code && mB.family_code) {
        return compareFamilyCodes(mA.family_code, mB.family_code);
      }
      if (mA.family_code && !mB.family_code) return -1;
      if (!mA.family_code && mB.family_code) return 1;
      if (mA.date_of_birth && mB.date_of_birth && mA.date_of_birth !== mB.date_of_birth) {
        return mA.date_of_birth.localeCompare(mB.date_of_birth);
      }
      return `${mA.given_name ?? ""} ${mA.family_name ?? ""}`.localeCompare(
        `${mB.given_name ?? ""} ${mB.family_name ?? ""}`,
      );
    });

  // Identify top-level roots (members with no recorded parents in the connected set)
  const roots = members.filter((member) => !(parentsByChild.get(member.id)?.length));
  roots.sort((a, b) => {
    if (a.family_code && b.family_code) {
      return compareFamilyCodes(a.family_code, b.family_code);
    }
    if (a.family_code && !b.family_code) return -1;
    if (!a.family_code && b.family_code) return 1;
    const aChildren = (childrenByParent.get(a.id) ?? []).length;
    const bChildren = (childrenByParent.get(b.id) ?? []).length;
    if (a.gender === "male" && b.gender !== "male") return -1;
    if (b.gender === "male" && a.gender !== "male") return 1;
    if (bChildren !== aChildren) return bChildren - aChildren;
    return `${a.given_name ?? ""} ${a.family_name ?? ""}`.localeCompare(
      `${b.given_name ?? ""} ${b.family_name ?? ""}`,
    );
  });

  const rows: FamilyTreeTableRow[] = [];
  const visited = new Set<string>();
  const usedCodes = new Set<string>();

  const toRow = (member: Member, generatedCode: string): FamilyTreeTableRow => {
    const explicitCode = member.family_code?.trim();
    const code =
      explicitCode && !usedCodes.has(explicitCode) ? explicitCode : generatedCode;
    usedCodes.add(code);
    const depth = Math.max(0, code.split("-").length - 2);
    const parsed = parseMembershipNumberParts(
      isPlaceholderMemberNumber(member.member_number) ? null : member.member_number,
    );
    const regNo = member.reg_no?.trim() || parsed.regNo || "";
    const cardNo = member.card_no?.trim() || parsed.cardNo || "";
    const nativePlace = member.city?.trim() || parsed.nativePlace || "";
    const membershipNo = isPlaceholderMemberNumber(member.member_number)
      ? ""
      : (member.member_number ?? "");

    const parentEdges = parentsByChild.get(member.id) ?? [];
    const fatherEdge =
      parentEdges.find((edge) => edge.relationship_type === "father") ?? parentEdges[0];
    const fatherRecord = fatherEdge ? byId.get(fatherEdge.parent_member_id) : undefined;
    const fatherName =
      member.father_name?.trim() ||
      (fatherRecord ? fatherRecord.given_name ?? "" : "");

    const isAlive = member.date_of_death
      ? false
      : member.is_alive !== undefined && member.is_alive !== null
        ? member.is_alive
        : true;

    return {
      member,
      familyCode: code,
      depth,
      regNo,
      cardNo,
      nativePlace,
      membershipNo,
      surname: member.family_name ?? "",
      name: member.given_name ?? "",
      fatherName,
      isAlive,
      replacedMemberNumber: member.replaced_member_number ?? null,
      isLinked: true,
    };
  };

  const visit = (memberId: string, code: string) => {
    if (visited.has(memberId)) return;
    const member = byId.get(memberId);
    if (!member) return;
    visited.add(memberId);

    const row = toRow(member, code);
    rows.push(row);

    const childIds = sortChildren(childrenByParent.get(memberId) ?? []);
    const usedChildIndices = new Set<number>();
    for (const childId of childIds) {
      const child = byId.get(childId);
      const explicit = child?.family_code?.trim();
      if (explicit && explicit.startsWith(`${row.familyCode}-`)) {
        const suffix = explicit.slice(row.familyCode.length + 1);
        if (/^\d+$/.test(suffix)) {
          usedChildIndices.add(Number(suffix));
        }
      }
    }

    let childIndex = 1;
    for (const childId of childIds) {
      if (visited.has(childId)) continue;
      while (
        usedChildIndices.has(childIndex) ||
        usedCodes.has(`${row.familyCode}-${String(childIndex).padStart(2, "0")}`)
      ) {
        childIndex += 1;
      }
      const nextCode = `${row.familyCode}-${String(childIndex).padStart(2, "0")}`;
      const child = byId.get(childId);
      if (!child?.family_code?.trim()) {
        usedChildIndices.add(childIndex);
        childIndex += 1;
      }
      visit(childId, nextCode);
    }
  };

  let rootIndex = 0;
  for (const root of roots) {
    if (visited.has(root.id)) continue;
    do {
      rootIndex += 1;
    } while (usedCodes.has(`F-${String(rootIndex).padStart(2, "0")}`));
    const rootCode = `F-${String(rootIndex).padStart(2, "0")}`;
    visit(root.id, rootCode);
  }

  for (const member of members) {
    if (!visited.has(member.id)) {
      do {
        rootIndex += 1;
      } while (usedCodes.has(`F-${String(rootIndex).padStart(2, "0")}`));
      visit(member.id, `F-${String(rootIndex).padStart(2, "0")}`);
    }
  }

  // Keep rows sorted in natural hierarchical Family Code order
  rows.sort((a, b) => compareFamilyCodes(a.familyCode, b.familyCode));

  return rows;
}

export function buildUnlinkedFamilyRows(members: Member[]): FamilyTreeTableRow[] {
  return [...members]
    .sort((a, b) => {
      const numA = a.member_number ?? "";
      const numB = b.member_number ?? "";
      if (numA && numB && numA !== numB) return numA.localeCompare(numB);
      return `${a.given_name ?? ""} ${a.family_name ?? ""}`.localeCompare(
        `${b.given_name ?? ""} ${b.family_name ?? ""}`,
      );
    })
    .map((member) => {
      const parsed = parseMembershipNumberParts(
        isPlaceholderMemberNumber(member.member_number)
          ? null
          : member.member_number,
      );
      const regNo = member.reg_no?.trim() || parsed.regNo || "";
      const cardNo = member.card_no?.trim() || parsed.cardNo || "";
      const nativePlace = member.city?.trim() || parsed.nativePlace || "";
      const membershipNo = isPlaceholderMemberNumber(member.member_number)
        ? ""
        : (member.member_number ?? "");
      const isAlive = member.date_of_death
        ? false
        : member.is_alive !== undefined && member.is_alive !== null
          ? member.is_alive
          : true;

      return {
        member,
        familyCode: "Unlinked",
        depth: 0,
        regNo,
        cardNo,
        nativePlace,
        membershipNo,
        surname: member.family_name ?? "",
        name: member.given_name ?? "",
        fatherName: member.father_name?.trim() || "",
        isAlive,
        replacedMemberNumber: member.replaced_member_number ?? null,
        isLinked: false,
      };
    });
}

export function getImmediateFamily(
  center: Member,
  members: Member[],
  relationships: Relationship[],
): ImmediateFamily {
  const byId = new Map(members.map((member) => [member.id, member]));

  const parentLinks = relationships.filter((rel) => rel.child_member_id === center.id);
  const parents = parentLinks
    .map((rel) => {
      const member = byId.get(rel.parent_member_id);
      return member ? { member, role: rel.relationship_type } : null;
    })
    .filter(
      (entry): entry is { member: Member; role: Relationship["relationship_type"] } =>
        entry !== null,
    );

  const parentIds = new Set(parentLinks.map((rel) => rel.parent_member_id));
  const childIds = new Set(
    relationships
      .filter((rel) => rel.parent_member_id === center.id)
      .map((rel) => rel.child_member_id),
  );

  const siblingIds = new Set<string>();
  for (const rel of relationships) {
    if (parentIds.has(rel.parent_member_id) && rel.child_member_id !== center.id) {
      siblingIds.add(rel.child_member_id);
    }
  }

  return {
    parents,
    siblings: members.filter((member) => siblingIds.has(member.id)),
    children: members.filter((member) => childIds.has(member.id)),
  };
}

export function formatMemberDate(value: string | null): string {
  if (!value) return "Not recorded";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

export function formatGender(value: string | null): string {
  if (!value) return "Not recorded";
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}
