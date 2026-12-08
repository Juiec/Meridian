import { connection } from "next/server";

import { caught, jsonError } from "@/lib/http";
import { getSession } from "@/lib/sessions";
import { openTrip, tripView } from "@/lib/travel";
import { buildTripPdf, tripPdfFilename } from "@/lib/trip-pdf";

export async function GET(request: Request) {
  await connection();
  try {
    const trip = new URL(request.url).searchParams.get("trip") ?? undefined;
    const id = openTrip(trip || undefined);
    if (!id) return jsonError("Trip not found.", 404);
    const session = getSession(id);
    if (!session) return jsonError("Trip not found.", 404);
    const view = await tripView(id);
    const pdf = buildTripPdf({
      title: session.title,
      places: view.places,
      legs: view.legs,
      notes: view.notes,
      exportedAt: new Date(),
    });
    const filename = tripPdfFilename(session.title);
    const body = new ArrayBuffer(pdf.byteLength);
    new Uint8Array(body).set(pdf);
    return new Response(body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return caught(err);
  }
}
