"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import Image from "next/image";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { demoMembers, demoRelationships } from "@/lib/demo-family";

type Member = {
  id: string;
  member_number: string;
  given_name: string;
  family_name: string;
  gender: string | null;
  date_of_birth: string | null;
  date_of_death: string | null;
  city: string | null;
};

type Relationship = {
  parent_member_id: string;
  child_member_id: string;
  relationship_type: "father" | "mother" | "parent";
};

type Post = {
  id: string;
  title: string;
  body: string;
  category: "announcement" | "opportunity" | "event";
  created_at: string;
};

type RegistrationRequest = {
  id: string;
  given_name: string;
  family_name: string;
  father_member_number: string | null;
  mother_member_number: string | null;
  applicant_phone_e164: string;
  date_of_birth: string | null;
  city: string | null;
  created_at: string;
};

type Screen =
  | "signin"
  | "admin-signin"
  | "password-change"
  | "home";
type Section = "family" | "updates" | "admin";
type TreeStyle = "vertical" | "horizontal" | "tree";
const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

function displayDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(value),
  );
}

function getGenerations(center: Member, members: Member[], relationships: Relationship[]) {
  const byId = new Map(members.map((member) => [member.id, member]));
  const visited = new Set([center.id]);
  const ancestors: Member[][] = [];
  const parentIds = relationships
    .filter((relationship) => relationship.child_member_id === center.id)
    .map((relationship) => relationship.parent_member_id);
  const siblingIds = relationships
    .filter((relationship) => parentIds.includes(relationship.parent_member_id))
    .map((relationship) => relationship.child_member_id);
  const sameGeneration = [...new Set([center.id, ...siblingIds])]
    .map((id) => byId.get(id))
    .filter((member): member is Member => !!member);
  sameGeneration.forEach((member) => visited.add(member.id));
  let current = [center.id];

  for (let depth = 0; depth < 8; depth += 1) {
    const ids = relationships
      .filter((relationship) => current.includes(relationship.child_member_id))
      .map((relationship) => relationship.parent_member_id)
      .filter((id) => !visited.has(id));
    const generation = [...new Set(ids)].map((id) => byId.get(id)).filter((member): member is Member => !!member);
    if (!generation.length) break;
    generation.forEach((member) => visited.add(member.id));
    ancestors.unshift(generation);
    current = generation.map((member) => member.id);
  }

  const descendants: Member[][] = [];
  current = sameGeneration.map((member) => member.id);
  for (let depth = 0; depth < 8; depth += 1) {
    const ids = relationships
      .filter((relationship) => current.includes(relationship.parent_member_id))
      .map((relationship) => relationship.child_member_id)
      .filter((id) => !visited.has(id));
    const generation = [...new Set(ids)].map((id) => byId.get(id)).filter((member): member is Member => !!member);
    if (!generation.length) break;
    generation.forEach((member) => visited.add(member.id));
    descendants.push(generation);
    current = generation.map((member) => member.id);
  }

  return [...ancestors, sameGeneration, ...descendants];
}

function getImmediateFamily(center: Member, members: Member[], relationships: Relationship[]) {
  const parentIds = new Set(
    relationships
      .filter((relationship) => relationship.child_member_id === center.id)
      .map((relationship) => relationship.parent_member_id),
  );
  const childIds = new Set(
    relationships
      .filter((relationship) => relationship.parent_member_id === center.id)
      .map((relationship) => relationship.child_member_id),
  );

  return {
    parents: members.filter((member) => parentIds.has(member.id)),
    siblings: members.filter((member) =>
      member.id !== center.id &&
      relationships.some(
        (relationship) =>
          relationship.child_member_id === member.id &&
          parentIds.has(relationship.parent_member_id),
      ),
    ),
    children: members.filter((member) => childIds.has(member.id)),
  };
}

function MemberCard({ member, selected, selectedLabel, onSelect }: { member: Member; selected: boolean; selectedLabel: string; onSelect: () => void }) {
  const initials = `${member.given_name.charAt(0)}${member.family_name.charAt(0)}`.toUpperCase();
  return (
    <button className={`member-card${selected ? " member-card--selected" : ""}`} onClick={onSelect} type="button">
      <span className="member-avatar" aria-hidden="true">{initials}</span>
      <span className="member-card__copy">
        <strong>{member.given_name} {member.family_name}</strong>
        <span>{member.member_number}</span>
        {member.city && <span>{member.city}</span>}
      </span>
      {selected && <span className="member-card__tag">{selectedLabel}</span>}
    </button>
  );
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("signin");
  const [section, setSection] = useState<Section>("family");
  const [treeStyle, setTreeStyle] = useState<TreeStyle>("tree");
  const [memberNumber, setMemberNumber] = useState("");
  const [memberPassword, setMemberPassword] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verifiedUser, setVerifiedUser] = useState<User | null>(null);
  const [pendingUser, setPendingUser] = useState<User | null>(null);
  const [pendingMemberNumber, setPendingMemberNumber] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [centerId, setCenterId] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [requests, setRequests] = useState<RegistrationRequest[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const client = useMemo(() => {
    try {
      return getSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);
  const configured = demoMode || client !== null;

  const loadWorkspace = useCallback(async (user: User, requestedNumber?: string) => {
    if (!client) return;
    setError("");
    setVerifiedUser(user);
    const { data: adminStatus, error: adminError } = await client.rpc("is_jamat_admin");
    if (adminError) throw adminError;
    const admin = Boolean(adminStatus);
    setIsAdmin(admin);

    const { data: ownMemberId, error: ownMemberError } = await client.rpc("my_member_id");
    if (ownMemberError) throw ownMemberError;

    let activeMember: Member | null = null;
    if (requestedNumber) {
      const { data, error: requestedMemberError } = await client
        .from("members")
        .select("*")
        .eq("member_number", requestedNumber)
        .maybeSingle();
      if (requestedMemberError) throw requestedMemberError;
      activeMember = data as Member | null;
    }
    if (!activeMember && ownMemberId) {
      const { data, error: ownDataError } = await client
        .from("members")
        .select("*")
        .eq("id", ownMemberId)
        .maybeSingle();
      if (ownDataError) throw ownDataError;
      activeMember = data as Member | null;
    }

    if (!activeMember && !admin) {
      setVerifiedUser(user);
      setNotice("This account is not linked to an approved membership. Please contact the Jamat administrator.");
      setScreen("signin");
      return;
    }

    const [memberResult, relationshipResult, postResult] = await Promise.all([
      client.from("members").select("*").order("family_name"),
      client.from("family_relationships").select("parent_member_id, child_member_id, relationship_type"),
      client.from("community_posts").select("id, title, body, category, created_at").eq("published", true).order("created_at", { ascending: false }),
    ]);
    if (memberResult.error) throw memberResult.error;
    if (relationshipResult.error) throw relationshipResult.error;
    if (postResult.error) throw postResult.error;

    setMembers((memberResult.data ?? []) as Member[]);
    setRelationships((relationshipResult.data ?? []) as Relationship[]);
    setPosts((postResult.data ?? []) as Post[]);
    setCenterId(activeMember?.id ?? "");
    setScreen("home");
    setSection("family");

    if (admin) {
      const { data: pendingRequests, error: requestsError } = await client
        .from("registration_requests")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: true });
      if (requestsError) throw requestsError;
      setRequests((pendingRequests ?? []) as RegistrationRequest[]);
    }
  }, [client]);

  const continueWithAuthenticatedUser = useCallback(async (
    user: User,
    requestedNumber?: string,
    requireAdmin = false,
  ) => {
    if (!client) return;

    if (requireAdmin) {
      const { data: isAdministrator, error: adminError } = await client.rpc("is_jamat_admin");
      if (adminError) throw adminError;
      if (!isAdministrator) {
        const { error: signOutError } = await client.auth.signOut();
        if (signOutError) throw signOutError;
        throw new Error("Administrator access is not enabled for this account.");
      }
    }

    const { data: mustChangePassword, error: passwordStatusError } =
      await client.rpc("must_change_password");
    if (passwordStatusError) throw passwordStatusError;

    if (mustChangePassword) {
      setPendingUser(user);
      setPendingMemberNumber(requestedNumber ?? "");
      setNewPassword("");
      setConfirmPassword("");
      setScreen("password-change");
      return;
    }

    setPendingUser(null);
    setPendingMemberNumber("");
    await loadWorkspace(user, requestedNumber);
  }, [client, loadWorkspace]);

  useEffect(() => {
    if (!client || demoMode) return;
    let active = true;
    void (async () => {
      const { data, error: sessionError } = await client.auth.getSession();
      if (!active) return;
      if (sessionError) {
        setError(sessionError.message);
        return;
      }
      if (data.session) {
        continueWithAuthenticatedUser(data.session.user).catch((loadError: Error) => setError(loadError.message));
      }
    })();
    return () => {
      active = false;
    };
  }, [client, continueWithAuthenticatedUser]);

  const center = members.find((member) => member.id === centerId);
  const generations = center ? getGenerations(center, members, relationships) : [];
  const immediateFamily = center ? getImmediateFamily(center, members, relationships) : null;
  const shownGenerations = generations.map((generation) =>
    generation.filter((member) =>
      `${member.given_name} ${member.family_name} ${member.member_number}`.toLowerCase().includes(search.toLowerCase()),
    ),
  );

  async function signInMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          memberNumber: memberNumber.trim(),
          password: memberPassword,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Unable to sign in.");
      }
      if (!client) throw new Error("Member access is not configured yet.");

      const { data, error: userError } = await client.auth.getUser();
      if (userError || !data.user) {
        throw new Error("Unable to establish a secure session. Please try again.");
      }

      setMemberPassword("");
      await continueWithAuthenticatedUser(data.user, memberNumber.trim().toUpperCase());
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  function signInDemo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    const requestedNumber = memberNumber.trim().toUpperCase();
    const selectedMember = demoMembers.find((member) => member.member_number === requestedNumber);
    if (!selectedMember) {
      setError("Demo member number not found. Try DEMO-000001.");
      setBusy(false);
      return;
    }

    setMembers(demoMembers);
    setRelationships(demoRelationships);
    setPosts([]);
    setRequests([]);
    setIsAdmin(false);
    setVerifiedUser(null);
    setCenterId(selectedMember.id);
    setSection("family");
    setSearch("");
    setNotice("Demo mode: this tree uses fictional sample data, not live member records.");
    setScreen("home");
    setBusy(false);
  }

  async function signInAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: signInError } = await client.auth.signInWithPassword({
        phone: adminPhone.trim(),
        password: adminPassword,
      });
      if (signInError || !data.user) {
        throw new Error("The administrator phone number or password is incorrect.");
      }
      setAdminPassword("");
      await continueWithAuthenticatedUser(data.user, undefined, true);
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !pendingUser) return;
    if (newPassword.length < 12) {
      setError("Choose a password with at least 12 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) throw new Error("Your session has expired. Sign in again.");

      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          authorization: `Bearer ${sessionData.session.access_token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ password: newPassword }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to update your password.");

      setPendingUser(null);
      setNewPassword("");
      setConfirmPassword("");
      setNotice(result.message ?? "Your password has been updated.");
      await loadWorkspace(pendingUser, pendingMemberNumber || undefined);
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "Unable to update your password.");
    } finally {
      setBusy(false);
    }
  }

  async function approveRequest(request: RegistrationRequest) {
    if (!client) return;
    setError("");
    setBusy(true);
    const { data, error: approvalError } = await client.rpc("approve_registration_request", { request_id: request.id });
    if (approvalError) {
      setError(approvalError.message);
    } else {
      setRequests((current) => current.filter((item) => item.id !== request.id));
      setNotice(`Membership approved. New registration number: ${data as string}. Create a Supabase account for this member with a unique temporary password.`);
    }
    setBusy(false);
  }

  async function rejectRequest(requestId: string) {
    if (!client) return;
    setError("");
    setBusy(true);
    const { error: rejectionError } = await client
      .from("registration_requests")
      .update({ status: "rejected" })
      .eq("id", requestId);
    if (rejectionError) setError(rejectionError.message);
    else setRequests((current) => current.filter((request) => request.id !== requestId));
    setBusy(false);
  }

  async function publishPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !verifiedUser) return;
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const { data, error: postError } = await client
      .from("community_posts")
      .insert({
        title: String(formData.get("title") ?? "").trim(),
        body: String(formData.get("body") ?? "").trim(),
        category: String(formData.get("category") ?? "announcement"),
        published: true,
        created_by: verifiedUser.id,
      })
      .select("id, title, body, category, created_at")
      .single();
    if (postError) setError(postError.message);
    else {
      setPosts((current) => [data as Post, ...current]);
      form.reset();
      setNotice("Your update has been published.");
    }
    setBusy(false);
  }

  async function signOut() {
    if (demoMode) {
      setMembers([]);
      setRelationships([]);
      setCenterId("");
      setScreen("signin");
      setNotice("");
      setError("");
      return;
    }
    if (!client) return;
    const { error: signOutError } = await client.auth.signOut();
    if (signOutError) {
      setError(signOutError.message);
      return;
    }
    setVerifiedUser(null);
    setMembers([]);
    setRelationships([]);
    setIsAdmin(false);
    setPendingUser(null);
    setPendingMemberNumber("");
    setAdminPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setScreen("signin");
    setNotice("You have been securely signed out.");
  }

  return (
    <main className="site-shell">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="Bombay Halai Memon Jamat home">
          <Image
            alt="Bombay Halai Memon Jamat Karachi emblem"
            className="brand__logo"
            height={54}
            priority
            src="/BHMJ%20Karachi%20Emblem%20Logo.png"
            width={54}
          />
          <span className="brand__name">Bombay Halai<br />Memon Jamat</span>
        </Link>
        <div className="topbar__right">
          <span className="privacy-label"><span aria-hidden="true">●</span> {demoMode ? "Family tree demo" : "Private member portal"}</span>
          {screen === "home" && <button className="button button--quiet" onClick={signOut} type="button">Sign out</button>}
        </div>
      </header>

      {error && <div className="notice notice--error" role="alert">{error}</div>}
      {notice && <div className="notice notice--success" role="status">{notice}</div>}

      {screen === "home" && (
        <div className="workspace">
          <aside className="sidebar">
            <div className="sidebar__eyebrow">MEMBER SPACE</div>
            <button className={`nav-item${section === "family" ? " nav-item--active" : ""}`} onClick={() => setSection("family")} type="button">
              <span className="nav-item__icon">⌂</span> Family tree
            </button>
            <button className={`nav-item${section === "updates" ? " nav-item--active" : ""}`} onClick={() => setSection("updates")} type="button">
              <span className="nav-item__icon">◷</span> Jamat updates
            </button>
            {isAdmin && (
              <button className={`nav-item${section === "admin" ? " nav-item--active" : ""}`} onClick={() => setSection("admin")} type="button">
                <span className="nav-item__icon">⚙</span> Admin desk
                {!!requests.length && <span className="nav-item__count">{requests.length}</span>}
              </button>
            )}
            <div className="sidebar__foot">
              <span className="sidebar__avatar">{center?.member_number.slice(-2) ?? "BH"}</span>
              <span><strong>{demoMode ? "Demo access" : "Member access"}</strong><small>{demoMode ? "Sample data only" : "Registration number"}</small></span>
            </div>
          </aside>

          <section className="main-panel">
            {section === "family" && (
              <>
                <div className="page-heading">
                  <div>
                    <span className="eyebrow">YOUR ROOTS, YOUR STORY</span>
                    <h1>Family tree</h1>
                    <p>Explore the generations connected to your family.</p>
                  </div>
                  <div className="heading-badge"><span aria-hidden="true">✦</span> {demoMode ? "Sample demo tree" : "Private to your family"}</div>
                </div>
                {center ? (
                  <>
                    <div className="tree-toolbar">
                      <label className="searchbox">
                        <span aria-hidden="true">⌕</span>
                        <input aria-label="Search family members" onChange={(event) => setSearch(event.target.value)} placeholder="Find someone in your family" value={search} />
                      </label>
                      <div className="view-switch" aria-label="Family tree layout">
                        {(["tree", "vertical", "horizontal"] as const).map((style) => (
                          <button
                            aria-pressed={treeStyle === style}
                            className={treeStyle === style ? "view-switch__active" : ""}
                            key={style}
                            onClick={() => setTreeStyle(style)}
                            type="button"
                          >
                            {style === "tree" ? "Tree" : style === "vertical" ? "Vertical" : "Horizontal"}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="tree-summary">
                      <span className="tree-summary__icon">✧</span>
                      <span><strong>{center.given_name} {center.family_name}</strong><small>Viewing from registration {center.member_number}. Select any person to explore their branch.</small></span>
                      <span className="tree-summary__count">{members.length} {members.length === 1 ? "member" : "members"}</span>
                    </div>
                    {immediateFamily && (
                      <section className="family-navigation" aria-label="Navigate immediate family">
                        {([
                          ["Parents", immediateFamily.parents],
                          ["Siblings", immediateFamily.siblings],
                          ["Children", immediateFamily.children],
                        ] as const).map(([label, relatives]) => (
                          <div className="family-navigation__group" key={label}>
                            <h2>{label}</h2>
                            {relatives.length ? (
                              <div className="family-navigation__items">
                                {relatives.map((member) => (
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
                              <p className="family-navigation__empty">No linked {label.toLowerCase()}.</p>
                            )}
                          </div>
                        ))}
                      </section>
                    )}
                    {members.length > 1 ? (
                      <div className={`generations generations--${treeStyle}`}>
                        {shownGenerations.map((generation, index) => generation.length > 0 && (
                          <section className={`generation${generation.some((member) => member.id === centerId) ? " generation--center" : ""}`} key={`${index}-${generation[0].id}`}>
                            <span className="generation__label">{generation.some((member) => member.id === centerId) ? (demoMode ? "SELECTED MEMBER" : "YOU ARE HERE") : `GENERATION ${index + 1}`}</span>
                            <div className="generation__members">
                              {generation.map((member) => (
                                <MemberCard
                                  key={member.id}
                                  member={member}
                                  selected={member.id === centerId}
                                  selectedLabel={demoMode ? "Selected" : "You"}
                                  onSelect={() => setCenterId(member.id)}
                                />
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    ) : (
                      <div className="empty-state"><span className="empty-state__icon">♧</span><h2>Your family tree starts here</h2><p>Family links will appear once your parents and children have been added to the Jamat records.</p></div>
                    )}
                  </>
                ) : (
                  <div className="empty-state"><span className="empty-state__icon">♧</span><h2>Your member profile is being prepared</h2><p>Ask an administrator to link your account to your member record.</p></div>
                )}
              </>
            )}

            {section === "updates" && (
              <>
                <div className="page-heading"><div><span className="eyebrow">WHAT’S HAPPENING</span><h1>Jamat updates</h1><p>Announcements, community events, and opportunities for members.</p></div></div>
                {posts.length ? (
                  <div className="post-list">{posts.map((post) => (
                    <article className="post-card" key={post.id}>
                      <div className={`post-card__category post-card__category--${post.category}`}>{post.category}</div>
                      <h2>{post.title}</h2><p>{post.body}</p>
                      <time dateTime={post.created_at}>{displayDate(post.created_at)}</time>
                    </article>
                  ))}</div>
                ) : <div className="empty-state"><span className="empty-state__icon">✳</span><h2>Nothing posted yet</h2><p>Check back soon for Jamat announcements and opportunities.</p></div>}
              </>
            )}

            {section === "admin" && isAdmin && (
              <>
                <div className="page-heading"><div><span className="eyebrow">JAMAT MANAGEMENT</span><h1>Admin desk</h1><p>Review member applications and share updates with the community.</p></div></div>
                <section className="admin-section">
                  <div className="section-title"><div><h2>New member applications</h2><p>Each application stays pending until you approve it.</p></div><span className="section-title__count">{requests.length} pending</span></div>
                  {requests.length ? requests.map((request) => (
                    <article className="request-card" key={request.id}>
                      <div className="request-card__identity"><span className="member-avatar">{request.given_name[0]}{request.family_name[0]}</span><div><strong>{request.given_name} {request.family_name}</strong><span>{request.applicant_phone_e164}</span></div></div>
                      <div className="request-card__details">
                        <span>Father: {request.father_member_number || "Not provided"}</span>
                        <span>Mother: {request.mother_member_number || "Not provided"}</span>
                        {request.city && <span>{request.city}</span>}
                      </div>
                      <div className="request-card__actions">
                        <button className="button button--primary button--small" disabled={busy} onClick={() => approveRequest(request)} type="button">Approve & assign number</button>
                        <button className="button button--quiet button--small" disabled={busy} onClick={() => rejectRequest(request.id)} type="button">Decline</button>
                      </div>
                    </article>
                  )) : <p className="inline-empty">No applications need review right now.</p>}
                </section>
                <section className="admin-section">
                  <div className="section-title"><div><h2>Publish an update</h2><p>Share a Jamat announcement, event, or opportunity.</p></div></div>
                  <form className="publish-form" onSubmit={publishPost}>
                    <label>Post type<select name="category"><option value="announcement">Announcement</option><option value="opportunity">Opportunity</option><option value="event">Community event</option></select></label>
                    <label>Headline<input maxLength={140} name="title" placeholder="What should members know?" required /></label>
                    <label>Details<textarea maxLength={5000} name="body" placeholder="Add helpful details..." required rows={4} /></label>
                    <button className="button button--primary" disabled={busy} type="submit">{busy ? "Publishing…" : "Publish to members"}</button>
                  </form>
                </section>
              </>
            )}
          </section>
        </div>
      )}

      {screen !== "home" && (
        <div className="entry-layout">
          <section className="welcome-panel">
            <div className="welcome-panel__content">
              <span className="eyebrow">ROOTED IN FAMILY. CONNECTED AS ONE.</span>
              <h1>Your family story,<br /><em>all in one place.</em></h1>
              <p>Reconnect with your roots, explore your family tree, and stay close to the Bombay Halai Memon Jamat community.</p>
              <div className="welcome-points">
                <div><span className="welcome-points__icon">⌘</span><span><strong>Your family, connected</strong><small>Explore ancestors and generations of your family.</small></span></div>
                <div><span className="welcome-points__icon">◈</span><span><strong>Private by design</strong><small>Your family information is protected behind your account.</small></span></div>
                <div><span className="welcome-points__icon">✦</span><span><strong>One community</strong><small>Get member-only updates, events, and opportunities.</small></span></div>
              </div>
            </div>
            <div className="welcome-panel__foot">A place to remember where we come from.</div>
          </section>

          <section className="entry-panel">
            {!configured && (
              <div className="setup-notice"><strong>Portal setup in progress</strong><span>Secure member access will be available once the Jamat database and password accounts are configured.</span></div>
            )}
            {screen === "signin" && (
              <div className="auth-card">
                <div className="auth-card__top">
                  <span className="eyebrow">{demoMode ? "FAMILY TREE DEMO" : "WELCOME BACK"}</span>
                  <h2>{demoMode ? "Explore the family tree" : "Member sign in"}</h2>
                  <p>{demoMode ? "Enter a sample membership number to explore the fictional demo family." : "Enter your Jamat registration number and password to open the member portal."}</p>
                </div>
                <form className="form-stack" onSubmit={demoMode ? signInDemo : signInMember}>
                  <label>Registration number<input autoComplete="username" onChange={(event) => setMemberNumber(event.target.value)} placeholder={demoMode ? "e.g. DEMO-000001" : "e.g. BHM-000123"} required value={memberNumber} /></label>
                  {!demoMode && <label>Password<input autoComplete="current-password" onChange={(event) => setMemberPassword(event.target.value)} required type="password" value={memberPassword} /></label>}
                  <button className="button button--primary button--full" disabled={busy || !configured} type="submit">{busy ? (demoMode ? "Opening demo…" : "Signing in…") : (demoMode ? "View family tree" : "Sign in")} <span aria-hidden="true">→</span></button>
                </form>
                {!demoMode && (
                  <>
                    <div className="auth-divider"><span>NEW TO THE JAMAT?</span></div>
                    <p className="inline-empty">Online applications are temporarily paused while member accounts are securely provisioned. Please contact the Jamat administrator.</p>
                    <button className="text-button" disabled={!configured} onClick={() => { setError(""); setNotice(""); setScreen("admin-signin"); }} type="button">Administrator sign in</button>
                    <p className="auth-footnote"><span aria-hidden="true">▣</span> Your member information is never publicly searchable.</p>
                  </>
                )}
              </div>
            )}

            {screen === "admin-signin" && (
              <div className="auth-card">
                <button className="back-link" onClick={() => setScreen("signin")} type="button">← Back to member sign in</button>
                <div className="auth-card__top"><span className="eyebrow">JAMAT ADMINISTRATION</span><h2>Administrator sign in</h2><p>Use the phone number and password assigned to your administrator account.</p></div>
                <form className="form-stack" onSubmit={signInAdmin}>
                  <label>Administrator phone<input autoComplete="username" onChange={(event) => setAdminPhone(event.target.value)} placeholder="+923001234567" required type="tel" value={adminPhone} /></label>
                  <label>Password<input autoComplete="current-password" onChange={(event) => setAdminPassword(event.target.value)} required type="password" value={adminPassword} /></label>
                  <button className="button button--primary button--full" disabled={busy || !configured} type="submit">{busy ? "Signing in…" : "Sign in"} <span aria-hidden="true">→</span></button>
                </form>
              </div>
            )}

            {screen === "password-change" && (
              <div className="auth-card">
                <div className="auth-card__top"><span className="eyebrow">SECURE YOUR ACCOUNT</span><h2>Set a new password</h2><p>For your protection, replace the temporary password before continuing. Use at least 12 characters.</p></div>
                <form className="form-stack" onSubmit={changePassword}>
                  <label>New password<input autoComplete="new-password" minLength={12} onChange={(event) => setNewPassword(event.target.value)} required type="password" value={newPassword} /></label>
                  <label>Confirm new password<input autoComplete="new-password" minLength={12} onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} /></label>
                  <button className="button button--primary button--full" disabled={busy || !pendingUser} type="submit">{busy ? "Updating password…" : "Set password and continue"} <span aria-hidden="true">→</span></button>
                </form>
                <button className="text-button" disabled={busy} onClick={signOut} type="button">Sign out</button>
              </div>
            )}

            {screen === "signin" && !demoMode && (
              <div className="auth-card">
                <div className="auth-card__top"><span className="eyebrow">MEMBERSHIP ACCESS</span><h2>New member?</h2><p>Contact the Jamat administrator to apply. Approved members receive a registration number and a unique temporary password.</p></div>
              </div>
            )}
            <div className="entry-panel__footer">Bombay Halai Memon Jamat <span>·</span> Family. Community. Belonging.</div>
          </section>
        </div>
      )}
    </main>
  );
}
