import { z } from "zod";
const schema = z.array(
  z.object({
    eventId: z.uuid(),
    code: z.string().min(3).max(40),
    percent: z.number().int().min(1).max(90),
    until: z.iso.datetime(),
  }),
);
export function couponTotal(
  amount: number,
  eventId: string,
  code: string,
  settings = process.env.SEATBOOK_COUPONS,
) {
  if (!code.trim()) return amount;
  try {
    const c = schema
      .parse(JSON.parse(settings ?? "[]"))
      .find(
        (c) =>
          c.eventId === eventId &&
          c.code.toUpperCase() === code.trim().toUpperCase() &&
          Date.parse(c.until) > Date.now(),
      );
    if (c) return Math.round((amount * (100 - c.percent)) / 100);
  } catch {
    return null;
  }
  return null;
}
