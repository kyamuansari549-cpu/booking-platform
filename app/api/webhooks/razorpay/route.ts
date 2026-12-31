import { after } from "next/server";
import { notifyBuyer } from "@/lib/notify";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { confirmBookingPayment, failBookingPayment } from "@/lib/payments";
import { verifyWebhookSignature } from "@/lib/razorpay";

type RazorpayWebhookEvent = {
  event: string;
  payload: {
    payment: {
      entity: {
        id: string;
        order_id: string;
        status: string;
        amount: number;
        currency: string;
      };
    };
  };
};

/**
 * Razorpay webhook. Must receive the RAW body for signature verification,
 * hence req.text() instead of req.json().
 *
 * Handles:
 *  - payment.captured → confirm booking (idempotent)
 *  - payment.failed   → release the held seats
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";

  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let evt: RazorpayWebhookEvent;
  try {
    evt = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const entity = evt.payload?.payment?.entity;
  if (!entity?.order_id) return NextResponse.json({ ok: true });

  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.providerOrderId, entity.order_id))
    .limit(1);
  if (!payment) return NextResponse.json({ ok: true });

  try {
    if (evt.event === "payment.captured") {
      if (
        entity.status !== "captured" ||
        entity.amount !== payment.amount ||
        entity.currency !== "INR"
      )
        return NextResponse.json(
          { error: "Payment mismatch" },
          { status: 409 },
        );
      const outcome = await confirmBookingPayment(
        db,
        payment.bookingId,
        entity.id,
      );
      if (outcome === "confirmed") after(() => notifyBuyer(payment.bookingId));
    } else if (evt.event === "payment.failed") {
      await failBookingPayment(db, payment.bookingId);
    }
  } catch (e) {
    console.error("webhook handling failed:", e);
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  return NextResponse.json({ ok: true });
}
