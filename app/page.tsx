import { db } from "@/db";
import { preferences } from "@/db/schema";
import Link from "next/link";
export default async function Home() {
  const [pref] = await db.select().from(preferences).limit(1);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-14">
      {pref?.notice && (
        <p className="mb-4 break-words rounded-xl border px-5 py-3">
          {pref.notice}
        </p>
      )}
      <section className="relative isolate overflow-hidden rounded-[2rem] bg-[#112e28] p-7 text-[#faf7eb] sm:p-16">
        <svg
          aria-hidden="true"
          viewBox="0 0 440 480"
          className="absolute -right-12 top-0 -z-10 h-full opacity-20 lg:opacity-95"
        >
          {Array.from({ length: 11 }, (_, i) => (
            <circle
              key={i}
              cx="350"
              cy="242"
              r={64 + i * 24}
              fill="none"
              stroke={i === 4 ? "#ff8967" : "#caf292"}
              strokeWidth="15"
              strokeDasharray="14 7"
            />
          ))}
        </svg>
        <p className="mb-16 font-mono text-xs uppercase tracking-[.24em] text-[#caf292]">
          SeatBook / Live events
        </p>
        <h1 className="max-w-lg text-5xl font-semibold leading-[1.02] tracking-[-.055em] sm:text-7xl">
          Where will you sit next?
        </h1>
        <p className="mt-5 max-w-sm text-lg">
          Explore events nearby and choose your seats before checkout.
        </p>
        <form
          action="/events"
          className="mt-10 flex max-w-xl flex-wrap gap-2 rounded-2xl bg-white p-2 text-black"
        >
          <input
            aria-label="Event, venue or city"
            name="q"
            placeholder="Event, venue or city"
            className="min-w-0 flex-1 px-3 py-3"
          />
          <button className="rounded-xl bg-[#caf292] px-5 font-semibold">
            Search
          </button>
        </form>
      </section>
      <div className="flex justify-between gap-3 p-5 font-medium">
        <Link href="/events">All events →</Link>
        <Link href="/bookings">My bookings →</Link>
      </div>
    </div>
  );
}
