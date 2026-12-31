import { offerReleasedSeats } from "./holds";
import { and, eq, inArray, type SQL } from "drizzle-orm";
import { bookings, bookingSeats, events, payments, seats } from "@/db/schema";
import type { Db } from "./holds";
import { redis } from "./redis";
import { createRazorpayRefund, PaymentsNotConfiguredError } from "./razorpay";
import { fulfillWaitlist } from "./waitlist";

/**
 * Get the payment row for a booking, creating it in CREATED state if needed.
 */
export async function ensurePaymentForBooking(
  db: Db,
  bookingId: string,
  amountPaise: number,
) {
  const [existing] = await db
    .select()
    .from(payments)
    .where(eq(payments.bookingId, bookingId))
    .limit(1);
  if (existing) return existing;

  const [row] = await db
    .insert(payments)
    .values({ bookingId, amount: amountPaise })
    .returning();
  return row;
}

/**
 * Confirm a booking after payment capture. Idempotent: if the payment is
 * already CAPTURED this is a no-op returning "already".
 *
 * Must only be called after verifying the Razorpay signature.
 */
export async function confirmBookingPayment(
  db: Db,
  bookingId: string,
  providerPaymentId: string,
): Promise<"confirmed" | "already" | "late"> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;

    const [active] = await t
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .for("update");
    if (!active) throw new Error("Unknown booking");
    const [payment] = await t
      .select()
      .from(payments)
      .where(eq(payments.bookingId, bookingId))
      .limit(1);
    if (!payment) throw new Error("Payment row not found");
    if (payment.status === "REFUNDED") return "late";
    if (payment.status === "CAPTURED")
      return active.status === "CONFIRMED" ? "already" : "late";
    const late =
      active.status !== "PENDING" ||
      !active.holdExpiresAt ||
      active.holdExpiresAt <= new Date();
    if (late && active.status !== "PENDING") {
      await recordCapturedPayment(t, bookingId, providerPaymentId);
      return "late";
    }
    const links = await t
      .select({ seatId: bookingSeats.seatId })
      .from(bookingSeats)
      .where(eq(bookingSeats.bookingId, bookingId));
    const seatIds = links.map((l) => l.seatId);

    await t
      .update(payments)
      .set({
        status: "CAPTURED",
        providerPaymentId,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id));

    await t
      .update(bookings)
      .set({ status: late ? "EXPIRED" : "CONFIRMED", updatedAt: new Date() })
      .where(eq(bookings.id, bookingId));

    if (seatIds.length > 0) {
      const changed = await t
        .update(seats)
        .set({ status: late ? "AVAILABLE" : "SOLD" })
        .where(and(inArray(seats.id, seatIds), eq(seats.status, "HELD")))
        .returning({ id: seats.id });
      if (changed.length !== seatIds.length)
        throw new Error("Hold no longer valid");
    }

    if (late && seatIds.length) await offerReleasedSeats(t, bookingId, seatIds);
    if (redis && seatIds.length > 0) {
      try {
        await redis.del(...seatIds.map((id) => `seatlock:${id}`));
      } catch {
        // best effort
      }
    }

    return late ? "late" : "confirmed";
  });
}

/**
 * Record that money was captured for a booking whose hold already lapsed.
 * Includes failed attempts followed by capture — never overwrites a
 * REFUNDED or already-CAPTURED row (webhook replays are safe).
 * The seat stays released; the organizer refunds from the dashboard.
 */
export async function recordCapturedPayment(
  db: Db,
  bookingId: string,
  providerPaymentId: string,
) {
  await db
    .update(payments)
    .set({
      status: "CAPTURED",
      providerPaymentId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(payments.bookingId, bookingId),
        inArray(payments.status, ["CREATED", "AUTHORIZED", "FAILED"]),
      ),
    );
}

/**
 * Mark a payment as failed and release the held seats (booking → CANCELLED).
 * Used by the payment.failed webhook. Never touches a payment that already
 * reached a terminal state (CAPTURED/REFUNDED).
 */
export async function failBookingPayment(db: Db, bookingId: string) {
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const [active] = await t
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .for("update");
    if (active?.status !== "PENDING") return;
    const [payment] = await t
      .select({ id: payments.id, status: payments.status })
      .from(payments)
      .where(eq(payments.bookingId, bookingId))
      .limit(1);
    if (payment?.status === "CAPTURED" || payment?.status === "REFUNDED")
      return;
    if (
      payment &&
      (payment.status === "CREATED" || payment.status === "AUTHORIZED")
    ) {
      await t
        .update(payments)
        .set({ status: "FAILED", updatedAt: new Date() })
        .where(eq(payments.id, payment.id));
    }

    const links = await t
      .select({ seatId: bookingSeats.seatId })
      .from(bookingSeats)
      .where(eq(bookingSeats.bookingId, bookingId));
    const seatIds = links.map((l) => l.seatId);
    if (seatIds.length > 0) {
      await t
        .update(seats)
        .set({ status: "AVAILABLE" })
        .where(and(inArray(seats.id, seatIds), eq(seats.status, "HELD")));
    }
    if (seatIds.length) await offerReleasedSeats(t, bookingId, seatIds);
    if (redis && seatIds.length)
      await redis.del(...seatIds.map((id) => "seatlock:" + id)).catch(() => 0);
    await t
      .update(bookings)
      .set({ status: "CANCELLED", updatedAt: new Date() })
      .where(and(eq(bookings.id, bookingId), eq(bookings.status, "PENDING")));
  });
}

export type RefundFn = (
  providerPaymentId: string,
  amountPaise: number,
) => Promise<string>;

/**
 * Refund a CONFIRMED booking: refund via provider, release seats, then
 * offer the freed seats to the waitlist. refundFn is injectable for tests.
 * The caller must have already verified the booking is CONFIRMED with a
 * CAPTURED payment and that the actor is authorized.
 */
export async function executeRefund(
  db: Db,
  booking: typeof bookings.$inferSelect,
  payment: typeof payments.$inferSelect,
  refundFn: RefundFn = createRazorpayRefund,
): Promise<{ refundId: string }> {
  const chargeId = payment.providerPaymentId;
  if (!chargeId) throw new Error("Captured payment not found");

  return db.transaction(async (tx) => {
    const db = tx as unknown as Db;
    const [locked] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, booking.id))
      .for("update");
    if (!locked || locked.status !== booking.status || locked.checkedInAt)
      throw new Error("Booking changed or checked in");
    let refundId: string;
    try {
      refundId = await refundFn(chargeId, payment.amount);
    } catch (e) {
      if (e instanceof PaymentsNotConfiguredError) throw e;
      throw new Error(
        `Refund failed at provider: ${e instanceof Error ? e.message : e}`,
      );
    }

    if (locked.status !== "CONFIRMED") {
      await db
        .update(payments)
        .set({ status: "REFUNDED", updatedAt: new Date() })
        .where(eq(payments.id, payment.id));
      await db
        .update(bookings)
        .set({ status: "REFUNDED", updatedAt: new Date() })
        .where(eq(bookings.id, booking.id));
      return { refundId };
    }
    // Collect freed tiers before releasing, for waitlist fulfillment.
    const seatTiers = await db
      .select({ tierId: seats.tierId })
      .from(bookingSeats)
      .innerJoin(seats, eq(seats.id, bookingSeats.seatId))
      .where(eq(bookingSeats.bookingId, booking.id));
    const tierIds = [...new Set(seatTiers.map((s) => s.tierId))];

    await db.transaction(async (tx) => {
      const t = tx as unknown as Db;
      const links = await t
        .select({ seatId: bookingSeats.seatId })
        .from(bookingSeats)
        .where(eq(bookingSeats.bookingId, booking.id));
      const seatIds = links.map((l) => l.seatId);

      await t
        .update(payments)
        .set({ status: "REFUNDED", updatedAt: new Date() })
        .where(eq(payments.id, payment.id));
      await t
        .update(bookings)
        .set({ status: "REFUNDED", updatedAt: new Date() })
        .where(eq(bookings.id, booking.id));
      if (seatIds.length > 0) {
        await t
          .update(seats)
          .set({ status: "AVAILABLE" })
          .where(inArray(seats.id, seatIds));
      }
    });

    for (const tierId of tierIds) {
      await fulfillWaitlist(db, booking.eventId, tierId);
    }

    return { refundId };
  });
}

async function loadRefundable(
  db: Db,
  bookingId: string,
  extra: SQL | undefined,
) {
  const conditions = [
    eq(bookings.id, bookingId),
    extra
      ? eq(bookings.status, "CONFIRMED")
      : inArray(bookings.status, ["CONFIRMED", "EXPIRED", "CANCELLED"]),
    ...(extra ? [extra] : []),
  ];
  const [booking] = await db
    .select()
    .from(bookings)
    .where(and(...conditions))
    .limit(1);
  if (!booking) throw new Error("Confirmed booking not found");

  const [payment] = await db
    .select()
    .from(payments)
    .where(
      and(eq(payments.bookingId, bookingId), eq(payments.status, "CAPTURED")),
    )
    .limit(1);
  if (!payment?.providerPaymentId)
    throw new Error("Captured payment not found");
  return { booking, payment };
}

/** User-initiated refund of their own CONFIRMED booking. */
export async function refundBooking(
  db: Db,
  bookingId: string,
  userId: string,
  refundFn: RefundFn = createRazorpayRefund,
): Promise<{ refundId: string }> {
  const { booking, payment } = await loadRefundable(
    db,
    bookingId,
    eq(bookings.userId, userId),
  );
  return executeRefund(db, booking, payment, refundFn);
}

/** Organizer-initiated refund of a CONFIRMED booking on their event. */
export async function refundBookingAsOrganizer(
  db: Db,
  organizerId: string,
  bookingId: string,
  refundFn: RefundFn = createRazorpayRefund,
): Promise<{ refundId: string }> {
  const [row] = await db
    .select({ organizerId: events.organizerId })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .where(eq(bookings.id, bookingId))
    .limit(1);
  if (!row || row.organizerId !== organizerId) {
    throw new Error("Booking not found on your events");
  }
  const { booking, payment } = await loadRefundable(db, bookingId, undefined);
  return executeRefund(db, booking, payment, refundFn);
}
