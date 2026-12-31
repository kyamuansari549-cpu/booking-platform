import Link from "next/link";
import { and, asc, inArray, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { events, ticketTiers } from "@/db/schema";
import { inr, formatDateTime } from "@/lib/format";

export const metadata = { title: "Events — SeatBook" };

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { q = "", city = "", date = "", budget = "" } = await searchParams;
  const rows = await db
    .select()
    .from(events)
    .where(
      and(eq(events.status, "PUBLISHED"), gte(events.startsAt, new Date())),
    )
    .orderBy(asc(events.startsAt));

  const tiers =
    rows.length > 0
      ? await db
          .select({
            eventId: ticketTiers.eventId,
            price: ticketTiers.price,
          })
          .from(ticketTiers)
          .where(
            inArray(
              ticketTiers.eventId,
              rows.map((e) => e.id),
            ),
          )
      : [];
  const minPrice = new Map<string, number>();
  for (const t of tiers) {
    const cur = minPrice.get(t.eventId);
    if (cur === undefined || t.price < cur) minPrice.set(t.eventId, t.price);
  }

  const visible = rows.filter(
    (e) =>
      [e.title, e.venue, e.city]
        .join(" ")
        .toLowerCase()
        .includes(String(q).trim().toLowerCase()) &&
      (!city || city === e.city) &&
      (!date ||
        new Date(e.startsAt.getTime() + 19800000).toISOString().slice(0, 10) ===
          date) &&
      (!budget || (minPrice.get(e.id) ?? Infinity) <= Number(budget) * 100),
  );
  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Upcoming events</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Pick an event, choose your exact seats, pay securely.
      </p>

      <form className="mt-6 grid gap-3 rounded-2xl bg-zinc-100 p-4 sm:grid-cols-2 lg:grid-cols-5 dark:bg-zinc-900 [&_input]:min-w-0 [&_input]:rounded-lg [&_input]:border [&_input]:p-3">
        <input
          name="q"
          aria-label="Search events"
          defaultValue={q}
          placeholder="Event or venue"
        />
        <select
          name="city"
          aria-label="City"
          className="rounded-lg border bg-background p-3"
          defaultValue={city}
        >
          <option value="">All cities</option>
          {Array.from(new Set(rows.map((e) => e.city))).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Event date IST"
          name="date"
          defaultValue={date}
        />
        <input
          type="number"
          min="0"
          name="budget"
          defaultValue={budget}
          aria-label="Max price"
          placeholder="Max ₹"
        />
        <button className="rounded-lg bg-[#caf292] p-3 font-medium text-black">
          Find events
        </button>
      </form>
      <div className="mt-5 flex justify-between text-sm">
        {visible.length} events
        <Link href="/events" className="underline">
          Reset filters
        </Link>
      </div>
      {visible.length === 0 ? (
        <p className="mt-12 text-center text-zinc-500">
          No events found. Try another date or city.
        </p>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((e) => (
            <Link
              key={e.id}
              href={`/events/${e.id}`}
              className="group rounded-2xl border border-black/10 p-6 transition hover:border-black/25 dark:border-white/10 dark:hover:border-white/25"
            >
              <div className="mb-5 inline-block rounded-md bg-[#caf292] px-3 py-1 font-mono text-sm text-black">
                {e.startsAt.toLocaleDateString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  day: "numeric",
                  month: "short",
                })}
              </div>
              <h2 className="text-lg font-semibold group-hover:underline">
                {e.title}
              </h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {e.venue} · {e.city}
              </p>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {formatDateTime(e.startsAt)}
              </p>
              <p className="mt-4 text-sm font-medium">
                {minPrice.has(e.id) ? (
                  <>From {inr(minPrice.get(e.id)!)}</>
                ) : (
                  <span className="text-zinc-500">Prices TBA</span>
                )}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
