import { reviewAccess } from "@/lib/access";
import { organizerAccess } from "@/db/schema";
import { revalidatePath } from "next/cache";
import { z } from "zod";
async function decide(id: string, decision: string) {
  "use server";
  const admin = (await auth())?.user;
  if (!admin?.id || admin.role !== "ADMIN") notFound();
  await reviewAccess(
    db,
    admin.id,
    z.uuid().parse(id),
    z.enum(["APPROVED", "REJECTED", "REVOKED"]).parse(decision),
  );
  revalidatePath("/admin");
  revalidatePath("/organizer");
}
import { auth } from "@/auth";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { events, bookings, payments, users } from "@/db/schema";
import { and, eq, count, sum, desc } from "drizzle-orm";
import { inr } from "@/lib/format";
export default async function Admin() {
  if ((await auth())?.user.role !== "ADMIN") notFound();
  const requests = await db
    .select({
      id: users.id,
      email: users.email,
      status: organizerAccess.status,
      reason: organizerAccess.reason,
    })
    .from(organizerAccess)
    .innerJoin(users, eq(users.id, organizerAccess.userId))
    .orderBy(desc(organizerAccess.updatedAt));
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
      <h2 className="mb-4 text-xl font-semibold">
        Organizer access ·{" "}
        {requests.filter((r) => r.status === "PENDING").length} pending
      </h2>
      {requests.length === 0 && <p className="mb-6">No requests yet.</p>}
      {requests.map((r) => (
        <article className="mb-4 rounded-xl border p-5" key={r.id}>
          <div className="flex flex-wrap justify-between gap-2">
            <strong className="break-all">{r.email}</strong>
            <span className="text-xs">{r.status}</span>
          </div>
          <p className="my-3 break-words">{r.reason}</p>
          <div className="flex gap-3">
            {r.status === "PENDING" && (
              <>
                <form action={decide.bind(null, r.id, "APPROVED")}>
                  <button className="rounded-lg bg-[#caf292] px-4 py-2 text-black">
                    Approve
                  </button>
                </form>
                <form action={decide.bind(null, r.id, "REJECTED")}>
                  <button className="rounded-lg border px-4 py-2">
                    Decline
                  </button>
                </form>
              </>
            )}
            {r.status === "APPROVED" && (
              <form action={decide.bind(null, r.id, "REVOKED")}>
                <button className="rounded-lg border px-4 py-2 text-red-500">
                  Revoke access
                </button>
              </form>
            )}
          </div>
        </article>
      ))}
      <h2 className="my-6 text-xl font-semibold">Events</h2>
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
