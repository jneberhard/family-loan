import type { Entry } from "./types";

export type EntryEditFields = {
  type: Entry["type"];
  amount: string;
  description: string;
  date: string;
  rate: string;
};

export function ledgerUpdate(fields: EntryEditFields, today: string) {
  const date = new Date(`${fields.date}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== fields.date) {
    throw new Error("Enter a valid effective date using YYYY-MM-DD.");
  }
  const rate = Number(fields.rate);
  if (fields.type !== "Payment" && (!fields.rate.trim() || !Number.isFinite(rate) || rate < 0 || rate > 100)) {
    throw new Error("Enter an APR between 0 and 100.");
  }
  if (fields.type === "Rate change") {
    if (fields.date > today) throw new Error("APR changes cannot have a future effective date.");
    return { effectiveAt: fields.date, rate };
  }
  const amount = Number(fields.amount);
  if (!Number.isFinite(amount) || amount === 0 || (fields.type !== "Adjustment" && amount < 0)) {
    throw new Error("Enter a non-zero amount. Only adjustments may be negative.");
  }
  if (!fields.description.trim()) throw new Error("Enter a description.");
  const types = { Loan: "LOAN", Payment: "PAYMENT", Interest: "INTEREST", Adjustment: "ADJUSTMENT" } as const;
  return {
    type: types[fields.type],
    effectiveAt: fields.date,
    description: fields.description.trim(),
    amount,
    rate: fields.type === "Payment" ? null : rate,
  };
}
