import type { LedgerItem } from "../../lib/finance";

export type Entry = LedgerItem & { balance: number };
export type HomeData = {
  viewer: { name: string; role: "ADMIN" | "CHILD" };
  family: { name: string; interestPostingDay: number; parentEmail?: string | null };
  advertising?: { showBanner: boolean };
  accounts: { id: string; name: string; email?: string; annualRate: number; balance: number; entries: Entry[] }[];
};
