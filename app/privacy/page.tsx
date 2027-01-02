import type { Metadata } from "next";
import { PolicyPage, operatorLine } from "@/components/policy-page";

export const metadata: Metadata = { title: "Privacy Policy — SeatBook" };

export default function PrivacyPage() {
  return (
    <PolicyPage
      title="Privacy Policy"
      intro="This policy explains what information SeatBook collects, why, and the choices you have."
    >
      <section>
        <h2>Who we are</h2>
        <p>{operatorLine}</p>
      </section>
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>Account details from Google sign-in: your name, email address, and profile photo.</li>
          <li>Booking details: events, seats, holds, waitlist entries, and booking status.</li>
          <li>Payment references from Razorpay, such as order and payment IDs and payment status. We never receive or store your card number, UPI PIN, or bank credentials.</li>
          <li>Basic technical data needed to run the service, such as session cookies and error logs.</li>
        </ul>
      </section>
      <section>
        <h2>How we use it</h2>
        <ul>
          <li>To create and manage your account and bookings.</li>
          <li>To process payments and refunds through Razorpay.</li>
          <li>To operate seat holds, waitlists, and organizer dashboards.</li>
          <li>To respond to support requests and keep the platform secure.</li>
        </ul>
      </section>
      <section>
        <h2>Who we share it with</h2>
        <p>
          We share only what is needed with service providers that run
          SeatBook: Razorpay for payments, Google for sign-in, and our hosting
          and database providers. Organizers can see bookings for their own
          events. We do not sell your personal information.
        </p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>
          SeatBook uses essential cookies to keep you signed in and to protect
          the booking flow. We do not use advertising cookies.
        </p>
      </section>
      <section>
        <h2>Your choices</h2>
        <p>
          You can ask us to correct or delete your account information by
          writing to kyamuansari549@gmail.com. Some booking and payment
          records may be retained where required for accounting, tax, or legal
          reasons.
        </p>
      </section>
    </PolicyPage>
  );
}
