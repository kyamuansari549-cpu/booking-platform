import { auth } from "@/auth";
import { db } from "@/db";
import { events } from "@/db/schema";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getBookingForUser } from "@/lib/holds";
import { formatDateTime } from "@/lib/format";
import QR from "qrcode";
import { Print } from "@/components/ticket";
import Image from "next/image";
import { z } from "zod";
export default async function Ticket({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = (await auth())?.user.id;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  if (!user) {
    redirect("/login?callbackUrl=" + encodeURIComponent("/ticket/" + id));
  }
  const b = await getBookingForUser(db, user, id);
  if (b?.status !== "CONFIRMED") {
    return (
      <section className="mx-auto max-w-lg px-6 py-16">
        <h1 className="text-2xl font-semibold">Ticket unavailable</h1>
        <p className="my-4">
          {b
            ? "This booking is " +
              b.status.toLowerCase() +
              ". Only confirmed bookings have an entry ticket."
            : "Check the link and sign in with the Google account used to book this ticket."}
        </p>
        <Link className="underline" href="/bookings">
          My bookings
        </Link>
      </section>
    );
  }
  const [e] = await db.select().from(events).where(eq(events.id, b.eventId));
  const stamp = (date: Date) =>
    date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const calendar = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    location: e.venue + ", " + e.city,
    dates: stamp(e.startsAt) + "/" + stamp(e.endsAt),
  });
  return (
    <article className="mx-auto my-10 max-w-md rounded-3xl border p-8 text-center">
      <p className="text-xs uppercase tracking-widest">
        SeatBook · Admit {b.seats.length}
      </p>
      <h1 className="my-4 text-3xl font-bold">{e.title}</h1>
      <p>{formatDateTime(e.startsAt)} IST</p>
      <p>
        {e.venue}, {e.city}
      </p>
      <Image
        unoptimized
        src={await QR.toDataURL("seatbook:" + id, { width: 300 })}
        width={260}
        height={260}
        alt="Entry QR"
        className="mx-auto my-5"
      />
      <p className="border-t border-dashed py-4 font-mono">
        {b.seats.map((s) => s.tierName + " " + s.label).join(", ")}
      </p>
      <div className="flex flex-wrap justify-around gap-3 print:hidden">
        <Print />
        <a href={"https://calendar.google.com/calendar/render?" + calendar}>
          Add to calendar
        </a>
      </div>
    </article>
  );
}
