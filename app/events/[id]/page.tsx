import { z } from "zod";
import { notFound } from "next/navigation";
import { and, asc, eq, or, inArray } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { events, seats, ticketTiers, waitlistEntries } from "@/db/schema";
import { expireStaleHolds } from "@/lib/holds";
import { expireStaleOffers } from "@/lib/waitlist";
import { formatDateTime, inr } from "@/lib/format";
import { SeatMap } from "@/components/seat-map";

export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const session = await auth();

  // Release lapsed holds so the map never shows stale HELD seats,
  // and expire stale waitlist offers.
  await expireStaleHolds(db, id);
  await expireStaleOffers(db, id);

  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.id, id))
    .limit(1);
  if (!event) notFound();
  if (
    event.status !== "PUBLISHED" &&
    (!session?.user || session.user.id !== event.organizerId)
  ) {
    notFound();
  }

  const tiers = await db
    .select()
    .from(ticketTiers)
    .where(eq(ticketTiers.eventId, event.id))
    .orderBy(asc(ticketTiers.price));

  const allSeats = tiers.length
    ? await db
        .select({
          tierId: seats.tierId,
          id: seats.id,
          label: seats.label,
          row: seats.row,
          number: seats.number,
          status: seats.status,
        })
        .from(seats)
        .where(
          inArray(
            seats.tierId,
            tiers.map((t) => t.id),
          ),
        )
        .orderBy(asc(seats.row), asc(seats.number))
    : [];
  const byTier = new Map<string, typeof allSeats>();
  for (const seat of allSeats) {
    const group = byTier.get(seat.tierId) ?? [];
    group.push(seat);
    byTier.set(seat.tierId, group);
  }
  const tiersWithSeats = tiers.map((t) => ({
    id: t.id,
    name: t.name,
    price: t.price,
    seats: byTier.get(t.id) ?? [],
  }));
  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
        {event.city} · {event.venue}
      </p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">
        {event.title}
      </h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        {formatDateTime(event.startsAt)}
      </p>
      <p className="mt-4 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        {event.description}
      </p>

      <div className="mt-6 flex flex-wrap gap-3 text-sm">
        {tiers.map((t) => (
          <span
            key={t.id}
            className="rounded-full border border-black/15 px-3 py-1 dark:border-white/15"
          >
            {t.name} · {inr(t.price)}
          </span>
        ))}
      </div>

      <div className="mt-10">
        <h2 className="text-xl font-semibold">Choose your seats</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Seats are held for 10 minutes once you continue. Sign in is required
          to hold.
        </p>
        <SeatMap
          eventId={event.id}
          tiers={tiersWithSeats}
          signedIn={!!session?.user}
          waitlist={
            session?.user
              ? await db
                  .select({
                    tierId: waitlistEntries.tierId,
                    position: waitlistEntries.position,
                    status: waitlistEntries.status,
                  })
                  .from(waitlistEntries)
                  .where(
                    and(
                      eq(waitlistEntries.userId, session.user.id),
                      eq(waitlistEntries.eventId, event.id),
                      or(
                        eq(waitlistEntries.status, "WAITING"),
                        eq(waitlistEntries.status, "OFFERED"),
                      ),
                    ),
                  )
              : []
          }
        />
      </div>
    </div>
  );
}
