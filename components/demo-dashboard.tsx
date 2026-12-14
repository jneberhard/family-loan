"use client";

import { AppearanceSettings } from "@/components/appearance-settings";
import { ChildLoginFields } from "@/components/child-login-fields";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  CircleDollarSign,
  Download,
  Eye,
  HandCoins,
  House,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  UserPlus,
  WalletCards,
  Trash2,
  X,
} from "lucide-react";
import { demoChildren, type DemoChild } from "@/lib/demo-data";
import { calculateAprInterest, calculateRunningLedger, type LedgerItem } from "@/lib/finance";
import { PasswordInput } from "@/components/password-input";
import { useModalFocus } from "@/components/use-modal-focus";
import { ContactModal } from "@/components/contact-form";
import { PAYPAL_PAYMENT_URL, parentEmailUrl } from "@/lib/child-actions";

const mobileQuery = "(max-width: 800px)";
function subscribeToViewport(callback: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function preferredScrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

function nextPostingDate(postingDay: number) {
  const today = new Date();
  let year = today.getFullYear();
  let month = today.getMonth();
  if (today.getDate() >= postingDay) month += 1;
  if (month > 11) {
    year += 1;
    month = 0;
  }
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(postingDay).padStart(2, "0")}`;
}

function displayDate(isoDate: string) {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// Format a device-local date for HTML date inputs without converting it to UTC.
function localIsoDate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function daysUntil(isoDate: string) {
  const target = new Date(`${isoDate}T00:00:00`);
  const today = new Date();
  const localToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(0, Math.round((target.getTime() - localToday.getTime()) / 86_400_000));
}

function greetingForHour(hour: number) {
  if (hour >= 18) return "Good evening";
  if (hour >= 12) return "Good afternoon";
  return "Good morning";
}

// Only balance-changing loans and payments receive a ledger color. Interest,
// adjustments, and rate changes retain the neutral background to avoid ambiguity.
function ledgerEntryClass(type: LedgerItem["type"]) {
  if (type === "Payment") return "ledger-entry-payment";
  if (type === "Loan") return "ledger-entry-loan";
  return "";
}

type Role = "parent" | "child";
type Modal = "entry" | "edit" | "editRate" | "child" | "editChild" | "coparent" | "editCoparent" | "interest" | "rate" | "balanceEmail" | "access" | "settings" | null;
type FamilyAdmin = {
  id: string;
  name: string;
  email: string;
  isCurrent?: boolean;
};

const emptyChild: DemoChild = {
  id: "",
  name: "No child selected",
  initials: "—",
  email: "",
  purpose: "Create the first child account to begin",
  rate: 0,
  balanceReminderDay: null,
  accent: "#81C784",
  entries: [],
};

export function DemoDashboard({
  initialChildren = demoChildren,
  initialRole = "parent",
  demoMode = true,
  interestPostingDay = 5,
  familyName = "Bennett Family",
  viewerName = "James Bennett",
  initialAdmins = [{
    id: "demo-parent",
    name: "James Bennett",
    email: "james@demo.family",
    isCurrent: true,
  }],
  hasPaidFamily = true,
  maxChildAccounts = null,
  maxParentAccounts = null,
}: {
  initialChildren?: DemoChild[];
  initialRole?: Role;
  demoMode?: boolean;
  interestPostingDay?: number;
  familyName?: string;
  viewerName?: string;
  initialAdmins?: FamilyAdmin[];
  hasPaidFamily?: boolean;
  maxChildAccounts?: number | null;
  maxParentAccounts?: number | null;
}) {
  // Resolve the greeting on the client so it follows the viewer's local clock.
  const [timeGreeting, setTimeGreeting] = useState<string | null>(null);

  useEffect(() => {
    const updateGreeting = () => setTimeGreeting(greetingForHour(new Date().getHours()));
    updateGreeting();
    const timer = window.setInterval(updateGreeting, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  // Dashboard state is shared by the demo and authenticated application views.
  const [children, setChildren] = useState(initialChildren);
  const [admins, setAdmins] = useState(initialAdmins);
  const [selectedId, setSelectedId] = useState(initialChildren[0]?.id ?? "");
  const [role, setRole] = useState<Role>(initialRole);
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToast] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const isMobile = useSyncExternalStore(subscribeToViewport, () => window.matchMedia(mobileQuery).matches, () => false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  useModalFocus(sidebarRef, isMobile && mobileNav, () => setMobileNav(false));
  const [editingEntry, setEditingEntry] = useState<LedgerItem | null>(null);
  const [editingChild, setEditingChild] = useState<DemoChild | null>(null);
  const [editingAdmin, setEditingAdmin] = useState<FamilyAdmin | null>(null);
  const [postingDay, setPostingDay] = useState(interestPostingDay);
  const [workspaceName, setWorkspaceName] = useState(familyName);
  const [sendingBalanceEmail, setSendingBalanceEmail] = useState(false);
  const [ledgerView, setLedgerView] = useState<"auto" | "cards" | "table">("auto");
  const [entryDate, setEntryDate] = useState("");

  // Always provide a safe selected account while an empty workspace is being set up.
  const selected = children.find((child) => child.id === selectedId) ?? children[0] ?? emptyChild;

  // Recalculate every running balance whenever an account's entries change.
  const ledgers = useMemo(
    () => new Map(children.map((child) => [child.id, calculateRunningLedger(child.entries)])),
    [children],
  );
  const selectedLedger = ledgers.get(selected.id) ?? [];
  const selectedBalance = selectedLedger.at(-1)?.balance ?? 0;
  // These totals drive the balance cards, repayment ring, and portfolio summary.
  const selectedPrincipal = selected.entries
    .filter((entry) => entry.type === "Loan")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const selectedPayments = Math.abs(
    selected.entries
      .filter((entry) => entry.type === "Payment")
      .reduce((sum, entry) => sum + entry.amount, 0),
  );
  const repaymentPercent =
    selectedPrincipal > 0
      ? Math.min(100, Math.round((selectedPayments / selectedPrincipal) * 100))
      : 0;
  const totalBalance = children.reduce(
    (sum, child) => sum + (ledgers.get(child.id)?.at(-1)?.balance ?? 0),
    0,
  );
  const payments = children.reduce(
    (sum, child) =>
      sum + child.entries.filter((entry) => entry.type === "Payment").reduce((n, entry) => n + Math.abs(entry.amount), 0),
    0,
  );
  // Interest begins after the latest posting and ends on the next configured day.
  const interestPeriod = useMemo(() => {
    const periodEnd = nextPostingDate(postingDay);
    const eligible = selected.entries
      .filter((entry) => entry.date < periodEnd)
      .sort((a, b) => a.date.localeCompare(b.date));
    const latestInterest = eligible.filter((entry) => entry.type === "Interest").at(-1);
    const periodStart = latestInterest?.date ?? eligible[0]?.date ?? periodEnd;
    return {
      periodStart,
      periodEnd,
      calculation: calculateAprInterest(selected.entries, selected.rate, periodStart, periodEnd),
    };
  }, [postingDay, selected.entries, selected.rate]);
  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }

  function switchRole(nextRole: Role) {
    setRole(nextRole);
    if (nextRole === "child") setSelectedId("olivia");
    setMobileNav(false);
  }

  function openAddEntry() {
    // Calculate this on each click so a long-running dashboard never reuses yesterday.
    setEntryDate(localIsoDate());
    setModal("entry");
  }

  async function addEntry(formData: FormData) {
    const type = String(formData.get("type")) as LedgerItem["type"];
    const rawAmount = Number(formData.get("amount"));
    // Payments always reduce the balance; loans always increase it.
    const amount = type === "Payment" ? -Math.abs(rawAmount) : type === "Adjustment" ? rawAmount : Math.abs(rawAmount);
    const entry: LedgerItem = {
      id: `demo-${Date.now()}`,
      date: String(formData.get("date")),
      type,
      description: String(formData.get("description")),
      amount,
      rate: type === "Payment" ? null : Number(formData.get("rate") || selected.rate),
    };
    // Persist authenticated changes before reflecting them in local UI state.
    if (!demoMode) {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selected.id,
          type: type.toUpperCase(),
          effectiveAt: entry.date,
          description: entry.description,
          amount: rawAmount,
          rate: entry.rate,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to save the transaction.");
        return;
      }
      entry.id = result.id;
    }
    setChildren((current) =>
      current.map((child) =>
        child.id === selected.id ? { ...child, entries: [...child.entries, entry] } : child,
      ),
    );
    setModal(null);
    notify(`${type} added to ${selected.name.split(" ")[0]}'s ledger`);
  }

  async function updateEntry(formData: FormData) {
    if (!editingEntry) return;
    const type = String(formData.get("type")) as LedgerItem["type"];
    const rawAmount = Number(formData.get("amount"));
    // Reapply the sign convention in case the entry type was changed while editing.
    const amount = type === "Payment" ? -Math.abs(rawAmount) : type === "Adjustment" ? rawAmount : Math.abs(rawAmount);
    const updated: LedgerItem = {
      ...editingEntry,
      date: String(formData.get("date")),
      type,
      description: String(formData.get("description")),
      amount,
      rate: type === "Payment" ? null : Number(formData.get("rate") || selected.rate),
    };
    if (!demoMode) {
      const response = await fetch(`/api/transactions/${editingEntry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: type.toUpperCase(),
          effectiveAt: updated.date,
          description: updated.description,
          amount: rawAmount,
          rate: updated.rate,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to update the transaction.");
        return;
      }
    }
    // Replace only the edited line; running balances are derived again automatically.
    setChildren((current) =>
      current.map((child) =>
        child.id === selected.id
          ? { ...child, entries: child.entries.map((entry) => entry.id === updated.id ? updated : entry) }
          : child,
      ),
    );
    setEditingEntry(null);
    setModal(null);
    notify("Transaction updated");
  }

  async function removeEntry(entry: LedgerItem) {
    if (!window.confirm(`Remove this ${entry.type.toLowerCase()} entry from the active ledger? It will no longer affect the balance or interest calculations.`)) return false;
    let serverCurrentApr: number | undefined;
    if (!demoMode) {
      const response = await fetch(`/api/transactions/${entry.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to remove the transaction.");
        return false;
      }
      if (result.currentApr !== undefined) serverCurrentApr = Number(result.currentApr);
    }
    // Removing a rate change also restores the most recent remaining APR.
    setChildren((current) =>
      current.map((child) =>
        child.id === selected.id
          ? (() => {
              const entries = child.entries.filter((item) => item.id !== entry.id);
              const latestRate = [...entries]
                .filter((item) => item.type === "Rate change" && item.rate !== null)
                .sort((a, b) => a.date.localeCompare(b.date))
                .at(-1);
              const originalRate = [...entries]
                .filter((item) => item.type === "Loan" && item.rate !== null)
                .sort((a, b) => a.date.localeCompare(b.date))[0]?.rate;
              return {
                ...child,
                rate:
                  entry.type === "Rate change"
                    ? (serverCurrentApr ?? latestRate?.rate ?? originalRate ?? child.rate)
                    : child.rate,
                entries,
              };
            })()
          : child,
      ),
    );
    notify("Transaction removed");
    return true;
  }

  function editEntry(entry: LedgerItem) {
    setEditingEntry(entry);
    setModal(entry.type === "Rate change" ? "editRate" : "edit");
  }

  async function updateRateChange(formData: FormData) {
    if (!editingEntry) return;
    const effectiveDate = String(formData.get("effectiveDate"));
    const apr = Number(formData.get("apr"));
    let currentApr = selected.rate;
    let description = `APR changed to ${apr.toFixed(3)}%`;

    if (!demoMode) {
      const response = await fetch(`/api/transactions/${editingEntry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ effectiveAt: effectiveDate, rate: apr }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to update the APR change.");
        return;
      }
      currentApr = Number(result.currentApr);
      description = result.description;
    }

    setChildren((current) =>
      current.map((child) => {
        if (child.id !== selected.id) return child;
        const entries = child.entries.map((entry) =>
          entry.id === editingEntry.id
            ? { ...entry, date: effectiveDate, rate: apr, description }
            : entry,
        );
        if (demoMode) {
          const latest = [...entries]
            .filter((entry) => entry.type === "Rate change" && entry.rate !== null)
            .sort((a, b) => a.date.localeCompare(b.date))
            .at(-1);
          currentApr = latest?.rate ?? child.rate;
        }
        return { ...child, rate: currentApr, entries };
      }),
    );
    setEditingEntry(null);
    setModal(null);
    notify(`APR change updated to ${displayDate(effectiveDate)}`);
  }

  async function addChild(formData: FormData) {
    const name = String(formData.get("name"));
    let id = name.toLowerCase().replace(/\W+/g, "-");
    if (!demoMode) {
      const response = await fetch("/api/children", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email: formData.get("email"),
          relationship: formData.get("purpose"),
          annualRate: Number(formData.get("rate")),
          temporaryPassword: formData.get("temporaryPassword"),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to create the child account.");
        return;
      }
      id = result.id;
    }
    const next: DemoChild = {
      id,
      name,
      initials: name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
      email: String(formData.get("email") ?? "").trim().toLowerCase(),
      purpose: String(formData.get("purpose")),
      rate: Number(formData.get("rate")),
      accent: "#81C784",
      entries: [],
    };
    setChildren((current) => [...current, next]);
    setSelectedId(id);
    setModal(null);
    notify(`${name} was added`);
  }

  async function updateChildAccount(formData: FormData) {
    if (!editingChild) return;
    const name = String(formData.get("name")).trim();
    const email = String(formData.get("email")).trim().toLowerCase();
    const purpose = String(formData.get("purpose")).trim();

    if (!demoMode) {
      const response = await fetch(`/api/children/${editingChild.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          relationship: purpose,
          temporaryPassword: formData.get("temporaryPassword"),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to update the child account.");
        return;
      }
    }

    setChildren((current) =>
      current.map((child) =>
        child.id === editingChild.id
          ? {
              ...child,
              name,
              email,
              purpose,
              initials: name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
            }
          : child,
      ),
    );
    setEditingChild(null);
    setModal("access");
    notify(`${name}'s account was updated`);
  }

  async function removeChildAccount(child: DemoChild) {
    if (!window.confirm(`Remove ${child.name}'s access and hide this child account? Its ledger and audit history will be preserved.`)) return;
    if (!demoMode) {
      const response = await fetch(`/api/children/${child.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to remove the child account.");
        return;
      }
    }
    const remaining = children.filter((item) => item.id !== child.id);
    setChildren(remaining);
    if (selectedId === child.id) setSelectedId(remaining[0]?.id ?? "");
    setEditingChild(null);
    setModal("access");
    notify(`${child.name}'s account was removed`);
  }

  async function changeApr(formData: FormData) {
    const apr = Number(formData.get("apr"));
    const effectiveDate = String(formData.get("effectiveDate"));
    let id = `rate-${Date.now()}`;
    let currentApr = apr;
    let description = `APR changed to ${apr.toFixed(3)}%`;

    if (!demoMode) {
      const response = await fetch(`/api/accounts/${selected.id}/rate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apr, effectiveDate }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to change the APR.");
        return;
      }
      id = result.id;
      currentApr = Number(result.currentApr);
      description = result.description;
    }

    const rateEntry: LedgerItem = {
      id,
      date: effectiveDate,
      type: "Rate change",
      description,
      amount: 0,
      rate: apr,
    };
    setChildren((current) =>
      current.map((child) => {
        if (child.id !== selected.id) return child;
        const sameDayRate = child.entries.find(
          (entry) => entry.type === "Rate change" && entry.date === effectiveDate,
        );
        return {
          ...child,
          rate: currentApr,
          entries: sameDayRate
            ? child.entries.map((entry) =>
                entry.id === sameDayRate.id ? { ...rateEntry, id: sameDayRate.id } : entry,
              )
            : [...child.entries, rateEntry],
        };
      }),
    );
    setModal(null);
    notify(`${selected.name.split(" ")[0]}'s APR changes to ${apr.toFixed(3)}% on ${displayDate(effectiveDate)}`);
  }

  async function saveSettings(formData: FormData) {
    let name = String(formData.get("familyName")).trim();
    let day = Number(formData.get("postingDay"));

    if (!demoMode) {
      const response = await fetch("/api/family/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, interestPostingDay: day }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to save family settings.");
        return;
      }
      name = result.name;
      day = Number(result.interestPostingDay);
    }

    setWorkspaceName(name);
    setPostingDay(day);
    setModal(null);
    notify("Family settings saved");
  }

  async function addCoParent(formData: FormData) {
    const name = String(formData.get("name")).trim();
    const email = String(formData.get("email")).trim().toLowerCase();
    let id = `co-parent-${Date.now()}`;

    if (!demoMode) {
      const response = await fetch("/api/family/co-parents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          temporaryPassword: formData.get("temporaryPassword"),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to add the co-parent.");
        return;
      }
      id = result.id;
    }

    setAdmins((current) => [...current, { id, name, email }]);
    setModal("access");
    notify(`${name} now has full family administrator access`);
  }

  async function updateCoParent(formData: FormData) {
    if (!editingAdmin) return;
    const name = String(formData.get("name")).trim();
    const email = String(formData.get("email")).trim().toLowerCase();
    if (!demoMode) {
      const response = await fetch(`/api/family/co-parents/${editingAdmin.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          temporaryPassword: formData.get("temporaryPassword"),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to update the co-parent.");
        return;
      }
    }
    setAdmins((current) =>
      current.map((admin) => admin.id === editingAdmin.id ? { ...admin, name, email } : admin),
    );
    setEditingAdmin(null);
    setModal("access");
    notify(`${name}'s administrator account was updated`);
  }

  async function removeCoParent(admin: FamilyAdmin) {
    if (!window.confirm(`Remove ${admin.name}'s administrator access? They will be signed out and can no longer manage this family.`)) return;
    if (!demoMode) {
      const response = await fetch(`/api/family/co-parents/${admin.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to remove the co-parent.");
        return;
      }
    }
    setAdmins((current) => current.filter((item) => item.id !== admin.id));
    setEditingAdmin(null);
    setModal("access");
    notify(`${admin.name}'s administrator access was removed`);
  }

  async function postInterest() {
    // Production posts the authoritative result; demo mode mirrors it locally.
    let amount = interestPeriod.calculation.total;
    let description = `APR interest · ${interestPeriod.periodStart} to ${interestPeriod.periodEnd} · ${interestPeriod.calculation.segments.length} balance period${interestPeriod.calculation.segments.length === 1 ? "" : "s"}`;
    let id = `interest-${Date.now()}`;
    if (!demoMode) {
      const response = await fetch("/api/interest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selected.id,
          periodStart: interestPeriod.periodStart,
          periodEnd: interestPeriod.periodEnd,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to post APR interest.");
        return;
      }
      amount = Number(result.amount);
      description = result.description;
      id = result.id;
    }
    const entry: LedgerItem = {
      id,
      date: interestPeriod.periodEnd,
      type: "Interest",
      description,
      amount,
      rate: selected.rate,
    };
    setChildren((current) =>
      current.map((child) =>
        child.id === selected.id ? { ...child, entries: [...child.entries, entry] } : child,
      ),
    );
    setModal(null);
    notify(`${money.format(amount)} APR interest posted`);
  }

  async function sendCurrentBalance() {
    // Keep the button disabled while the email provider processes the request.
    setSendingBalanceEmail(true);
    if (demoMode) {
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      setSendingBalanceEmail(false);
      notify(`Demo balance email prepared for ${selected.email}`);
      return;
    }
    const response = await fetch(`/api/accounts/${selected.id}/balance-email`, {
      method: "POST",
    });
    const result = await response.json().catch(() => ({}));
    setSendingBalanceEmail(false);
    if (!response.ok) {
      notify(result.error ?? "Unable to send the balance email.");
      return;
    }
    notify(`Current balance emailed to ${selected.email}`);
  }

  async function saveBalanceReminder(formData: FormData) {
    const rawDay = String(formData.get("reminderDay") ?? "");
    let reminderDay = rawDay ? Number(rawDay) : null;
    if (!demoMode) {
      const response = await fetch(`/api/accounts/${selected.id}/balance-email`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reminderDay }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(result.error ?? "Unable to save the reminder schedule.");
        return;
      }
      reminderDay = result.balanceReminderDay;
    }
    setChildren((current) =>
      current.map((child) =>
        child.id === selected.id ? { ...child, balanceReminderDay: reminderDay } : child,
      ),
    );
    setModal(null);
    notify(
      reminderDay
        ? `Monthly balance reminder scheduled for day ${reminderDay}`
        : "Monthly balance reminder turned off",
    );
  }

  function exportLedger() {
    // Generate the CSV in the browser so exports require no server-side storage.
    const header = "Date,Type,Description,Rate,Amount,Balance\n";
    const rows = selectedLedger
      .map((entry) =>
        [entry.date, entry.type, `"${entry.description}"`, entry.rate ?? "", entry.amount, entry.balance].join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(new Blob([header + rows], { type: "text/csv" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${selected.id}-ledger.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    notify("Ledger exported as CSV");
  }

  return (
    <main className={`app-shell ${demoMode ? "" : "has-app-footer"}`}>
      <div className={toast ? "toast" : "sr-only"} role="status" aria-atomic="true">{toast && <><Check size={17} /> {toast}</>}</div>
      <button
        type="button"
        className={`sidebar-scrim ${mobileNav ? "visible" : ""}`}
        data-modal-backdrop
        aria-hidden="true"
        onClick={() => setMobileNav(false)}
        aria-label="Close navigation"
        tabIndex={-1}
      />
      <div ref={sidebarRef} id="workspace-navigation" className={`sidebar ${mobileNav ? "open" : ""}`} inert={isMobile && !mobileNav} role={isMobile && mobileNav ? "dialog" : "complementary"} aria-modal={isMobile && mobileNav ? true : undefined} aria-label="Workspace navigation" tabIndex={-1}>
        <div className="sidebar-top">
          <Link href="/" className="brand app-brand">
            <Image src="/family-loan-ledger-logo.png" alt="" width={45} height={45} priority />
            <span>Family Loan Ledger</span>
          </Link>
          <button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X /></button>
        </div>

        {demoMode && <div className="demo-role-card">
          <span><Sparkles size={14} /> Demo workspace</span>
          <div className="role-toggle" role="group" aria-label="Demo account role">
            <button aria-pressed={role === "parent"} className={role === "parent" ? "active" : ""} onClick={() => switchRole("parent")}>Parent</button>
            <button aria-pressed={role === "child"} className={role === "child" ? "active" : ""} onClick={() => switchRole("child")}>Child</button>
          </div>
        </div>}

        <nav className="side-nav" aria-label="Workspace">
          <span className="side-label">Workspace</span>
          <button className="active" onClick={() => { window.scrollTo({ top: 0, behavior: preferredScrollBehavior() }); setMobileNav(false); }}><LayoutDashboard size={19} /> Overview</button>
          <Link href="/" onClick={() => setMobileNav(false)}><House size={19} /> Home page</Link>
          <button onClick={() => { document.querySelector(".ledger-panel")?.scrollIntoView({ behavior: preferredScrollBehavior() }); setMobileNav(false); }}><ReceiptText size={19} /> All transactions</button>
          {role === "parent" && <button onClick={() => { setModal("access"); setMobileNav(false); }}><Users size={19} /> Family access</button>}
          <button onClick={() => { setModal("settings"); setMobileNav(false); }}><Settings size={19} /> Settings</button>
          {!demoMode && role === "parent" && <Link href="/pricing" onClick={() => setMobileNav(false)}><WalletCards size={19} /> Plans &amp; billing</Link>}
          {role === "parent" && <span className="side-label side-label-help">Help</span>}
          {role === "parent" && <Link href="/guide" className="desktop-help-guide" onClick={() => setMobileNav(false)}><BookOpen size={19} /> User guide</Link>}
          {role === "parent" && (
            <ContactModal
              triggerLabel={<><MessageCircle size={19} /> Contact Family Loan Ledger</>}
              triggerClassName="side-nav-contact"
              defaultSubject="Parent-lender account"
              onOpen={() => setMobileNav(false)}
            />
          )}
          {!demoMode && <span className="side-label side-label-help">Account</span>}
          {!demoMode && (
            <Link href="/change-password" onClick={() => setMobileNav(false)}>
              <KeyRound size={19} /> Change password
            </Link>
          )}
          {!demoMode && (
            <>
              <Link href="/guide" className="mobile-account-link" onClick={() => setMobileNav(false)}>
                <BookOpen size={19} /> User guide
              </Link>
              <Link href="/legal" className="mobile-account-link" onClick={() => setMobileNav(false)}>
                <ShieldCheck size={19} /> Legal
              </Link>
              <Link href="/privacy" className="mobile-account-link" onClick={() => setMobileNav(false)}>
                <LockKeyhole size={19} /> Privacy
              </Link>
            </>
          )}
        </nav>

        <div className="sidebar-family">
          <div className="side-label-row">
            <span className="side-label">Family accounts</span>
            {role === "parent" && (maxChildAccounts === null || children.length < maxChildAccounts ? <button onClick={() => setModal("child")} aria-label="Add child"><Plus size={16} /></button> : !hasPaidFamily && <Link href="/pricing" aria-label="Upgrade to add children"><Plus size={16} /></Link>)}
          </div>
          {children.map((child) => {
            const balance = ledgers.get(child.id)?.at(-1)?.balance ?? 0;
            const hidden = role === "child" && child.id !== "olivia";
            if (hidden) return null;
            return (
              <button
                key={child.id}
                aria-pressed={selected.id === child.id}
                className={`child-nav-item ${selected.id === child.id ? "selected" : ""}`}
                onClick={() => { setSelectedId(child.id); setMobileNav(false); }}
              >
                <i style={{ background: `${child.accent}22`, color: "var(--green-dark)" }}>{child.initials}</i>
                <span>{child.name.split(" ")[0]}<small>{money.format(balance)}</small></span>
                {role === "child" && <LockKeyhole size={13} />}
              </button>
            );
          })}
        </div>

        <div className="sidebar-account">
          <div className="avatar">{role === "parent" ? viewerName.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() : selected.initials}</div>
          <span><strong>{role === "parent" ? viewerName : selected.name}</strong><small>{role === "parent" ? "Family admin" : "Read-only member"}</small></span>
          {demoMode ? (
            <ChevronDown size={16} />
          ) : (
            <form action="/api/auth/logout" method="post">
              <button type="submit" className="sidebar-logout" aria-label="Log out" title="Log out">
                <LogOut size={15} /> <span>Log out</span>
              </button>
            </form>
          )}
        </div>
      </div>

      <section className="app-main">
        <header className="app-header">
          <button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open navigation" aria-expanded={mobileNav} aria-controls="workspace-navigation"><Menu /></button>
          <div>
            <span className="breadcrumb">{workspaceName} <b>/</b> {selected.name.split(" ")[0]}&apos;s loan</span>
            <h1>
              {role === "parent"
                ? `${timeGreeting ?? "Hello"}, ${viewerName.split(" ")[0]}`
                : `Hello, ${selected.name.split(" ")[0]}`}
            </h1>
          </div>
          <div className="header-actions">
            {demoMode && (
              <Link href="/" className="button button-soft" aria-label="Back to home"><ArrowLeft size={17} /> Back to home</Link>
            )}
            <button className="icon-button" aria-label="Go to account ledger" onClick={() => { document.querySelector(".ledger-panel")?.scrollIntoView(); document.querySelector<HTMLElement>(".ledger-panel")?.focus(); }}><Search size={20} /></button>
            <button className="icon-button notification" aria-label="Notifications unavailable" disabled><Bell size={20} /><i /></button>
            {demoMode && role === "parent" && (
              <button className="button button-gold" aria-label="Add child" onClick={() => setModal("child")}><UserPlus size={17} /> Add child</button>
            )}
            {role === "parent" && children.length > 0 && (
              <button className="button button-primary" aria-label="Add entry" onClick={openAddEntry}><Plus size={17} /> Add entry</button>
            )}
          </div>
        </header>

        {role === "child" && (
          <div className="readonly-banner">
            <span><Eye size={18} /></span>
            <div><strong>Your view is read only</strong><small>You can review every balance and entry. Only your family administrators can make changes.</small></div>
            <LockKeyhole size={18} />
          </div>
        )}

        {children.length > 0 && (
          <div className="mobile-balance-summary">
            <span>
              <small>{selected.name.split(" ")[0]}&apos;s current balance</small>
              <strong>{money.format(selectedBalance)}</strong>
            </span>
            <span>
              <small>APR</small>
              <strong>{selected.rate.toFixed(2)}%</strong>
            </span>
          </div>
        )}

        <section id="main-content" tabIndex={-1} className="dashboard-content">
          {role === "parent" && children.length === 0 ? (
            <div className="empty-workspace">
              <span><Users size={30} /></span>
              <p className="section-kicker">Your family workspace is approved</p>
              <h2>Create your first child account</h2>
              <p>
                Add the child receiving the loan, choose their starting interest rate,
                and create temporary read-only login credentials.
              </p>
              <button className="button button-primary button-large" onClick={() => setModal("child")}>
                <Plus size={18} /> Add your first child
              </button>
              <small><LockKeyhole size={15} /> Child accounts can view their own ledger but cannot change balances.</small>
            </div>
          ) : (
          <>
          <div className="account-heading">
            <div>
              <span className="section-kicker">{role === "parent" ? "Selected account" : "Your loan account"}</span>
              <h2>{selected.name}</h2>
              <p>{selected.purpose} · Opened {new Date(selected.entries[0]?.date ?? "2026-01-01").toLocaleDateString("en-US", { month: "long", year: "numeric" })}</p>
            </div>
            <div className="account-actions">
              {role === "child" && <>
                <a href={PAYPAL_PAYMENT_URL} target="_blank" rel="noopener noreferrer" className="button button-primary"><WalletCards size={17} /> Make a Payment</a>
                {initialAdmins[0]?.email && <a href={parentEmailUrl(initialAdmins[0].email, selected.name)} className="button button-soft"><Mail size={17} /> Email Parent</a>}
              </>}
              {role === "parent" && (
                <button className="button button-primary mobile-account-add" onClick={openAddEntry}>
                  <Plus size={17} /> Add entry
                </button>
              )}
              <button className="button button-soft" onClick={exportLedger}><Download size={17} /> Export</button>
              {role === "child" && !demoMode && (
                <Link href="/change-password" className="button button-soft">
                  <KeyRound size={17} /> Change password
                </Link>
              )}
              {role === "parent" && selected.email && <button className="button button-soft" onClick={() => setModal("balanceEmail")}><Mail size={17} /> Email balance</button>}
              {role === "parent" && <button className="button button-soft" onClick={() => setModal("rate")}><Settings size={17} /> Change APR</button>}
              {role === "parent" && <button className="button button-gold" onClick={() => setModal("interest")}><CircleDollarSign size={17} /> Calculate interest</button>}
            </div>
          </div>

          {role === "child" && <p>Sign in to PayPal and choose the recipient and amount. Confirm the recipient with your parent. Ask your parent to record the payment in your ledger. Email Parent opens an editable draft for payment updates, money requests, or questions.</p>}
          <div className="metric-grid">
            <article className="metric-card balance-card">
              <div className="metric-icon"><WalletCards size={21} /></div>
              <span>Current balance</span>
              <strong>{money.format(selectedBalance)}</strong>
              <small><ArrowDownLeft size={14} /> {money.format(Math.abs(selected.entries.filter((e) => e.type === "Payment").reduce((n, e) => n + e.amount, 0)))} repaid</small>
            </article>
            <article className="metric-card">
              <div className="metric-icon sage"><CircleDollarSign size={21} /></div>
              <span>APR interest rate</span>
              <strong>{selected.rate.toFixed(2)}% APR</strong>
              <small>Accrued daily at APR ÷ 365</small>
            </article>
            <article className="metric-card">
              <div className="metric-icon gold"><CalendarDays size={21} /></div>
              <span>Next interest posting</span>
              <strong>{new Date(`${interestPeriod.periodEnd}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</strong>
              {role === "parent"
                ? <button className="metric-edit" onClick={() => setModal("settings")}><Pencil size={12} /> Change posting day</button>
                : <small>Admin-selected monthly date</small>}
            </article>
            <article className="metric-card">
              <div className="metric-icon silver"><ReceiptText size={21} /></div>
              <span>Estimated next interest</span>
              <strong>{money.format(interestPeriod.calculation.total)}</strong>
              <small>Uses each dated balance interval</small>
            </article>
          </div>

          <div className="dashboard-grid">
            <article className={`panel ledger-panel ledger-view-${ledgerView}`} tabIndex={-1} aria-label="Account ledger">
              <div className="panel-header">
                <div><h3>Account ledger</h3><p>Every transaction and interest posting</p></div>
                <div className="ledger-header-actions">
                  <div className="ledger-view-toggle" role="group" aria-label="Transaction display">
                    <button
                      type="button"
                      className={ledgerView !== "table" ? "active" : ""}
                      onClick={() => setLedgerView("cards")}
                      aria-pressed={ledgerView !== "table"}
                    >
                      Cards
                    </button>
                    <button
                      type="button"
                      className={ledgerView === "table" ? "active" : ""}
                      onClick={() => setLedgerView("table")}
                      aria-pressed={ledgerView === "table"}
                    >
                      Ledger
                    </button>
                  </div>
                  <button className="icon-button" aria-label="Download account ledger" onClick={exportLedger}><MoreHorizontal /></button>
                </div>
              </div>
              {/* Desktop rows use the same payment/loan colors as mobile cards. */}
              <div className="ledger-table-wrap" role="region" aria-label="Account ledger table" tabIndex={0}>
                <table className="ledger-table">
                  <caption className="sr-only">Transactions for {selected.name}, with amounts and running balances</caption>
                  <thead><tr><th scope="col">Date</th><th scope="col">Details</th><th scope="col">Rate</th><th scope="col">Amount</th><th scope="col">Balance</th>{role === "parent" && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
                  <tbody>
                    {[...selectedLedger].reverse().map((entry) => (
                      <tr className={ledgerEntryClass(entry.type)} key={entry.id}>
                        <td>{new Date(`${entry.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                        <td>
                          <div className={`entry-icon ${entry.type.toLowerCase()}`}>
                            {entry.type === "Payment" ? <ArrowDownLeft /> : entry.type === "Interest" ? <CircleDollarSign /> : <ArrowUpRight />}
                          </div>
                          <span><strong>{entry.type}</strong><small>{entry.description}</small></span>
                        </td>
                        <td>{entry.rate ? `${entry.rate.toFixed(2)}%` : "—"}</td>
                        <td className={entry.amount < 0 ? "payment-amount" : ""}>{entry.type === "Rate change" ? "Rate only" : <>{entry.amount < 0 ? "−" : "+"}{money.format(Math.abs(entry.amount))}</>}</td>
                        <td><strong>{money.format(entry.balance)}</strong></td>
                        {role === "parent" && (
                          <td>
                            <div className="transaction-actions">
                              <button onClick={() => editEntry(entry)} aria-label={`Edit ${entry.description}`} title="Edit transaction"><Pencil size={14} /></button>
                              <button className="danger" onClick={() => removeEntry(entry)} aria-label={`Remove ${entry.description}`} title="Remove transaction"><Trash2 size={14} /></button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                    {!selectedLedger.length && <tr><td colSpan={role === "parent" ? 6 : 5} className="empty-cell">No ledger entries yet.</td></tr>}
                  </tbody>
                </table>
              </div>
              {/* Mobile cards replace the wide table while preserving its information. */}
              <div className="ledger-cards">
                {[...selectedLedger].reverse().map((entry) => (
                  <article className={`transaction-card ${ledgerEntryClass(entry.type)}`} key={entry.id}>
                    <div className="transaction-card-heading">
                      <div className={`entry-icon ${entry.type.toLowerCase()}`}>
                        {entry.type === "Payment" ? <ArrowDownLeft /> : entry.type === "Interest" ? <CircleDollarSign /> : <ArrowUpRight />}
                      </div>
                      <div>
                        <time dateTime={entry.date}>
                          {new Date(`${entry.date}T12:00:00`).toLocaleDateString("en-US", {
                            month: "long",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </time>
                        <strong>{entry.description}</strong>
                        <small>{entry.type}{entry.rate ? ` · ${entry.rate.toFixed(2)}% APR` : ""}</small>
                      </div>
                      {role === "parent" && (
                        <div className="transaction-card-actions">
                          <button onClick={() => editEntry(entry)} aria-label={`Edit ${entry.description}`}><Pencil size={16} /></button>
                          <button className="danger" onClick={() => removeEntry(entry)} aria-label={`Remove ${entry.description}`}><Trash2 size={16} /></button>
                        </div>
                      )}
                    </div>
                    <div className="transaction-card-values">
                      <span>
                        <small>Amount</small>
                        <strong className={entry.amount < 0 ? "payment-amount" : ""}>
                          {entry.type === "Rate change" ? "Rate only" : `${entry.amount < 0 ? "−" : "+"}${money.format(Math.abs(entry.amount))}`}
                        </strong>
                      </span>
                      <span>
                        <small>Balance</small>
                        <strong>{money.format(entry.balance)}</strong>
                      </span>
                    </div>
                  </article>
                ))}
                {!selectedLedger.length && <p className="empty-card-ledger">No ledger entries yet.</p>}
              </div>
              <div className="panel-footer"><span>Showing {selectedLedger.length} entries</span><button onClick={exportLedger}>Download full ledger</button></div>
            </article>

            <aside className="dashboard-side">
              <article className="panel payment-progress">
                <div className="panel-header"><div><h3>Loan snapshot</h3><p>Progress since opening</p></div></div>
                <div className="ring" style={{ "--progress": `${repaymentPercent}%` } as React.CSSProperties}>
                  <div><strong>{repaymentPercent}%</strong><span>repaid</span></div>
                </div>
                <div className="snapshot-row"><span>Original principal</span><strong>{money.format(selectedPrincipal)}</strong></div>
                <div className="snapshot-row"><span>Total payments</span><strong className="green">{money.format(selectedPayments)}</strong></div>
                <div className="snapshot-row"><span>Interest posted</span><strong>{money.format(selected.entries.filter(e => e.type === "Interest").reduce((n, e) => n + e.amount, 0))}</strong></div>
              </article>

              <article className="next-event">
                <div className="next-event-icon"><CalendarDays /></div>
                <div><span>Next scheduled event</span><strong>APR interest posting</strong><small>{displayDate(interestPeriod.periodEnd)}</small></div>
                <i>{daysUntil(interestPeriod.periodEnd)} days</i>
              </article>

              {role === "parent" && (
                <article className="portfolio-note">
                  <ShieldCheck size={20} />
                  <div><strong>Family portfolio</strong><span>{money.format(totalBalance)} outstanding across {children.length} accounts. {money.format(payments)} has been repaid.</span></div>
                </article>
              )}
            </aside>
          </div>
          </>
          )}
        </section>

        {!demoMode && (
          <footer className="app-footer">
            <span>© 2026 Family Loan Ledger <b>·</b> {workspaceName}</span>
            <nav aria-label="Account footer">
              <span>Signed in as {viewerName}</span>
              <Link href="/guide">User guide</Link>
              <Link href="/legal">Legal</Link>
              <Link href="/privacy">Privacy</Link>
            </nav>
          </footer>
        )}

        <nav className="mobile-bottom-nav" aria-label={role === "parent" ? "Parent navigation" : "Child navigation"}>
          {role === "parent" ? (
            <>
              <Link href="/"><House size={20} /><span>Home</span></Link>
              <button type="button" onClick={() => setMobileNav(true)}><Users size={20} /><span>Children</span></button>
              <button type="button" className="primary" onClick={openAddEntry} disabled={!children.length}><Plus size={22} /><span>Add entry</span></button>
              <button type="button" onClick={() => document.querySelector(".ledger-panel")?.scrollIntoView({ behavior: preferredScrollBehavior() })}><ReceiptText size={20} /><span>Activity</span></button>
              <button type="button" onClick={() => setMobileNav(true)}><UserPlus size={20} /><span>Account</span></button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: preferredScrollBehavior() })}><WalletCards size={20} /><span>Balance</span></button>
              <button type="button" onClick={() => document.querySelector(".ledger-panel")?.scrollIntoView({ behavior: preferredScrollBehavior() })}><ReceiptText size={20} /><span>Activity</span></button>
              <button type="button" onClick={exportLedger}><Download size={20} /><span>Statements</span></button>
              <button type="button" onClick={() => setMobileNav(true)}><UserPlus size={20} /><span>Account</span></button>
            </>
          )}
        </nav>
      </section>

      {modal === "entry" && (
        <Modal title={`Add entry for ${selected.name.split(" ")[0]}`} subtitle="Record a loan, payment, or adjustment." onClose={() => setModal(null)}>
          <form action={addEntry} className="modal-form">
            <div className="field-grid">
              <label>Entry type<select name="type" defaultValue="Payment"><option>Payment</option><option>Loan</option><option>Adjustment</option></select></label>
              <label>Effective date<input name="date" type="date" defaultValue={entryDate} required /></label>
            </div>
            <label>Amount<input name="amount" type="number" step="0.01" placeholder="500.00 or -500.00" required /><small className="field-help">For an adjustment, use a negative amount to reduce the balance—for example, −500 for a $500 gift.</small></label>
            <label>Description<input name="description" placeholder="Monthly payment" required /></label>
            <label>Annual interest rate (%)<input name="rate" type="number" min="0" step="0.001" defaultValue={selected.rate} /></label>
            <div className="modal-actions"><button type="button" className="button button-soft" onClick={() => setModal(null)}>Cancel</button><button className="button button-primary">Save entry</button></div>
          </form>
        </Modal>
      )}

      {modal === "edit" && editingEntry && (
        <Modal title="Edit transaction" subtitle="Correct this ledger line and recalculate every following balance." onClose={() => { setEditingEntry(null); setModal(null); }}>
          <form action={updateEntry} className="modal-form">
            <div className="field-grid">
              <label>Entry type<select name="type" defaultValue={editingEntry.type}><option>Payment</option><option>Loan</option><option>Interest</option><option>Adjustment</option></select></label>
              <label>Effective date<input name="date" type="date" defaultValue={editingEntry.date} required /></label>
            </div>
            <label>Amount<input name="amount" type="number" step="0.01" defaultValue={editingEntry.amount} required /><small className="field-help">Negative adjustments reduce the child’s balance; positive adjustments increase it.</small></label>
            <label>Description<input name="description" defaultValue={editingEntry.description} required /></label>
            <label>Annual interest rate (%)<input name="rate" type="number" min="0" step="0.001" defaultValue={editingEntry.rate ?? selected.rate} /></label>
            <div className="modal-actions"><button type="button" className="button button-soft" onClick={() => { setEditingEntry(null); setModal(null); }}>Cancel</button><button className="button button-primary">Save changes</button></div>
          </form>
        </Modal>
      )}

      {modal === "editRate" && editingEntry && (
        <Modal title="Edit APR change" subtitle="Correct the rate or its effective date. Interest calculations will follow the revised timeline." onClose={() => { setEditingEntry(null); setModal(null); }}>
          <form action={updateRateChange} className="modal-form">
            <div className="field-grid">
              <label>APR (%)<input name="apr" type="number" min="0" max="100" step="0.001" defaultValue={editingEntry.rate ?? selected.rate} required /></label>
              <label>Effective date<input name="effectiveDate" type="date" defaultValue={editingEntry.date} max={new Date().toLocaleDateString("en-CA")} required /></label>
            </div>
            <div className="invite-note"><CalendarDays size={16} /> Changing this date recalculates which balance periods use this APR. Earlier ledger history remains unchanged.</div>
            <div className="modal-actions">
              <button type="button" className="button button-danger" onClick={async () => {
                if (await removeEntry(editingEntry)) {
                  setEditingEntry(null);
                  setModal(null);
                }
              }}><Trash2 size={16} /> Remove rate change</button>
              <button type="button" className="button button-soft" onClick={() => { setEditingEntry(null); setModal(null); }}>Cancel</button>
              <button className="button button-primary">Save APR change</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "child" && (
        <Modal title="Add a child account" subtitle="Create a ledger with or without a child sign-in." onClose={() => setModal(null)}>
          <form action={addChild} className="modal-form">
            <label>Full name<input name="name" placeholder="Alex Bennett" required /></label>
            <ChildLoginFields demoMode={demoMode} />
            <label>Loan purpose<input name="purpose" placeholder="Home renovation" required /></label>
            <label>Annual interest rate (%)<input name="rate" type="number" min="0" step="0.001" defaultValue="3.75" required /></label>
            <div className="invite-note"><LockKeyhole size={16} /> With email, the child can sign in to view only their own account. Without email, show them the ledger from your parent account.</div>
            <div className="modal-actions"><button type="button" className="button button-soft" onClick={() => setModal(null)}>Cancel</button><button className="button button-primary">Create account</button></div>
          </form>
        </Modal>
      )}

      {modal === "editChild" && editingChild && (
        <Modal title="Edit child account" subtitle="Update the child's profile or issue a replacement temporary password." onClose={() => { setEditingChild(null); setModal("access"); }}>
          <form action={updateChildAccount} className="modal-form">
            <label>Full name<input name="name" defaultValue={editingChild.name} required /></label>
            <ChildLoginFields initialEmail={editingChild.email} demoMode={demoMode} />
            <label>Loan purpose<input name="purpose" defaultValue={editingChild.purpose} required /></label>
            <div className="modal-actions">
              <button type="button" className="button button-danger" onClick={() => removeChildAccount(editingChild)}><Trash2 size={16} /> Remove child</button>
              <button type="button" className="button button-soft" onClick={() => { setEditingChild(null); setModal("access"); }}>Cancel</button>
              <button className="button button-primary">Save child account</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "rate" && (
        <Modal title={`Change ${selected.name.split(" ")[0]}'s APR`} subtitle="Set a new annual percentage rate from a specific date forward." onClose={() => setModal(null)}>
          <form action={changeApr} className="modal-form">
            <div className="rate-preview">
              <span>Current account APR</span>
              <strong>{selected.rate.toFixed(3)}%</strong>
            </div>
            <div className="field-grid">
              <label>New APR (%)<input name="apr" type="number" min="0" max="100" step="0.001" defaultValue={selected.rate} required /></label>
              <label>Effective date<input name="effectiveDate" type="date" defaultValue={new Date().toLocaleDateString("en-CA")} max={new Date().toLocaleDateString("en-CA")} required /></label>
            </div>
            <div className="invite-note"><CalendarDays size={16} /> Existing history keeps its original rate. Every loan balance for this child uses the new APR beginning on the effective date.</div>
            <div className="modal-actions"><button type="button" className="button button-soft" onClick={() => setModal(null)}>Cancel</button><button className="button button-primary">Apply APR change</button></div>
          </form>
        </Modal>
      )}

      {modal === "access" && (
        <Modal title="Family access" subtitle="Manage full-access parents and read-only child accounts." onClose={() => setModal(null)}>
          <div className="access-list">
            <div className="access-section-title"><span>Family administrators ({admins.length}{maxParentAccounts === null ? "" : ` / ${maxParentAccounts}`})</span>{(maxParentAccounts === null || admins.length < maxParentAccounts) && <button onClick={() => setModal("coparent")}><UserPlus size={14} /> Add co-parent</button>}</div>
            {admins.map((admin) => (
              <div className="access-row admin-access" key={admin.id}>
                <i>{admin.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</i>
                <span><strong>{admin.name}{admin.isCurrent ? " (you)" : ""}</strong><small>{admin.email}</small></span>
                <div className="access-row-controls">
                  <b><ShieldCheck size={13} /> Full access</b>
                  {!admin.isCurrent && (
                    <div className="access-row-actions">
                      <button onClick={() => { setEditingAdmin(admin); setModal("editCoparent"); }} aria-label={`Edit ${admin.name}`}><Pencil size={14} /> Edit</button>
                      <button className="danger" onClick={() => removeCoParent(admin)} aria-label={`Remove ${admin.name}`}><Trash2 size={14} /> Remove</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div className="access-section-title child-access-title"><span>Child accounts ({children.length}{maxChildAccounts === null ? "" : ` / ${maxChildAccounts}`})</span></div>
            {children.map((child) => (
              <div className="access-row" key={child.id}>
                <i style={{ background: `${child.accent}22`, color: "var(--green-dark)" }}>{child.initials}</i>
                <span><strong>{child.name}</strong><small>{child.email || "No child sign-in · parent managed"}</small></span>
                <div className="access-row-controls">
                  <b><LockKeyhole size={13} /> {child.email ? "Read only" : "Parent managed"}</b>
                  <div className="access-row-actions">
                    <button onClick={() => { setEditingChild(child); setModal("editChild"); }} aria-label={`Edit ${child.name}`}><Pencil size={14} /> Edit</button>
                    <button className="danger" onClick={() => removeChildAccount(child)} aria-label={`Remove ${child.name}`}><Trash2 size={14} /> Remove</button>
                  </div>
                </div>
              </div>
            ))}
            {!children.length && <p className="empty-access">No child accounts have been created yet.</p>}
          </div>
          <div className="modal-actions"><button className="button button-soft" onClick={() => setModal(null)}>Close</button>{maxChildAccounts === null || children.length < maxChildAccounts ? <button className="button button-primary" onClick={() => setModal("child")}><UserPlus size={16} /> Add child</button> : !hasPaidFamily ? <Link className="button button-primary" href="/pricing">Upgrade to add children</Link> : <span className="empty-access">Plan limit reached</span>}</div>
        </Modal>
      )}

      {modal === "coparent" && (
        <Modal title="Add a co-parent" subtitle="Create another family administrator with the same loan-management permissions." onClose={() => setModal("access")}>
          <form action={addCoParent} className="modal-form">
            <label>Full name<input name="name" placeholder="Morgan Bennett" required /></label>
            <label>Email address<input name="email" type="email" placeholder="morgan@example.com" required /></label>
            <label>Temporary password<PasswordInput name="temporaryPassword" minLength={12} placeholder="12+ characters" required /></label>
            <div className="invite-note"><ShieldCheck size={16} /> This co-parent can add, edit, and remove transactions, create child accounts, change APRs, post interest, and manage family settings.</div>
            <div className="modal-actions"><button type="button" className="button button-soft" onClick={() => setModal("access")}>Back</button><button className="button button-primary">Create co-parent account</button></div>
          </form>
        </Modal>
      )}

      {modal === "editCoparent" && editingAdmin && (
        <Modal title="Edit co-parent" subtitle="Update this administrator's account or issue a replacement temporary password." onClose={() => { setEditingAdmin(null); setModal("access"); }}>
          <form action={updateCoParent} className="modal-form">
            <label>Full name<input name="name" defaultValue={editingAdmin.name} required /></label>
            <label>Email address<input name="email" type="email" defaultValue={editingAdmin.email} required /></label>
            <label>Replacement temporary password <small className="field-help">Optional. If entered, they must change it at their next sign-in.</small><PasswordInput name="temporaryPassword" minLength={12} placeholder="Leave blank to keep current password" /></label>
            <div className="modal-actions">
              <button type="button" className="button button-danger" onClick={() => removeCoParent(editingAdmin)}><Trash2 size={16} /> Remove co-parent</button>
              <button type="button" className="button button-soft" onClick={() => { setEditingAdmin(null); setModal("access"); }}>Cancel</button>
              <button className="button button-primary">Save co-parent</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "settings" && (
        <Modal title="Settings" subtitle="Choose your appearance and manage family preferences." onClose={() => setModal(null)}>
          <AppearanceSettings />
          {role === "parent" && <form action={saveSettings} className="modal-form">
            <label>Family workspace name<input name="familyName" defaultValue={workspaceName} required /></label>
            <label>Monthly interest posting day<input name="postingDay" type="number" min="1" max="28" defaultValue={postingDay} required /><small className="field-help">Choose day 1 through 28. Interest posts automatically to active loans on this day each month.</small></label>
            <div className="invite-note"><ShieldCheck size={16} /> These controls are available only to family administrators.</div>
            {!demoMode && <Link href="/change-password" className="text-link">Change my password</Link>}
            <div className="modal-actions"><button type="button" className="button button-soft" onClick={() => setModal(null)}>Cancel</button><button className="button button-primary">Save settings</button></div>
          </form>}
        </Modal>
      )}

      {modal === "interest" && (
        <Modal title="Calculate APR interest" subtitle={`Review the exact daily accrual for ${selected.name.split(" ")[0]}.`} onClose={() => setModal(null)}>
          <div className="interest-summary">
            <div><span>Current balance</span><strong>{money.format(selectedBalance)}</strong></div>
            <div><span>Annual percentage rate</span><strong>{selected.rate.toFixed(2)}% APR</strong></div>
            <div><span>Interest period</span><strong>{displayDate(interestPeriod.periodStart)} – {displayDate(interestPeriod.periodEnd)}</strong></div>
            <div><span>Dated balance intervals</span><strong>{interestPeriod.calculation.segments.length}</strong></div>
            <div className="interest-total"><span>APR interest to post</span><strong>{money.format(interestPeriod.calculation.total)}</strong></div>
          </div>
          <p className="calculation-note"><HandCoins size={17} /> Interest is APR ÷ 365 for each day. A loan starts accruing on its loan date; a payment or gift reduces the interest-bearing balance on its effective date, including partial months.</p>
          <div className="modal-actions"><button className="button button-soft" onClick={() => setModal(null)}>Reset</button><button className="button button-primary" disabled={interestPeriod.calculation.total <= 0} onClick={postInterest}>Calculate & post APR interest</button></div>
        </Modal>
      )}

      {modal === "balanceEmail" && (
        <Modal title={`Email ${selected.name.split(" ")[0]}'s balance`} subtitle="Send the current balance now or schedule a monthly reminder." onClose={() => setModal(null)}>
          <div className="balance-email-panel">
            <div className="balance-email-summary">
              <span>Recipient</span><strong>{selected.email}</strong>
              <span>Current balance</span><strong>{money.format(selectedBalance)}</strong>
              <span>Current rate</span><strong>{selected.rate.toFixed(3)}% APR</strong>
            </div>
            <div className="balance-email-now">
              <div><strong>Send now</strong><p>Email the balance shown above immediately.</p></div>
              <button className="button button-gold" onClick={sendCurrentBalance} disabled={sendingBalanceEmail}>
                <Mail size={16} /> {sendingBalanceEmail ? "Sending…" : "Send current balance"}
              </button>
            </div>
            <form action={saveBalanceReminder} className="modal-form balance-reminder-form">
              <label>
                Monthly reminder day
                <select name="reminderDay" defaultValue={selected.balanceReminderDay ?? ""}>
                  <option value="">Off — do not send automatically</option>
                  {Array.from({ length: 28 }, (_, index) => index + 1).map((day) => (
                    <option key={day} value={day}>Day {day} of every month</option>
                  ))}
                </select>
                <small className="field-help">Days 1–28 are available so the reminder can run every month.</small>
              </label>
              <div className="invite-note"><ShieldCheck size={16} /> Only this child receives the email. It contains their current balance and APR, not the full ledger.</div>
              <div className="modal-actions"><button type="button" className="button button-soft" onClick={() => setModal(null)}>Cancel</button><button className="button button-primary">Save reminder</button></div>
            </form>
          </div>
        </Modal>
      )}
    </main>
  );
}

function Modal({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) {
  const modalRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useModalFocus(modalRef, true, onClose);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={modalRef} className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1}>
        <div className="modal-header"><div><h2 id={titleId}>{title}</h2><p id={descriptionId}>{subtitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Close"><X /></button></div>
        {children}
      </section>
    </div>
  );
}
