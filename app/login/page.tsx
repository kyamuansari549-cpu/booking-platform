import { auth, signIn } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Continue } from "./continue";
import "./login.css";
export const metadata = { title: "Sign in · SeatBook" };
function destination(value?: string) {
  try {
    const path = new URL(value || "/", "https://seatbook.invalid").pathname;
    return /^\/(?:admin|bookings|organizer(?:\/events\/[a-zA-Z0-9-]+)?|(?:ticket|checkout|events)\/[a-zA-Z0-9-]+)$/.test(
      path,
    )
      ? path
      : "/";
  } catch {
    return "/";
  }
}
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const { callbackUrl, error } = await searchParams;
  const next = destination(callbackUrl);
  if ((await auth())?.user.id && !error) redirect(next);
  const [heading, copy] =
    next === "/admin"
      ? [
          "Admin sign-in",
          "Use your SeatBook admin account to manage events and bookings.",
        ]
      : next.startsWith("/organizer")
        ? [
            "Organizer sign-in",
            "Sign in to manage your events or request organizer access.",
          ]
        : next.startsWith("/ticket/")
          ? [
              "Open your ticket",
              "Use the Google account you booked with to view your entry pass.",
            ]
          : next.startsWith("/checkout/")
            ? [
                "Continue checkout",
                "Sign in with the account you used to reserve your seats.",
              ]
            : [
                "Welcome to SeatBook",
                "Sign in to book seats, find your tickets and manage your bookings.",
              ];
  return (
    <div className="sb-login">
      <section aria-labelledby="login-title">
        <div className="pass-art">
          <svg
            viewBox="0 0 480 174"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            {Array.from({ length: 11 }, (_, i) => (
              <circle
                key={i}
                cx="417"
                cy="155"
                r={36 + i * 20}
                stroke={i === 4 ? "#ffa37e" : "#caf292"}
                strokeWidth="12"
                strokeDasharray="10 5"
                fill="none"
                transform={"rotate(" + i * 7 + " 417 155)"}
              />
            ))}
            <path
              fill="#fff9e9"
              d="M417 135 Q417 153 437 153 Q417 153 417 171 Q417 153 397 153 Q417 153 417 135"
            />
          </svg>
          <Link href="/">SeatBook</Link>
          <div className="barcode" aria-hidden="true" />
        </div>
        <div className="pass-body">
          <h1 id="login-title">{heading}</h1>
          <p>{copy}</p>
          {error && (
            <p role="alert">
              {error === "AccessDenied"
                ? "This account cannot sign in. Check your account or contact the organizer."
                : "Sign-in didn’t finish. Please try again."}
            </p>
          )}
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: next });
            }}
          >
            <Continue />
          </form>
          <Link href="/events" className="explore">
            Browse events instead <span aria-hidden>→</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
