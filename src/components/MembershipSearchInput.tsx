"use client";

import { useEffect, useId, useRef, useState } from "react";
import { demoMembers } from "@/lib/demo-family";
import { isPlaceholderMemberNumber } from "@/lib/family-tree";

export type MembershipSuggestion = {
  id: string;
  memberNumber: string;
  givenName: string;
  familyName: string;
  city: string | null;
  hasPassword: boolean;
};

type MembershipSearchInputProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectSuggestion?: (item: MembershipSuggestion) => void;
  placeholder?: string;
  required?: boolean;
  isDemoMode?: boolean;
  ariaLabel?: string;
};

export function MembershipSearchInput({
  id,
  value,
  onChange,
  onSelectSuggestion,
  placeholder = "e.g. 1234-001-City",
  required = false,
  isDemoMode = false,
  ariaLabel,
}: MembershipSearchInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const wrapRef = useRef<HTMLDivElement>(null);

  const [results, setResults] = useState<MembershipSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const skipNextSearchRef = useRef(false);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (
        wrapRef.current &&
        !wrapRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const query = value.trim();
    if (query.length < 2) {
      return;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      if (!active) return;
      setSearching(true);
      try {
        if (isDemoMode) {
          const qLower = query.toLowerCase();
          const demoMatches: MembershipSuggestion[] = demoMembers
            .filter(
              (m) =>
                m.member_number &&
                !isPlaceholderMemberNumber(m.member_number) &&
                m.member_number.toLowerCase().includes(qLower),
            )
            .slice(0, 10)
            .map((m) => ({
              id: m.id,
              memberNumber: m.member_number!,
              givenName: m.given_name,
              familyName: m.family_name,
              city: m.city ?? null,
              hasPassword: false,
            }));
          if (!active) return;
          setResults(demoMatches);
          setHasSearched(true);
          setOpen(true);
          return;
        }

        const res = await fetch(
          `/api/members/search?q=${encodeURIComponent(query)}`,
        );
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as {
            results?: MembershipSuggestion[];
          };
          setResults(Array.isArray(data.results) ? data.results : []);
          setHasSearched(true);
          setOpen(true);
        }
      } catch {
        // Keep manual entry available even if search fails
      } finally {
        if (active) setSearching(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [value, isDemoMode]);

  function handleSelect(item: MembershipSuggestion) {
    skipNextSearchRef.current = true;
    onChange(item.memberNumber);
    setOpen(false);
    onSelectSuggestion?.(item);
  }

  return (
    <div className="member-search-wrap" ref={wrapRef}>
      <input
        aria-autocomplete="list"
        aria-controls={`${inputId}-listbox`}
        aria-expanded={open}
        aria-label={ariaLabel}
        autoComplete="off"
        id={inputId}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          if (next.trim().length < 2) {
            setResults([]);
            setHasSearched(false);
            setOpen(false);
          }
        }}
        onFocus={() => {
          if (value.trim().length >= 2 && (results.length > 0 || hasSearched)) {
            setOpen(true);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        required={required}
        role="combobox"
        value={value}
      />

      {open && (searching || hasSearched) && (
        <div
          className="member-search-dropdown"
          id={`${inputId}-listbox`}
          role="listbox"
        >
          {searching ? (
            <div className="member-search-empty">Searching directory…</div>
          ) : results.length > 0 ? (
            results.map((item) => (
              <button
                className="member-search-option"
                key={item.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(item);
                }}
                role="option"
                aria-selected={value.trim().toUpperCase() === item.memberNumber.toUpperCase()}
                type="button"
              >
                <span className="member-search-option__main">
                  <strong>{item.memberNumber}</strong>
                  <span>
                    {[item.givenName, item.familyName].filter(Boolean).join(" ")}
                    {item.city ? ` · ${item.city}` : ""}
                  </span>
                </span>
                {item.hasPassword && (
                  <span className="member-search-option__tag">
                    Password set
                  </span>
                )}
              </button>
            ))
          ) : (
            <div className="member-search-empty">
              No existing record found for &ldquo;{value.trim()}&rdquo;. If you
              have a newly allotted number not yet in the directory, enter your
              full Membership No. directly.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
