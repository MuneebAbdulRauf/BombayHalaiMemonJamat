import test from "node:test";
import assert from "node:assert/strict";
import {
  extractConnectedFamily,
  formatGender,
  formatMemberDate,
  getGenerations,
  getImmediateFamily,
  normalizeMemberNumber,
  type Member,
  type Relationship,
} from "./family-tree";
import { demoMembers, demoRelationships } from "./demo-family";

test("normalizeMemberNumber trims, uppercases, and rejects invalid patterns", () => {
  assert.equal(normalizeMemberNumber("  bhm-000123 "), "BHM-000123");
  assert.equal(normalizeMemberNumber("0127-127-Savar  Kundla"), "0127-127-SAVAR KUNDLA");
  assert.equal(normalizeMemberNumber("demo-000001"), "DEMO-000001");
  assert.equal(normalizeMemberNumber(""), null);
  assert.equal(normalizeMemberNumber("   "), null);
  assert.equal(normalizeMemberNumber("BHM%001"), null);
  assert.equal(normalizeMemberNumber("BHM_001"), null);
  assert.equal(normalizeMemberNumber("A".repeat(41)), null);
  assert.equal(normalizeMemberNumber(null), null);
});

test("extractConnectedFamily returns connected component and excludes unrelated members", () => {
  const extraRelationship: Relationship = {
    parent_member_id: "unrelated-1",
    child_member_id: "unrelated-2",
    relationship_type: "father",
  };
  const { memberIds, relationships } = extractConnectedFamily("demo-001", [
    ...demoRelationships,
    extraRelationship,
  ]);

  assert.equal(memberIds.length, demoMembers.length);
  assert.ok(memberIds.includes("demo-012"));
  assert.ok(memberIds.includes("demo-005"));
  assert.ok(!memberIds.includes("unrelated-1"));
  assert.equal(relationships.length, demoRelationships.length);
});

test("getGenerations places all connected members including cousins and co-parents into ordered generations", () => {
  const members: Member[] = [
    ...demoMembers,
    {
      id: "demo-spouse",
      member_number: "DEMO-000020",
      given_name: "Bilal",
      family_name: "Demo",
      gender: "male",
      date_of_birth: null,
      date_of_death: null,
      city: "Karachi",
    },
  ];
  const relationships: Relationship[] = [
    ...demoRelationships,
    { parent_member_id: "demo-spouse", child_member_id: "demo-003", relationship_type: "father" },
  ];

  const center = members.find((m) => m.id === "demo-001")!;
  const { generations, centerGenerationIndex } = getGenerations(center, members, relationships);

  assert.equal(generations.length, 4);
  assert.equal(centerGenerationIndex, 2);
  assert.equal(generations[0].length, 4); // Grandparents: Tariq, Noor, Yunus, Rida
  assert.equal(generations[1].length, 2); // Parents: Javed, Safia
  assert.equal(generations[2].length, 3); // Farah, Noman, and co-parent Bilal
  assert.equal(generations[3].length, 3); // Children/niece: Amina, Omar, Zara
});

test("getImmediateFamily resolves parents with roles, siblings, and children", () => {
  const center = demoMembers.find((m) => m.id === "demo-001")!;
  const immediate = getImmediateFamily(center, demoMembers, demoRelationships);

  assert.equal(immediate.parents.length, 2);
  assert.deepEqual(
    immediate.parents.map((p) => p.role).sort(),
    ["father", "mother"],
  );
  assert.deepEqual(
    immediate.siblings.map((s) => s.id),
    ["demo-002"],
  );
  assert.deepEqual(
    immediate.children.map((c) => c.id).sort(),
    ["demo-003", "demo-004"],
  );
});

test("formatters handle missing and valid values cleanly", () => {
  assert.equal(formatGender("female"), "Female");
  assert.equal(formatGender(null), "Not recorded");
  assert.equal(formatMemberDate(null), "Not recorded");
  assert.match(formatMemberDate("1992-05-14"), /1992/);
});
