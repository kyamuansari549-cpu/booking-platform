import { eq, and, ne } from "drizzle-orm";
import { activity, events, users, organizerAccess } from "@/db/schema";
import type { Db } from "./holds";
import { effectiveRole } from "./access";
export type EventAction =
  | "submit"
  | "approve"
  | "reject"
  | "unpublish"
  | "edit";
export async function moderate(
  db: Db,
  actor: string,
  id: string,
  action: EventAction,
  note = "",
  changes?: { title: string; description: string; venue: string; city: string },
  version?: string,
) {
  return db.transaction(async (tx) => {
    const [person] = await tx
      .select()
      .from(users)
      .where(eq(users.id, actor))
      .for("share");
    if (!person || person.suspended) return false;
    const [e] = await tx
      .select()
      .from(events)
      .where(eq(events.id, id))
      .for("update");
    if (
      !e ||
      e.status === "CANCELLED" ||
      (version && version !== e.updatedAt.toISOString())
    )
      return false;
    const admin = person.role === "ADMIN";
    if (!admin && e.organizerId !== actor) return false;
    if (
      !admin &&
      action !== "submit" &&
      action !== "unpublish" &&
      action !== "edit"
    )
      return false;
    if (action !== "unpublish" && e.startsAt <= new Date()) return false;
    if (action === "approve" || action === "submit" || !admin) {
      const [owner] = await tx
        .select()
        .from(users)
        .where(eq(users.id, e.organizerId))
        .for("share");
      const [access] = await tx
        .select()
        .from(organizerAccess)
        .where(eq(organizerAccess.userId, e.organizerId));
      if (
        owner.suspended ||
        effectiveRole(owner.role, access?.status) === "USER"
      )
        return false;
    }
    const patch: Partial<typeof events.$inferInsert> = {
      updatedAt: new Date(),
      reviewNote: null,
    };
    switch (action) {
      case "submit":
        if (e.status !== "DRAFT" || e.review === "PENDING") return false;
        patch.review = "PENDING";
        break;
      case "approve":
        if (e.status !== "DRAFT" || e.review !== "PENDING") return false;
        patch.status = "PUBLISHED";
        patch.review = "APPROVED";
        break;
      case "reject":
        if (e.review !== "PENDING" || !note.trim()) return false;
        patch.review = "REJECTED";
        patch.reviewNote = note.trim().slice(0, 500);
        break;
      case "unpublish":
        if (e.status !== "PUBLISHED") return false;
        patch.status = "DRAFT";
        patch.review = "DRAFT";
        break;
      case "edit":
        if (
          !changes ||
          e.status !== "DRAFT" ||
          (!admin && e.review === "PENDING")
        )
          return false;
        patch.title = changes.title;
        patch.description = changes.description;
        patch.city = changes.city;
        patch.venue = changes.venue;
        patch.review = "PENDING";
        break;
      default:
        return false;
    }
    await tx.update(events).set(patch).where(eq(events.id, id));
    await tx.insert(activity).values({
      actor,
      action: "Event · " + action,
      subject: e.title + " · " + id,
    });
    return true;
  });
}
export async function suspend(
  db: Db,
  actor: string,
  id: string,
  flag: boolean,
) {
  return db.transaction(async (tx) => {
    const [admin] = await tx
      .select()
      .from(users)
      .where(eq(users.id, actor))
      .for("share");
    if (admin?.role !== "ADMIN" || admin.suspended) return false;
    const [target] = await tx
      .update(users)
      .set({ suspended: flag, updatedAt: new Date() })
      .where(
        and(
          eq(users.id, id),
          ne(users.role, "ADMIN"),
          eq(users.suspended, !flag),
        ),
      )
      .returning();
    if (!target) return false;
    await tx.insert(activity).values({
      actor,
      action: flag ? "Account suspended" : "Account restored",
      subject: target.email,
    });
    return true;
  });
}
