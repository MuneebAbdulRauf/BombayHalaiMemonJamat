export type Member = {
  id: string;
  member_number: string;
  given_name: string;
  family_name: string;
  gender: string | null;
  date_of_birth: string | null;
  date_of_death: string | null;
  city: string | null;
  primary_phone?: string | null;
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

export function normalizeMemberNumber(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ").toUpperCase();
  if (!trimmed || trimmed.length > 40) return null;
  if (trimmed.includes("%") || trimmed.includes("_")) return null;
  return trimmed;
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

  // Include any remaining members that might belong to the passed list without edges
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
      return `${a.given_name} ${a.family_name}`.localeCompare(`${b.given_name} ${b.family_name}`);
    });
  });

  const centerGenerationIndex = sortedLevels.indexOf(0);
  return {
    generations,
    centerGenerationIndex: centerGenerationIndex === -1 ? 0 : centerGenerationIndex,
  };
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
    .filter((entry): entry is { member: Member; role: Relationship["relationship_type"] } => entry !== null);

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
