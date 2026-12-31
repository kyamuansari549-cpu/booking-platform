import { and, eq, ne } from "drizzle-orm";
import { activity, preferences, users, organizerAccess } from "@/db/schema";
import type { Db } from "./holds";
export function effectiveRole(
  role: typeof users.$inferSelect.role,
  approval?: string | null,
) {
  if (role === "ADMIN") return "ADMIN";
  return role === "ORGANIZER" && approval === "APPROVED" ? "ORGANIZER" : "USER";
}
export async function applyForAccess(db: Db, userId: string, reason: string) {
  const text = reason.trim();
  if (text.length < 10 || text.length > 500) return;
  const [pref] = await db
    .select()
    .from(preferences)
    .where(eq(preferences.id, 1));
  if (pref?.applications === false) return;
  await db
    .insert(organizerAccess)
    .values({ userId, reason: text })
    .onConflictDoNothing();
}
export async function reviewAccess(
  db: Db,
  adminId: string,
  userId: string,
  decision: "APPROVED" | "REJECTED" | "REVOKED",
) {
  if (adminId === userId) return false;
  return db.transaction(async (tx) => {
    const [admin] = await tx
      .select()
      .from(users)
      .where(eq(users.id, adminId))
      .for("share");
    if (admin?.role !== "ADMIN") return false;
    const [target] = await tx
      .select()
      .from(users)
      .where(and(eq(users.id, userId), ne(users.role, "ADMIN")))
      .for("update");
    if (!target) return false;
    const [changed] = await tx
      .update(organizerAccess)
      .set({ status: decision, reviewedBy: adminId, updatedAt: new Date() })
      .where(
        and(
          eq(organizerAccess.userId, userId),
          eq(
            organizerAccess.status,
            decision === "REVOKED" ? "APPROVED" : "PENDING",
          ),
        ),
      )
      .returning();
    if (!changed) return false;
    await tx
      .update(users)
      .set({
        role: decision === "APPROVED" ? "ORGANIZER" : "USER",
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
    await tx.insert(activity).values({
      actor: adminId,
      action: "Organizer · " + decision,
      subject: target.email,
    });
    return true;
  });
}
