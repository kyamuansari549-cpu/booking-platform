"use server";
import { auth } from "@/auth";
import { db } from "@/db";
import {
  activity,
  bookings,
  payments,
  coupons,
  preferences,
} from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { reviewAccess } from "@/lib/access";
import { moderate, suspend } from "@/lib/moderation";
import { releaseHold } from "@/lib/holds";
import { executeRefund } from "@/lib/payments";
export async function run(
  tab: string,
  action: string,
  id: string,
  version: string,
  form: FormData,
) {
  const actor = (await auth())?.user;
  if (!actor?.id || actor.role !== "ADMIN") notFound();
  const input = Object.fromEntries(form);
  const text = (name: string) => String(input[name] ?? "").trim();
  let ok = false;
  try {
    if (id) z.uuid().parse(id);
    const log = { actor: actor.id, subject: id, action };
    switch (action) {
      case "approve":
      case "reject":
      case "edit":
      case "unpublish": {
        const changes =
          action === "edit"
            ? z
                .object({
                  title: z.string().trim().min(1).max(255),
                  description: z.string().trim().min(1).max(6000),
                  venue: z.string().trim().min(1).max(255),
                  city: z.string().trim().max(128),
                })
                .parse(input)
            : undefined;
        if (version)
          ok = await moderate(
            db,
            actor.id,
            id,
            action,
            text("reason"),
            changes,
            version,
          );
        break;
      }
      case "APPROVED":
      case "REJECTED":
      case "REVOKED":
        ok = await reviewAccess(db, actor.id, id, action);
        break;
      case "suspend":
      case "restore":
        ok = await suspend(db, actor.id, id, action === "suspend");
        break;
      case "refund":
      case "cancel": {
        const [b] = await db.select().from(bookings).where(eq(bookings.id, id));
        if (!b || b.updatedAt.toISOString() !== version) break;
        if (action === "cancel" && b.status === "PENDING")
          ok = await releaseHold(db, b.userId, id);
        if (
          action === "refund" &&
          ["CONFIRMED", "EXPIRED", "CANCELLED"].includes(b.status) &&
          !b.checkedInAt &&
          text("confirm") === "REFUND"
        ) {
          const [p] = await db
            .select()
            .from(payments)
            .where(
              and(eq(payments.bookingId, id), eq(payments.status, "CAPTURED")),
            );
          if (p?.providerPaymentId) {
            const result = await executeRefund(db, b, p);
            log.subject += " · " + result.refundId;
            ok = true;
          }
        }
        if (ok) await db.insert(activity).values(log);
        break;
      }
      case "save coupon":
      case "disable":
      case "enable":
      case "settings": {
        ok = await db.transaction(async (tx) => {
          if (action === "settings") {
            const data = {
              id: 1,
              notice: text("notice").slice(0, 240),
              applications: text("applications") === "on",
            };
            await tx
              .insert(preferences)
              .values(data)
              .onConflictDoUpdate({ target: preferences.id, set: data });
            log.subject = "Homepage and organizer applications";
          } else if (action === "save coupon") {
            const data = {
              code: z
                .string()
                .regex(/^[A-Z0-9_-]{3,40}$/)
                .parse(text("code").toUpperCase()),
              eventId: z.uuid().parse(text("eventId")),
              percent: z.coerce
                .number()
                .int()
                .min(1)
                .max(90)
                .parse(input.percent),
              maxUses: z.coerce
                .number()
                .int()
                .min(1)
                .max(1000000)
                .parse(input.maxUses),
              expires: z
                .date()
                .min(new Date())
                .parse(new Date(text("expires") + "+05:30")),
            };
            if (id) {
              const changed = await tx
                .update(coupons)
                .set(data)
                .where(
                  and(eq(coupons.id, id), eq(coupons.eventId, data.eventId)),
                )
                .returning();
              if (!changed.length) return false;
            } else await tx.insert(coupons).values(data);
            log.subject = data.code + " · " + data.eventId;
          } else {
            const rows = await tx
              .update(coupons)
              .set({ active: action === "enable" })
              .where(eq(coupons.id, id))
              .returning();
            if (!rows.length) return false;
          }
          await tx.insert(activity).values(log);
          return true;
        });
        break;
      }
    }
  } catch (e) {
    console.error(
      "Admin action failed",
      action,
      e instanceof Error ? e.name : "error",
    );
  }
  for (const path of ["/", "/admin", "/organizer", "/events", "/bookings"])
    revalidatePath(path);
  redirect(
    "/admin?tab=" +
      encodeURIComponent(tab) +
      "&result=" +
      (ok ? "saved" : "failed"),
  );
}
