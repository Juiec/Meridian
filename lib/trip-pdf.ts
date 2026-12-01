import {
  gapLabel,
  groupPlaces,
  itineraryRows,
  legLabel,
  planStatus,
  routeMap,
  type RouteMap,
} from "@/lib/travel-math";
import { TRIP_KIND_COLORS, type TripKind, type TripLeg, type TripPlace } from "@/lib/travel-types";

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN_X = 48;
const MARGIN_TOP = 56;
const MARGIN_BOTTOM = 52;
const TEXT_WIDTH = PAGE_W - MARGIN_X * 2;
const MAP_W = TEXT_WIDTH;
const MAP_H = (TEXT_WIDTH * 9) / 16;

const INK = [0.23, 0.2, 0.16] as const;
const MUTED = [0.44, 0.41, 0.37] as const;
const COPPER = [0.65, 0.38, 0.2] as const;
const PAPER = [0.965, 0.945, 0.91] as const;
const HAIRLINE = [0.78, 0.73, 0.66] as const;

const KIND_LABEL: Record<TripKind, string> = {
  destination: "Destination",
  stay: "Stay",
  poi: "Place",
  transit: "Transit",
};

const WIN_EXTRA: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

const FOLD: Record<string, string> = {
  ł: "l",
  Ł: "L",
  đ: "d",
  Đ: "D",
  ð: "d",
  Ð: "D",
  þ: "th",
  Þ: "Th",
  ø: "o",
  Ø: "O",
  æ: "ae",
  Æ: "AE",
  œ: "oe",
  Œ: "OE",
  ß: "ss",
};

export type TripPdfInput = {
  title: string;
  places: TripPlace[];
  legs: TripLeg[];
  notes?: Record<string, string>;
  exportedAt: Date;
};

export type TripPdfBlock =
  | { role: "brand" | "title" | "meta" | "heading" | "gap" | "leg" | "note" | "empty" | "notice"; text: string }
  | { role: "place"; text: string; kind: TripKind };

type Rgb = readonly [number, number, number];

type PaintLine = {
  text: string;
  font: "F1" | "F2";
  size: number;
  color: Rgb;
  indent: number;
  spaceBefore: number;
  gapAfter: number;
  dot?: string;
  rule?: boolean;
  keepWithNext?: boolean;
  map?: RouteMap;
};

type PlacedLine = PaintLine & { y: number };

export function tripPdfFilename(title: string): string {
  const safe = title.replace(/[^\w.-]+/g, "-").replace(/^-|-$/g, "") || "trip";
  return `${safe}.pdf`;
}

function exportedLabel(date: Date): string {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
  return `Exported ${formatted}.`;
}

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The words that appear in the PDF, in reading order. */
export function tripPdfBlocks(input: TripPdfInput): TripPdfBlock[] {
  const title = clean(input.title) || "Trip";
  const places = input.places;
  const plannedDays = new Set(places.flatMap((place) => (place.day ? [place.day] : []))).size;
  const blocks: TripPdfBlock[] = [
    { role: "brand", text: "Meridian" },
    { role: "title", text: title },
    { role: "meta", text: `${planStatus(places, plannedDays)} ${exportedLabel(input.exportedAt)}` },
  ];
  if (places.length === 0) {
    blocks.push({ role: "empty", text: "This trip has no stops yet." });
    return blocks;
  }
  const legs = new Map(input.legs.map((leg) => [`${leg.fromId}:${leg.toId}`, leg]));
  for (const row of itineraryRows(groupPlaces(places))) {
    if (row.kind === "gap") {
      blocks.push({ role: "gap", text: gapLabel(row.start, row.end) });
      continue;
    }
    blocks.push({ role: "heading", text: row.day ? `Day ${row.day}` : "Not on a day" });
    row.places.forEach((place, index) => {
      const previous = row.places[index - 1];
      const leg = previous ? legs.get(`${previous.id}:${place.id}`) : undefined;
      if (leg) blocks.push({ role: "leg", text: legLabel(leg) });
      blocks.push({ role: "place", text: clean(place.name) || "Stop", kind: place.kind });
      const note = clean(place.note);
      if (note) blocks.push({ role: "note", text: note });
    });
    const dayNote = clean(input.notes?.[row.day === null ? "none" : String(row.day)] ?? "");
    if (dayNote) blocks.push({ role: "note", text: dayNote });
  }
  return blocks;
}

function directByte(ch: string): number | null {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 32 && code <= 126) return code;
  if (code >= 160 && code <= 255) return code;
  return WIN_EXTRA[code] ?? null;
}

function foldChar(ch: string): string {
  const mapped = FOLD[ch];
  if (mapped) return mapped;
  const stripped = ch.normalize("NFKD").replace(/\p{M}/gu, "");
  const ascii = [...stripped].every((part) => {
    const code = part.codePointAt(0) ?? 0;
    return code >= 32 && code <= 126;
  });
  return ascii && stripped ? stripped : "?";
}

function winAnsiBytes(text: string): { bytes: number[]; simplified: boolean } {
  const bytes: number[] = [];
  let simplified = false;
  for (const ch of text) {
    const direct = directByte(ch);
    if (direct !== null) {
      bytes.push(direct);
      continue;
    }
    simplified = true;
    for (const part of foldChar(ch)) {
      const byte = directByte(part);
      bytes.push(byte ?? 0x3f);
    }
  }
  return { bytes, simplified };
}

function pdfLiteral(text: string): { literal: string; simplified: boolean } {
  const encoded = winAnsiBytes(text);
  let body = "";
  for (const byte of encoded.bytes) {
    if (byte === 0x5c || byte === 0x28 || byte === 0x29) body += `\\${String.fromCharCode(byte)}`;
    else if (byte < 32 || byte > 126) body += `\\${byte.toString(8).padStart(3, "0")}`;
    else body += String.fromCharCode(byte);
  }
  return { literal: `(${body})`, simplified: encoded.simplified };
}

function unitWidth(ch: string, bold: boolean): number {
  const base =
    ch === " " ? 320 : "ilj.,:;!'|".includes(ch) ? 340 : "mwMW@%".includes(ch) ? 980 : ch >= "A" && ch <= "Z" ? 760 : 600;
  return bold ? Math.round(base * 1.08) : base;
}

function textWidth(text: string, size: number, bold: boolean): number {
  let width = 0;
  for (const ch of text) width += (unitWidth(ch, bold) * size) / 1000;
  return width;
}

function wrap(text: string, size: number, bold: boolean, maxWidth: number): string[] {
  const words = text.split(" ").filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  const pushWord = (word: string) => {
    if (textWidth(word, size, bold) <= maxWidth) {
      current = word;
      return;
    }
    let piece = "";
    for (const ch of word) {
      const next = piece + ch;
      if (textWidth(next, size, bold) <= maxWidth) piece = next;
      else {
        if (piece) lines.push(piece);
        piece = ch;
      }
    }
    current = piece;
  };
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (textWidth(next, size, bold) <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      pushWord(word);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function paintLines(blocks: TripPdfBlock[], places: TripPlace[]): PaintLine[] {
  const lines: PaintLine[] = [];
  const pushWrapped = (
    text: string,
    style: Omit<PaintLine, "text" | "spaceBefore" | "gapAfter" | "keepWithNext">,
    gapAfter: number,
    spaceBefore = 0,
    keepWithNext = false,
  ) => {
    const maxWidth = TEXT_WIDTH - style.indent;
    const wrapped = wrap(text, style.size, style.font === "F2", maxWidth);
    wrapped.forEach((line, index) => {
      lines.push({
        ...style,
        text: line,
        dot: index === 0 ? style.dot : undefined,
        spaceBefore: index === 0 ? spaceBefore : 0,
        gapAfter: index === wrapped.length - 1 ? gapAfter : 2,
        keepWithNext: index === wrapped.length - 1 ? keepWithNext : true,
      });
    });
  };

  for (const block of blocks) {
    if (block.role === "brand") {
      pushWrapped(block.text, { font: "F2", size: 9, color: COPPER, indent: 0 }, 10);
    } else if (block.role === "title") {
      pushWrapped(block.text, { font: "F2", size: 22, color: INK, indent: 0 }, 8);
    } else if (block.role === "meta" || block.role === "notice") {
      pushWrapped(block.text, { font: "F1", size: 10, color: MUTED, indent: 0 }, block.role === "meta" ? 8 : 12);
      if (block.role === "meta") {
        lines.push({ text: "", font: "F1", size: 8, color: HAIRLINE, indent: 0, spaceBefore: 2, gapAfter: 12, rule: true });
        const map = routeMap(places);
        if (map) {
          lines.push({
            text: "",
            font: "F1",
            size: MAP_H,
            color: INK,
            indent: 0,
            spaceBefore: 0,
            gapAfter: 6,
            map,
            keepWithNext: true,
          });
          const caption = map.omittedHongKong
            ? "All planned days. Hong Kong is left off this map when it is only the start or the end."
            : "All planned days.";
          pushWrapped(caption, { font: "F1", size: 9, color: MUTED, indent: 0 }, 12);
        }
      }
    } else if (block.role === "heading") {
      pushWrapped(block.text, { font: "F2", size: 16, color: INK, indent: 0 }, 8, 8, true);
    } else if (block.role === "gap") {
      pushWrapped(block.text, { font: "F1", size: 10, color: MUTED, indent: 0 }, 8, 6);
    } else if (block.role === "leg") {
      pushWrapped(block.text, { font: "F1", size: 9, color: MUTED, indent: 14 }, 3, 2);
    } else if (block.role === "place") {
      pushWrapped(
        block.text,
        { font: "F2", size: 12, color: INK, indent: 14, dot: TRIP_KIND_COLORS[block.kind] },
        1,
      );
      pushWrapped(KIND_LABEL[block.kind], { font: "F1", size: 9, color: MUTED, indent: 14 }, 8);
    } else if (block.role === "note") {
      pushWrapped(block.text, { font: "F1", size: 10, color: INK, indent: 14 }, 8);
    } else {
      pushWrapped(block.text, { font: "F1", size: 11, color: INK, indent: 0 }, 0, 4);
    }
  }
  return lines;
}

function paginate(lines: PaintLine[]): PlacedLine[][] {
  const pages: PlacedLine[][] = [];
  let page: PlacedLine[] = [];
  let cursor = PAGE_H - MARGIN_TOP;

  const startPage = () => {
    if (page.length) pages.push(page);
    page = [];
    cursor = PAGE_H - MARGIN_TOP;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const next = lines[index + 1];
    const baseline = () => cursor - line.spaceBefore - line.size;
    if (baseline() < MARGIN_BOTTOM) startPage();
    if (line.keepWithNext && next) {
      const after = baseline() - line.gapAfter;
      const nextBaseline = after - next.spaceBefore - next.size;
      if (nextBaseline < MARGIN_BOTTOM && cursor < PAGE_H - MARGIN_TOP - 1) startPage();
    }
    const y = cursor - line.spaceBefore - line.size;
    page.push({ ...line, y });
    cursor = y - line.gapAfter;
  }
  if (page.length || pages.length === 0) pages.push(page);
  return pages;
}

function num(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function rgb(color: Rgb): string {
  return color.map((channel) => num(channel)).join(" ");
}

function hexRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function pageStream(lines: PlacedLine[], pageNumber: number, pageCount: number, title: string): string {
  const commands: string[] = [
    `${rgb(PAPER)} rg`,
    `0 0 ${PAGE_W} ${PAGE_H} re`,
    "f",
    `${rgb(HAIRLINE)} RG`,
    "0.6 w",
    `${MARGIN_X} 40 m ${PAGE_W - MARGIN_X} 40 l S`,
  ];
  const footer = pdfLiteral("Plan only. This is not a booking.").literal;
  const pageLabel = pdfLiteral(pageCount === 1 ? "1" : `${pageNumber} of ${pageCount}`).literal;
  commands.push("BT");
  commands.push("/F1 8 Tf");
  commands.push(`${rgb(MUTED)} rg`);
  commands.push(`1 0 0 1 ${MARGIN_X} 26 Tm`);
  commands.push(`${footer} Tj`);
  commands.push("ET");
  const labelWidth = textWidth(pageCount === 1 ? "1" : `${pageNumber} of ${pageCount}`, 8, false);
  commands.push("BT");
  commands.push("/F1 8 Tf");
  commands.push(`${rgb(MUTED)} rg`);
  commands.push(`1 0 0 1 ${num(PAGE_W - MARGIN_X - labelWidth)} 26 Tm`);
  commands.push(`${pageLabel} Tj`);
  commands.push("ET");
  if (pageNumber > 1) {
    const running = pdfLiteral(title).literal;
    commands.push("BT");
    commands.push("/F2 9 Tf");
    commands.push(`${rgb(COPPER)} rg`);
    commands.push(`1 0 0 1 ${MARGIN_X} ${PAGE_H - 32} Tm`);
    commands.push(`${running} Tj`);
    commands.push("ET");
  }
  for (const line of lines) {
    if (line.map) commands.push(mapCommands(line.map, MARGIN_X, line.y, MAP_W, line.size));
    if (line.rule) {
      commands.push(`${rgb(HAIRLINE)} RG`);
      commands.push("0.8 w");
      commands.push(`${MARGIN_X} ${num(line.y)} m ${PAGE_W - MARGIN_X} ${num(line.y)} l S`);
      continue;
    }
    if (line.dot) {
      const [r, g, b] = hexRgb(line.dot);
      commands.push(`${num(r)} ${num(g)} ${num(b)} rg`);
      commands.push(`${num(MARGIN_X + 3.5)} ${num(line.y + line.size * 0.28)} 2.3 0 360 arc f`);
    }
    if (!line.text) continue;
    const shown = pdfLiteral(line.text).literal;
    commands.push("BT");
    commands.push(`/${line.font} ${num(line.size)} Tf`);
    commands.push(`${rgb(line.color)} rg`);
    commands.push(`1 0 0 1 ${num(MARGIN_X + line.indent)} ${num(line.y)} Tm`);
    commands.push(`${shown} Tj`);
    commands.push("ET");
  }
  return commands.join("\n");
}

function mapCommands(map: RouteMap, x: number, y: number, width: number, height: number): string {
  const sea: Rgb = [0.86, 0.9, 0.86];
  const ground: Rgb = [0.54, 0.52, 0.47];
  const air: Rgb = [0.36, 0.32, 0.27];
  const atX = (unit: number) => x + unit * width;
  const atY = (unit: number) => y + unit * height;
  const commands = [
    "q",
    `${num(x)} ${num(y)} ${num(width)} ${num(height)} re W n`,
    `${rgb(sea)} rg`,
    `${num(x)} ${num(y)} ${num(width)} ${num(height)} re f`,
    "% route-map",
  ];
  for (const segment of map.segments) {
    const color = segment.air ? air : ground;
    commands.push(`${rgb(color)} RG`);
    commands.push(segment.air ? "1.1 w [1.2 2.4] 0 d" : "1.3 w [] 0 d");
    commands.push(`${num(atX(segment.x1))} ${num(atY(segment.y1))} m ${num(atX(segment.x2))} ${num(atY(segment.y2))} l S`);
    commands.push("[] 0 d");
    const head = arrowHead(atX(segment.x1), atY(segment.y1), atX(segment.x2), atY(segment.y2));
    if (head) {
      commands.push(`${rgb(color)} rg`);
      commands.push(head);
    }
  }
  for (const point of map.points) {
    const [r, g, b] = hexRgb(TRIP_KIND_COLORS[point.kind]);
    const cx = atX(point.x);
    const cy = atY(point.y);
    commands.push(`${num(r)} ${num(g)} ${num(b)} rg`);
    commands.push("1 1 1 RG");
    commands.push("0.8 w");
    commands.push(`${num(cx)} ${num(cy)} 3.2 0 360 arc b`);
    const label = pdfLiteral(clean(point.name).slice(0, 32)).literal;
    commands.push("BT");
    commands.push("/F1 8 Tf");
    commands.push(`${rgb(INK)} rg`);
    commands.push(`1 0 0 1 ${num(cx + 6)} ${num(cy - 2)} Tm`);
    commands.push(`${label} Tj`);
    commands.push("ET");
  }
  commands.push("Q");
  commands.push(`${rgb(HAIRLINE)} RG`);
  commands.push("0.8 w");
  commands.push(`${num(x)} ${num(y)} ${num(width)} ${num(height)} re S`);
  return commands.join("\n");
}

function arrowHead(x1: number, y1: number, x2: number, y2: number): string | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 10) return null;
  const angle = Math.atan2(dy, dx);
  const tipX = x1 + dx * 0.68;
  const tipY = y1 + dy * 0.68;
  const back = 7;
  const wing = 3.4;
  const leftX = tipX - Math.cos(angle) * back + Math.cos(angle + Math.PI / 2) * wing;
  const leftY = tipY - Math.sin(angle) * back + Math.sin(angle + Math.PI / 2) * wing;
  const rightX = tipX - Math.cos(angle) * back - Math.cos(angle + Math.PI / 2) * wing;
  const rightY = tipY - Math.sin(angle) * back - Math.sin(angle + Math.PI / 2) * wing;
  return `${num(tipX)} ${num(tipY)} m ${num(leftX)} ${num(leftY)} l ${num(rightX)} ${num(rightY)} l f`;
}

function streamObject(data: string): string {
  return `<< /Length ${Buffer.byteLength(data, "latin1")} >>\nstream\n${data}\nendstream`;
}

function buildFile(objects: string[], infoId: number): Uint8Array {
  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const offsets: number[] = [];
  let cursor = chunks[0].length;
  objects.forEach((body, index) => {
    const id = index + 1;
    offsets[id] = cursor;
    const chunk = Buffer.from(`${id} 0 obj\n${body}\nendobj\n`, "latin1");
    chunks.push(chunk);
    cursor += chunk.length;
  });
  const size = objects.length + 1;
  let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let id = 1; id < size; id += 1) xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${size} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${cursor}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "latin1"));
  return new Uint8Array(Buffer.concat(chunks));
}

export function buildTripPdf(input: TripPdfInput): Uint8Array {
  const blocks = tripPdfBlocks(input);
  const simplified = blocks.some((block) => winAnsiBytes(block.text).simplified);
  if (simplified) {
    const metaAt = blocks.findIndex((block) => block.role === "meta");
    blocks.splice(metaAt + 1, 0, {
      role: "notice",
      text: "Some letters were simplified so this PDF can use a standard font.",
    });
  }
  const title = blocks.find((block) => block.role === "title")?.text ?? "Trip";
  const pages = paginate(paintLines(blocks, input.places));
  const pageIds: number[] = [];
  const contentIds: number[] = [];
  let nextId = 3;
  for (let index = 0; index < pages.length; index += 1) {
    pageIds.push(nextId);
    nextId += 1;
    contentIds.push(nextId);
    nextId += 1;
  }
  const regularId = nextId;
  nextId += 1;
  const boldId = nextId;
  nextId += 1;
  const infoId = nextId;
  const objects: string[] = [];
  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  pages.forEach((lines, index) => {
    const pageId = pageIds[index];
    const contentId = contentIds[index];
    objects[pageId - 1] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${regularId} 0 R /F2 ${boldId} 0 R >> >> >>`;
    objects[contentId - 1] = streamObject(pageStream(lines, index + 1, pages.length, title));
  });
  objects[regularId - 1] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[boldId - 1] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";
  objects[infoId - 1] = `<< /Title ${pdfLiteral(title).literal} /Author (Meridian) /Producer (Meridian) >>`;
  return buildFile(objects, infoId);
}
