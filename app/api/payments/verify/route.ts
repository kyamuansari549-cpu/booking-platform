import { after } from "next/server";
import { notifyBuyer } from "@/lib/notify";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { getBookingForUser } from "@/lib/holds";
import { confirmBookingPayment } from "@/lib/payments";
import { getRazorpayClient, verifyPaymentSignature } from "@/lib/razorpay";

const schema = z.object({
  bookingId: z.string().uuid(),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

/**
 * Called by checkout.js's handler after a successful payment.
 * Verifies the HMAC signature, then confirms the booking idempotently.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const {
    bookingId,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  } = parsed.data;

  if (
    !verifyPaymentSignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    )
  ) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.providerOrderId, razorpay_order_id))
    .limit(1);
  if (!payment || payment.bookingId !== bookingId) {
    return NextResponse.json(
      { error: "Order not recognized" },
      { status: 404 },
    );
  }

  const booking = await getBookingForUser(db, session.user.id, bookingId);
  if (!booking)
    return NextResponse.json({ error: "Booking unavailable" }, { status: 404 });
  const charge = await getRazorpayClient().payments.fetch(razorpay_payment_id);
  if (
    charge.order_id !== razorpay_order_id ||
    charge.currency !== "INR" ||
    Number(charge.amount) !== payment.amount ||
    charge.status !== "captured"
  )
    return NextResponse.json(
      {
        error:
          "Awaiting payment confirmation. Check My Bookings before retrying.",
      },
      { status: 409 },
    );
  const result = await confirmBookingPayment(
    db,
    bookingId,
    razorpay_payment_id,
  );
  if (result === "confirmed") after(() => notifyBuyer(bookingId));
  if (result === "late")
    return NextResponse.json(
      { error: "Booking closed. Contact the organizer for refund status." },
      { status: 410 },
    );
  return NextResponse.json({ ok: true });
}
