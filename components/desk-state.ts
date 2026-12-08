"use client";

function readStoredDesk(): boolean {
  try {
    return localStorage.getItem("meridian-desk-collapsed") === "1";
  } catch {
    return false;
  }
}

let deskCollapsedValue = false;
let deskSheetValue = false;
const deskListeners = new Set<() => void>();

function emitDesk() {
  for (const listener of deskListeners) listener();
}

export function subscribeDesk(listener: () => void) {
  deskListeners.add(listener);
  return () => {
    deskListeners.delete(listener);
  };
}

export function getDeskCollapsed() {
  return deskCollapsedValue;
}

export function getDeskSheet() {
  return deskSheetValue;
}

export function applyDeskFocus(next: { collapsed?: boolean; sheetOpen?: boolean }) {
  let changed = false;
  if (next.collapsed !== undefined && next.collapsed !== deskCollapsedValue) {
    deskCollapsedValue = next.collapsed;
    try {
      localStorage.setItem("meridian-desk-collapsed", next.collapsed ? "1" : "0");
    } catch {
      /* The choice still applies for this visit. */
    }
    changed = true;
  }
  if (next.sheetOpen !== undefined && next.sheetOpen !== deskSheetValue) {
    deskSheetValue = next.sheetOpen;
    changed = true;
  }
  if (changed) emitDesk();
}

export function writeDeskCollapsed(next: boolean) {
  applyDeskFocus({ collapsed: next });
}

export function writeDeskSheet(next: boolean) {
  applyDeskFocus({ sheetOpen: next });
}

if (typeof window !== "undefined") deskCollapsedValue = readStoredDesk();
