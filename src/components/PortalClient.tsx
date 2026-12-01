"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { demoMembers, demoRelationships } from "@/lib/demo-family";
import {
  extractConnectedFamily,
  getGenerations,
  getImmediateFamily,
  normalizeMemberNumber,
  type Member,
  type Post,
  type Relationship,
} from "@/lib/family-tree";
import { MemberDetailsCard } from "@/components/MemberDetailsCard";

type Screen = "lookup" | "home";
type Section = "family" | "updates";
type TreeStyle = "vertical" | "horizontal" | "tree";

type LookupPayload = {
  mode?: "supabase" | "demo";
  configured?: boolean;
  member?: Member;
  members?: Member[];
  relationships?: Relationship[];
  totalRelationshipsInDb?: number;
  posts?: Post[];
  error?: string;
};

function displayDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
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
  const initials = `${member.given_name.charAt(0)}${member.family_name.charAt(0)}`.toUpperCase();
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
          {member.given_name} {member.family_name}
        </strong>
        <span>{member.member_number}</span>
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
  const [treeStyle, setTreeStyle] = useState<TreeStyle>("tree");
  const [memberNumber, setMemberNumber] = useState("");
  const [rootMember, setRootMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [totalRelationshipsInDb, setTotalRelationshipsInDb] = useState<number | null>(null);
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

  useEffect(() => {
    let active = true;
    void (async () => {
      const params = new URLSearchParams(window.location.search);
      const wantsDemo = params.get("demo") === "1";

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
        // Status probe is best-effort; form submission reports exact errors
      }

      if (wantsDemo && active) {
        const selectedMember = demoMembers[0];
        if (selectedMember) {
          const { memberIds, relationships: connectedRelationships } =
            extractConnectedFamily(selectedMember.id, demoRelationships);
          const idSet = new Set(memberIds);
          setRootMember(selectedMember);
          setMembers(demoMembers.filter((item) => idSet.has(item.id)));
          setRelationships(connectedRelationships);
          setPosts([]);
          setCenterId(selectedMember.id);
          setSection("family");
          setSearch("");
          setIsDemoView(true);
          setError("");
          setNotice(
            "Showing sample demo family data. Connect Supabase to look up live member records.",
          );
          setScreen("home");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function openDemoMember(requestedNumber = "DEMO-000001") {
    const normalized = normalizeMemberNumber(requestedNumber);
    const selectedMember = demoMembers.find(
      (item) => item.member_number.toUpperCase() === normalized,
    );
    if (!selectedMember) {
      setError("Demo membership number not found. Try DEMO-000001.");
      return;
    }

    const { memberIds, relationships: connectedRelationships } =
      extractConnectedFamily(selectedMember.id, demoRelationships);
    const idSet = new Set(memberIds);
    const connectedMembers = demoMembers.filter((item) => idSet.has(item.id));

    setRootMember(selectedMember);
    setMembers(connectedMembers);
    setRelationships(connectedRelationships);
    setPosts([]);
    setCenterId(selectedMember.id);
    setSection("family");
    setSearch("");
    setIsDemoView(true);
    setError("");
    setNotice(
      "Showing sample demo family data. Connect Supabase to look up live member records.",
    );
    setScreen("home");
  }

  async function lookupMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const normalized = normalizeMemberNumber(memberNumber);
    if (!normalized) {
      setError("Enter a valid membership number (for example BHM-000123).");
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
      setRelationships(payload.relationships ?? []);
      setTotalRelationshipsInDb(
        typeof payload.totalRelationshipsInDb === "number"
          ? payload.totalRelationshipsInDb
          : null,
      );
      setPosts(payload.posts ?? []);
      setCenterId(payload.member.id);
      setIsDemoView(payload.mode === "demo");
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

  function switchMember() {
    setRootMember(null);
    setMembers([]);
    setRelationships([]);
    setTotalRelationshipsInDb(null);
    setPosts([]);
    setCenterId("");
    setSearch("");
    setError("");
    setNotice("");
    setScreen("lookup");
  }

  const center = members.find((member) => member.id === centerId) ?? rootMember;
  const generationData = center
    ? getGenerations(center, members, relationships)
    : { generations: [], centerGenerationIndex: 0 };
  const immediateFamily = center
    ? getImmediateFamily(center, members, relationships)
    : null;

  const trimmedSearch = search.trim().toLowerCase();
  const shownGenerations = generationData.generations.map((generation) =>
    trimmedSearch
      ? generation.filter((member) =>
          `${member.given_name} ${member.family_name} ${member.member_number} ${member.city ?? ""}`
            .toLowerCase()
            .includes(trimmedSearch),
        )
      : generation,
  );
  const hasVisibleGenerationMembers = shownGenerations.some(
    (generation) => generation.length > 0,
  );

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
              className={`nav-item${section === "updates" ? " nav-item--active" : ""}`}
              onClick={() => setSection("updates")}
              type="button"
            >
              <span className="nav-item__icon">◷</span> Jamat updates
            </button>
            <div className="sidebar__foot">
              <span className="sidebar__avatar">
                {rootMember?.member_number.slice(-2) ?? "BH"}
              </span>
              <span>
                <strong>
                  {rootMember
                    ? `${rootMember.given_name} ${rootMember.family_name}`
                    : "Member lookup"}
                </strong>
                <small>{rootMember?.member_number ?? "Registration number"}</small>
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
              <div className="notice notice--inline notice--success" role="status">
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
                      View member records and explore every connected generation
                      in your family tree.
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
                      isRootMember={center.id === rootMember?.id}
                      rootMemberNumber={rootMember?.member_number ?? center.member_number}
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
                          placeholder="Search by name, membership number, or city"
                          value={search}
                        />
                      </label>
                      <div
                        className="view-switch"
                        aria-label="Family tree layout"
                      >
                        {(["tree", "vertical", "horizontal"] as const).map(
                          (style) => (
                            <button
                              aria-pressed={treeStyle === style}
                              className={
                                treeStyle === style
                                  ? "view-switch__active"
                                  : ""
                              }
                              key={style}
                              onClick={() => setTreeStyle(style)}
                              type="button"
                            >
                              {style === "tree"
                                ? "Tree"
                                : style === "vertical"
                                  ? "Vertical"
                                  : "Horizontal"}
                            </button>
                          ),
                        )}
                      </div>
                    </div>

                    {immediateFamily && (
                      <section
                        className="family-navigation"
                        aria-label="Navigate immediate family"
                      >
                        <div className="family-navigation__group">
                          <h2>Parents</h2>
                          {immediateFamily.parents.length ? (
                            <div className="family-navigation__items">
                              {immediateFamily.parents.map(({ member, role }) => (
                                <MemberCard
                                  key={member.id}
                                  member={member}
                                  selected={false}
                                  selectedLabel=""
                                  subtitle={
                                    role.charAt(0).toUpperCase() + role.slice(1)
                                  }
                                  onSelect={() => setCenterId(member.id)}
                                />
                              ))}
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

                    {hasVisibleGenerationMembers ? (
                      <>
                        <div
                          className={`generations generations--${treeStyle}`}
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
                              ? "No parent-child links are in the Supabase family_relationships table yet. Add links to family_relationships to display connected generations here."
                              : "No parent or child links are recorded in family_relationships for this member yet."}
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="empty-state">
                        <span className="empty-state__icon">⌕</span>
                        <h2>No matching family members</h2>
                        <p>
                          No one in this family tree matches &ldquo;{search}&rdquo;.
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
                    )}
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
      )}

      {screen === "lookup" && (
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
                and explore your complete connected family tree.
              </p>
              <div className="welcome-points">
                <div>
                  <span className="welcome-points__icon">⌘</span>
                  <span>
                    <strong>Your family, connected</strong>
                    <small>
                      Explore ancestors, siblings, and descendants across
                      generations.
                    </small>
                  </span>
                </div>
                <div>
                  <span className="welcome-points__icon">◈</span>
                  <span>
                    <strong>Direct membership lookup</strong>
                    <small>
                      Find your record instantly using your Jamat membership
                      number.
                    </small>
                  </span>
                </div>
                <div>
                  <span className="welcome-points__icon">✦</span>
                  <span>
                    <strong>One community</strong>
                    <small>
                      Stay connected to Jamat updates, events, and
                      opportunities.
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
              <div className="notice notice--inline notice--entry notice--error" role="alert">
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
              <div className="notice notice--inline notice--entry notice--success" role="status">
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
            {supabaseConfigured === false && !isDemoView && (
              <div className="setup-notice">
                <strong>Supabase database not connected yet</strong>
                <span>
                  Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code>SUPABASE_SERVICE_ROLE_KEY</code> to look up live records
                  from the <code>members</code> table, or preview with the
                  sample demo family below.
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
                  {isDemoView
                    ? "Enter a sample membership number (such as DEMO-000001) to view member details and the full family tree."
                    : "Enter your Jamat membership number from the members registry to view your details and family tree."}
                </p>
              </div>

              <form className="form-stack" onSubmit={lookupMember}>
                <label>
                  Membership number
                  <input
                    autoComplete="off"
                    onChange={(event) => setMemberNumber(event.target.value)}
                    placeholder={
                      isDemoView ? "e.g. DEMO-000001" : "e.g. BHM-000123"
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
                  {busy ? "Looking up member…" : "View details & family tree"}{" "}
                  <span aria-hidden="true">→</span>
                </button>
              </form>

              {(supabaseConfigured === false || isDemoView) && (
                <>
                  <div className="auth-divider">
                    <span>SAMPLE PREVIEW</span>
                  </div>
                  <button
                    className="button button--outline button--full"
                    disabled={busy}
                    onClick={() => openDemoMember("DEMO-000001")}
                    type="button"
                  >
                    Preview sample demo family (DEMO-000001)
                  </button>
                </>
              )}

              <p className="auth-footnote">
                <span aria-hidden="true">▣</span> Password authentication will
                be added in a future update.
              </p>
            </div>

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
