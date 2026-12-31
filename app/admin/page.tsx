import { auth } from "@/auth";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { events, bookings, payments, users } from "@/db/schema";
import { and, eq, count, sum, desc } from "drizzle-orm";
import { inr } from "@/lib/format";
export default async function Admin() {
  if ((await auth())?.user.role !== "ADMIN") notFound();
  const [totals] = await db.select({ n: count() }).from(users);
  const rows = await db
    .select({
      id: events.id,
      title: events.title,
      status: events.status,
      n: count(bookings.id),
      amount: sum(payments.amount),
    })
    .from(events)
    .leftJoin(
      bookings,
      and(eq(events.id, bookings.eventId), eq(bookings.status, "CONFIRMED")),
    )
    .leftJoin(
      payments,
      and(eq(payments.bookingId, bookings.id), eq(payments.status, "CAPTURED")),
    )
    .groupBy(events.id)
    .orderBy(desc(events.startsAt));
  return (
    <section className="mx-auto max-w-5xl px-5 py-10">
      <h1 className="text-3xl font-semibold">Platform overview</h1>
      <p className="my-5">
        {totals.n} users · {rows.length} events
      </p>
      {rows.map((e) => (
        <article key={e.id} className="grid gap-3 border-t py-5 sm:grid-cols-4">
          <strong>{e.title}</strong>
          <span>{e.status}</span>
          <span>{e.n} confirmed</span>
          <span>{inr(Number(e.amount))}</span>
        </article>
      ))}
    </section>
  );
}
