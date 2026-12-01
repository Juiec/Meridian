import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { writeAtomic } from "@/lib/atomic";
import { travelPlanPath, travelSettingsPath, tripPlanPath } from "@/lib/paths";
import { classifyUrl } from "@/lib/net";
import { MAX_TRIP_DAYS, type TravelPublicSettings, type TripKind, type TripPlace } from "@/lib/travel-types";

const KINDS = new Set<TripKind>(["destination", "stay", "poi", "transit"]);
const MAX_PLACES = 40;

type SettingsFile = {
  priceUrl?: string;
  priceApiKey?: string;
};

function planFile(planId?: string): string {
  return planId ? tripPlanPath(planId) : travelPlanPath();
}

type PlanFile = { places?: TripPlace[]; area?: unknown; notes?: unknown };

type StoredPlan = { places: TripPlace[]; area: string | null; notes: Record<string, string> };

function blankPlan(): StoredPlan {
  return { places: [], area: null, notes: {} };
}

/** A short region phrase, such as "central EU". Anything else is not an area. */
export function cleanTripArea(value: string): string {
  const first = value.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? "";
  const area = first
    .replace(/^(?:area|region)\s*:\s*/i, "")
    .replace(/^["'“”`]+|["'“”`]+$/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "")
    .trim();
  if (!area || /^unknown$/i.test(area)) return "";
  if (area.split(" ").length > 6 || area.length > 48) return "";
  return area;
}

function readNotes(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const notes: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (key !== "none") {
      const day = Number(key);
      if (!Number.isInteger(day) || day < 1 || day > MAX_TRIP_DAYS) continue;
    }
    if (typeof raw !== "string") continue;
    const text = raw.trim().slice(0, 1000);
    if (text) notes[key] = text;
  }
  return notes;
}

function readPlanFile(planId?: string): StoredPlan {
  const file = planFile(planId);
  if (!existsSync(file)) return blankPlan();
  const parsed = JSON.parse(readFileSync(file, "utf8")) as PlanFile;
  if (!parsed || !Array.isArray(parsed.places)) throw new Error("Trip plan file is not valid.");
  const places = parsed.places.filter((place) => place && typeof place.id === "string" && typeof place.name === "string");
  const area = typeof parsed.area === "string" ? cleanTripArea(parsed.area) : "";
  return { places, area: area || null, notes: readNotes(parsed.notes) };
}

function readPlan(planId?: string): TripPlace[] {
  return readPlanFile(planId).places;
}

function persistPlan(plan: StoredPlan, planId?: string) {
  const payload: { places: TripPlace[]; area?: string; notes?: Record<string, string> } = { places: plan.places };
  if (plan.area) payload.area = plan.area;
  if (Object.keys(plan.notes).length > 0) payload.notes = plan.notes;
  writeAtomic(planFile(planId), `${JSON.stringify(payload, null, 2)}\n`);
}

function writePlan(places: TripPlace[], planId?: string) {
  const current = existsSync(planFile(planId)) ? readPlanFile(planId) : blankPlan();
  persistPlan({ ...current, places }, planId);
}

/** Create an empty plan, or give the original trip the places already saved in travel-plan.json. */
export function prepareTripPlan(planId: string, seed: "legacy" | "empty") {
  if (existsSync(tripPlanPath(planId))) return;
  if (seed === "legacy" && existsSync(travelPlanPath())) {
    writePlan(readPlan(), planId);
    return;
  }
  writePlan([], planId);
}

export function listTripPlaces(planId?: string): TripPlace[] {
  return readPlan(planId);
}

export function readTripArea(planId?: string): string | null {
  return readPlanFile(planId).area;
}

export function saveTripArea(area: string, planId?: string): string | null {
  const cleaned = cleanTripArea(area);
  if (!cleaned) return null;
  persistPlan({ ...readPlanFile(planId), area: cleaned }, planId);
  return cleaned;
}

export function readTripNotes(planId?: string): Record<string, string> {
  return readPlanFile(planId).notes;
}

export function saveDayNote(day: number | null, note: string, planId?: string): Record<string, string> {
  if (day !== null && (!Number.isInteger(day) || day < 1 || day > MAX_TRIP_DAYS)) {
    throw new Error(`Day must be a whole number from 1 to ${MAX_TRIP_DAYS}.`);
  }
  const current = readPlanFile(planId);
  const notes = { ...current.notes };
  const text = note.trim().slice(0, 1000);
  const key = day === null ? "none" : String(day);
  if (text) notes[key] = text;
  else delete notes[key];
  persistPlan({ ...current, notes }, planId);
  return notes;
}

export function addTripPlace(input: {
  name: string;
  lat: number;
  lng: number;
  kind?: TripKind;
  day?: number | null;
  note?: string;
}, planId?: string): TripPlace {
  const places = readPlan(planId);
  if (places.length >= MAX_PLACES) throw new Error("The trip map is full (40 places). Remove one first.");
  const name = input.name.trim();
  if (!name || name.length > 120) throw new Error("Place name must be 1–120 characters.");
  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) throw new Error("Coordinates are not valid.");
  if (Math.abs(input.lat) > 90 || Math.abs(input.lng) > 180) throw new Error("Coordinates are out of range.");
  const kind = input.kind && KINDS.has(input.kind) ? input.kind : "destination";
  const day = input.day === null || input.day === undefined ? null : input.day;
  if (day !== null && (!Number.isInteger(day) || day < 1 || day > MAX_TRIP_DAYS)) {
    throw new Error(`Day must be a whole number from 1 to ${MAX_TRIP_DAYS}.`);
  }
  const place: TripPlace = {
    id: randomUUID(),
    name,
    lat: Math.round(input.lat * 1e5) / 1e5,
    lng: Math.round(input.lng * 1e5) / 1e5,
    kind,
    day,
    note: (input.note ?? "").trim().slice(0, 280),
  };
  places.push(place);
  writePlan(places, planId);
  return place;
}

export function updateTripPlace(id: string, patch: { day?: number | null; kind?: TripKind; note?: string }, planId?: string): TripPlace {
  const places = readPlan(planId);
  const index = places.findIndex((place) => place.id === id);
  if (index < 0) throw new Error("That place is not on the trip.");
  const current = places[index];
  if (patch.day !== undefined) {
    if (patch.day !== null && (!Number.isInteger(patch.day) || patch.day < 1 || patch.day > MAX_TRIP_DAYS)) {
      throw new Error(`Day must be a whole number from 1 to ${MAX_TRIP_DAYS}.`);
    }
    current.day = patch.day;
  }
  if (patch.kind !== undefined) {
    if (!KINDS.has(patch.kind)) throw new Error("Kind must be destination, stay, poi, or transit.");
    current.kind = patch.kind;
  }
  if (patch.note !== undefined) current.note = patch.note.trim().slice(0, 280);
  places[index] = current;
  writePlan(places, planId);
  return current;
}

export function removeTripPlace(id: string, planId?: string) {
  const places = readPlan(planId);
  const next = places.filter((place) => place.id !== id);
  if (next.length === places.length) throw new Error("That place is not on the trip.");
  writePlan(next, planId);
}

function readSettingsFile(): SettingsFile | null {
  const file = travelSettingsPath();
  if (!existsSync(file)) return null;
  const parsed = JSON.parse(readFileSync(file, "utf8")) as SettingsFile;
  if (!parsed || typeof parsed !== "object") return null;
  return parsed;
}

export function getTravelSettings(): { priceUrl: string; priceApiKey: string } {
  const file = readSettingsFile();
  const priceUrl = file && "priceUrl" in file ? (file.priceUrl ?? "").trim() : (process.env.TRAVEL_PRICE_URL ?? "").trim();
  const priceApiKey = file && "priceApiKey" in file ? (file.priceApiKey ?? "") : (process.env.TRAVEL_PRICE_API_KEY ?? "");
  return { priceUrl, priceApiKey };
}

export function toPublicTravelSettings(settings = getTravelSettings()): TravelPublicSettings {
  const hint = settings.priceApiKey ? `••••${settings.priceApiKey.slice(-4)}` : null;
  return {
    priceUrl: settings.priceUrl,
    priceKeySet: settings.priceApiKey.length > 0,
    priceKeyHint: hint,
    provider: settings.priceUrl ? "custom" : "illustrative",
  };
}

export function saveTravelSettings(input: { priceUrl?: string; priceApiKey?: string }): TravelPublicSettings {
  const current = getTravelSettings();
  let priceUrl = input.priceUrl !== undefined ? input.priceUrl.trim() : current.priceUrl;
  if (priceUrl) {
    const classified = classifyUrl(priceUrl);
    if (!classified.ok) throw new Error(classified.error);
    priceUrl = classified.url.toString();
  }
  const priceApiKey = input.priceApiKey !== undefined ? input.priceApiKey : current.priceApiKey;
  writeAtomic(travelSettingsPath(), `${JSON.stringify({ priceUrl, priceApiKey }, null, 2)}\n`);
  return toPublicTravelSettings({ priceUrl, priceApiKey });
}
