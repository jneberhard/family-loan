export const PAYPAL_PAYMENT_URL = "https://www.paypal.com/";

export function parentEmailUrl(email: string, childName: string) {
  const subject = `Family Loan Ledger: ${childName}`;
  const body = `Hi,\n\nI'd like to discuss my family loan.\n\nReason (payment made, need more money, or another question):\n\nAmount, date, and any other details:\n\nThanks,\n${childName}`;
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
