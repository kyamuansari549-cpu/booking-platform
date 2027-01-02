import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy-page";

export const metadata: Metadata = { title: "Contact — SeatBook" };

export default function ContactPage() {
  return (
    <PolicyPage
      title="Contact Us"
      intro="Questions about a booking, a payment, or hosting an event on SeatBook — write to us and we will get back to you."
    >
      <section>
        <h2>Email</h2>
        <p>
          <a
            className="font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-50"
            href="mailto:kyamuansari549@gmail.com"
          >
            kyamuansari549@gmail.com
          </a>
        </p>
        <p>
          Please include your booking ID and the email you booked with, so we
          can find your booking quickly. Never send card details, UPI PINs, or
          OTPs by email — we will never ask for them.
        </p>
      </section>
      <section>
        <h2>Response time</h2>
        <p>We usually reply within 2–3 business days.</p>
      </section>
      <section>
        <h2>Operator</h2>
        <p>SeatBook is operated by Kiyamuddin Ansari, Lucknow, India.</p>
      </section>
    </PolicyPage>
  );
}
