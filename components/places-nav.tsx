"use client";

import { Compass, ImageIcon, Library, MessageSquare, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";

import { applyDeskFocus, getDeskCollapsed, getDeskSheet, subscribeDesk } from "@/components/desk-state";
import { deskPanelVisible, deskRailAction, placeFromPathname } from "@/lib/places";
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
  return (
    <nav
      aria-label="Places"
      className="hidden h-full w-11 shrink-0 flex-col items-center gap-1 border-r border-sidebar-border bg-sidebar py-2 md:flex"
    >
      <RailButton label="Chats" current={place === "chats"} expanded={chatsExpanded} onClick={onChats}>
        <MessageSquare />
      </RailButton>
      <RailLink href="/images" label="Image Studio" active={place === "images"}>
        <ImageIcon />
      </RailLink>
      <RailLink href="/travel" label="Travel Planner" active={place === "travel"}>
        <Compass />
      </RailLink>
      <span className="flex-1" />
      <RailButton label="Desk" pressed={deskPressed} onClick={onDesk}>
        <Library />
      </RailButton>
      <RailLink href="/settings" label="Settings" active={place === "settings"}>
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
    "flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground [&_svg]:size-4",
    active && "bg-sidebar-accent text-copper",
  );
}

function RailButton({
  label,
  current,
  expanded,
  pressed,
  onClick,
  children,
}: {
  label: string;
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
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function RailLink({
  href,
  label,
  active,
  children,
}: {
  href: "/images" | "/travel" | "/settings";
  label: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={railClass(active)} aria-label={label} aria-current={active ? "page" : undefined} title={label}>
      {children}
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
  href: "/images" | "/travel" | "/settings";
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
