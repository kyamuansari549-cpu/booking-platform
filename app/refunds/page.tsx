import type { Metadata } from "next";
import { PolicyPage, operatorLine } from "@/components/policy-page";

export const metadata: Metadata = {
  title: "Cancellation & Refund Policy — SeatBook",
};

export default function RefundsPage() {
  return (
    <PolicyPage
      title="Cancellation & Refund Policy"
      intro="How cancellations and refunds work on SeatBook. All refunds go back to the original payment method used for the booking."
    >
      <section>
        <h2>Cancelling your booking</h2>
        <ul>
          <li>An unpaid seat hold can be released at any time before payment; no charge is made.</li>
          <li>A confirmed booking cancelled from your account before the event starts is refunded in full.</li>
          <li>Bookings cannot be cancelled or refunded after the event has started, and no-shows are not refunded.</li>
        </ul>
      </section>
      <section>
        <h2>Event cancelled by the organizer</h2>
        <p>
          If an organizer cancels an event, every confirmed booking for that
          event is refunded in full to the original payment method. You do not
          need to request this refund separately.
        </p>
      </section>
      <section>
        <h2>Failed or duplicate payments</h2>
        <p>
          If money is deducted but your booking is not confirmed, the amount
          is automatically returned by your bank or payment provider. If you
          were charged twice for the same booking, write to us with the
          booking details and the duplicate charge will be refunded.
        </p>
      </section>
      <section>
        <h2>How long refunds take</h2>
        <p>
          Refunds are initiated through Razorpay as soon as a cancellation is
          processed. After initiation, banks usually take 5–7 business days to
          credit the amount to your account, depending on your bank and
          payment method.
        </p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>{operatorLine}</p>
      </section>
    </PolicyPage>
  );
}
