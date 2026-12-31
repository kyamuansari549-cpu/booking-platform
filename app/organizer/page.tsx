import { z } from "zod";
import { moderate } from "@/lib/moderation";
import { applyForAccess } from "@/lib/access";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { preferences, organizerAccess } from "@/db/schema";
import { formatDateTime, inr } from "@/lib/format";
import { getOrganizerOverview } from "@/lib/organizer";

async function requestAccess(form: FormData) {
  "use server";
  const session = await auth();
  if (!session?.user.id || session.user.role !== "USER") return;
  await applyForAccess(db, session.user.id, String(form.get("reason") ?? ""));
  revalidatePath("/organizer");
  revalidatePath("/admin");
}

async function revise(id: string, version: string, form: FormData) {
  "use server";
  const user = (await auth())?.user;
  if (!user?.id || user.role === "USER") return;
  const changes = z
    .object({
      title: z.string().trim().min(1).max(255),
      city: z.string().trim().max(128),
      venue: z.string().trim().min(1).max(255),
      description: z.string().trim().min(1).max(6000),
    })
    .safeParse(Object.fromEntries(form));
  if (!changes.success) return;
  await moderate(db, user.id, id, "edit", "", changes.data, version);
  revalidatePath("/organizer");
  revalidatePath("/admin");
}
async function changeListing(
  id: string,
  version: string,
  action: "submit" | "unpublish",
) {
  "use server";
  const user = (await auth())?.user;
  if (
    !user?.id ||
    user.role === "USER" ||
    !["submit", "unpublish"].includes(action)
  )
    return;
  await moderate(db, user.id, id, action, "", undefined, version);
  revalidatePath("/organizer");
  revalidatePath("/events");
  revalidatePath("/admin");
}
export default async function OrganizerPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect(
      `/api/auth/signin?callbackUrl=${encodeURIComponent("/organizer")}`,
    );
  }

  if (session.user.role === "USER") {
    const [settings] = await db
      .select()
      .from(preferences)
      .where(eq(preferences.id, 1));
    const [request] = await db
      .select()
      .from(organizerAccess)
      .where(eq(organizerAccess.userId, session.user.id));
    return (
      <section className="mx-auto max-w-xl px-6 py-16">
        <p className="text-sm uppercase tracking-widest">SeatBook / Hosting</p>
        <h1 className="my-4 text-3xl font-semibold">Organizer access</h1>
        {request ? (
          <div className="rounded-2xl border p-5">
            <strong>
              {request.status === "PENDING"
                ? "Awaiting admin approval"
                : request.status === "REVOKED"
                  ? "Access revoked"
                  : "Application declined"}
            </strong>
            <p className="mt-2 break-words">{request.reason}</p>
          </div>
        ) : settings?.applications === false ? (
          <p>Organizer applications are paused.</p>
        ) : (
          <form action={requestAccess}>
            <p>
              Tell the admin about your organization and the events you plan to
              host. You can create events after approval.
            </p>
            <label className="mt-6 block">
              Organization and event details
              <textarea
                required
                name="reason"
                minLength={10}
                maxLength={500}
                className="mt-2 block min-h-32 w-full rounded-xl border p-3"
              />
            </label>
            <button className="mt-5 rounded-xl bg-[#caf292] px-5 py-3 font-semibold text-black">
              Request access
            </button>
          </form>
        )}
      </section>
    );
  }

  const overview = await getOrganizerOverview(db, session.user.id);
  const totals = overview.reduce(
    (a, o) => ({
      revenue: a.revenue + o.stats.revenue,
      sold: a.sold + o.stats.sold,
    }),
    { revenue: 0, sold: 0 },
  );

  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-semibold tracking-tight">Organizer</h1>
        <Link
          href="/organizer/events/new"
          className="rounded-full bg-zinc-950 px-5 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-950"
        >
          New event
        </Link>
      </div>

      {overview.length > 0 && (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard label="Total revenue" value={inr(totals.revenue)} />
          <StatCard label="Tickets sold" value={String(totals.sold)} />
          <StatCard label="Events" value={String(overview.length)} />
          <StatCard
            label="Waitlist"
            value={String(
              overview.reduce((a, o) => a + o.stats.waitlistWaiting, 0),
            )}
          />
        </div>
      )}

      {overview.length === 0 ? (
        <p className="mt-12 text-center text-zinc-500">
          No events yet. Create your first one.
        </p>
      ) : (
        <ul className="mt-8 space-y-4">
          {overview.map(({ event: e, stats }) => (
            <li
              key={e.id}
              className="rounded-2xl border border-black/10 p-5 dark:border-white/10"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <Link
                    href={`/organizer/events/${e.id}`}
                    className="font-semibold hover:underline"
                  >
                    {e.title}
                  </Link>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    {formatDateTime(e.startsAt)} · {e.venue}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      e.status === "PUBLISHED"
                        ? "bg-green-100 text-green-800 dark:bg-green-950/50 dark:text-green-300"
                        : e.status === "DRAFT"
                          ? "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                          : "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300"
                    }`}
                  >
                    {e.status === "DRAFT" ? e.review : e.status}
                  </span>
                  <Link
                    href={`/organizer/events/${e.id}`}
                    className="text-sm underline"
                  >
                    Dashboard
                  </Link>
                  {e.status !== "CANCELLED" &&
                    e.review !== "PENDING" &&
                    (e.status === "PUBLISHED" || e.startsAt > new Date()) && (
                      <form
                        action={changeListing.bind(
                          null,
                          e.id,
                          e.updatedAt.toISOString(),
                          e.status === "PUBLISHED" ? "unpublish" : "submit",
                        )}
                      >
                        <button className="rounded-lg border px-3 py-2">
                          {e.status === "PUBLISHED"
                            ? "Unpublish"
                            : "Submit for review"}
                        </button>
                      </form>
                    )}
                </div>
              </div>
              {e.status === "DRAFT" &&
                e.review !== "PENDING" &&
                e.startsAt > new Date() && (
                  <details className="mt-4">
                    <summary className="cursor-pointer">
                      Edit and submit for review
                    </summary>
                    <form
                      className="mt-4 grid gap-3"
                      action={revise.bind(
                        null,
                        e.id,
                        e.updatedAt.toISOString(),
                      )}
                    >
                      {(["title", "city", "venue", "description"] as const).map(
                        (k) => (
                          <label key={k} className="capitalize">
                            {k}
                            <textarea
                              className="block w-full rounded-lg border p-2 normal-case"
                              name={k}
                              defaultValue={e[k]}
                              maxLength={
                                k === "description"
                                  ? 6000
                                  : k === "city"
                                    ? 128
                                    : 255
                              }
                              required={k !== "city"}
                            />
                          </label>
                        ),
                      )}
                      <button className="rounded-lg bg-[#caf292] p-3 text-black">
                        Save and submit
                      </button>
                    </form>
                  </details>
                )}
              {e.reviewNote && (
                <p className="mt-3 text-amber-600">
                  Admin feedback · {e.reviewNote}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-zinc-600 dark:text-zinc-400">
                <span>
                  <strong className="text-zinc-950 dark:text-zinc-50">
                    {inr(stats.revenue)}
                  </strong>{" "}
                  revenue
                </span>
                <span>
                  <strong className="text-zinc-950 dark:text-zinc-50">
                    {stats.sold}/{stats.capacity}
                  </strong>{" "}
                  sold ({stats.occupancyPct}%)
                </span>
                {stats.held > 0 && (
                  <span>
                    <strong className="text-zinc-950 dark:text-zinc-50">
                      {stats.held}
                    </strong>{" "}
                    on hold
                  </span>
                )}
                {stats.waitlistWaiting > 0 && (
                  <span>
                    <strong className="text-zinc-950 dark:text-zinc-50">
                      {stats.waitlistWaiting}
                    </strong>{" "}
                    on waitlist
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-black/10 p-4 dark:border-white/10">
      <p className="text-xs uppercase tracking-wider text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}
