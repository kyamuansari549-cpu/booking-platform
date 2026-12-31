import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, events, users } from "@/db/schema";
import { formatDateTime } from "./format";
export async function notifyBuyer(id: string) {
  const key = process.env.RESEND_API_KEY,
    from = process.env.BOOKING_EMAIL_FROM;
  if (!key || !from) return;
  const [row] = await db
    .select({
      to: users.email,
      title: events.title,
      date: events.startsAt,
      venue: events.venue,
      status: bookings.status,
    })
    .from(bookings)
    .innerJoin(users, eq(bookings.userId, users.id))
    .innerJoin(events, eq(bookings.eventId, events.id))
    .where(eq(bookings.id, id));
  if (row?.status !== "CONFIRMED") return;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      "Idempotency-Key": "ticket-" + id,
    },
    body: JSON.stringify({
      from,
      to: [row.to],
      subject: "SeatBook booking confirmed",
      text: [
        row.title,
        formatDateTime(row.date) + " IST",
        row.venue,
        "Your ticket is ready in My bookings.",
      ].join("\n"),
    }),
  });
  if (!response.ok)
    console.error("Ticket email delivery failed", response.status);
}
