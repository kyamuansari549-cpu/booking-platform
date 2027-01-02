import type { Metadata } from "next";
import { PolicyPage, operatorLine } from "@/components/policy-page";

export const metadata: Metadata = { title: "Terms & Conditions — SeatBook" };

export default function TermsPage() {
  return (
    <PolicyPage
      title="Terms & Conditions"
      intro="These terms govern your use of SeatBook, an event ticketing platform where organizers publish events and attendees book exact seats."
    >
      <section>
        <h2>Who we are</h2>
        <p>{operatorLine}</p>
      </section>
      <section>
        <h2>Bookings and seat holds</h2>
        <ul>
          <li>You need an account to book. Keep your sign-in secure; bookings made from your account are your responsibility.</li>
          <li>Selected seats are held for 10 minutes while you complete payment. If payment is not completed in that time, the hold expires and the seats return to sale.</li>
          <li>A booking is confirmed only after your payment is verified. You can see confirmed bookings in your account; SeatBook does not ship physical tickets.</li>
          <li>Ticket prices are shown in Indian rupees (INR) on the event page, and the total payable is shown before you pay.</li>
        </ul>
      </section>
      <section>
        <h2>Payments</h2>
        <p>
          Payments are processed by Razorpay. SeatBook does not collect or store
          your card, UPI, or bank credentials. If a payment fails or is
          deducted without a confirmed booking, the amount is returned by your
          bank or payment provider as described in our refund policy.
        </p>
      </section>
      <section>
        <h2>Events and organizers</h2>
        <p>
          Events are created by organizers, who are responsible for the event
          details, venue, schedule, and conduct of their events. SeatBook
          provides the booking platform and payment flow. If an organizer
          cancels an event, confirmed bookings for that event are refunded in
          full to the original payment method.
        </p>
      </section>
      <section>
        <h2>Fair use</h2>
        <ul>
          <li>Do not book seats to resell them at inflated prices, block inventory, or disrupt other attendees.</li>
          <li>Do not attempt to bypass payment, hold, or waitlist rules.</li>
          <li>We may cancel bookings or restrict accounts that misuse the platform.</li>
        </ul>
      </section>
      <section>
        <h2>Liability</h2>
        <p>
          SeatBook is provided on an &ldquo;as is&rdquo; basis. To the extent
          permitted by law, our liability for a booking is limited to the
          amount you paid for that booking.
        </p>
      </section>
      <section>
        <h2>Governing law</h2>
        <p>
          These terms are governed by the laws of India. Disputes are subject
          to the jurisdiction of the courts in Lucknow, Uttar Pradesh.
        </p>
      </section>
    </PolicyPage>
  );
}
