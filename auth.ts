import { effectiveRole } from "./lib/access";
import NextAuth, { type DefaultSession } from "next-auth";
import Google from "next-auth/providers/google";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { users, organizerAccess } from "./db/schema";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: "USER" | "ORGANIZER" | "ADMIN";
    } & DefaultSession["user"];
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  ],
  callbacks: {
    // Upsert the user row on every sign in so our domain tables can FK to it.
    async signIn({ user, profile }) {
      if (!user.email || profile?.email_verified !== true) return false;
      const [account] = await db
        .insert(users)
        .values({
          email: user.email,
          name: user.name ?? null,
          image: user.image ?? null,
        })
        .onConflictDoUpdate({
          target: users.email,
          set: {
            name: user.name ?? null,
            image: user.image ?? null,
            updatedAt: new Date(),
          },
        })
        .returning({ suspended: users.suspended });
      return !account.suspended;
    },
    async jwt({ token }) {
      // Sync id/role from the DB on every call so role changes
      // (e.g. USER → ORGANIZER) take effect without re-login.
      delete token.uid;
      token.role = "USER";
      const email = token.email;
      if (email) {
        const [row] = await db
          .select({
            id: users.id,
            suspended: users.suspended,
            role: users.role,
            approval: organizerAccess.status,
          })
          .from(users)
          .leftJoin(organizerAccess, eq(organizerAccess.userId, users.id))
          .where(eq(users.email, email))
          .limit(1);
        if (!row || row.suspended) return null;
        if (row) {
          token.uid = row.id;
          token.role = effectiveRole(row.role, row.approval);
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = (token.uid as string) ?? "";
        (session.user as { role?: string }).role =
          (token.role as string) ?? "USER";
      }
      return session;
    },
  },
});
