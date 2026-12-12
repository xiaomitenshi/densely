"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export type SelectOption = { value: string; label: string };

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  /** Adds a first "clear" option that sets the value to "". */
  clearLabel?: string;
  invalid?: boolean;
  "aria-describedby"?: string;
};

/**
 * Brand dropdown (replaces native <select>). Square trigger styled like
 * `.field`; the list opens in the browser top layer (Popover API) with fixed
 * positioning, so it isn't clipped by scroll containers or modal <dialog>s.
 *
 * Keyboard: Enter/Space/ArrowDown opens; Arrow keys, Home/End and type-ahead
 * move; Enter/Space selects; Escape/Tab closes. ARIA: combobox + listbox.
 */
export function Select({
  id,
  value,
  onChange,
  options,
  placeholder = "Select…",
  clearLabel,
  invalid,
  "aria-describedby": describedBy,
}: Props) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const listId = `${triggerId}-list`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeahead = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const items: SelectOption[] = clearLabel ? [{ value: "", label: clearLabel }, ...options] : [...options];
  const selected = options.find((o) => o.value === value);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const list = listRef.current;
    if (!trigger || !list) return;
    const r = trigger.getBoundingClientRect();
    const height = Math.min(list.scrollHeight, 280);
    const below = window.innerHeight - r.bottom - 8;
    const openUp = below < height && r.top > below;
    list.style.left = `${r.left}px`;
    list.style.width = `${r.width}px`;
    list.style.top = openUp ? `${r.top - height - 4}px` : `${r.bottom + 4}px`;
    list.style.maxHeight = `${height}px`;
  }, []);

  const openList = (index?: number) => {
    const current = items.findIndex((o) => o.value === value);
    setActive(index ?? (current >= 0 ? current : 0));
    setOpen(true);
  };

  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  };

  const choose = (index: number) => {
    const item = items[index];
    if (item) onChange(item.value);
    close();
  };

  // Show/hide in the top layer and keep it anchored to the trigger.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (open) {
      if (!list.matches(":popover-open")) list.showPopover();
      place();
    } else if (list.matches(":popover-open")) {
      list.hidePopover();
    }
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!listRef.current?.contains(t) && !triggerRef.current?.contains(t)) setOpen(false);
    };
    const onMove = () => place();
    document.addEventListener("pointerdown", onOutside);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, place]);

  // Keep the active option visible.
  useEffect(() => {
    if (open) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = items.length - 1;
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        openList(e.key === "ArrowUp" ? last : undefined);
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(last, i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(0, i - 1));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
        break;
      case "Escape":
        // Don't let Escape reach a parent <dialog>.
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const now = Date.now();
          const t = typeahead.current;
          t.text = now - t.at > 600 ? e.key.toLowerCase() : t.text + e.key.toLowerCase();
          t.at = now;
          const match = items.findIndex((o) => o.label.toLowerCase().startsWith(t.text));
          if (match >= 0) setActive(match);
        }
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        className={`field flex cursor-pointer items-center justify-between gap-2 text-left ${
          open ? "border-muted shadow-block-sm" : ""
        }`}
      >
        <span className={`truncate ${selected ? "" : "text-muted"}`}>{selected?.label ?? placeholder}</span>
        <svg
          viewBox="0 0 16 16"
          className={`size-4 shrink-0 text-muted motion-safe:transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        >
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>

      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-labelledby={triggerId}
        popover="manual"
        tabIndex={-1}
        className="fixed m-0 overflow-y-auto border border-line bg-background p-1 text-sm text-foreground shadow-block-sm"
      >
        {items.map((o, i) => {
          const isSelected = o.value !== "" && o.value === value;
          const isActive = i === active;
          return (
            <li
              key={o.value || "__clear"}
              id={`${listId}-${i}`}
              data-index={i}
              role="option"
              aria-selected={isSelected}
              onPointerMove={() => setActive(i)}
              onPointerDown={(e) => e.preventDefault()} // keep focus on the trigger
              onClick={() => choose(i)}
              className={`flex h-9 cursor-pointer items-center gap-2.5 px-2.5 select-none ${
                isActive ? "bg-surface" : ""
              } ${o.value === "" ? "text-muted" : ""}`}
            >
              {/* selection marker: a pink dot, the brand's "person/marker" circle */}
              <span
                className={`size-1.5 shrink-0 rounded-full ${isSelected ? "bg-blush" : "bg-transparent"}`}
                aria-hidden="true"
              />
              <span className="truncate">{o.label}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
