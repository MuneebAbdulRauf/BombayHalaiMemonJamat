import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFamilyTreeTableRows,
  extractConnectedFamily,
  formatGender,
  formatMemberDate,
  getGenerations,
  getImmediateFamily,
  normalizeMemberNumber,
  parseMembershipNumberParts,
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

test("parseMembershipNumberParts extracts Reg. No., Card No., and Native Place", () => {
  assert.deepEqual(parseMembershipNumberParts("0727-043-Datha"), {
    regNo: "0727",
    cardNo: "043",
    nativePlace: "Datha",
  });
  assert.deepEqual(parseMembershipNumberParts("0127-127-Savar Kundla"), {
    regNo: "0127",
    cardNo: "127",
    nativePlace: "Savar Kundla",
  });
  assert.deepEqual(parseMembershipNumberParts("DEMO-000001"), {
    regNo: null,
    cardNo: null,
    nativePlace: null,
  });
});

test("extractConnectedFamily returns connected component and excludes unrelated members", () => {
  const onlyDemoIds = new Set(
    demoMembers.filter((m) => m.id.startsWith("demo-")).map((m) => m.id),
  );
  const demoOnlyRels = demoRelationships.filter(
    (r) => onlyDemoIds.has(r.parent_member_id) && onlyDemoIds.has(r.child_member_id),
  );
  const extraRelationship: Relationship = {
    parent_member_id: "unrelated-1",
    child_member_id: "unrelated-2",
    relationship_type: "father",
  };
  const { memberIds, relationships } = extractConnectedFamily("demo-001", [
    ...demoOnlyRels,
    extraRelationship,
  ]);

  assert.equal(memberIds.length, onlyDemoIds.size);
  assert.ok(memberIds.includes("demo-012"));
  assert.ok(memberIds.includes("demo-005"));
  assert.ok(!memberIds.includes("unrelated-1"));
  assert.equal(relationships.length, demoOnlyRels.length);
});

test("getGenerations places all connected members including cousins and co-parents into ordered generations", () => {
  const onlyDemoMembers = demoMembers.filter((m) => m.id.startsWith("demo-"));
  const onlyDemoIds = new Set(onlyDemoMembers.map((m) => m.id));
  const onlyDemoRels = demoRelationships.filter(
    (r) => onlyDemoIds.has(r.parent_member_id) && onlyDemoIds.has(r.child_member_id),
  );
  const members: Member[] = [
    ...onlyDemoMembers,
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
    ...onlyDemoRels,
    { parent_member_id: "demo-spouse", child_member_id: "demo-003", relationship_type: "father" },
  ];

  const center = members.find((m) => m.id === "demo-001")!;
  const { generations, centerGenerationIndex } = getGenerations(center, members, relationships);

  assert.equal(generations.length, 4);
  assert.equal(centerGenerationIndex, 2);
  assert.equal(generations[0].length, 4);
  assert.equal(generations[1].length, 2);
  assert.equal(generations[2].length, 3);
  assert.equal(generations[3].length, 3);
});

test("buildFamilyTreeTableRows orders Kasmani hierarchy F-01 through F-01-03 with reg/card/father columns", () => {
  const kasmaniMembers = demoMembers.filter((m) => m.id.startsWith("kasmani-"));
  const kasmaniRels = demoRelationships.filter((r) => r.parent_member_id.startsWith("kasmani-"));
  const rows = buildFamilyTreeTableRows(kasmaniMembers, kasmaniRels);

  assert.deepEqual(
    rows.map((r) => r.familyCode),
    [
      "F-01",
      "F-01-01",
      "F-01-01-01",
      "F-01-01-02",
      "F-01-02",
      "F-01-02-01",
      "F-01-02-02",
      "F-01-02-03",
      "F-01-02-04",
      "F-01-03",
    ],
  );
  assert.equal(rows[1].regNo, "0727");
  assert.equal(rows[1].cardNo, "043");
  assert.equal(rows[1].membershipNo, "0727-043-Datha");
  assert.equal(rows[1].fatherName, "Qasim Suleman");
  assert.equal(rows[2].membershipNo, "");
  assert.equal(rows[2].fatherName, "Muhammad Asif");
  assert.equal(rows[0].isAlive, false);
});

test("buildFamilyTreeTableRows derives hierarchical codes when family_code is not stored", () => {
  const members: Member[] = [
    { id: "p", member_number: "0100-001-Datha", given_name: "Parent", family_name: "Test", gender: "male", date_of_birth: null, date_of_death: null, city: "Datha" },
    { id: "c1", member_number: "0101-002-Datha", given_name: "Child One", family_name: "Test", gender: "male", date_of_birth: null, date_of_death: null, city: "Datha" },
    { id: "c2", member_number: null, given_name: "Child Two", family_name: "Test", gender: "male", date_of_birth: null, date_of_death: null, city: "Datha" },
  ];
  const rels: Relationship[] = [
    { parent_member_id: "p", child_member_id: "c1", relationship_type: "father" },
    { parent_member_id: "p", child_member_id: "c2", relationship_type: "father" },
  ];
  const rows = buildFamilyTreeTableRows(members, rels);
  assert.deepEqual(rows.map((r) => r.familyCode), ["F-01", "F-01-01", "F-01-02"]);
  assert.equal(rows[1].regNo, "0101");
  assert.equal(rows[1].cardNo, "002");
  assert.equal(rows[1].fatherName, "Parent");
});

test("buildFamilyTreeTableRows assigns next non-colliding code when un-coded child is added under coded siblings", () => {
  const kasmaniMembers = demoMembers.filter((m) => m.id.startsWith("kasmani-"));
  const kasmaniRels = demoRelationships.filter((r) => r.parent_member_id.startsWith("kasmani-"));
  const newChild: Member = {
    id: "kasmani-new-child",
    member_number: null,
    given_name: "Bilal Arif",
    family_name: "Kasmani",
    father_name: "Muhammad Arif",
    gender: "male",
    date_of_birth: null,
    date_of_death: null,
    city: "Datha",
  };
  const rows = buildFamilyTreeTableRows(
    [...kasmaniMembers, newChild],
    [
      ...kasmaniRels,
      {
        parent_member_id: "kasmani-f01-02",
        child_member_id: "kasmani-new-child",
        relationship_type: "father",
      },
    ],
  );
  const newRow = rows.find((r) => r.member.id === "kasmani-new-child");
  assert.equal(newRow?.familyCode, "F-01-02-05");
  assert.equal(new Set(rows.map((r) => r.familyCode)).size, rows.length);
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

test("tree and table builders handle nullish names without throwing", () => {
  const member = {
    id: "m-null",
    member_number: "0999-001-Datha",
    given_name: null as unknown as string,
    family_name: null as unknown as string,
    gender: null,
    date_of_birth: null,
    date_of_death: null,
    city: null,
  };
  const rows = buildFamilyTreeTableRows([member], []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].familyCode, "F-01");
  const gens = getGenerations(member, [member], []);
  assert.equal(gens.generations.length, 1);
});

test("buildUnlinkedFamilyRows formats same-family directory records sorted by member_number", async () => {
  const { buildUnlinkedFamilyRows } = await import("./family-tree");
  const rows = buildUnlinkedFamilyRows([
    {
      id: "u2",
      member_number: "0881-197-Datha",
      given_name: "muhammad aamir",
      family_name: "Kasmani",
      gender: null,
      date_of_birth: null,
      date_of_death: null,
      city: "Datha",
    },
    {
      id: "u1",
      member_number: "0852-168-Datha",
      given_name: "Muhammad Arif",
      family_name: "Kasmani",
      gender: null,
      date_of_birth: null,
      date_of_death: null,
      city: "Datha",
    },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].regNo, "0852");
  assert.equal(rows[0].cardNo, "168");
  assert.equal(rows[0].isLinked, false);
  assert.equal(rows[1].regNo, "0881");
});

test("normalizePhoneNumber normalizes Pakistani mobile formats and E.164 values", async () => {
  const { normalizePhoneNumber } = await import("./family-tree");
  assert.equal(normalizePhoneNumber("0300-1234567"), "+923001234567");
  assert.equal(normalizePhoneNumber("0300 123 4567"), "+923001234567");
  assert.equal(normalizePhoneNumber("923001234567"), "+923001234567");
  assert.equal(normalizePhoneNumber("+923001234567"), "+923001234567");
  assert.equal(normalizePhoneNumber("   "), null);
  assert.equal(normalizePhoneNumber(null), null);
});

test("hashMemberPassword and verifyMemberPassword validate passwords securely", async () => {
  const { hashMemberPassword, verifyMemberPassword } = await import("./member-auth");
  const hash = hashMemberPassword("JamatSecure#2026");
  assert.ok(hash.startsWith("scrypt$"));
  assert.equal(verifyMemberPassword("JamatSecure#2026", hash), true);
  assert.equal(verifyMemberPassword("WrongPassword", hash), false);
  assert.equal(verifyMemberPassword("JamatSecure#2026", "invalid-hash"), false);
});

test("signMemberSessionToken and verifyMemberSessionToken authenticate valid tokens and reject tampering", async () => {
  const { signMemberSessionToken, verifyMemberSessionToken } = await import("./member-auth");
  const token = signMemberSessionToken({
    memberId: "mem-123",
    memberNumber: "1234-001-City",
  });
  const payload = verifyMemberSessionToken(token);
  assert.equal(payload?.memberId, "mem-123");
  assert.equal(payload?.memberNumber, "1234-001-City");

  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifyMemberSessionToken(tampered), null);
  assert.equal(verifyMemberSessionToken("not.a.valid.token"), null);
  assert.equal(verifyMemberSessionToken(null), null);
});

test("parseDependentsCount and toMemberProfile normalize city, Karachi area, and grandfather status", async () => {
  const { parseDependentsCount, toMemberProfile } = await import("./member-profile");
  assert.equal(parseDependentsCount("Single", "3"), null);
  assert.equal(parseDependentsCount("Married", "10+"), 10);
  assert.equal(parseDependentsCount("Married", "4"), 4);

  const karachiProfile = toMemberProfile({
    id: "m1",
    member_number: "UNASSIGNED-TEST-1234",
    given_name: "Ahmed",
    family_name: "Ali",
    gender: "male",
    date_of_birth: "1990-01-01",
    date_of_death: null,
    city: "Karachi",
    residence_city: "Karachi",
    location: "Clifton",
    marital_status: "Married",
    dependents_count: 2,
    grandfather_name: "Hasan Raza",
    is_grandfather_alive: false,
    grandfather_membership_replaced: true,
    grandfather_member_number: "1001-002-City",
  });
  assert.equal(karachiProfile.memberNumber, null);
  assert.equal(karachiProfile.city, "Karachi");
  assert.equal(karachiProfile.location, "Clifton");
  assert.equal(karachiProfile.isGrandfatherAlive, false);
  assert.equal(karachiProfile.grandfatherMembershipReplaced, true);

  const lahoreProfile = toMemberProfile({
    id: "m2",
    member_number: "1234-002-City",
    given_name: "Bilal",
    family_name: "Tariq",
    gender: "male",
    date_of_birth: null,
    date_of_death: null,
    city: "Lahore",
    residence_city: "Lahore",
    location: "Clifton",
  });
  assert.equal(lahoreProfile.city, "Lahore");
  assert.equal(lahoreProfile.location, null);
});

