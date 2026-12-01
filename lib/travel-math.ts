import type { FareQuote, TripLeg, TripPlace } from "@/lib/travel-types";

const EARTH_KM = 6371;

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function roundFare(amount: number): number {
  return Math.max(15, Math.round(amount / 5) * 5);
}

function searchLink(mode: FareQuote["mode"], from: string, to: string, date: string | null): string {
  if (mode === "flight") {
    const q = date ? `Flights from ${from} to ${to} on ${date}` : `Flights from ${from} to ${to}`;
    return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`;
  }
  return `https://www.rome2rio.com/map/${encodeURIComponent(from)}/${encodeURIComponent(to)}`;
}

const ILLUSTRATIVE =
  "Illustrative distance quote, not a live fare. Meridian does not book or take payment.";

export function illustrativeQuotes(input: {
  from: string;
  to: string;
  date: string | null;
  km: number;
  passengers: number;
}): FareQuote[] {
  const people = input.passengers;
  const km = input.km;
  const flight = roundFare(40 + km * 0.09) * people;
  const quotes: FareQuote[] = [
    {
      mode: "flight",
      from: input.from,
      to: input.to,
      date: input.date,
      price: flight,
      currency: "USD",
      carrier: null,
      link: searchLink("flight", input.from, input.to, input.date),
      live: false,
      note: ILLUSTRATIVE,
    },
  ];
  if (km <= 1500) {
    quotes.push({
      mode: "train",
      from: input.from,
      to: input.to,
      date: input.date,
      price: roundFare(12 + km * 0.11) * people,
      currency: "USD",
      carrier: null,
      link: searchLink("train", input.from, input.to, input.date),
      live: false,
      note: ILLUSTRATIVE,
    });
  }
  if (km <= 900) {
    quotes.push({
      mode: "bus",
      from: input.from,
      to: input.to,
      date: input.date,
      price: roundFare(8 + km * 0.06) * people,
      currency: "USD",
      carrier: null,
      link: searchLink("bus", input.from, input.to, input.date),
      live: false,
      note: ILLUSTRATIVE,
    });
  }
  return quotes;
}

export function normalizeQuotes(
  value: unknown,
  fallback: { from: string; to: string; date: string | null },
): FareQuote[] {
  if (!value || typeof value !== "object") throw new Error("Price provider returned data that is not JSON.");
  const record = value as { quotes?: unknown; price?: unknown; currency?: unknown; link?: unknown; live?: unknown; mode?: unknown; carrier?: unknown };
  const rows = Array.isArray(record.quotes) ? record.quotes : [record];
  const quotes: FareQuote[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const price = typeof item.price === "number" ? item.price : Number(item.price);
    if (!Number.isFinite(price)) continue;
    const mode = item.mode === "train" || item.mode === "bus" || item.mode === "flight" ? item.mode : "flight";
    quotes.push({
      mode,
      from: typeof item.from === "string" && item.from.trim() ? item.from.trim() : fallback.from,
      to: typeof item.to === "string" && item.to.trim() ? item.to.trim() : fallback.to,
      date: typeof item.date === "string" && item.date.trim() ? item.date.trim() : fallback.date,
      price: Math.round(price * 100) / 100,
      currency: typeof item.currency === "string" && item.currency.trim() ? item.currency.trim().slice(0, 8) : "USD",
      carrier: typeof item.carrier === "string" && item.carrier.trim() ? item.carrier.trim().slice(0, 80) : null,
      link: typeof item.link === "string" && /^https?:\/\//i.test(item.link) ? item.link : null,
      live: item.live === true,
      note:
        item.live === true
          ? "Quote from the configured price URL. Meridian did not book or take payment."
          : "Quote from the configured price URL. Not marked live. Meridian did not book or take payment.",
    });
    if (quotes.length >= 8) break;
  }
  if (quotes.length === 0) throw new Error("Price provider returned no numeric quotes.");
  return quotes;
}

export function groupPlaces(places: TripPlace[]): { day: number | null; places: TripPlace[] }[] {
  const groups = new Map<string, TripPlace[]>();
  for (const place of places) {
    const key = place.day === null ? "none" : String(place.day);
    const list = groups.get(key) ?? [];
    list.push(place);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort((a, b) => {
      if (a[0] === "none") return 1;
      if (b[0] === "none") return -1;
      return Number(a[0]) - Number(b[0]);
    })
    .map(([key, list]) => ({ day: key === "none" ? null : Number(key), places: list }));
}

const AIR_HOP = /\b(flight|flights|fly|flying|plane|air|airport)\b/i;

export function hopByAir(from: TripPlace, to: TripPlace): boolean {
  return AIR_HOP.test(from.name) || AIR_HOP.test(to.name);
}

export function isHongKongPlace(place: { name: string }): boolean {
  return /^\s*hong\s*kong\b/i.test(place.name);
}

/** Compass bearing in degrees, clockwise from north. */
export function bearingDegrees(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const fromLat = (from.lat * Math.PI) / 180;
  const toLat = (to.lat * Math.PI) / 180;
  const deltaLng = ((to.lng - from.lng) * Math.PI) / 180;
  const y = Math.sin(deltaLng) * Math.cos(toLat);
  const x = Math.cos(fromLat) * Math.sin(toLat) - Math.sin(fromLat) * Math.cos(toLat) * Math.cos(deltaLng);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

export type RouteMapPoint = {
  id: string;
  name: string;
  kind: TripPlace["kind"];
  /** 0–1 inside a 16:9 frame. Origin is the bottom-left. */
  x: number;
  y: number;
};

export type RouteMapSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  air: boolean;
};

export type RouteMap = {
  points: RouteMapPoint[];
  segments: RouteMapSegment[];
  omittedHongKong: boolean;
};

function mercatorY(lat: number): number {
  const clamped = Math.max(-85, Math.min(85, lat));
  return Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360));
}

/**
 * One 16:9 route for every planned stop, in day order.
 * Hong Kong is left out when it is the first stop, the last stop, or both,
 * and the remaining stops still have somewhere to draw.
 */
export function routeMap(places: TripPlace[]): RouteMap | null {
  const ordered = groupPlaces(places).flatMap((group) => group.places);
  if (ordered.length === 0) return null;
  const hidden = new Set<string>();
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  if (ordered.length > 1 && isHongKongPlace(first)) hidden.add(first.id);
  if (last.id !== first.id && isHongKongPlace(last)) hidden.add(last.id);
  let shown = ordered.filter((place) => !hidden.has(place.id));
  const omittedHongKong = hidden.size > 0 && shown.length > 0;
  if (shown.length === 0) shown = ordered;

  let minLat = Math.min(...shown.map((place) => place.lat));
  let maxLat = Math.max(...shown.map((place) => place.lat));
  let minLng = Math.min(...shown.map((place) => place.lng));
  let maxLng = Math.max(...shown.map((place) => place.lng));
  if (maxLat - minLat < 0.4) {
    const mid = (minLat + maxLat) / 2;
    minLat = mid - 0.2;
    maxLat = mid + 0.2;
  }
  if (maxLng - minLng < 0.4) {
    const mid = (minLng + maxLng) / 2;
    minLng = mid - 0.2;
    maxLng = mid + 0.2;
  }
  const padLat = (maxLat - minLat) * 0.18;
  const padLng = (maxLng - minLng) * 0.18;
  minLat -= padLat;
  maxLat += padLat;
  minLng -= padLng;
  maxLng += padLng;

  const south = mercatorY(minLat);
  const north = mercatorY(maxLat);
  const spanX = maxLng - minLng;
  const spanY = north - south || 1;
  const frameW = 16;
  const frameH = 9;
  const scale = Math.min(frameW / spanX, frameH / spanY);
  const originX = (frameW - spanX * scale) / 2;
  const originY = (frameH - spanY * scale) / 2;
  const project = (lat: number, lng: number) => ({
    x: (originX + (lng - minLng) * scale) / frameW,
    y: (originY + (mercatorY(lat) - south) * scale) / frameH,
  });

  const segments: RouteMapSegment[] = [];
  for (let index = 1; index < shown.length; index += 1) {
    const from = shown[index - 1];
    const to = shown[index];
    const start = project(from.lat, from.lng);
    const end = project(to.lat, to.lng);
    segments.push({ x1: start.x, y1: start.y, x2: end.x, y2: end.y, air: hopByAir(from, to) });
  }
  return {
    omittedHongKong,
    points: shown.map((place) => ({ id: place.id, name: place.name, kind: place.kind, ...project(place.lat, place.lng) })),
    segments,
  };
}

/** Hops between days. A flight in the name is by air; every other hop is ground. */
export function dayLinks(places: TripPlace[]): { from: TripPlace; to: TripPlace; air: boolean }[] {
  const days = groupPlaces(places).filter((group) => group.day !== null);
  const links: { from: TripPlace; to: TripPlace; air: boolean }[] = [];
  for (let index = 1; index < days.length; index += 1) {
    const from = days[index - 1].places[days[index - 1].places.length - 1];
    const to = days[index].places[0];
    if (from && to) links.push({ from, to, air: hopByAir(from, to) });
  }
  return links;
}

export type ItineraryRow =
  | { kind: "day"; day: number | null; places: TripPlace[] }
  | { kind: "gap"; start: number; end: number };

/** Days in order, with a row wherever a scheduled day was skipped. */
export function itineraryRows(groups: { day: number | null; places: TripPlace[] }[]): ItineraryRow[] {
  const rows: ItineraryRow[] = [];
  let previous: number | null = null;
  for (const group of groups) {
    if (group.day !== null && previous !== null && group.day > previous + 1) {
      rows.push({ kind: "gap", start: previous + 1, end: group.day - 1 });
    }
    rows.push({ kind: "day", day: group.day, places: group.places });
    if (group.day !== null) previous = group.day;
  }
  return rows;
}

export function planStatus(places: TripPlace[], plannedDays: number): string {
  if (places.length === 0) return "Add the first stop to start the plan.";
  const loose = places.filter((place) => place.day === null).length;
  const stops = places.length === 1 ? "1 stop" : `${places.length} stops`;
  if (plannedDays === 0) return `${stops}, none on a day yet.`;
  const days = plannedDays === 1 ? "1 day" : `${plannedDays} days`;
  const base = `${stops} across ${days}.`;
  if (loose === 0) return base;
  return `${base} ${loose === 1 ? "1 is" : `${loose} are`} not on a day yet.`;
}

export function gapLabel(start: number, end: number): string {
  if (start === end) return `Day ${start} has no stops.`;
  return `Days ${start}–${end} have no stops.`;
}

export function legLabel(leg: TripLeg): string {
  const road = leg.minutes !== null ? `about ${leg.minutes} min (${leg.roadKm} km by road)` : "road time unavailable";
  return `${leg.km} km straight, ${road}`;
}

export function straightLegs(places: TripPlace[]): TripLeg[] {
  const legs: TripLeg[] = [];
  for (const group of groupPlaces(places)) {
    for (let i = 1; i < group.places.length; i += 1) {
      const from = group.places[i - 1];
      const to = group.places[i];
      legs.push({
        fromId: from.id,
        toId: to.id,
        fromName: from.name,
        toName: to.name,
        day: group.day,
        km: Math.round(haversineKm(from, to) * 10) / 10,
        roadKm: null,
        minutes: null,
      });
    }
  }
  return legs;
}
