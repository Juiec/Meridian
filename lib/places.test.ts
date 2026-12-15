import { describe, expect, it } from "vitest";

import {
  RAIL_LABEL_DELAY_MS,
  chatsRailAction,
  coversChat,
  deskPanelVisible,
  deskRailAction,
  placeFromPathname,
  railShowsLabels,
} from "@/lib/places";

describe("places rail", () => {
  it("maps the existing place routes and leaves desk off the path", () => {
    expect(placeFromPathname("/")).toBe("chats");
    expect(placeFromPathname("/images")).toBe("images");
    expect(placeFromPathname("/travel")).toBe("travel");
    expect(placeFromPathname("/knowledge")).toBe("knowledge");
    expect(placeFromPathname("/settings")).toBe("settings");
    expect(placeFromPathname("/nope")).toBe("other");
  });

  it("covers the chat for studio, travel, and settings pages", () => {
    expect(coversChat("/")).toBe(false);
    expect(coversChat("/images")).toBe(true);
    expect(coversChat("/travel")).toBe(true);
    expect(coversChat("/knowledge")).toBe(true);
    expect(coversChat("/settings")).toBe(true);
  });

  it("folds the chat list when Chats is already open and opens it when entering on a wide screen", () => {
    expect(chatsRailAction({ onChats: true, panelOpen: true, openPanelWhenEntering: true })).toEqual({
      navigate: false,
      panelOpen: false,
    });
    expect(chatsRailAction({ onChats: true, panelOpen: false, openPanelWhenEntering: true })).toEqual({
      navigate: false,
      panelOpen: true,
    });
    expect(chatsRailAction({ onChats: false, panelOpen: false, openPanelWhenEntering: true })).toEqual({
      navigate: true,
      panelOpen: true,
    });
  });

  it("returns to the chat on a phone without forcing the list over it", () => {
    expect(chatsRailAction({ onChats: false, panelOpen: true, openPanelWhenEntering: false })).toEqual({
      navigate: true,
      panelOpen: false,
    });
  });

  it("opens the desk from another place and folds it when it is already showing", () => {
    expect(deskRailAction({ place: "images", wide: true, collapsed: true, sheetOpen: false })).toEqual({
      navigateHome: true,
      collapsed: false,
      sheetOpen: false,
    });
    expect(deskRailAction({ place: "chats", wide: true, collapsed: true, sheetOpen: false })).toEqual({
      navigateHome: false,
      collapsed: false,
      sheetOpen: false,
    });
    expect(deskRailAction({ place: "chats", wide: true, collapsed: false, sheetOpen: false })).toEqual({
      navigateHome: false,
      collapsed: true,
      sheetOpen: false,
    });
    expect(deskRailAction({ place: "settings", wide: false, collapsed: true, sheetOpen: false })).toEqual({
      navigateHome: true,
      collapsed: false,
      sheetOpen: true,
    });
    expect(deskRailAction({ place: "chats", wide: false, collapsed: false, sheetOpen: true })).toEqual({
      navigateHome: false,
      collapsed: false,
      sheetOpen: false,
    });
  });

  it("waits before showing rail names, and shows them at once for keyboard focus", () => {
    expect(railShowsLabels({ pointerInside: true, dwellMs: RAIL_LABEL_DELAY_MS - 1 })).toBe(false);
    expect(railShowsLabels({ pointerInside: true, dwellMs: RAIL_LABEL_DELAY_MS })).toBe(true);
    expect(railShowsLabels({ pointerInside: false, dwellMs: RAIL_LABEL_DELAY_MS + 200 })).toBe(false);
    expect(railShowsLabels({ pointerInside: false, dwellMs: 0, focused: true })).toBe(true);
  });

  it("treats the desk as visible only while chats is uncovered", () => {
    expect(deskPanelVisible({ place: "chats", wide: true, collapsed: false, sheetOpen: false })).toBe(true);
    expect(deskPanelVisible({ place: "chats", wide: false, collapsed: false, sheetOpen: true })).toBe(true);
    expect(deskPanelVisible({ place: "travel", wide: true, collapsed: false, sheetOpen: true })).toBe(false);
    expect(deskPanelVisible({ place: "chats", wide: true, collapsed: true, sheetOpen: true })).toBe(false);
  });
});
