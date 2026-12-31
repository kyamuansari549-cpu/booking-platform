import { auth } from "@/auth";
import { db } from "@/db";
import {
  events,
  users,
  bookings,
  payments,
  activity,
  coupons,
  couponUses,
  organizerAccess,
  preferences,
  ticketTiers,
  bookingSeats,
  seats,
} from "@/db/schema";
import { eq, and, desc, sql, count, ilike, or, inArray } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { formatDateTime, inr } from "@/lib/format";
import Link from "next/link";
import { Submit } from "./submit";
import { run } from "./actions";
import "./console.css";
const views = [
  "Overview",
  "Events",
  "Organizers",
  "Users",
  "Bookings",
  "Payments",
  "Coupons",
  "Activity",
  "Settings",
];
const paths = [
  "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "M4 5h16v16H4zM8 3v5m8-5v5M4 11h16",
  "M12 2l9 4v6q-2 7-9 10-7-3-9-10V6zM8 12l3 3 5-6",
  "M3 21v-2q0-5 6-5t6 5v2M9 3a4 4 0 1 0 .1 0M17 5q6 4 0 7m1 3q4 1 3 6",
  "M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 5v14",
  "M2 5h20v14H2zM2 10h20M6 15h4",
  "M3 3h10l9 9-10 10-9-9zM8 8h1",
  "M2 12h5l3-9 4 18 3-9h5",
  "M3 7h5m4 0h9M3 17h10m4 0h4M8 4h4v6H8zM13 14h4v6h-4z",
];
const url = (tab: string) => "/admin?tab=" + tab;
function Badge({ s }: { s: string }) {
  return (
    <span className="tag" data-state={s}>
      {s.replaceAll("_", " ").toLowerCase()}
    </span>
  );
}
const ist = (d: Date) =>
  new Date(d.getTime() + 19800000).toISOString().slice(0, 16);
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const me = (await auth())?.user;
  if (!me?.id) redirect("/api/auth/signin?callbackUrl=%2Fadmin");
  if (me.role !== "ADMIN") notFound();
  const params = await searchParams;
  const tab = views.includes(params.tab) ? params.tab : "Overview";
  const q = String(params.q ?? "")
    .trim()
    .slice(0, 120);
  const page = Math.max(1, Math.min(10000, parseInt(params.page) || 1));
  const offset = (page - 1) * 15;
  const search = "%" + q + "%";
  const pending = params.pending === "1";
  const action = (a: string, id = "", v = "") => run.bind(null, tab, a, id, v);
  const btn = (a: string, id: string, label: string, warn = false, v = "") => (
    <form action={action(a, id, v)}>
      <Submit label={label} warn={warn} />
    </form>
  );
  const [[stats], [access]] = await Promise.all([
    db
      .select({
        all: count(),
        pending: sql<number>`count(*) filter (where ${events.review}='PENDING')::int`,
      })
      .from(events),
    db
      .select({ n: count() })
      .from(organizerAccess)
      .where(eq(organizerAccess.status, "PENDING")),
  ]);
  let body: React.ReactNode = null,
    more = false;
  function list<T>(rows: T[], render: (r: T) => React.ReactNode) {
    more = rows.length > 15;
    return rows.length ? (
      <div className="panel">{rows.slice(0, 15).map(render)}</div>
    ) : (
      <div className="panel empty">
        {q ? "No matches. Try another search." : "Nothing to show here yet."}
      </div>
    );
  }
  if (tab === "Overview") {
    const [[people], [sales], series, recent] = await Promise.all([
      db.select({ n: count() }).from(users),
      db
        .select({
          n: count(),
          amount: sql<number>`coalesce(sum(${payments.amount}) filter (where ${payments.status}='CAPTURED'),0)`,
        })
        .from(bookings)
        .leftJoin(payments, eq(payments.bookingId, bookings.id))
        .where(eq(bookings.status, "CONFIRMED")),
      db
        .select({
          day: sql<string>`to_char(${bookings.createdAt}+interval '330 minutes','YYYY-MM-DD')`,
          n: count(),
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.status, "CONFIRMED"),
            sql`${bookings.createdAt} >= now()-interval '15 days'`,
          ),
        )
        .groupBy(sql`1`),
      db.select().from(events).orderBy(desc(events.updatedAt)).limit(5),
    ]);
    const days = Array.from({ length: 14 }, (_, i) =>
      ist(new Date(new Date().getTime() - (13 - i) * 86400000)).slice(0, 10),
    );
    const counts = days.map((d) => series.find((r) => r.day === d)?.n ?? 0);
    body = (
      <>
        <div className="metrics">
          {[
            ["Captured revenue", inr(Number(sales.amount)), "Payments"],
            ["Confirmed bookings", sales.n, "Bookings"],
            ["Registered users", people.n, "Users"],
            ["All events", stats.all, "Events"],
          ].map(([name, n, to]) => (
            <Link key={name} href={url(String(to))}>
              <small>{name} ↗</small>
              <strong>{n}</strong>
            </Link>
          ))}
        </div>
        <div className="split">
          <section className="panel pad">
            <small>Confirmed bookings · 14 days</small>
            <h2>{counts.reduce((a, b) => a + b, 0)} bookings</h2>
            <div className="chart">
              {days.map((d, i) => (
                <div key={d} title={d + " · " + counts[i]}>
                  <b
                    style={{
                      height:
                        Math.max(2, (counts[i] * 95) / Math.max(1, ...counts)) +
                        "%",
                    }}
                  />
                  <small>{d.slice(-2)}</small>
                </div>
              ))}
            </div>
          </section>
          <section className="panel pad">
            <small>Review queue</small>
            <h2>{stats.pending + access.n} awaiting review</h2>
            {[
              ["Events", stats.pending],
              ["Organizers", access.n],
            ].map(([t, n]) => (
              <Link
                key={t}
                className="queue"
                href={url(String(t)) + "&pending=1"}
              >
                {t}
                <strong>{n} →</strong>
              </Link>
            ))}
          </section>
        </div>
        <div className="line">
          <h2>Recent events</h2>
          <Link href={url("Events")}>View all →</Link>
        </div>
        {list(recent, (e) => (
          <Link
            key={e.id}
            href={url("Events") + "&q=" + e.id}
            className="record"
          >
            <div>
              <strong>{e.title}</strong>
              <small>
                {e.city} · {formatDateTime(e.startsAt)}
              </small>
            </div>
            <Badge s={e.status === "DRAFT" ? e.review : e.status} />
          </Link>
        ))}
      </>
    );
  }
  if (tab === "Events") {
    const rows = await db
      .select({ e: events, email: users.email })
      .from(events)
      .innerJoin(users, eq(events.organizerId, users.id))
      .where(
        and(
          pending ? eq(events.review, "PENDING") : undefined,
          or(
            ilike(events.title, search),
            ilike(users.email, search),
            ilike(events.city, search),
            sql`${events.id}::text ilike ${search}`,
          ),
        ),
      )
      .orderBy(desc(sql`${events.review}='PENDING'`), desc(events.updatedAt))
      .limit(16)
      .offset(offset);
    const tiers = rows.length
      ? await db
          .select()
          .from(ticketTiers)
          .where(
            inArray(
              ticketTiers.eventId,
              rows.map((r) => r.e.id),
            ),
          )
      : [];
    body = list(rows, ({ e, email }) => {
      const v = e.updatedAt.toISOString(),
        future = e.startsAt > new Date();
      return (
        <article className="pad" key={e.id}>
          <div className="line">
            <h2>{e.title}</h2>
            <Badge s={e.status === "DRAFT" ? e.review : e.status} />
          </div>
          <small>
            {email} · {e.venue}, {e.city} · {formatDateTime(e.startsAt)} –{" "}
            {formatDateTime(e.endsAt)} IST
          </small>
          <p>{e.description}</p>
          <div className="tools">
            {tiers
              .filter((t) => t.eventId === e.id)
              .map((t) => (
                <span className="tag" key={t.id}>
                  {t.name} · {t.capacity} seats · {inr(t.price)}
                </span>
              ))}
          </div>
          {e.reviewNote && <p>Feedback · {e.reviewNote}</p>}
          <div className="tools">
            {e.review === "PENDING" &&
              future &&
              btn("approve", e.id, "Approve & publish", false, v)}
            {e.review === "PENDING" && (
              <form className="tools" action={action("reject", e.id, v)}>
                <input
                  name="reason"
                  placeholder="Reason for rejection"
                  required
                  maxLength={500}
                />
                <Submit label="Reject" warn />
              </form>
            )}
            {e.status === "PUBLISHED" &&
              btn("unpublish", e.id, "Unpublish", true, v)}
            {e.status === "DRAFT" && future && (
              <details>
                <summary>Edit draft</summary>
                <form className="stack" action={action("edit", e.id, v)}>
                  {(["title", "city", "venue", "description"] as const).map(
                    (k) => (
                      <label key={k}>
                        {k}
                        <textarea
                          name={k}
                          key={k}
                          defaultValue={e[k]}
                          required
                        />
                      </label>
                    ),
                  )}
                  <Submit label="Save for review" />
                </form>
              </details>
            )}
            <Link href={url("Bookings") + "&q=" + e.id}>Bookings →</Link>
          </div>
        </article>
      );
    });
  }
  if (tab === "Users" || tab === "Organizers") {
    const hosts = tab === "Organizers";
    const rows = await db
      .select({ u: users, a: organizerAccess })
      .from(users)
      .leftJoin(organizerAccess, eq(organizerAccess.userId, users.id))
      .where(
        and(
          hosts
            ? pending
              ? eq(organizerAccess.status, "PENDING")
              : sql`${organizerAccess.userId} is not null`
            : undefined,
          or(ilike(users.name, search), ilike(users.email, search)),
        ),
      )
      .orderBy(
        desc(sql`coalesce(${organizerAccess.status}='PENDING',false)`),
        desc(users.createdAt),
      )
      .limit(16)
      .offset(offset);
    body = list(rows, ({ u, a }) => (
      <article key={u.id} className="record">
        <div>
          <strong>{u.name || u.email}</strong>
          <small>
            {u.email} · Joined {formatDateTime(u.createdAt)}
          </small>
          {hosts && <p>{a?.reason}</p>}
        </div>
        <div className="tools">
          <Badge
            s={
              u.suspended
                ? "SUSPENDED"
                : hosts
                  ? a!.status
                  : u.role === "ORGANIZER" && a?.status !== "APPROVED"
                    ? "USER"
                    : u.role
            }
          />
          {hosts ? (
            a?.status === "PENDING" ? (
              <>
                {!u.suspended && btn("APPROVED", u.id, "Approve")}
                {btn("REJECTED", u.id, "Decline", true)}
              </>
            ) : (
              a?.status === "APPROVED" && btn("REVOKED", u.id, "Revoke", true)
            )
          ) : (
            <>
              <Link
                href={url("Bookings") + "&q=" + encodeURIComponent(u.email)}
              >
                Bookings
              </Link>
              {u.role !== "ADMIN" &&
                btn(
                  u.suspended ? "restore" : "suspend",
                  u.id,
                  u.suspended ? "Restore" : "Suspend",
                  !u.suspended,
                )}
            </>
          )}
        </div>
      </article>
    ));
  }
  if (tab === "Bookings" || tab === "Payments") {
    const rows = await db
      .select({
        b: bookings,
        p: payments,
        email: users.email,
        title: events.title,
      })
      .from(bookings)
      .innerJoin(users, eq(users.id, bookings.userId))
      .innerJoin(events, eq(events.id, bookings.eventId))
      .leftJoin(payments, eq(payments.bookingId, bookings.id))
      .where(
        and(
          tab === "Payments" ? sql`${payments.id} is not null` : undefined,
          or(
            ilike(users.email, search),
            ilike(events.title, search),
            ilike(payments.providerPaymentId, search),
            ilike(payments.providerOrderId, search),
            sql`${bookings.id}::text ilike ${search} or ${events.id}::text ilike ${search}`,
          ),
        ),
      )
      .orderBy(desc(bookings.createdAt))
      .limit(16)
      .offset(offset);
    const labels = rows.length
      ? await db
          .select({
            id: bookingSeats.bookingId,
            name: ticketTiers.name,
            label: seats.label,
          })
          .from(bookingSeats)
          .innerJoin(seats, eq(seats.id, bookingSeats.seatId))
          .innerJoin(ticketTiers, eq(ticketTiers.id, seats.tierId))
          .where(
            inArray(
              bookingSeats.bookingId,
              rows.map((r) => r.b.id),
            ),
          )
      : [];
    body = list(rows, ({ b, p, email, title }) => (
      <article key={b.id} className="pad">
        <div className="line">
          <strong>{title}</strong>
          <strong>{inr(p?.amount ?? b.totalAmount)}</strong>
        </div>
        <small>
          {email} · {formatDateTime(b.createdAt)}
        </small>
        <div className="tools">
          <Badge s={b.status} />
          {p && <Badge s={p.status} />}
          {b.checkedInAt && <Badge s="CHECKED IN" />}
        </div>
        <details>
          <summary>Ticket & payment details</summary>
          <p>
            Booking · {b.id}
            <br />
            Seats ·{" "}
            {labels
              .filter((l) => l.id === b.id)
              .map((l) => l.name + " " + l.label)
              .join(", ")}
            <br />
            Order · {p?.providerOrderId || "—"}
            <br />
            Payment · {p?.providerPaymentId || "—"}
          </p>
          {b.status === "PENDING" &&
            btn("cancel", b.id, "Cancel hold", true, b.updatedAt.toISOString())}
          {p?.status === "CAPTURED" &&
            p.providerPaymentId &&
            !b.checkedInAt &&
            ["CONFIRMED", "EXPIRED", "CANCELLED"].includes(b.status) && (
              <form
                className="tools"
                action={action("refund", b.id, b.updatedAt.toISOString())}
              >
                <input
                  name="confirm"
                  placeholder="Type REFUND"
                  required
                  pattern="REFUND"
                />
                <Submit warn label={"Refund " + inr(p.amount)} />
              </form>
            )}
        </details>
      </article>
    ));
  }
  if (tab === "Coupons") {
    const options = await db
      .select({ id: events.id, title: events.title })
      .from(events)
      .orderBy(desc(events.startsAt));
    const rows = await db
      .select({ c: coupons, n: sql<number>`count(${bookings.id})::int` })
      .from(coupons)
      .leftJoin(couponUses, eq(coupons.id, couponUses.couponId))
      .leftJoin(
        bookings,
        and(
          eq(bookings.id, couponUses.bookingId),
          inArray(bookings.status, ["PENDING", "CONFIRMED", "REFUNDED"]),
        ),
      )
      .where(ilike(coupons.code, search))
      .groupBy(coupons.id)
      .orderBy(desc(coupons.expires))
      .limit(16)
      .offset(offset);
    const editor = (c?: typeof coupons.$inferSelect) => (
      <details>
        <summary>{c ? "Edit coupon" : "+ Create coupon"}</summary>
        <form className="stack" action={action("save coupon", c?.id)}>
          <label>
            Event
            <select name="eventId" required defaultValue={c?.eventId}>
              {options
                .filter((o) => !c || c.eventId === o.id)
                .map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Code
            <input
              required
              name="code"
              minLength={3}
              maxLength={40}
              defaultValue={c?.code}
            />
          </label>
          <label>
            Discount %
            <input
              type="number"
              name="percent"
              required
              min={1}
              max={90}
              defaultValue={c?.percent}
            />
          </label>
          <label>
            Usage limit
            <input
              type="number"
              name="maxUses"
              required
              min={1}
              max={1000000}
              defaultValue={c?.maxUses}
            />
          </label>
          <label>
            Expires · IST
            <input
              type="datetime-local"
              required
              name="expires"
              defaultValue={c ? ist(c.expires) : undefined}
            />
          </label>
          <Submit label="Save coupon" />
        </form>
      </details>
    );
    body = (
      <>
        <section className="panel pad">{editor()}</section>
        {list(rows, ({ c, n }) => (
          <article className="record" key={c.id}>
            <div>
              <strong>
                {c.code} · {c.percent}% off
              </strong>
              <small>
                {options.find((o) => o.id === c.eventId)?.title} · {n}/
                {c.maxUses} used or reserved · {formatDateTime(c.expires)} IST
              </small>
            </div>
            <div className="tools">
              {editor(c)}
              {btn(
                c.active ? "disable" : "enable",
                c.id,
                c.active ? "Disable" : "Enable",
                c.active,
              )}
            </div>
          </article>
        ))}
      </>
    );
  }
  if (tab === "Activity") {
    const rows = await db
      .select({ a: activity, email: users.email })
      .from(activity)
      .innerJoin(users, eq(activity.actor, users.id))
      .where(
        or(
          ilike(activity.action, search),
          ilike(activity.subject, search),
          ilike(users.email, search),
        ),
      )
      .orderBy(desc(activity.time))
      .limit(16)
      .offset(offset);
    body = list(rows, ({ a, email }) => (
      <article key={a.id} className="record">
        <div>
          <strong>{a.action}</strong>
          <small>{a.subject}</small>
        </div>
        <small>
          {email} · {formatDateTime(a.time)}
        </small>
      </article>
    ));
  }
  if (tab === "Settings") {
    const [pref] = await db.select().from(preferences).limit(1);
    body = (
      <section className="panel pad">
        <h2>Public website</h2>
        <form className="stack" action={action("settings")}>
          <label>
            Homepage announcement
            <textarea
              name="notice"
              maxLength={240}
              defaultValue={pref?.notice}
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="applications"
              defaultChecked={pref?.applications ?? true}
            />{" "}
            Accept new organizer applications
          </label>
          <Submit label="Save changes" />
        </form>
      </section>
    );
  }
  const link = (n: number) =>
    url(tab) +
    "&q=" +
    encodeURIComponent(q) +
    "&pending=" +
    Number(pending) +
    "&page=" +
    n;
  return (
    <div className="console">
      <div className="workspace">
        <aside>
          <h2>
            SeatBook <small>ADMIN</small>
          </h2>
          <nav>
            {views.map((t, i) => (
              <Link
                key={t}
                href={url(t)}
                aria-current={tab === t ? "page" : undefined}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d={paths[i]} />
                </svg>
                {t}
                {((i === 1 && stats.pending > 0) ||
                  (i === 2 && access.n > 0)) && (
                  <b>{i === 1 ? stats.pending : access.n}</b>
                )}
              </Link>
            ))}
          </nav>
        </aside>
        <div className="desk">
          <div className="line">
            <h1>{tab}</h1>
            <small>
              {new Date().toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
                dateStyle: "medium",
              })}{" "}
              · IST
            </small>
          </div>
          {params.result && (
            <p role="status" className="panel pad">
              {params.result === "saved"
                ? "Changes saved."
                : "Could not apply the change. Check the details and current status before retrying."}
            </p>
          )}
          {!["Overview", "Settings"].includes(tab) && (
            <form className="tools">
              <input type="hidden" name="tab" value={tab} />
              <input
                key={q}
                type="search"
                name="q"
                defaultValue={q}
                aria-label="Search"
                placeholder={"Search " + tab.toLowerCase()}
              />
              {["Events", "Organizers"].includes(tab) && (
                <label>
                  <input
                    type="checkbox"
                    name="pending"
                    value="1"
                    defaultChecked={pending}
                  />{" "}
                  Pending only
                </label>
              )}
              <button className="primary">Search</button>
              <Link href={url(tab)}>Reset</Link>
            </form>
          )}
          {body}
          {(more || page > 1) && (
            <div className="tools">
              {page > 1 && <Link href={link(page - 1)}>← Previous</Link>}Page{" "}
              {page}
              {more && <Link href={link(page + 1)}>Next →</Link>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
