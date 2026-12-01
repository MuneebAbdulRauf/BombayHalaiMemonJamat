"use client";

import {
  Component,
  useEffect,
  useState,
  type ErrorInfo,
  type FormEvent,
  type ReactNode,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { demoMembers, demoRelationships } from "@/lib/demo-family";
import {
  buildFamilyTreeTableRows,
  buildUnlinkedFamilyRows,
  extractConnectedFamily,
  getGenerations,
  getImmediateFamily,
  isPlaceholderMemberNumber,
  normalizeMemberNumber,
  parseMembershipNumberParts,
  type FamilyTreeTableRow,
  type Member,
  type Post,
  type Relationship,
} from "@/lib/family-tree";
import { FamilyTreeTable } from "@/components/FamilyTreeTable";
import { MemberDetailsCard } from "@/components/MemberDetailsCard";
import {
  RegistrationForm,
  type RegistrationResult,
} from "@/components/RegistrationForm";

type Screen = "lookup" | "register" | "home";
type Section = "family" | "register" | "updates";
type ViewMode = "both" | "table" | "tree" | "vertical" | "horizontal";

type LookupPayload = {
  mode?: "supabase" | "demo";
  configured?: boolean;
  member?: Member;
  members?: Member[];
  sameFamilyMembers?: Member[];
  relationships?: Relationship[];
  totalRelationshipsInDb?: number;
  posts?: Post[];
  error?: string;
};

class PortalErrorBoundary extends Component<
  { children: ReactNode; onReset: () => void },
  { errorMessage: string | null }
> {
  constructor(props: { children: ReactNode; onReset: () => void }) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { errorMessage: error?.message || "Unexpected rendering error." };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Portal UI render error:", error, info.componentStack);
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="main-panel">
          <div className="empty-state">
            <span className="empty-state__icon">!</span>
            <h2>Unable to display this member record</h2>
            <p>{this.state.errorMessage}</p>
            <button
              className="button button--primary"
              style={{ marginTop: "16px" }}
              onClick={() => {
                this.setState({ errorMessage: null });
                this.props.onReset();
              }}
              type="button"
            >
              Back to membership lookup
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getSafeInitials(givenName?: string | null, familyName?: string | null) {
  const first = (givenName ?? "").trim();
  const second = (familyName ?? "").trim();
  const initials = `${first.charAt(0)}${second.charAt(0) || first.charAt(1) || ""}`.toUpperCase();
  return initials || "BH";
}

function displayDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

function getGenerationLabel(
  index: number,
  centerIndex: number,
  isDemoView: boolean,
): string {
  const offset = index - centerIndex;
  if (offset === 0) return isDemoView ? "SELECTED GENERATION" : "YOUR GENERATION";
  if (offset === -1) return "PARENTS GENERATION";
  if (offset === -2) return "GRANDPARENTS GENERATION";
  if (offset < -2) return `${Math.abs(offset)} GENERATIONS UP`;
  if (offset === 1) return "CHILDREN GENERATION";
  if (offset === 2) return "GRANDCHILDREN GENERATION";
  return `${offset} GENERATIONS DOWN`;
}

function MemberCard({
  member,
  selected,
  selectedLabel,
  subtitle,
  onSelect,
}: {
  member: Member;
  selected: boolean;
  selectedLabel: string;
  subtitle?: string;
  onSelect: () => void;
}) {
  const initials = getSafeInitials(member.given_name, member.family_name);
  const displayNo = isPlaceholderMemberNumber(member.member_number)
    ? "No card #"
    : member.member_number;

  return (
    <button
      className={`member-card${selected ? " member-card--selected" : ""}`}
      onClick={onSelect}
      type="button"
    >
      <span className="member-avatar" aria-hidden="true">
        {initials}
      </span>
      <span className="member-card__copy">
        <strong>
          {[member.given_name, member.family_name].filter(Boolean).join(" ") ||
            "Member"}
        </strong>
        <span>{displayNo}</span>
        {(subtitle || member.city) && (
          <span>{[subtitle, member.city].filter(Boolean).join(" · ")}</span>
        )}
      </span>
      {selected && <span className="member-card__tag">{selectedLabel}</span>}
    </button>
  );
}

export function PortalClient() {
  const [screen, setScreen] = useState<Screen>("lookup");
  const [section, setSection] = useState<Section>("family");
  const [viewMode, setViewMode] = useState<ViewMode>("both");
  const [memberNumber, setMemberNumber] = useState("");
  const [rootMember, setRootMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [sameFamilyMembers, setSameFamilyMembers] = useState<Member[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [totalRelationshipsInDb, setTotalRelationshipsInDb] = useState<
    number | null
  >(null);
  const [centerId, setCenterId] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [isDemoView, setIsDemoView] = useState(
    process.env.NEXT_PUBLIC_DEMO_MODE === "true",
  );
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean | null>(
    null,
  );
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [showLinkPanel, setShowLinkPanel] = useState(false);
  const [linkMode, setLinkMode] = useState<"existing" | "create-parent">(
    "existing",
  );
  const [linkRole, setLinkRole] = useState<"as-father" | "as-child">(
    "as-father",
  );
  const [linkMemberNumber, setLinkMemberNumber] = useState("");
  const [newFatherName, setNewFatherName] = useState("");
  const [newFatherMemberNumber, setNewFatherMemberNumber] = useState("");
  const [newFatherAlive, setNewFatherAlive] = useState(true);
  const [selectedSiblingIds, setSelectedSiblingIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const demoParam = params.get("demo");

    if (demoParam) {
      const targetNumber =
        demoParam === "legacy" ? "DEMO-000001" : "0727-043-DATHA";
      const matches = demoMembers.filter(
        (item) => item.member_number?.toUpperCase() === targetNumber,
      );
      const selectedMember =
        matches.find((item) => item.is_alive !== false && !item.date_of_death) ??
        matches[0] ??
        demoMembers[0];

      if (selectedMember) {
        const { memberIds, relationships: connectedRelationships } =
          extractConnectedFamily(selectedMember.id, demoRelationships);
        const idSet = new Set(memberIds);
        void Promise.resolve().then(() => {
          if (!active) return;
          setRootMember(selectedMember);
          setMembers(demoMembers.filter((item) => idSet.has(item.id)));
          setSameFamilyMembers([]);
          setRelationships(connectedRelationships);
          setTotalRelationshipsInDb(demoRelationships.length);
          setPosts([]);
          setCenterId(selectedMember.id);
          setSection("family");
          setSearch("");
          setIsDemoView(true);
          setError("");
          setNotice(
            "Showing sample family data. Look up a live membership number or register a member to save to Supabase.",
          );
          setScreen("home");
        });
      }
    }

    void (async () => {
      try {
        const res = await fetch("/api/members/lookup");
        if (res.ok && active) {
          const status = (await res.json()) as {
            configured?: boolean;
            demoMode?: boolean;
          };
          if (!active) return;
          setSupabaseConfigured(Boolean(status.configured));
          if (status.demoMode) setIsDemoView(true);
        }
      } catch {
        // Best-effort status check
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function openDemoMember(requestedNumber = "0727-043-Datha") {
    const normalized = normalizeMemberNumber(requestedNumber);
    const matches = demoMembers.filter(
      (item) => item.member_number?.toUpperCase() === normalized,
    );
    const selectedMember =
      matches.find((item) => item.is_alive !== false && !item.date_of_death) ??
      matches[0];
    if (!selectedMember) {
      setError("Demo membership number not found. Try 0727-043-Datha.");
      return;
    }

    const { memberIds, relationships: connectedRelationships } =
      extractConnectedFamily(selectedMember.id, demoRelationships);
    const idSet = new Set(memberIds);
    const connectedMembers = demoMembers.filter((item) => idSet.has(item.id));

    setRootMember(selectedMember);
    setMembers(connectedMembers);
    setSameFamilyMembers([]);
    setRelationships(connectedRelationships);
    setTotalRelationshipsInDb(demoRelationships.length);
    setPosts([]);
    setCenterId(selectedMember.id);
    setShowLinkPanel(false);
    setSelectedSiblingIds([]);
    setSection("family");
    setSearch("");
    setIsDemoView(true);
    setError("");
    setNotice(
      "Showing sample family data. Connect Supabase to look up live member records.",
    );
    setScreen("home");
  }

  async function lookupMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const normalized = normalizeMemberNumber(memberNumber);
    if (!normalized) {
      setError("Enter a valid membership number (for example 0727-043-Datha).");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/members/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ memberNumber: normalized }),
      });

      const payload = (await response.json()) as LookupPayload;
      if (!response.ok || !payload.member) {
        if (payload.configured === false) {
          setSupabaseConfigured(false);
        }
        throw new Error(
          payload.error ?? "Unable to find a member with that number.",
        );
      }

      setRootMember(payload.member);
      setMembers(payload.members ?? [payload.member]);
      setSameFamilyMembers(payload.sameFamilyMembers ?? []);
      setRelationships(payload.relationships ?? []);
      setTotalRelationshipsInDb(
        typeof payload.totalRelationshipsInDb === "number"
          ? payload.totalRelationshipsInDb
          : null,
      );
      setPosts(payload.posts ?? []);
      setCenterId(payload.member.id);
      setIsDemoView(payload.mode === "demo");
      setShowLinkPanel(false);
      setSelectedSiblingIds([]);
      setSection("family");
      setSearch("");
      setScreen("home");
    } catch (lookupError) {
      setError(
        lookupError instanceof Error
          ? lookupError.message
          : "Unable to look up membership number.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleRegistrationSuccess(result: RegistrationResult) {
    setRootMember(result.member);
    setMembers(result.members);
    setSameFamilyMembers(result.sameFamilyMembers ?? []);
    setRelationships(result.relationships);
    setTotalRelationshipsInDb(
      typeof result.totalRelationshipsInDb === "number"
        ? result.totalRelationshipsInDb
        : result.relationships.length,
    );
    setPosts(result.posts);
    setCenterId(result.member.id);
    setIsDemoView(result.mode === "demo");
    setShowLinkPanel(false);
    setSelectedSiblingIds([]);
    setSection("family");
    setSearch("");
    setError("");
    setNotice(
      result.extendedSchema === false
        ? "Member registered and linked to family tree. Run the latest Supabase SQL migration to store Family Code, Reg. No., and Card No. columns."
        : "Member registered and linked into the family tree.",
    );
    setScreen("home");
  }

  function handleDemoRegistration(payload: {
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
  }) {
    const mergedMembersMap = new Map<string, Member>();
    for (const item of demoMembers) mergedMembersMap.set(item.id, item);
    if (isDemoView) {
      for (const item of members) mergedMembersMap.set(item.id, item);
    }
    const workingMembers = [...mergedMembersMap.values()];

    const relKey = (rel: Relationship) =>
      `${rel.parent_member_id}->${rel.child_member_id}:${rel.relationship_type}`;
    const mergedRelsMap = new Map<string, Relationship>();
    for (const rel of demoRelationships) mergedRelsMap.set(relKey(rel), rel);
    if (isDemoView) {
      for (const rel of relationships) mergedRelsMap.set(relKey(rel), rel);
    }
    const workingRels = [...mergedRelsMap.values()];

    let gfRecord = payload.grandfatherMemberNumber
      ? workingMembers.find(
          (m) =>
            m.member_number?.toUpperCase() ===
            payload.grandfatherMemberNumber.toUpperCase(),
        )
      : undefined;

    if (!gfRecord && (payload.isGrandfatherMember || payload.grandfatherName)) {
      const parts = parseMembershipNumberParts(payload.grandfatherMemberNumber);
      gfRecord = {
        id: `demo-reg-gf-${Date.now()}`,
        member_number: payload.grandfatherMemberNumber || null,
        given_name: payload.grandfatherName || "Grandfather",
        family_name: payload.familyName,
        gender: "male",
        date_of_birth: null,
        date_of_death: null,
        city: parts.nativePlace || payload.nativePlace || null,
        reg_no: parts.regNo,
        card_no: parts.cardNo,
        is_alive: true,
      };
      workingMembers.push(gfRecord);
    }

    let fatherRecord = payload.fatherMemberNumber
      ? workingMembers.find(
          (m) =>
            m.member_number?.toUpperCase() ===
            payload.fatherMemberNumber.toUpperCase(),
        )
      : undefined;

    if (!fatherRecord && (payload.isFatherMember || payload.fatherName)) {
      const parts = parseMembershipNumberParts(payload.fatherMemberNumber);
      fatherRecord = {
        id: `demo-reg-f-${Date.now()}`,
        member_number: payload.fatherMemberNumber || null,
        given_name: payload.fatherName || "Father",
        family_name: payload.familyName,
        father_name: payload.grandfatherName || null,
        gender: "male",
        date_of_birth: null,
        date_of_death: null,
        city: parts.nativePlace || payload.nativePlace || null,
        reg_no: parts.regNo,
        card_no: parts.cardNo,
        is_alive: payload.isFatherAlive ?? true,
      };
      workingMembers.push(fatherRecord);
    }

    if (gfRecord && fatherRecord) {
      const gfRel: Relationship = {
        parent_member_id: gfRecord.id,
        child_member_id: fatherRecord.id,
        relationship_type: "father",
      };
      if (!mergedRelsMap.has(relKey(gfRel))) {
        workingRels.push(gfRel);
      }
    }

    const effectiveNumber =
      (payload.isSelfMember ? payload.selfMemberNumber : payload.membershipNumber) ||
      (payload.isFatherMember &&
      payload.isFatherAlive === false &&
      payload.fatherMembershipReplaced
        ? payload.fatherMemberNumber
        : "") ||
      null;
    const parts = parseMembershipNumberParts(effectiveNumber);

    const newMember: Member = {
      id: `demo-reg-${Date.now()}`,
      member_number: effectiveNumber,
      given_name: payload.givenName,
      family_name: payload.familyName,
      father_name: payload.fatherName || null,
      grandfather_name: payload.grandfatherName || null,
      father_member_number: payload.fatherMemberNumber || null,
      grandfather_member_number: payload.grandfatherMemberNumber || null,
      reg_no: payload.regNo || parts.regNo,
      card_no: payload.cardNo || parts.cardNo,
      city: payload.nativePlace || parts.nativePlace || null,
      gender: payload.gender || null,
      date_of_birth: payload.dateOfBirth || null,
      date_of_death: null,
      primary_phone: payload.phone || null,
      is_alive: true,
      replaced_member_number:
        payload.isFatherMember &&
        payload.isFatherAlive === false &&
        payload.fatherMembershipReplaced
          ? payload.fatherMemberNumber
          : null,
    };
    workingMembers.push(newMember);

    if (fatherRecord) {
      workingRels.push({
        parent_member_id: fatherRecord.id,
        child_member_id: newMember.id,
        relationship_type: "father",
      });
    }

    const { memberIds, relationships: connectedRels } = extractConnectedFamily(
      newMember.id,
      workingRels,
    );
    const idSet = new Set(memberIds);
    const connectedMembers = workingMembers.filter((m) => idSet.has(m.id));
    const tableRows = buildFamilyTreeTableRows(connectedMembers, connectedRels);
    const codeById = new Map(tableRows.map((row) => [row.member.id, row.familyCode]));
    for (const item of connectedMembers) {
      item.family_code = codeById.get(item.id) ?? item.family_code;
    }

    handleRegistrationSuccess({
      mode: "demo",
      member: newMember,
      members: connectedMembers,
      relationships: connectedRels,
      totalRelationshipsInDb: workingRels.length,
      posts: [],
    });
  }

  function switchMember() {
    setRootMember(null);
    setMembers([]);
    setSameFamilyMembers([]);
    setRelationships([]);
    setTotalRelationshipsInDb(null);
    setPosts([]);
    setCenterId("");
    setShowLinkPanel(false);
    setSelectedSiblingIds([]);
    setSearch("");
    setError("");
    setNotice("");
    setScreen("lookup");
  }

  function applyLinkGraphResponse(payload: LookupPayload, successMsg: string) {
    if (payload.member) setRootMember(payload.member);
    if (payload.members) setMembers(payload.members);
    setSameFamilyMembers(payload.sameFamilyMembers ?? []);
    setRelationships(payload.relationships ?? []);
    if (typeof payload.totalRelationshipsInDb === "number") {
      setTotalRelationshipsInDb(payload.totalRelationshipsInDb);
    }
    if (payload.posts) setPosts(payload.posts);
    setShowLinkPanel(false);
    setLinkMemberNumber("");
    setNewFatherName("");
    setNewFatherMemberNumber("");
    setSelectedSiblingIds([]);
    setError("");
    setNotice(successMsg);
  }

  function applyDemoLocalLink(
    newRels: Relationship[],
    extraMembers: Member[],
    successMsg: string,
  ) {
    const anchor = center ?? rootMember;
    if (!anchor) return;
    const poolMap = new Map<string, Member>();
    for (const m of members) poolMap.set(m.id, m);
    for (const m of sameFamilyMembers) poolMap.set(m.id, m);
    for (const m of extraMembers) poolMap.set(m.id, m);

    const relMap = new Map<string, Relationship>();
    for (const r of relationships) {
      relMap.set(`${r.parent_member_id}:${r.child_member_id}`, r);
    }
    for (const r of newRels) {
      relMap.set(`${r.parent_member_id}:${r.child_member_id}`, r);
    }
    const mergedRels = [...relMap.values()];
    const { memberIds, relationships: connectedRels } = extractConnectedFamily(
      anchor.id,
      mergedRels,
    );
    const connectedSet = new Set(memberIds);
    const connectedMembers = [...poolMap.values()].filter((m) =>
      connectedSet.has(m.id),
    );
    const remainingDirectory = [...poolMap.values()].filter(
      (m) => !connectedSet.has(m.id),
    );
    setRootMember(anchor);
    setMembers(connectedMembers);
    setSameFamilyMembers(remainingDirectory);
    setRelationships(connectedRels);
    setTotalRelationshipsInDb(mergedRels.length);
    setShowLinkPanel(false);
    setLinkMemberNumber("");
    setNewFatherName("");
    setNewFatherMemberNumber("");
    setSelectedSiblingIds([]);
    setError("");
    setNotice(successMsg);
  }

  async function handleQuickLink(
    targetMember: Member,
    role: "as-father" | "as-child" | "as-sibling",
  ) {
    if (!center) return;
    setError("");
    setNotice("");

    let parentMemberId = "";
    let childMemberId = "";
    let relationshipType: "father" | "mother" | "parent" = "father";

    if (role === "as-father") {
      parentMemberId = targetMember.id;
      childMemberId = center.id;
      relationshipType = "father";
    } else if (role === "as-child") {
      parentMemberId = center.id;
      childMemberId = targetMember.id;
      relationshipType = center.gender === "female" ? "mother" : "father";
    } else {
      const fatherRel =
        relationships.find(
          (r) => r.child_member_id === center.id && r.relationship_type === "father",
        ) ?? relationships.find((r) => r.child_member_id === center.id);
      if (!fatherRel) {
        setError(
          `Link a father to ${center.given_name} first before adding siblings under the same father.`,
        );
        return;
      }
      parentMemberId = fatherRel.parent_member_id;
      childMemberId = targetMember.id;
      relationshipType = fatherRel.relationship_type;
    }

    const actionText =
      role === "as-father"
        ? `Linked ${targetMember.given_name} as Father of ${center.given_name}.`
        : role === "as-child"
          ? `Linked ${targetMember.given_name} as Child of ${center.given_name}.`
          : `Linked ${targetMember.given_name} as Sibling under the same father.`;

    if (isDemoView) {
      applyDemoLocalLink(
        [{ parent_member_id: parentMemberId, child_member_id: childMemberId, relationship_type: relationshipType }],
        [],
        actionText,
      );
      return;
    }

    const anchorRootId =
      members.some((m) => m.id === center.id) && rootMember
        ? rootMember.id
        : center.id;

    setLinkingId(targetMember.id);
    try {
      const response = await fetch("/api/members/link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          rootMemberId: anchorRootId,
          parentMemberId,
          childMemberId,
          relationshipType,
        }),
      });
      const payload = (await response.json()) as LookupPayload;
      if (!response.ok || !payload.member) {
        throw new Error(payload.error ?? "Unable to link family member.");
      }
      applyLinkGraphResponse(payload, actionText);
    } catch (linkError) {
      setError(
        linkError instanceof Error
          ? linkError.message
          : "Unable to link family member.",
      );
    } finally {
      setLinkingId(null);
    }
  }

  async function handleManualLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!center) return;
    setError("");
    setNotice("");

    const anchorRootId =
      members.some((m) => m.id === center.id) && rootMember
        ? rootMember.id
        : center.id;

    if (linkMode === "create-parent") {
      const trimmedFather = newFatherName.trim();
      if (!trimmedFather) {
        setError("Enter the Father's Name.");
        return;
      }

      if (isDemoView) {
        const fatherParts = parseMembershipNumberParts(newFatherMemberNumber);
        const createdParent: Member = {
          id: `demo-parent-${members.length + sameFamilyMembers.length + 1}`,
          member_number: normalizeMemberNumber(newFatherMemberNumber),
          given_name: trimmedFather,
          family_name: center.family_name,
          gender: "male",
          city: fatherParts.nativePlace || center.city || null,
          reg_no: fatherParts.regNo,
          card_no: fatherParts.cardNo,
          is_alive: newFatherAlive,
          date_of_birth: null,
          date_of_death: newFatherAlive ? null : "2012-01-01",
        };
        const newRels: Relationship[] = [
          {
            parent_member_id: createdParent.id,
            child_member_id: center.id,
            relationship_type: "father",
          },
          ...selectedSiblingIds.map((sibId) => ({
            parent_member_id: createdParent.id,
            child_member_id: sibId,
            relationship_type: "father" as const,
          })),
        ];
        applyDemoLocalLink(
          newRels,
          [createdParent],
          `Added Father ${trimmedFather} and linked family records.`,
        );
        return;
      }

      setLinkingId("manual");
      try {
        const response = await fetch("/api/members/link", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            rootMemberId: anchorRootId,
            childMemberId: center.id,
            relationshipType: "father",
            createParent: {
              givenName: trimmedFather,
              familyName: center.family_name,
              city: center.city,
              memberNumber: normalizeMemberNumber(newFatherMemberNumber),
              isAlive: newFatherAlive,
            },
            linkSiblingIds: selectedSiblingIds,
          }),
        });
        const payload = (await response.json()) as LookupPayload;
        if (!response.ok || !payload.member) {
          throw new Error(payload.error ?? "Unable to save father record.");
        }
        applyLinkGraphResponse(
          payload,
          `Added Father ${trimmedFather} and linked family records in Supabase.`,
        );
      } catch (linkError) {
        setError(
          linkError instanceof Error
            ? linkError.message
            : "Unable to save father record.",
        );
      } finally {
        setLinkingId(null);
      }
      return;
    }

    const normalizedOther = normalizeMemberNumber(linkMemberNumber);
    if (!normalizedOther) {
      setError("Enter a valid membership number (for example 0852-168-Datha).");
      return;
    }

    if (isDemoView) {
      const target = [...demoMembers, ...sameFamilyMembers].find(
        (item) =>
          item.member_number?.toUpperCase() === normalizedOther &&
          item.id !== center.id,
      );
      if (!target) {
        setError(`No demo member found with number ${normalizedOther}.`);
        return;
      }
      await handleQuickLink(target, linkRole);
      return;
    }

    setLinkingId("manual");
    try {
      const requestBody =
        linkRole === "as-father"
          ? {
              rootMemberId: anchorRootId,
              childMemberId: center.id,
              otherMemberNumber: normalizedOther,
              relationshipType: "father" as const,
            }
          : {
              rootMemberId: anchorRootId,
              parentMemberId: center.id,
              otherMemberNumber: normalizedOther,
              relationshipType: (center.gender === "female"
                ? "mother"
                : "father") as "father" | "mother",
            };

      const response = await fetch("/api/members/link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const payload = (await response.json()) as LookupPayload;
      if (!response.ok || !payload.member) {
        throw new Error(payload.error ?? "Unable to link membership number.");
      }
      applyLinkGraphResponse(
        payload,
        `Linked ${normalizedOther} into the family tree.`,
      );
    } catch (linkError) {
      setError(
        linkError instanceof Error
          ? linkError.message
          : "Unable to link membership number.",
      );
    } finally {
      setLinkingId(null);
    }
  }

  const center =
    members.find((member) => member.id === centerId) ??
    sameFamilyMembers.find((member) => member.id === centerId) ??
    rootMember;
  const generationData = center
    ? getGenerations(center, members, relationships)
    : { generations: [], centerGenerationIndex: 0 };
  const immediateFamily = center
    ? getImmediateFamily(center, members, relationships)
    : null;

  const allTableRows = buildFamilyTreeTableRows(members, relationships);
  const allUnlinkedRows = buildUnlinkedFamilyRows(sameFamilyMembers);
  const rowByMemberId = new Map(
    allTableRows.map((row) => [row.member.id, row]),
  );

  const trimmedSearch = search.trim().toLowerCase();
  const matchesRowSearch = (row: FamilyTreeTableRow) =>
    `${row.familyCode} ${row.regNo} ${row.cardNo} ${row.nativePlace} ${row.membershipNo} ${row.surname} ${row.name} ${row.fatherName}`
      .toLowerCase()
      .includes(trimmedSearch);

  const filteredTableRows = trimmedSearch
    ? allTableRows.filter(matchesRowSearch)
    : allTableRows;
  const filteredUnlinkedRows = trimmedSearch
    ? allUnlinkedRows.filter(matchesRowSearch)
    : allUnlinkedRows;

  const hasLinkedFather = Boolean(
    center && relationships.some((rel) => rel.child_member_id === center.id),
  );

  const shownGenerations = generationData.generations.map((generation) =>
    trimmedSearch
      ? generation.filter((member) => {
          const row = rowByMemberId.get(member.id);
          return `${row?.familyCode ?? ""} ${row?.regNo ?? ""} ${row?.cardNo ?? ""} ${member.given_name} ${member.family_name} ${member.member_number ?? ""} ${member.city ?? ""} ${row?.fatherName ?? ""}`
            .toLowerCase()
            .includes(trimmedSearch);
        })
      : generation,
  );
  const hasVisibleGenerationMembers = shownGenerations.some(
    (generation) => generation.length > 0,
  );

  const visualTreeClass =
    viewMode === "vertical"
      ? "vertical"
      : viewMode === "horizontal"
        ? "horizontal"
        : "tree";

  const showTable = viewMode === "both" || viewMode === "table";
  const showVisualTree = viewMode !== "table";

  const selectedTableRow = center ? rowByMemberId.get(center.id) : undefined;
  const rootLabel = rootMember
    ? isPlaceholderMemberNumber(rootMember.member_number)
      ? `${rootMember.given_name} ${rootMember.family_name}`
      : rootMember.member_number || rootMember.given_name
    : "";

  return (
    <main className="site-shell">
      <header className="topbar">
        <Link
          className="brand"
          href="/"
          aria-label="Bombay Halai Memon Jamat home"
        >
          <Image
            alt="Bombay Halai Memon Jamat Karachi emblem"
            className="brand__logo"
            height={54}
            priority
            src="/BHMJ%20Karachi%20Emblem%20Logo.png"
            width={54}
          />
          <span className="brand__name">
            Bombay Halai
            <br />
            Memon Jamat
          </span>
        </Link>
        <div className="topbar__right">
          <span className="privacy-label">
            <span aria-hidden="true">●</span>{" "}
            {isDemoView ? "Family tree demo" : "Member portal"}
          </span>
          {screen === "home" && (
            <button
              className="button button--quiet"
              onClick={switchMember}
              type="button"
            >
              Switch member
            </button>
          )}
        </div>
      </header>

      {screen === "home" && (
        <PortalErrorBoundary onReset={switchMember}>
          <div className="workspace">
            <aside className="sidebar">
              <div className="sidebar__eyebrow">MEMBER SPACE</div>
              <button
                className={`nav-item${section === "family" ? " nav-item--active" : ""}`}
                onClick={() => setSection("family")}
                type="button"
              >
                <span className="nav-item__icon">⌂</span> Family tree
              </button>
              <button
                className={`nav-item${section === "register" ? " nav-item--active" : ""}`}
                onClick={() => setSection("register")}
                type="button"
              >
                <span className="nav-item__icon">+</span> Register member
              </button>
              <button
                className={`nav-item${section === "updates" ? " nav-item--active" : ""}`}
                onClick={() => setSection("updates")}
                type="button"
              >
                <span className="nav-item__icon">◷</span> Jamat updates
              </button>
              <div className="sidebar__foot">
                <span className="sidebar__avatar">
                  {rootMember
                    ? getSafeInitials(rootMember.given_name, rootMember.family_name)
                    : "BH"}
                </span>
                <span>
                  <strong>
                    {rootMember
                      ? `${rootMember.given_name ?? ""} ${rootMember.family_name ?? ""}`.trim() ||
                        "Member lookup"
                      : "Member lookup"}
                  </strong>
                  <small>
                    {rootMember &&
                    !isPlaceholderMemberNumber(rootMember.member_number)
                      ? rootMember.member_number
                      : selectedTableRow?.familyCode || "Member record"}
                  </small>
                </span>
              </div>
            </aside>

            <section className="main-panel">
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
            {notice && (
              <div
                className="notice notice--inline notice--success"
                role="status"
              >
                <span>{notice}</span>
                <button
                  aria-label="Dismiss notice"
                  className="notice__close"
                  onClick={() => setNotice("")}
                  type="button"
                >
                  ×
                </button>
              </div>
            )}

            {section === "family" && (
              <>
                <div className="page-heading">
                  <div>
                    <span className="eyebrow">YOUR ROOTS, YOUR STORY</span>
                    <h1>Member details &amp; family tree</h1>
                    <p>
                      View member details, the hierarchical lineage table, and
                      every connected generation.
                    </p>
                  </div>
                  <div className="heading-badge">
                    <span aria-hidden="true">✦</span>{" "}
                    {isDemoView ? "Sample demo tree" : "Supabase member record"}
                  </div>
                </div>

                {center ? (
                  <>
                    <MemberDetailsCard
                      member={center}
                      familyCode={selectedTableRow?.familyCode}
                      resolvedFatherName={selectedTableRow?.fatherName}
                      isRootMember={center.id === rootMember?.id}
                      rootMemberLabel={rootLabel}
                      totalMembers={members.length}
                      totalGenerations={generationData.generations.length}
                      onResetToRoot={() => {
                        if (rootMember) setCenterId(rootMember.id);
                      }}
                    />

                    <div className="tree-toolbar">
                      <label className="searchbox">
                        <span aria-hidden="true">⌕</span>
                        <input
                          aria-label="Search family members"
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Search by code (F-01), reg no, name, or native place"
                          value={search}
                        />
                      </label>
                      <div
                        className="view-switch"
                        aria-label="Family tree display mode"
                      >
                        {(
                          [
                            ["both", "Table & Tree"],
                            ["table", "Table"],
                            ["tree", "Tree"],
                            ["vertical", "Vertical"],
                            ["horizontal", "Horizontal"],
                          ] as const
                        ).map(([mode, label]) => (
                          <button
                            aria-pressed={viewMode === mode}
                            className={
                              viewMode === mode ? "view-switch__active" : ""
                            }
                            key={mode}
                            onClick={() => setViewMode(mode)}
                            type="button"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {showLinkPanel && (
                      <form className="link-panel" onSubmit={handleManualLink}>
                        <div className="link-panel__head">
                          <div>
                            <strong>
                              Link family member for{" "}
                              {[center.given_name, center.family_name]
                                .filter(Boolean)
                                .join(" ")}
                            </strong>
                            <small>
                              Connect an existing membership # or add a Father record
                              to group siblings together in the family tree.
                            </small>
                          </div>
                          <button
                            className="button button--quiet button--small"
                            onClick={() => setShowLinkPanel(false)}
                            type="button"
                          >
                            Close
                          </button>
                        </div>

                        <div className="choice-row">
                          <button
                            aria-pressed={linkMode === "existing"}
                            className={`choice-pill${linkMode === "existing" ? " choice-pill--active" : ""}`}
                            onClick={() => setLinkMode("existing")}
                            type="button"
                          >
                            Link existing Membership #
                          </button>
                          <button
                            aria-pressed={linkMode === "create-parent"}
                            className={`choice-pill${linkMode === "create-parent" ? " choice-pill--active" : ""}`}
                            onClick={() => setLinkMode("create-parent")}
                            type="button"
                          >
                            Add Father record &amp; siblings
                          </button>
                        </div>

                        {linkMode === "existing" ? (
                          <div className="registration-grid">
                            <label>
                              Relationship to{" "}
                              {center.given_name || "selected member"}
                              <select
                                onChange={(e) =>
                                  setLinkRole(
                                    e.target.value as "as-father" | "as-child",
                                  )
                                }
                                value={linkRole}
                              >
                                <option value="as-father">
                                  That member is Father of{" "}
                                  {center.given_name || "selected member"}
                                </option>
                                <option value="as-child">
                                  That member is Child of{" "}
                                  {center.given_name || "selected member"}
                                </option>
                              </select>
                            </label>
                            <label>
                              Other Member&apos;s Membership No.
                              <input
                                onChange={(e) =>
                                  setLinkMemberNumber(e.target.value)
                                }
                                placeholder="e.g. 0852-168-Datha"
                                required
                                value={linkMemberNumber}
                              />
                            </label>
                          </div>
                        ) : (
                          <>
                            <div className="registration-grid">
                              <label>
                                Father&apos;s Name
                                <input
                                  onChange={(e) =>
                                    setNewFatherName(e.target.value)
                                  }
                                  placeholder="e.g. Qasim Suleman"
                                  required
                                  value={newFatherName}
                                />
                              </label>
                              <label>
                                <span>
                                  Father Membership No.{" "}
                                  <span className="optional">(optional)</span>
                                </span>
                                <input
                                  onChange={(e) =>
                                    setNewFatherMemberNumber(e.target.value)
                                  }
                                  placeholder="Leave blank if no separate card"
                                  value={newFatherMemberNumber}
                                />
                              </label>
                            </div>
                            <div className="choice-row">
                              <button
                                aria-pressed={newFatherAlive}
                                className={`choice-pill${newFatherAlive ? " choice-pill--active" : ""}`}
                                onClick={() => setNewFatherAlive(true)}
                                type="button"
                              >
                                Father is Alive
                              </button>
                              <button
                                aria-pressed={!newFatherAlive}
                                className={`choice-pill${!newFatherAlive ? " choice-pill--active" : ""}`}
                                onClick={() => setNewFatherAlive(false)}
                                type="button"
                              >
                                Father is Deceased (Late)
                              </button>
                            </div>
                            {sameFamilyMembers.length > 0 && (
                              <div className="link-panel__siblings">
                                <span className="link-panel__siblings-label">
                                  Also link these {center.family_name} directory
                                  members as siblings under {newFatherName || "this father"}:
                                </span>
                                <div className="link-panel__sibling-list">
                                  {sameFamilyMembers
                                    .filter((m) => m.id !== center.id)
                                    .map((m) => {
                                      const checked =
                                        selectedSiblingIds.includes(m.id);
                                      return (
                                        <label
                                          className="link-panel__sibling-item"
                                          key={m.id}
                                        >
                                          <input
                                            checked={checked}
                                            onChange={() =>
                                              setSelectedSiblingIds((prev) =>
                                                checked
                                                  ? prev.filter(
                                                      (id) => id !== m.id,
                                                    )
                                                  : [...prev, m.id],
                                              )
                                            }
                                            type="checkbox"
                                          />
                                          <span>
                                            {m.given_name} {m.family_name}{" "}
                                            {m.member_number &&
                                            !isPlaceholderMemberNumber(
                                              m.member_number,
                                            )
                                              ? `(${m.member_number})`
                                              : ""}
                                          </span>
                                        </label>
                                      );
                                    })}
                                </div>
                              </div>
                            )}
                          </>
                        )}

                        <div className="link-panel__foot">
                          <button
                            className="button button--primary button--small"
                            disabled={Boolean(linkingId)}
                            type="submit"
                          >
                            {linkingId === "manual"
                              ? "Saving family link…"
                              : "Save family link"}
                          </button>
                        </div>
                      </form>
                    )}

                    {showTable && (
                      <FamilyTreeTable
                        rows={filteredTableRows}
                        unlinkedRows={filteredUnlinkedRows}
                        selectedMember={center}
                        selectedMemberId={center.id}
                        canQuickLink={allUnlinkedRows.length > 0}
                        hasLinkedFather={hasLinkedFather}
                        linkingId={linkingId}
                        onSelectMember={(id) => setCenterId(id)}
                        onQuickLink={handleQuickLink}
                        onToggleLinkPanel={() =>
                          setShowLinkPanel((prev) => !prev)
                        }
                      />
                    )}

                    {showVisualTree && immediateFamily && (
                      <section
                        className="family-navigation"
                        aria-label="Navigate immediate family"
                      >
                        <div className="family-navigation__group">
                          <h2>Parents</h2>
                          {immediateFamily.parents.length ? (
                            <div className="family-navigation__items">
                              {immediateFamily.parents.map(
                                ({ member, role }) => (
                                  <MemberCard
                                    key={member.id}
                                    member={member}
                                    selected={false}
                                    selectedLabel=""
                                    subtitle={
                                      role.charAt(0).toUpperCase() +
                                      role.slice(1)
                                    }
                                    onSelect={() => setCenterId(member.id)}
                                  />
                                ),
                              )}
                            </div>
                          ) : (
                            <p className="family-navigation__empty">
                              No linked parents.
                            </p>
                          )}
                        </div>

                        <div className="family-navigation__group">
                          <h2>Siblings</h2>
                          {immediateFamily.siblings.length ? (
                            <div className="family-navigation__items">
                              {immediateFamily.siblings.map((member) => (
                                <MemberCard
                                  key={member.id}
                                  member={member}
                                  selected={false}
                                  selectedLabel=""
                                  onSelect={() => setCenterId(member.id)}
                                />
                              ))}
                            </div>
                          ) : (
                            <p className="family-navigation__empty">
                              No linked siblings.
                            </p>
                          )}
                        </div>

                        <div className="family-navigation__group">
                          <h2>Children</h2>
                          {immediateFamily.children.length ? (
                            <div className="family-navigation__items">
                              {immediateFamily.children.map((member) => (
                                <MemberCard
                                  key={member.id}
                                  member={member}
                                  selected={false}
                                  selectedLabel=""
                                  onSelect={() => setCenterId(member.id)}
                                />
                              ))}
                            </div>
                          ) : (
                            <p className="family-navigation__empty">
                              No linked children.
                            </p>
                          )}
                        </div>
                      </section>
                    )}

                    {showVisualTree &&
                      (hasVisibleGenerationMembers ? (
                        <>
                          <div
                            className={`generations generations--${visualTreeClass}`}
                            aria-label="Complete family tree generations"
                          >
                            {shownGenerations.map(
                              (generation, index) =>
                                generation.length > 0 && (
                                  <section
                                    className={`generation${
                                      index ===
                                      generationData.centerGenerationIndex
                                        ? " generation--center"
                                        : ""
                                    }`}
                                    key={`${index}-${generation[0].id}`}
                                  >
                                    <span className="generation__label">
                                      {getGenerationLabel(
                                        index,
                                        generationData.centerGenerationIndex,
                                        isDemoView,
                                      )}
                                    </span>
                                    <div className="generation__members">
                                      {generation.map((member) => (
                                        <MemberCard
                                          key={member.id}
                                          member={member}
                                          selected={member.id === center.id}
                                          selectedLabel="Selected"
                                          subtitle={
                                            rowByMemberId.get(member.id)
                                              ?.familyCode
                                          }
                                          onSelect={() => setCenterId(member.id)}
                                        />
                                      ))}
                                    </div>
                                  </section>
                                ),
                            )}
                          </div>
                          {members.length === 1 && (
                            <p className="inline-empty">
                              {totalRelationshipsInDb === 0
                                ? sameFamilyMembers.length > 0
                                  ? `Found ${sameFamilyMembers.length} matching ${center.family_name} member(s) in the table above. Use Set Father, Set Child, or + Link family member to connect them.`
                                  : "No parent-child links are in the Supabase family_relationships table yet. Use + Link family member or Register member to build the tree."
                                : "No parent or child links are recorded in family_relationships for this member yet."}
                            </p>
                          )}
                        </>
                      ) : (
                        <div className="empty-state">
                          <span className="empty-state__icon">⌕</span>
                          <h2>No matching family members</h2>
                          <p>
                            No one in this family tree matches &ldquo;{search}
                            &rdquo;.
                          </p>
                          <button
                            className="button button--outline button--small"
                            style={{ marginTop: "14px" }}
                            onClick={() => setSearch("")}
                            type="button"
                          >
                            Clear search
                          </button>
                        </div>
                      ))}
                  </>
                ) : (
                  <div className="empty-state">
                    <span className="empty-state__icon">♧</span>
                    <h2>No member selected</h2>
                    <p>Look up a membership number to view member details.</p>
                  </div>
                )}
              </>
            )}

            {section === "register" && (
              <div className="register-workspace-wrap">
                <RegistrationForm
                  isDemoMode={isDemoView}
                  onCancel={() => setSection("family")}
                  onDemoRegister={handleDemoRegistration}
                  onSuccess={handleRegistrationSuccess}
                />
              </div>
            )}

            {section === "updates" && (
              <>
                <div className="page-heading">
                  <div>
                    <span className="eyebrow">WHAT’S HAPPENING</span>
                    <h1>Jamat updates</h1>
                    <p>
                      Announcements, community events, and opportunities for
                      members.
                    </p>
                  </div>
                </div>
                {posts.length ? (
                  <div className="post-list">
                    {posts.map((post) => (
                      <article className="post-card" key={post.id}>
                        <div
                          className={`post-card__category post-card__category--${post.category}`}
                        >
                          {post.category}
                        </div>
                        <h2>{post.title}</h2>
                        <p>{post.body}</p>
                        <time dateTime={post.created_at}>
                          {displayDate(post.created_at)}
                        </time>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">
                    <span className="empty-state__icon">✳</span>
                    <h2>Nothing posted yet</h2>
                    <p>
                      Check back soon for Jamat announcements and opportunities.
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
        </PortalErrorBoundary>
      )}

      {screen !== "home" && (
        <div className="entry-layout">
          <section className="welcome-panel">
            <div className="welcome-panel__content">
              <span className="eyebrow">ROOTED IN FAMILY. CONNECTED AS ONE.</span>
              <h1>
                Your family story,
                <br />
                <em>all in one place.</em>
              </h1>
              <p>
                Enter your Jamat membership number to view your member details
                and family tree, or register a member with father and
                grandfather lineage.
              </p>
              <div className="welcome-points">
                <div>
                  <span className="welcome-points__icon">⌘</span>
                  <span>
                    <strong>Hierarchical family register</strong>
                    <small>
                      View your F-01 lineage table, Reg. No., Card No., and
                      every connected generation.
                    </small>
                  </span>
                </div>
                <div>
                  <span className="welcome-points__icon">◈</span>
                  <span>
                    <strong>Guided member registration</strong>
                    <small>
                      Links self, father (alive or deceased/replaced #), and
                      grandfather records automatically.
                    </small>
                  </span>
                </div>
                <div>
                  <span className="welcome-points__icon">✦</span>
                  <span>
                    <strong>Direct membership lookup</strong>
                    <small>
                      Find your record instantly from Supabase using your Jamat
                      membership number.
                    </small>
                  </span>
                </div>
              </div>
            </div>
            <div className="welcome-panel__foot">
              A place to remember where we come from.
            </div>
          </section>

          <section className="entry-panel">
            {error && (
              <div
                className="notice notice--inline notice--entry notice--error"
                role="alert"
              >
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
            {notice && (
              <div
                className="notice notice--inline notice--entry notice--success"
                role="status"
              >
                <span>{notice}</span>
                <button
                  aria-label="Dismiss notice"
                  className="notice__close"
                  onClick={() => setNotice("")}
                  type="button"
                >
                  ×
                </button>
              </div>
            )}

            {screen === "lookup" && (
              <>
                {supabaseConfigured === false && !isDemoView && (
                  <div className="setup-notice">
                    <strong>Supabase database not connected yet</strong>
                    <span>
                      Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                      <code>SUPABASE_SERVICE_ROLE_KEY</code> to connect live
                      records, or preview the sample family tree below.
                    </span>
                  </div>
                )}

                <div className="auth-card">
                  <div className="auth-card__top">
                    <span className="eyebrow">
                      {isDemoView ? "FAMILY TREE DEMO" : "MEMBER DIRECTORY"}
                    </span>
                    <h2>
                      {isDemoView
                        ? "Explore the family tree"
                        : "Enter membership number"}
                    </h2>
                    <p>
                      Enter your Jamat membership number from the members
                      registry to view your details, relationship table, and
                      family tree.
                    </p>
                  </div>

                  <form className="form-stack" onSubmit={lookupMember}>
                    <label>
                      Membership number
                      <input
                        autoComplete="off"
                        onChange={(event) =>
                          setMemberNumber(event.target.value)
                        }
                        placeholder={
                          isDemoView
                            ? "e.g. 0727-043-Datha"
                            : "e.g. 0727-043-Datha or 0127-127-Savar Kundla"
                        }
                        required
                        value={memberNumber}
                      />
                    </label>
                    <button
                      className="button button--primary button--full"
                      disabled={busy}
                      type="submit"
                    >
                      {busy
                        ? "Looking up member…"
                        : "View details & family tree"}{" "}
                      <span aria-hidden="true">→</span>
                    </button>
                  </form>

                  <div className="auth-divider">
                    <span>NEW MEMBER OR LINEAGE LINK</span>
                  </div>
                  <button
                    className="button button--outline button--full"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setNotice("");
                      setScreen("register");
                    }}
                    type="button"
                  >
                    Open member registration form
                  </button>

                  {(supabaseConfigured === false || isDemoView) && (
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() => openDemoMember("0727-043-Datha")}
                      type="button"
                    >
                      Preview sample family tree (0727-043-Datha)
                    </button>
                  )}

                  <p className="auth-footnote">
                    <span aria-hidden="true">▣</span> Password authentication
                    will be added in a future update.
                  </p>
                </div>
              </>
            )}

            {screen === "register" && (
              <div className="auth-card auth-card--wide">
                <RegistrationForm
                  isDemoMode={isDemoView}
                  onCancel={() => {
                    setError("");
                    setNotice("");
                    setScreen("lookup");
                  }}
                  onDemoRegister={handleDemoRegistration}
                  onSuccess={handleRegistrationSuccess}
                />
              </div>
            )}

            <div className="entry-panel__footer">
              Bombay Halai Memon Jamat <span>·</span> Family. Community.
              Belonging.
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
