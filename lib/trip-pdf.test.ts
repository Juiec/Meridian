import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({
  connection: async () => undefined,
}));

import { GET } from "@/app/api/travel/export/route";
import { createTripPlan } from "@/lib/sessions";
import { makeHome } from "@/lib/test-home";
import { buildTripPdf, tripPdfBlocks, tripPdfFilename } from "@/lib/trip-pdf";
import type { TripLeg, TripPlace } from "@/lib/travel-types";
import { addTripPlace } from "@/lib/travel-store";

const exportedAt = new Date("2026-12-01T12:00:00.000Z");

function place(patch: Partial<TripPlace> & Pick<TripPlace, "id" | "name" | "day">): TripPlace {
  return {
    lat: 60.17,
    lng: 24.94,
    kind: "destination",
    note: "",
    ...patch,
  };
}

function leg(from: TripPlace, to: TripPlace, minutes: number | null): TripLeg {
  return {
    fromId: from.id,
    toId: to.id,
    fromName: from.name,
    toName: to.name,
    day: from.day,
    km: 12.4,
    roadKm: minutes === null ? null : 15.2,
    minutes,
  };
}

const FROM_WIN: Record<number, string> = {
  0x80: "€",
  0x96: "–",
  0x97: "—",
  0x91: "‘",
  0x92: "’",
  0x93: "“",
  0x94: "”",
};

function decodeLiteral(body: string): string {
  let out = "";
  for (let index = 0; index < body.length; index += 1) {
    const ch = body[index];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = body[index + 1] ?? "";
    if (next === "n" || next === "r" || next === "t") {
      out += next === "n" ? "\n" : next === "r" ? "\r" : "\t";
      index += 1;
      continue;
    }
    if (next === "(" || next === ")" || next === "\\") {
      out += next;
      index += 1;
      continue;
    }
    if (/[0-7]/.test(next)) {
      let oct = next;
      let cursor = index + 2;
      for (let extra = 0; extra < 2 && cursor < body.length && /[0-7]/.test(body[cursor]); extra += 1, cursor += 1) {
        oct += body[cursor];
      }
      const byte = Number.parseInt(oct, 8);
      out += FROM_WIN[byte] ?? String.fromCharCode(byte);
      index = cursor - 1;
      continue;
    }
    out += next;
    index += 1;
  }
  return out;
}

function pdfText(bytes: Uint8Array): string {
  const source = Buffer.from(bytes).toString("latin1");
  const parts: string[] = [];
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] !== "(") continue;
    let body = "";
    let cursor = index + 1;
    for (; cursor < source.length; cursor += 1) {
      if (source[cursor] === "\\") {
        body += source[cursor] + (source[cursor + 1] ?? "");
        cursor += 1;
        continue;
      }
      if (source[cursor] === ")") break;
      body += source[cursor];
    }
    parts.push(decodeLiteral(body));
    index = cursor;
  }
  return parts.join("\n");
}

function assertPdf(bytes: Uint8Array) {
  const source = Buffer.from(bytes).toString("latin1");
  expect(source.startsWith("%PDF-1.4\n")).toBe(true);
  expect(source.trimEnd().endsWith("%%EOF")).toBe(true);
  const marker = source.lastIndexOf("\nstartxref\n");
  const xrefAt = Number(source.slice(marker + "\nstartxref\n".length).match(/\d+/)?.[0]);
  expect(source.slice(xrefAt, xrefAt + 5)).toBe("xref\n");
  const lines = source.slice(xrefAt).split("\n");
  const count = Number(lines[1]?.split(" ")[1]);
  expect(count).toBeGreaterThan(4);
  for (let id = 1; id < count; id += 1) {
    const offset = Number(lines[id + 2]?.slice(0, 10));
    expect(source.slice(offset, offset + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
  }
}

describe("trip pdf", () => {
  it("names the file from the trip title", () => {
    expect(tripPdfFilename("New trip")).toBe("New-trip.pdf");
    expect(tripPdfFilename("Lisbon/Porto")).toBe("Lisbon-Porto.pdf");
    expect(tripPdfFilename("   ")).toBe("trip.pdf");
  });

  it("writes the itinerary, a skipped day, a road hop, and a note", () => {
    const helsinki = place({ id: "h", name: "Helsinki (harbor)", day: 1, note: "Sauna after the ferry." });
    const market = place({ id: "m", name: "Market", day: 1, kind: "poi" });
    const rovaniemi = place({ id: "r", name: "København", day: 4, kind: "stay" });
    const loose = place({ id: "l", name: "Station", day: null, kind: "transit" });
    const blocks = tripPdfBlocks({
      title: "North",
      places: [helsinki, market, rovaniemi, loose],
      legs: [leg(helsinki, market, 18)],
      exportedAt,
    });
    const text = blocks.map((block) => block.text).join("\n");
    expect(text).toContain("North");
    expect(text).toContain("4 stops across 2 days.");
    expect(text).toContain("Exported 1 Dec 2026.");
    expect(text).toContain("Day 1");
    expect(text).toContain("Helsinki (harbor)");
    expect(text).toContain("Sauna after the ferry.");
    expect(text).toContain("12.4 km straight, about 18 min (15.2 km by road)");
    expect(text).toContain("Days 2–3 have no stops.");
    expect(text).toContain("Day 4");
    expect(text).toContain("København");
    expect(text).toContain("Not on a day");
    expect(text).not.toContain("priceApiKey");

    const pdf = buildTripPdf({
      title: "North",
      places: [helsinki, market, rovaniemi, loose],
      legs: [leg(helsinki, market, 18)],
      exportedAt,
    });
    assertPdf(pdf);
    const drawn = pdfText(pdf);
    expect(drawn).toContain("Helsinki (harbor)");
    expect(drawn).toContain("København");
    expect(drawn).toContain("Days 2–3 have no stops.");
    expect(drawn).toContain("Plan only. This is not a booking.");
    expect(drawn).toContain("Stay");
    expect(drawn).toContain("Place");
    expect(drawn).toContain("All planned days.");
    expect(Buffer.from(pdf).toString("latin1")).toContain("% route-map");
  });

  it("leaves Hong Kong off the map when it only opens or closes the trip", () => {
    const places = [
      place({ id: "out", name: "Hong Kong", day: 1, lat: 22.3, lng: 114.17 }),
      place({ id: "prg", name: "Prague", day: 3, lat: 50.08, lng: 14.44 }),
      place({ id: "vie", name: "Vienna", day: 5, lat: 48.21, lng: 16.37 }),
      place({ id: "back", name: "Hong Kong", day: 8, lat: 22.32, lng: 114.18 }),
    ];
    const pdf = buildTripPdf({ title: "Europe", places, legs: [], exportedAt });
    assertPdf(pdf);
    const drawn = pdfText(pdf);
    expect(drawn).toContain("Hong Kong is left off this map when it is only the start or the end.");
    expect(drawn).toContain("Prague");
    expect(drawn).toContain("Vienna");
    const source = Buffer.from(pdf).toString("latin1");
    expect(source).toContain("% route-map");
    expect(source).toMatch(/\d+(\.\d+)? \d+(\.\d+)? m \d+(\.\d+)? \d+(\.\d+)? l \d+(\.\d+)? \d+(\.\d+)? l f/);
  });

  it("exports an empty trip and simplifies letters the PDF font cannot draw", () => {
    const empty = tripPdfBlocks({ title: "New trip", places: [], legs: [], exportedAt });
    expect(empty.map((block) => block.text).join("\n")).toContain("This trip has no stops yet.");
    assertPdf(buildTripPdf({ title: "New trip", places: [], legs: [], exportedAt }));

    const tokyo = place({ id: "t", name: "東京", day: 1 });
    const pdf = buildTripPdf({ title: "East", places: [tokyo], legs: [], exportedAt });
    const drawn = pdfText(pdf);
    expect(drawn).toContain("??");
    expect(drawn).toContain("Some letters were simplified");
    expect((Buffer.from(pdf).toString("latin1").match(/\/Type \/Page /g) ?? []).length).toBe(1);
  });

  it("continues a long itinerary onto another page", () => {
    const places = Array.from({ length: 12 }, (_, index) =>
      place({
        id: `p${index}`,
        name: `Stop ${index + 1}`,
        day: index + 1,
        note: "Walk the long way around the harbor, then leave time for the market and the late train. ".repeat(4),
      }),
    );
    const pdf = buildTripPdf({ title: "Long", places, legs: [], exportedAt });
    assertPdf(pdf);
    const pages = Buffer.from(pdf).toString("latin1").match(/\/Type \/Page /g) ?? [];
    expect(pages.length).toBeGreaterThan(1);
    expect(pdfText(pdf)).toContain("2 of");
  });
});

describe("trip export route", () => {
  beforeEach(() => {
    makeHome();
  });

  it("returns the itinerary as a PDF attachment", async () => {
    const session = createTripPlan();
    addTripPlace({ name: "Helsinki", lat: 60.17, lng: 24.94, kind: "destination", day: 1 }, session.id);
    const response = await GET(new Request(`http://localhost/api/travel/export?trip=${session.id}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toContain('filename="New-trip.pdf"');
    const source = Buffer.from(await response.arrayBuffer()).toString("latin1");
    expect(source.startsWith("%PDF-1.4")).toBe(true);
    expect(source).toContain("Helsinki");
    expect(source).not.toContain("priceApiKey");
  });

  it("refuses an unknown trip", async () => {
    const response = await GET(new Request("http://localhost/api/travel/export?trip=missing"));
    expect(response.status).toBe(404);
  });
});
