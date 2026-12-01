import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => [{ address: "1.1.1.1", family: 4 }]),
}));

import { createTripPlan } from "@/lib/sessions";
import { makeHome } from "@/lib/test-home";
import { bearingDegrees, dayLinks, haversineKm, illustrativeQuotes, normalizeQuotes, routeMap } from "@/lib/travel-math";
import type { TripPlace } from "@/lib/travel-types";
import { addTripPlace, cleanTripArea, readTripArea, readTripNotes, saveDayNote, saveTravelSettings, saveTripArea, toPublicTravelSettings } from "@/lib/travel-store";
import { executeTravelTool } from "@/lib/travel";
import { TOOLS } from "@/lib/tools";

beforeEach(() => {
  makeHome();
});

function pin(name: string, day: number | null): TripPlace {
  return { id: name, name, lat: 60, lng: 24, kind: "destination", day, note: "" };
}

function pinAt(name: string, day: number, lat: number, lng: number): TripPlace {
  return { id: `${name}-${day}`, name, lat, lng, kind: "destination", day, note: "" };
}

describe("travel math and plan", () => {
  it("measures a long flight and labels illustrative quotes", () => {
    const km = haversineKm({ lat: 40.71, lng: -74 }, { lat: 38.72, lng: -9.14 });
    expect(km).toBeGreaterThan(5300);
    expect(km).toBeLessThan(5600);
    const quotes = illustrativeQuotes({
      from: "New York",
      to: "Lisbon",
      date: "2026-10-30",
      km,
      passengers: 2,
    });
    expect(quotes[0]?.mode).toBe("flight");
    expect(quotes[0]?.live).toBe(false);
    expect(quotes[0]?.note).toMatch(/not a live fare/i);
    expect(quotes[0]?.price).toBeGreaterThan(quotes[0] ? 0 : 1);
    expect(quotes.every((quote) => quote.link && !quote.link.includes("checkout"))).toBe(true);
    expect(quotes.some((quote) => quote.mode === "train")).toBe(false);
  });

  it("normalizes a custom provider payload and hides the stored key", () => {
    const quotes = normalizeQuotes(
      { quotes: [{ mode: "train", price: 40, currency: "EUR", live: false }] },
      { from: "Porto", to: "Lisbon", date: null },
    );
    expect(quotes[0]).toMatchObject({ mode: "train", price: 40, currency: "EUR", live: false, from: "Porto" });
    saveTravelSettings({ priceUrl: "https://fares.example.com/search", priceApiKey: "super-secret-key" });
    const pub = toPublicTravelSettings();
    expect(pub.provider).toBe("custom");
    expect(pub.priceKeyHint).toBe("••••-key");
    expect(JSON.stringify(pub)).not.toContain("super-secret-key");
    expect(() => saveTravelSettings({ priceUrl: "http://127.0.0.1/fares" })).toThrow(/local|private|loopback/i);
  });

  it("pins a place without replacing built-in tools", async () => {
    const place = addTripPlace({ name: "Alfama", lat: 38.71, lng: -9.13, kind: "poi", day: 21 });
    expect(place.day).toBe(21);
    const listed = await executeTravelTool("travel_plan", { action: "list" });
    expect(listed.ok).toBe(true);
    expect(JSON.stringify(listed.places)).toContain(place.id);
    const names = TOOLS.map((tool) => tool.function.name);
    expect(names.filter((name) => name === "memory")).toEqual(["memory"]);
    expect(names).toContain("travel_prices");
    expect(new Set(names).size).toBe(names.length);
  });

  it("draws a flight hop as air and a city hop as ground", () => {
    const places: TripPlace[] = [
      pin("Helsinki", 1),
      pin("Market", 1),
      pin("Rovaniemi", 2),
      { ...pin("Flight HEL to CPH", 3), kind: "transit" },
      pin("Loose", null),
    ];
    const links = dayLinks(places);
    expect(links.map((link) => [link.from.name, link.to.name, link.air])).toEqual([
      ["Market", "Rovaniemi", false],
      ["Rovaniemi", "Flight HEL to CPH", true],
    ]);
  });

  it("draws one 16:9 route and leaves Hong Kong off when it only starts or ends the trip", () => {
    const east = bearingDegrees({ lat: 50, lng: 14 }, { lat: 50, lng: 16 });
    expect(east).toBeGreaterThan(80);
    expect(east).toBeLessThan(100);

    const map = routeMap([
      pinAt("Hong Kong", 1, 22.3, 114.17),
      pinAt("Prague", 2, 50.08, 14.44),
      pinAt("Hong Kong, China", 4, 22.28, 114.16),
      pinAt("Vienna", 6, 48.21, 16.37),
      pinAt("Hong Kong", 9, 22.32, 114.18),
    ]);
    expect(map?.omittedHongKong).toBe(true);
    expect(map?.points.map((point) => point.name)).toEqual(["Prague", "Hong Kong, China", "Vienna"]);
    expect(map?.segments).toHaveLength(2);
    expect(map!.segments[0].x2).toBeGreaterThan(map!.segments[0].x1);
    expect(map?.points.every((point) => point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1)).toBe(true);

    const onlyHongKong = routeMap([pinAt("Hong Kong", 1, 22.3, 114.17), pinAt("Hong Kong", 2, 22.32, 114.2)]);
    expect(onlyHongKong?.omittedHongKong).toBe(false);
    expect(onlyHongKong?.points).toHaveLength(2);
  });

  it("keeps a named area when stops change and rejects a non-area", () => {
    const trip = createTripPlan();
    expect(cleanTripArea("UNKNOWN")).toBe("");
    expect(cleanTripArea('"central EU."')).toBe("central EU");
    expect(saveTripArea("central EU", trip.id)).toBe("central EU");
    addTripPlace({ name: "Prague", lat: 50.08, lng: 14.44, day: 1 }, trip.id);
    expect(readTripArea(trip.id)).toBe("central EU");
    expect(saveTripArea("this is a whole sentence about where to go next year", trip.id)).toBeNull();
    expect(readTripArea(trip.id)).toBe("central EU");
    saveDayNote(3, "  Lunch at Café Savoy  ", trip.id);
    addTripPlace({ name: "Prague", lat: 50.08, lng: 14.44, day: 3 }, trip.id);
    expect(readTripNotes(trip.id)).toEqual({ "3": "Lunch at Café Savoy" });
    saveDayNote(3, "   ", trip.id);
    expect(readTripNotes(trip.id)).toEqual({});
  });

  it("keeps a new trip empty when the original already has places", async () => {
    const original = createTripPlan();
    addTripPlace({ name: "Helsinki", lat: 60.17, lng: 24.94 }, original.id);
    const next = createTripPlan();
    const fresh = await executeTravelTool("travel_plan", { action: "list" }, next.id);
    const kept = await executeTravelTool("travel_plan", { action: "list" }, original.id);
    expect(JSON.stringify(fresh.places)).not.toContain("Helsinki");
    expect(JSON.stringify(kept.places)).toContain("Helsinki");
  });

  it("geocodes through OpenStreetMap when Open-Meteo is unreachable", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("geocoding-api.open-meteo.com")) throw new TypeError("fetch failed");
      if (url.includes("nominatim.openstreetmap.org")) {
        return Response.json([
          {
            name: "Nyhavn",
            display_name: "Nyhavn, Copenhagen, Denmark",
            lat: "55.6798",
            lon: "12.5912",
            address: { country: "Denmark" },
          },
        ]);
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const found = await executeTravelTool("travel_geocode", { query: "Nyhavn, København" });
    expect(found.ok).toBe(true);
    expect(found.text).toContain("Nyhavn");
    expect(JSON.stringify(found.results)).toContain("55.6798");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("nominatim.openstreetmap.org"))).toBe(true);
    vi.unstubAllGlobals();
  });
});
