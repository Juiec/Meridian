"use client";

import { BookOpen, Compass, ImageIcon, Library, MessageSquare, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { applyDeskFocus, getDeskCollapsed, getDeskSheet, subscribeDesk } from "@/components/desk-state";
import { RAIL_LABEL_DELAY_MS, deskPanelVisible, deskRailAction, placeFromPathname } from "@/lib/places";
import { cn } from "cn";

const WIDE_DESK = "(min-width: 1280px)";

function subscribeWide(listener: () => void) {
  const media = window.matchMedia(WIDE_DESK);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function getWide() {
  return window.matchMedia(WIDE_DESK).matches;
}

function PlaceIcon({ children, label, active }: { children: React.ReactNode; label: string; active: boolean }) {
  return (
    <span className="flex flex-col items-center gap-1">
      {children}
      <span className={cn("text-[10px] leading-none tracking-wide", active ? "text-copper" : "text-muted-foreground")}>
        {label}
      </span>
    </span>
  );
}

function usePlaceActions(onChats: () => void, onDeskSheet?: (open: boolean) => void): PlaceActions {
  const pathname = usePathname();
  const router = useRouter();
  const place = placeFromPathname(pathname);
  const deskCollapsed = useSyncExternalStore(subscribeDesk, getDeskCollapsed, () => false);
  const deskSheet = useSyncExternalStore(subscribeDesk, getDeskSheet, () => false);
  const wide = useSyncExternalStore(subscribeWide, getWide, () => false);
  const deskPressed = deskPanelVisible({
    place,
    wide,
    collapsed: deskCollapsed,
    sheetOpen: deskSheet,
  });

  function onDesk() {
    const action = deskRailAction({
      place,
      wide: window.matchMedia(WIDE_DESK).matches,
      collapsed: getDeskCollapsed(),
      sheetOpen: getDeskSheet(),
    });
    applyDeskFocus({ collapsed: action.collapsed, sheetOpen: action.sheetOpen });
    onDeskSheet?.(action.sheetOpen);
    if (action.navigateHome) router.push("/");
  }

  return { place, deskPressed, onChats, onDesk };
}

export function PlacesRail({
  onChats,
  onDeskSheet,
  chatsExpanded,
}: {
  onChats: () => void;
  onDeskSheet?: (open: boolean) => void;
  chatsExpanded: boolean;
}) {
  const { place, deskPressed, onDesk } = usePlaceActions(onChats, onDeskSheet);
  const [named, setNamed] = useState(false);
  const pointerRef = useRef(false);
  const focusRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  function clearRailTimer() {
    if (timerRef.current === null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }

  function syncRailLabels() {
    clearRailTimer();
    if (focusRef.current) {
      setNamed(true);
      return;
    }
    if (!pointerRef.current) {
      setNamed(false);
      return;
    }
    timerRef.current = window.setTimeout(() => setNamed(true), RAIL_LABEL_DELAY_MS);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <nav
      aria-label="Places"
      data-rail-labels={named ? "open" : "closed"}
      className={cn(
        "hidden h-full shrink-0 flex-col gap-1 overflow-hidden border-r border-sidebar-border bg-sidebar py-2 transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex",
        named ? "w-44" : "w-11",
      )}
      onMouseEnter={() => {
        pointerRef.current = true;
        syncRailLabels();
      }}
      onMouseLeave={() => {
        pointerRef.current = false;
        syncRailLabels();
      }}
      onFocus={() => {
        focusRef.current = true;
        syncRailLabels();
      }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        focusRef.current = false;
        syncRailLabels();
      }}
    >
      <RailButton label="Chats" named={named} current={place === "chats"} expanded={chatsExpanded} onClick={onChats}>
        <MessageSquare />
      </RailButton>
      <RailLink href="/images" label="Image Studio" named={named} active={place === "images"}>
        <ImageIcon />
      </RailLink>
      <RailLink href="/travel" label="Travel Planner" named={named} active={place === "travel"}>
        <Compass />
      </RailLink>
      <RailLink href="/knowledge" label="Knowledge" named={named} active={place === "knowledge"}>
        <BookOpen />
      </RailLink>
      <span className="flex-1" />
      <RailButton label="Desk" named={named} pressed={deskPressed} onClick={onDesk}>
        <Library />
      </RailButton>
      <RailLink href="/settings" label="Settings" named={named} active={place === "settings"}>
        <Settings />
      </RailLink>
    </nav>
  );
}

export function PlacesBar({
  onChats,
  onDeskSheet,
  chatsExpanded,
}: {
  onChats: () => void;
  onDeskSheet?: (open: boolean) => void;
  chatsExpanded: boolean;
}) {
  const { place, deskPressed, onDesk } = usePlaceActions(onChats, onDeskSheet);
  return (
    <nav
      aria-label="Places"
      className="flex shrink-0 border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <BarButton label="Chats" short="Chats" current={place === "chats"} expanded={chatsExpanded} onClick={onChats}>
        <MessageSquare />
      </BarButton>
      <BarLink href="/images" label="Image Studio" short="Images" active={place === "images"}>
        <ImageIcon />
      </BarLink>
      <BarLink href="/travel" label="Travel Planner" short="Travel" active={place === "travel"}>
        <Compass />
      </BarLink>
      <BarLink href="/knowledge" label="Knowledge" short="Knowledge" active={place === "knowledge"}>
        <BookOpen />
      </BarLink>
      <BarButton label="Desk" short="Desk" pressed={deskPressed} onClick={onDesk}>
        <Library />
      </BarButton>
      <BarLink href="/settings" label="Settings" short="Settings" active={place === "settings"}>
        <Settings />
      </BarLink>
    </nav>
  );
}

type PlaceActions = {
  place: ReturnType<typeof placeFromPathname>;
  deskPressed: boolean;
  onChats: () => void;
  onDesk: () => void;
};

function railClass(active: boolean) {
  return cn(
    "flex h-8 w-full items-center overflow-hidden rounded-lg text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground [&_svg]:size-4",
    active && "bg-sidebar-accent text-copper",
  );
}

function RailName({ label, named }: { label: string; named: boolean }) {
  return (
    <span aria-hidden className={cn("truncate text-sm whitespace-nowrap", named ? "pr-3 opacity-100" : "w-0 opacity-0")}>
      {label}
    </span>
  );
}

function RailButton({
  label,
  named,
  current,
  expanded,
  pressed,
  onClick,
  children,
}: {
  label: string;
  named: boolean;
  current?: boolean;
  expanded?: boolean;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const marked = current || pressed;
  return (
    <button
      type="button"
      className={railClass(Boolean(marked))}
      aria-label={label}
      aria-current={current ? "page" : undefined}
      aria-expanded={expanded}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <span className="grid w-11 shrink-0 place-items-center">{children}</span>
      <RailName label={label} named={named} />
    </button>
  );
}

function RailLink({
  href,
  label,
  named,
  active,
  children,
}: {
  href: "/images" | "/travel" | "/knowledge" | "/settings";
  label: string;
  named: boolean;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={railClass(active)} aria-label={label} aria-current={active ? "page" : undefined}>
      <span className="grid w-11 shrink-0 place-items-center">{children}</span>
      <RailName label={label} named={named} />
    </Link>
  );
}

function barClass(active: boolean) {
  return cn(
    "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center border-t-2 border-transparent py-1.5 text-muted-foreground [&_svg]:size-5",
    active && "border-copper text-copper",
  );
}

function BarButton({
  label,
  short,
  current,
  expanded,
  pressed,
  onClick,
  children,
}: {
  label: string;
  short: string;
  current?: boolean;
  expanded?: boolean;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const marked = current || pressed;
  return (
    <button
      type="button"
      className={barClass(Boolean(marked))}
      aria-label={label}
      aria-current={current ? "page" : undefined}
      aria-expanded={expanded}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <PlaceIcon label={short} active={Boolean(marked)}>
        {children}
      </PlaceIcon>
    </button>
  );
}

function BarLink({
  href,
  label,
  short,
  active,
  children,
}: {
  href: "/images" | "/travel" | "/knowledge" | "/settings";
  label: string;
  short: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={barClass(active)} aria-label={label} aria-current={active ? "page" : undefined}>
      <PlaceIcon label={short} active={active}>
        {children}
      </PlaceIcon>
    </Link>
  );
}
