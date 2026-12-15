/** Pointer rest before the desktop rail widens and shows place names. */
export const RAIL_LABEL_DELAY_MS = 600;

export function railShowsLabels(input: { pointerInside: boolean; dwellMs: number; focused?: boolean }): boolean {
  if (input.focused) return true;
  return input.pointerInside && input.dwellMs >= RAIL_LABEL_DELAY_MS;
}

export const PLACE_IDS = ["chats", "images", "travel", "knowledge", "desk", "settings"] as const;

export type PlaceId = (typeof PLACE_IDS)[number];

export type RoutedPlace = Exclude<PlaceId, "desk">;

/** Pathname places. Desk is a panel on Chats, not its own route. */
export function placeFromPathname(pathname: string): RoutedPlace | "other" {
  if (pathname === "/") return "chats";
  if (pathname === "/images") return "images";
  if (pathname === "/travel") return "travel";
  if (pathname === "/knowledge") return "knowledge";
  if (pathname === "/settings") return "settings";
  return "other";
}

/** Non-chat destinations paint over the mounted chat. */
export function coversChat(pathname: string): boolean {
  return placeFromPathname(pathname) !== "chats";
}

export function chatsRailAction(input: {
  onChats: boolean;
  panelOpen: boolean;
  /** Desktop opens the list when arriving. A phone shows the chat first. */
  openPanelWhenEntering: boolean;
}): { navigate: boolean; panelOpen: boolean } {
  if (!input.onChats) {
    return { navigate: true, panelOpen: input.openPanelWhenEntering };
  }
  return { navigate: false, panelOpen: !input.panelOpen };
}

export function deskPanelVisible(input: {
  place: RoutedPlace | "other";
  wide: boolean;
  collapsed: boolean;
  sheetOpen: boolean;
}): boolean {
  return input.place === "chats" && (input.wide ? !input.collapsed : input.sheetOpen);
}

/**
 * The Desk rail button focuses the existing right-hand desk.
 * When that panel is already open on Chats, the same button folds it.
 */
export function deskRailAction(input: {
  place: RoutedPlace | "other";
  wide: boolean;
  collapsed: boolean;
  sheetOpen: boolean;
}): { navigateHome: boolean; collapsed: boolean; sheetOpen: boolean } {
  if (deskPanelVisible(input)) {
    return input.wide
      ? { navigateHome: false, collapsed: true, sheetOpen: false }
      : { navigateHome: false, collapsed: input.collapsed, sheetOpen: false };
  }
  return {
    navigateHome: input.place !== "chats",
    collapsed: false,
    sheetOpen: !input.wide,
  };
}
