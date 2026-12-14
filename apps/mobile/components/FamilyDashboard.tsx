import { useThemedStyles, useTheme } from "../theme";
import { useRef, useState } from "react";
import { Alert, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { calculateAprInterest } from "../../../lib/finance";
import type { Entry, HomeData } from "../types";
import { LedgerEntryEditor } from "./LedgerEntryEditor";
import familyLogo from "../assets/icon.png";
import { PAYPAL_PAYMENT_URL, parentEmailUrl } from "../../../lib/child-actions";

type Icon = React.ComponentProps<typeof Feather>["name"];
type Panel = "accounts" | "access" | "settings" | "rate" | "interest" | "email" | "child" | "parent" | "account" | "contact" | null;
type Props = {
  data: HomeData;
  apiUrl: string;
  refreshing: boolean;
  refresh: () => Promise<void>;
  request: (path: string, options?: RequestInit) => Promise<unknown>;
  onAddEntry: (accountId: string) => void;
  onPrivacy: () => void;
  onChangePassword: () => void;
  onBilling: () => void;
  onSignOut: () => void;
  recordActivity: () => void;
  banner?: React.ReactNode;
};
const green = "#317f37";
const ink = "#2d3948";
const serif = Platform.OS === "ios" ? "Georgia" : "serif";
function MenuItem({ icon, label, onPress, active = false }: { icon: Icon; label: string; onPress: () => void; active?: boolean }) {
  const s = useThemedStyles(lightStyles);
  const theme = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[s.menuItem, active && s.menuActive]}><Feather name={icon} size={19} color={theme.color(active ? green : "#718077")} /><Text style={[s.menuText, active && s.green]}>{label}</Text></Pressable>;
}
function BottomItem({ icon, label, onPress, active = false, primary = false }: { icon: Icon; label: string; onPress: () => void; active?: boolean; primary?: boolean }) {
  const s = useThemedStyles(lightStyles);
  const theme = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} style={[s.bottomItem, primary && s.primary]}><Feather name={icon} size={primary ? 25 : 21} color={primary ? "white" : theme.color(active ? green : "#7b8591")} /><Text style={[s.bottomLabel, active && s.green, primary && s.white]}>{label}</Text></Pressable>;
}
const money = (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function nextPosting(day: number) {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + (now.getDate() >= day ? 1 : 0), day, 12);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

export function FamilyDashboard(props: Props) {
  const s = useThemedStyles(lightStyles);
  const theme = useTheme();
  const { data, recordActivity } = props;
  const admin = data.viewer.role === "ADMIN";
  const { width, height } = useWindowDimensions();
  const [selectedId, setSelectedId] = useState(data.accounts[0]?.id);
  const [drawer, setDrawer] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [visibleCount, setVisibleCount] = useState(15);
  const [busy, setBusy] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [tab, setTab] = useState("Home");
  const scroll = useRef<ScrollViewInstance>(null);
  const ledgerY = useRef(0);
  const account = data.accounts.find((item) => item.id === selectedId) ?? data.accounts[0];
  const periodEnd = nextPosting(data.family.interestPostingDay);
  const eligible = account?.entries.filter((entry) => entry.date < periodEnd) ?? [];
  const periodStart = eligible.find((entry) => entry.type === "Interest")?.date ?? eligible.at(-1)?.date ?? periodEnd;
  const estimate = account ? calculateAprInterest(account.entries, account.annualRate, periodStart, periodEnd).total : 0;
  const repaid = account?.entries.filter((entry) => entry.type === "Payment").reduce((sum, entry) => sum + Math.abs(entry.amount), 0) ?? 0;

  function selectAccount(id: string) {
    setSelectedId(id);
    setVisibleCount(15);
    setDrawer(false);
    setPanel(null);
    setTab("Home");
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function openPanel(next: Panel) {
    setDrawer(false);
    setFields({ name: data.family.name, day: String(data.family.interestPostingDay), apr: String(account?.annualRate ?? 0), date: today(), periodEnd: today() });
    setPanel(next);
  }
  function openWebsite(path: string) {
    setDrawer(false);
    void Linking.openURL(`${props.apiUrl}${path}`).catch(() => Alert.alert("Unable to open page", "Please try again."));
  }
  function goActivity() {
    setDrawer(false);
    setTab("Activity");
    scroll.current?.scrollTo({ y: ledgerY.current, animated: true });
  }
  function addEntry() {
    setDrawer(false);
    if (account) props.onAddEntry(account.id);
    else openPanel("child");
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await action(); }
    catch (error) { Alert.alert("Unable to complete action", error instanceof Error ? error.message : "Please try again."); }
    finally { setBusy(false); }
  }
  async function savePanel() {
    await run(async () => {
      let path = "";
      let body: Record<string, unknown> = {};
      let method = "POST";
      if (panel === "settings") {
        path = "/api/family/settings"; method = "PATCH";
        body = { name: fields.name, interestPostingDay: Number(fields.day) };
      } else if (panel === "rate" && account) {
        path = `/api/accounts/${account.id}/rate`;
        body = { apr: Number(fields.apr), effectiveDate: fields.date };
      } else if (panel === "email" && account) {
        path = `/api/accounts/${account.id}/balance-email`;
      } else if (panel === "interest" && account) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.periodEnd) || fields.periodEnd <= periodStart) throw new Error("Choose an end date after the start of the interest period.");
        path = "/api/interest";
        body = { accountId: account.id, periodStart, periodEnd: fields.periodEnd };
      } else if (panel === "child" || panel === "parent") {
        path = panel === "child" ? "/api/children" : "/api/family/co-parents";
        body = { name: fields.memberName?.trim(), email: fields.email?.trim(), temporaryPassword: fields.temporaryPassword, annualRate: Number(fields.apr), relationship: "Child" };
      } else if (panel === "contact") {
        path = "/api/contact";
        body = { name: data.viewer.name, email: fields.email, subject: "Family Loan Ledger app", message: fields.message, website: "" };
      } else return;
      await props.request(path, { method, body: JSON.stringify(body) });
      if (panel !== "contact" && panel !== "email") await props.refresh();
      Alert.alert(panel === "email" ? "Balance email sent" : panel === "contact" ? "Message sent" : "Saved", panel === "email" ? "The current balance was emailed to this account’s saved email address." : "Your request was completed successfully.");
      setPanel(null);
    });
  }
  async function exportLedger() {
    if (!account) return;
    await run(async () => {
      if (!(await Sharing.isAvailableAsync())) throw new Error("File sharing is unavailable on this device.");
      const cell = (value: string | number) => `"${(typeof value === "number" ? String(value) : value.replace(/^[=+@\t\r-]/, "'$&")).replaceAll('"', '""')}"`;
      const rows = [["Date", "Type", "Description", "APR", "Amount", "Balance"], ...account.entries.map((entry) => [entry.date, entry.type, entry.description, entry.rate ?? "", entry.amount, entry.balance])];
      const file = new File(Paths.cache, `family-ledger-${account.id}.csv`);
      file.create({ overwrite: true });
      file.write(rows.map((row) => row.map(cell).join(",")).join("\r\n"));
      try { await Sharing.shareAsync(file.uri, { mimeType: "text/csv", UTI: "public.comma-separated-values-text", dialogTitle: "Export full ledger" }); }
      finally { if (file.exists) file.delete(); }
    });
  }
  function deleteEntry(entry: Entry) {
    if (!admin || busy) return;
    recordActivity();
    Alert.alert("Delete ledger entry?", `${entry.description || entry.type} · ${dateLabel(entry.date)}\n\nThis removes the entry from the ledger and recalculates the balance. Its audit record is retained.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete entry", style: "destructive", onPress: () => { void run(async () => {
        await props.request(`/api/transactions/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
        await props.refresh();
      }); } },
    ]);
  }
  function button(icon: Icon, label: string, action: () => void, tone: "primary" | "gold" | "soft" = "soft") {
    return <Pressable accessibilityRole="button" disabled={busy} onPress={action} style={[s.action, tone === "primary" && s.primary, tone === "gold" && s.gold]}><Feather name={icon} size={17} color={tone === "primary" ? "white" : theme.color(ink)} /><Text style={[s.actionLabel, tone === "primary" && s.white]}>{label}</Text></Pressable>;
  }
  function input(key: string, label: string, secure = false, numeric = false) {
    return <View key={key} style={s.field}><Text style={s.fieldLabel}>{label}</Text><TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel={label} style={s.input} value={fields[key] ?? ""} onChangeText={(value) => { recordActivity(); setFields((current) => ({ ...current, [key]: value })); }} secureTextEntry={secure} autoCapitalize="none" keyboardType={numeric ? "decimal-pad" : key === "email" ? "email-address" : "default"} multiline={key === "message"} /></View>;
  }
  const titles: Record<NonNullable<Panel>, string> = { accounts: "Family accounts", access: "Family access", settings: "Settings", rate: "Change APR", interest: "Calculate interest", email: "Email current balance", child: "Add a child account", parent: "Add a co-parent", account: "Your account", contact: "Contact Family Loan Ledger" };
  const greeting = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 18 ? "Good afternoon" : "Good evening";

  return <View style={s.root}>
    <View style={s.topbar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open navigation menu" onPress={() => setDrawer(true)} style={s.iconButton}><Feather name="menu" size={22} color={theme.color(ink)} /></Pressable>
      <Text style={s.greeting} numberOfLines={2}>{greeting}, {data.viewer.name.split(" ")[0]}</Text>
      {admin && <Pressable accessibilityRole="button" accessibilityLabel="Add entry" onPress={addEntry} style={[s.iconButton, s.primary]}><Feather name="plus" size={22} color="white" /></Pressable>}
    </View>
    {account && <View style={s.balanceBar}><View style={s.flex}><Text style={s.balanceCaption} numberOfLines={1}>{account.name.split(" ")[0]}’s current balance</Text><Text style={s.barAmount}>{money(account.balance)}</Text></View><View style={s.alignRight}><Text style={s.balanceCaption}>APR</Text><Text style={s.barApr}>{account.annualRate.toFixed(2)}%</Text></View></View>}
    <ScrollView ref={scroll} contentContainerStyle={s.page} refreshControl={<RefreshControl refreshing={props.refreshing} onRefresh={props.refresh} tintColor={green} />} onScrollBeginDrag={recordActivity} nestedScrollEnabled>
      {account ? <>
        <Text style={s.kicker}>{admin ? "Selected account" : "Your loan account"}</Text>
        <Text style={s.heading}>{account.name}</Text>
        <Text style={s.muted}>{data.family.name}</Text>
        <View style={s.actions}>
          {!admin && button("credit-card", "Make a Payment", () => { void Linking.openURL(PAYPAL_PAYMENT_URL).catch(() => Alert.alert("Unable to open PayPal", "Visit paypal.com in your browser to make a payment.")); }, "primary")}
          {!admin && data.family.parentEmail && button("mail", "Email Parent", () => { void Linking.openURL(parentEmailUrl(data.family.parentEmail!, account.name)).catch(() => Alert.alert("Unable to open email", `Set up an email app or email your parent at ${data.family.parentEmail}.`)); })}
          {admin && button("plus", "Add entry", addEntry, "primary")}
          {button("download", "Export", exportLedger)}
          {admin && account.email && button("mail", "Email balance", () => openPanel("email"))}
          {admin && button("settings", "Change APR", () => openPanel("rate"))}
          {admin && button("dollar-sign", "Calculate interest", () => openPanel("interest"), "gold")}
        </View>
        {!admin && <Text style={s.muted}>Sign in to PayPal and choose the recipient and amount. Confirm the recipient with your parent. Ask your parent to record the payment in your ledger. Email Parent opens an editable draft for payment updates, money requests, or questions.</Text>}
        <View style={s.metric}><View style={s.metricIcon}><Feather name="credit-card" color={theme.color(green)} size={22} /></View><View style={s.flex}><Text style={s.muted}>Current balance</Text><Text style={s.metricValue}>{money(account.balance)}</Text><Text style={s.metricNote}>{money(repaid)} repaid</Text></View></View>
        <View style={s.metric}><View style={s.metricIcon}><Feather name="dollar-sign" color={theme.color("#5caa69")} size={23} /></View><View style={s.flex}><Text style={s.muted}>APR interest rate</Text><Text style={s.metricValue}>{account.annualRate.toFixed(2)}% APR</Text><Text style={s.metricNote}>Accrued daily at APR ÷ 365</Text></View></View>
        <View style={s.metric}><View style={[s.metricIcon, s.goldIcon]}><Feather name="calendar" color={theme.color("#ac8c23")} size={22} /></View><View style={s.flex}><Text style={s.muted}>Next interest posting</Text><Text style={s.metricValue}>{dateLabel(periodEnd)}</Text>{admin ? <Pressable accessibilityRole="button" onPress={() => openPanel("settings")} style={s.inlineLink}><Feather name="edit-2" color={theme.color(green)} size={12} /><Text style={s.link}>Change posting day</Text></Pressable> : <Text style={s.metricNote}>Admin-selected monthly date</Text>}</View></View>
        <View style={s.metric}><View style={[s.metricIcon, s.silverIcon]}><Feather name="file-text" color={theme.color("#74808d")} size={22} /></View><View style={s.flex}><Text style={s.muted}>Estimated next interest</Text><Text style={s.metricValue}>{money(estimate)}</Text><Text style={s.metricNote}>Uses each dated balance interval</Text></View></View>
        <View style={s.ledger} onLayout={(event) => { ledgerY.current = event.nativeEvent.layout.y; }}>
          <View style={s.ledgerHeader}><Text style={s.sectionTitle}>Account ledger</Text><Text style={s.muted}>Latest entries first · scroll inside to see older entries</Text></View>
          <ScrollView key={account.id} style={{ height: Math.min(520, Math.max(260, height * 0.52)) }} contentContainerStyle={s.ledgerContent} nestedScrollEnabled showsVerticalScrollIndicator persistentScrollbar onScrollBeginDrag={recordActivity} scrollEventThrottle={100} onScroll={({ nativeEvent }) => {
            if (nativeEvent.contentOffset.y > 0 && nativeEvent.contentOffset.y + nativeEvent.layoutMeasurement.height >= nativeEvent.contentSize.height - 80) setVisibleCount((count) => Math.min(count + 15, account.entries.length));
          }}>
            {account.entries.slice(0, visibleCount).map((entry) => <View key={entry.id} style={[s.entry, entry.type === "Payment" && s.payment, entry.type === "Loan" && s.loan]}>
              <View style={s.entryTop}><View style={s.flex}><Text style={s.entryType}>{entry.type}</Text><Text style={s.muted}>{dateLabel(entry.date)}</Text></View><Text style={[s.entryAmount, entry.amount < 0 && s.green]}>{entry.type === "Rate change" ? "Rate only" : `${entry.amount < 0 ? "−" : "+"}${money(Math.abs(entry.amount))}`}</Text></View>
              <Text style={s.description}>{entry.description || entry.type}</Text><View style={s.entryBottom}><Text style={s.muted}>{entry.rate !== null ? `${entry.rate.toFixed(2)}% APR` : entry.type}</Text><Text style={s.muted}>Balance <Text style={s.balanceText}>{money(entry.balance)}</Text></Text></View>
              {admin && <View style={s.entryActions}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${entry.description || entry.type} on ${entry.date}`} disabled={busy} onPress={() => { recordActivity(); setEditingEntry(entry); }} style={[s.entryAction, busy && s.disabled]}><Feather name="edit-2" size={15} color={theme.color(green)} /><Text style={s.link}>Edit</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${entry.description || entry.type} on ${entry.date}`} disabled={busy} onPress={() => deleteEntry(entry)} style={[s.entryAction, busy && s.disabled]}><Feather name="trash-2" size={15} color={theme.color("#a33030")} /><Text style={s.deleteLabel}>Delete</Text></Pressable>
              </View>}
            </View>)}
            {!account.entries.length && <Text style={s.empty}>No transactions yet.</Text>}
            <View style={s.listFooter}><Text style={s.muted}>Showing {Math.min(visibleCount, account.entries.length)} of {account.entries.length} entries</Text>{visibleCount < account.entries.length ? <Pressable accessibilityRole="button" onPress={() => setVisibleCount((count) => Math.min(count + 15, account.entries.length))} style={s.loadMore}><Text style={s.link}>Load 15 older entries ↓</Text></Pressable> : account.entries.length > 0 && <Text style={s.metricNote}>You’ve reached the oldest entry.</Text>}</View>
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={exportLedger} disabled={busy} style={s.exportFooter}><Text style={s.link}>Download full ledger</Text><Feather name="download" size={15} color={theme.color(green)} /></Pressable>
        </View>
      </> : <View style={s.emptyState}><Text style={s.heading}>Your family starts here</Text><Text style={s.description}>Add a child account to start your first family ledger.</Text>{admin && button("plus", "Add child account", () => openPanel("child"), "primary")}</View>}
      <Text style={s.copyright}>Copyright 2026 JR Studios, LLC</Text>
    </ScrollView>
    {props.banner}
    <View style={s.bottomBar}>
      <BottomItem icon="home" label="Home" active={tab === "Home"} onPress={() => { setTab("Home"); scroll.current?.scrollTo({ y: 0, animated: true }); }} />
      <BottomItem icon="users" label={admin ? "Children" : "Accounts"} active={tab === "Children"} onPress={() => { setTab("Children"); openPanel("accounts"); }} />
      {admin && <BottomItem icon="plus" label="Add entry" primary onPress={addEntry} />}
      <BottomItem icon="file-text" label="Activity" active={tab === "Activity"} onPress={goActivity} />
      <BottomItem icon="user" label="Account" active={tab === "Account"} onPress={() => { setTab("Account"); openPanel("account"); }} />
    </View>

    {admin && editingEntry && account && <LedgerEntryEditor key={editingEntry.id} entry={editingEntry} accountName={account.name} annualRate={account.annualRate} request={props.request} onSaved={props.refresh} onClose={() => setEditingEntry(null)} recordActivity={recordActivity} />}

    <Modal visible={drawer} transparent animationType="fade" onRequestClose={() => setDrawer(false)}>
      <SafeAreaProvider><View style={s.drawerOverlay}><Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close navigation menu" onPress={() => setDrawer(false)} /><SafeAreaView style={[s.drawer, { width: Math.min(340, width * 0.84) }]} onTouchStartCapture={recordActivity}>
        <View style={s.drawerBrand}><Image source={familyLogo} alt="" style={s.logo} /><Text style={s.brand}>Family Loan{`\n`}Ledger</Text><Pressable accessibilityRole="button" accessibilityLabel="Close navigation menu" onPress={() => setDrawer(false)} style={s.iconButton}><Feather name="x" size={21} color={theme.color(ink)} /></Pressable></View>
        <ScrollView contentContainerStyle={s.drawerContent} onScrollBeginDrag={recordActivity}>
          <Text style={s.menuLabel}>Workspace</Text>
          <MenuItem icon="grid" label="Overview" onPress={() => { setDrawer(false); setTab("Home"); scroll.current?.scrollTo({ y: 0, animated: true }); }} active={tab === "Home"} />
          <MenuItem icon="home" label="Home page" onPress={() => openWebsite("/")} />
          <MenuItem icon="file-text" label="All transactions" onPress={goActivity} />
          {admin && <MenuItem icon="users" label="Family access" onPress={() => openPanel("access")} />}
          <MenuItem icon="settings" label="Settings" onPress={() => openPanel("settings")} />
          {admin && <MenuItem icon="credit-card" label="Plans & billing" onPress={() => Platform.OS === "android" ? props.onBilling() : openWebsite("/pricing")} />}
          <Text style={s.menuLabel}>Help</Text>
          <MenuItem icon="message-circle" label="Contact Family Loan Ledger" onPress={() => openPanel("contact")} />
          <Text style={s.menuLabel}>Account</Text>
          <MenuItem icon="key" label="Change password" onPress={() => { setDrawer(false); props.onChangePassword(); }} />
          <MenuItem icon="book-open" label="User guide" onPress={() => openWebsite("/guide")} />
          <MenuItem icon="shield" label="Legal" onPress={() => openWebsite("/legal")} />
          <MenuItem icon="lock" label="Privacy" onPress={() => openWebsite("/privacy")} />
          <View style={s.divider} /><View style={s.labelRow}><Text style={s.menuLabel}>Family accounts</Text>{admin && <Pressable accessibilityRole="button" accessibilityLabel="Add child account" onPress={() => openPanel("child")} style={s.smallIcon}><Feather name="plus" size={19} color={theme.color(green)} /></Pressable>}</View>
          {data.accounts.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === account?.id }} onPress={() => selectAccount(item.id)} style={[s.accountItem, item.id === account?.id && s.menuActive]}><View style={s.initials}><Text style={s.initialsText}>{item.name.split(" ").map((word) => word[0]).join("").slice(0, 2).toUpperCase()}</Text></View><View style={s.flex}><Text style={s.accountName}>{item.name}</Text><Text style={s.muted}>{money(item.balance)}</Text></View></Pressable>)}
          {!data.accounts.length && <Text style={s.empty}>No family accounts yet.</Text>}
          <View style={s.divider} /><Text style={s.accountName}>{data.viewer.name}</Text><Text style={s.muted}>{admin ? "Family administrator" : "Read-only member"}</Text><MenuItem icon="log-out" label="Sign out" onPress={() => { setDrawer(false); props.onSignOut(); }} />
        </ScrollView>
      </SafeAreaView></View></SafeAreaProvider>
    </Modal>

    <Modal visible={panel !== null} animationType="slide" onRequestClose={() => { if (!busy) setPanel(null); }}>
      <SafeAreaProvider><SafeAreaView style={s.panelSafe} onTouchStartCapture={recordActivity}><View style={s.panelHeader}><Text style={s.sectionTitle}>{panel ? titles[panel] : ""}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close panel" disabled={busy} onPress={() => setPanel(null)} style={s.iconButton}><Feather name="x" size={22} color={theme.color(ink)} /></Pressable></View><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}><ScrollView contentContainerStyle={s.panelContent} keyboardShouldPersistTaps="handled" onScrollBeginDrag={recordActivity}>
        {(panel === "accounts" || panel === "access") && <><Text style={s.description}>Choose a family account to view its ledger.</Text>{data.accounts.map((item) => <Pressable accessibilityRole="button" key={item.id} onPress={() => selectAccount(item.id)} style={s.metric}><Feather name="user" size={22} color={theme.color(green)} /><View style={s.flex}><Text style={s.accountName}>{item.name}</Text><Text style={s.muted}>{money(item.balance)} · {item.annualRate.toFixed(2)}% APR</Text></View><Feather name="chevron-right" size={20} color={theme.color(green)} /></Pressable>)}{admin && button("plus", "Add child account", () => openPanel("child"), "primary")}{panel === "access" && admin && <>{button("user-plus", "Add co-parent", () => openPanel("parent"))}<Text style={s.description}>Child accounts have read-only access. Co-parents have family administrator access. To edit or remove existing members, open Family access on the website.</Text>{button("external-link", "Open family access website", () => openWebsite("/dashboard"))}</>}</>}
        {panel === "account" && <><Text style={s.heading}>{data.viewer.name}</Text><Text style={s.description}>{admin ? "Family administrator" : "Read-only member"} · {data.family.name}</Text><MenuItem icon="settings" label="Settings" onPress={() => openPanel("settings")} /><MenuItem icon="key" label="Change password" onPress={() => { setPanel(null); props.onChangePassword(); }} /><MenuItem icon="shield" label="Account & privacy" onPress={() => { setPanel(null); props.onPrivacy(); }} /><MenuItem icon="book-open" label="User guide" onPress={() => openWebsite("/guide")} /><MenuItem icon="log-out" label="Sign out" onPress={() => { setPanel(null); props.onSignOut(); }} /></>}
        {panel === "settings" && <>
          <Text style={s.sectionTitle}>Appearance</Text>
          <Text style={s.description}>Choose how the app looks. Your choice is saved on this device.</Text>
          <View style={s.actions}>{(["light", "dark"] as const).map((mode) => <Pressable key={mode} accessibilityRole="radio" accessibilityLabel={mode === "light" ? "Light mode" : "Dark mode"} accessibilityState={{ checked: theme.mode === mode }} onPress={() => { recordActivity(); theme.setMode(mode); }} style={[s.action, theme.mode === mode && s.menuActive]}><Feather name={mode === "light" ? "sun" : "moon"} size={20} color={theme.color(green)} /><Text style={s.actionLabel}>{mode === "light" ? "Light mode" : "Dark mode"}{theme.mode === mode ? " ✓" : ""}</Text></Pressable>)}</View>
          {admin && <>{input("name", "Family workspace name")}{input("day", "Monthly interest posting day (1–28)", false, true)}</>}
        </>}
        {panel === "rate" && <><Text style={s.description}>Set an effective-dated APR for {account?.name}.</Text>{input("apr", "Annual percentage rate (%)", false, true)}{input("date", "Effective date (YYYY-MM-DD)")}</>}
        {panel === "interest" && <><Text style={s.description}>Interest starts after the latest posting or the first transaction. Review the period before posting a new interest entry.</Text><Text style={s.fieldLabel}>Period starts {dateLabel(periodStart)}</Text>{input("periodEnd", "Period end (YYYY-MM-DD)")}<Text style={s.metricValue}>{account && /^\d{4}-\d{2}-\d{2}$/.test(fields.periodEnd ?? "") ? money(calculateAprInterest(account.entries, account.annualRate, periodStart, fields.periodEnd).total) : "—"}</Text><Text style={s.description}>Posting adds interest to the ledger balance.</Text></>}
        {panel === "email" && <><Text style={s.description}>Send {account?.name}’s current balance of {money(account?.balance ?? 0)} to the email address saved on this account.</Text><Text style={s.muted}>Only this account’s balance and APR are included.</Text></>}
        {(panel === "child" || panel === "parent") && <>{input("memberName", "Full name")}{input("email", panel === "child" ? "Email address (optional)" : "Email address")}{(panel === "parent" || fields.email?.trim()) && input("temporaryPassword", "Temporary password (12+ characters)", true)}{panel === "child" && input("apr", "Annual percentage rate (%)", false, true)}<Text style={s.description}>{panel === "child" && !fields.email?.trim() ? "No email needed. You manage this ledger and can show it to your child from your account." : "They’ll change their temporary password on first sign-in."} Your plan’s account limits apply.</Text></>}
        {panel === "contact" && <>{input("email", "Your email address")}{input("message", "Message (20–5,000 characters)")}</>}
        {panel && !["accounts", "access", "account"].includes(panel) && (panel !== "settings" || admin) && <Pressable accessibilityRole="button" disabled={busy} onPress={savePanel} style={[s.submit, busy && s.disabled]}><Text style={s.submitText}>{busy ? "Please wait…" : panel === "email" ? "Send balance email" : panel === "interest" ? "Post interest" : panel === "contact" ? "Send message" : "Save changes"}</Text></Pressable>}
      </ScrollView></KeyboardAvoidingView></SafeAreaView></SafeAreaProvider>
    </Modal>
  </View>;
}

const lightStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f6f8f7" }, flex: { flex: 1 }, green: { color: green }, white: { color: "white" },
  topbar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "white" },
  iconButton: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, borderColor: "#e1e6e8", alignItems: "center", justifyContent: "center" },
  greeting: { flex: 1, fontFamily: serif, fontSize: 18, fontWeight: "700", color: ink },
  primary: { backgroundColor: green, borderColor: green }, gold: { backgroundColor: "#d1ae40", borderColor: "#d1ae40" },
  balanceBar: { backgroundColor: "#2d4136", paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12 },
  balanceCaption: { color: "#c9d4cd", fontSize: 10, marginBottom: 3 }, barAmount: { color: "white", fontSize: 18, fontWeight: "800" }, barApr: { color: "#8dce91", fontSize: 15, fontWeight: "700" }, alignRight: { alignItems: "flex-end" },
  page: { padding: 16, paddingBottom: 26 }, kicker: { textTransform: "uppercase", letterSpacing: 1.5, color: green, fontSize: 11, fontWeight: "700", marginTop: 10, marginBottom: 4 },
  heading: { fontFamily: serif, fontSize: 29, lineHeight: 35, fontWeight: "700", color: ink, marginBottom: 6 }, muted: { fontSize: 11, lineHeight: 17, color: "#7b8999" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 19, marginBottom: 23 },
  action: { minHeight: 46, minWidth: 136, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, borderColor: "#dfe5e3", borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 2 }, actionLabel: { color: ink, fontWeight: "600", fontSize: 12 },
  metric: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: "white", borderWidth: 1, borderColor: "#dfe5ea", borderRadius: 17, padding: 19, marginBottom: 12, minHeight: 100 },
  metricIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "#eaf3eb", alignItems: "center", justifyContent: "center" }, goldIcon: { backgroundColor: "#f7f3e6" }, silverIcon: { backgroundColor: "#eef1f3" },
  metricValue: { fontSize: 23, color: ink, fontWeight: "700", marginVertical: 3 }, metricNote: { color: "#859292", fontSize: 10, lineHeight: 16, marginTop: 3 }, inlineLink: { flexDirection: "row", alignItems: "center", gap: 5, paddingTop: 5, minHeight: 28 }, link: { color: green, fontSize: 12, fontWeight: "600" },
  ledger: { backgroundColor: "white", borderWidth: 1, borderColor: "#dfe5ea", borderRadius: 17, marginTop: 9, overflow: "hidden" }, ledgerHeader: { padding: 17, borderBottomWidth: 1, borderColor: "#e5e9ec", gap: 5 }, sectionTitle: { fontSize: 18, color: ink, fontWeight: "700", flexShrink: 1 }, ledgerContent: { padding: 12 },
  entryActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, borderTopWidth: 1, borderTopColor: "#dfe5e3", marginTop: 12, paddingTop: 5 }, entryAction: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 44, minWidth: 80, paddingHorizontal: 10 }, deleteLabel: { color: "#a33030", fontSize: 12, fontWeight: "600" },
  entry: { backgroundColor: "white", borderWidth: 1, borderColor: "#e5e9ec", borderRadius: 12, padding: 13, marginBottom: 9 }, payment: { backgroundColor: "#eaf5ff", borderColor: "#cfe4f7" }, loan: { backgroundColor: "#fff0f0", borderColor: "#f1d0d0" }, entryTop: { flexDirection: "row", alignItems: "center", gap: 8 }, entryType: { fontSize: 13, color: ink, fontWeight: "700", marginBottom: 3 }, entryAmount: { fontSize: 15, color: ink, fontWeight: "700" }, description: { fontSize: 13, color: "#718096", lineHeight: 21, marginVertical: 11 }, entryBottom: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 5 }, balanceText: { color: ink, fontWeight: "700" }, listFooter: { alignItems: "center", padding: 10 }, loadMore: { padding: 14 }, exportFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderColor: "#e5e9ec", padding: 17 },
  copyright: { fontSize: 10, color: "#85928d", textAlign: "center", marginTop: 28 }, bottomBar: { flexDirection: "row", paddingHorizontal: 6, paddingVertical: 6, gap: 3, backgroundColor: "white", borderTopWidth: 1, borderColor: "#e0e6eb" }, bottomItem: { flex: 1, minHeight: 54, borderRadius: 12, paddingVertical: 6, alignItems: "center", justifyContent: "center", gap: 3 }, bottomLabel: { color: "#7b8591", fontSize: 9, fontWeight: "600", textAlign: "center" },
  drawerOverlay: { flex: 1, backgroundColor: "rgba(27,48,35,0.42)" }, drawer: { height: "100%", backgroundColor: "white" }, drawerBrand: { flexDirection: "row", alignItems: "center", padding: 16, gap: 9 }, logo: { height: 40, width: 40, borderRadius: 12 }, brand: { color: "#172d3e", fontSize: 18, fontWeight: "700", flex: 1 }, drawerContent: { paddingHorizontal: 16, paddingBottom: 24 }, menuLabel: { color: "#8a969c", textTransform: "uppercase", fontSize: 9, letterSpacing: 1, marginTop: 16, marginBottom: 9 }, menuItem: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 47, paddingHorizontal: 12, borderRadius: 10 }, menuText: { color: "#586f79", fontSize: 13, flexShrink: 1 }, menuActive: { backgroundColor: "#edf5ef" }, divider: { height: 1, backgroundColor: "#e2e7ec", marginVertical: 18 }, labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, smallIcon: { padding: 12 }, accountItem: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, minHeight: 62, marginBottom: 5 }, initials: { width: 36, height: 36, borderRadius: 10, backgroundColor: "#dfede0", alignItems: "center", justifyContent: "center" }, initialsText: { color: green, fontSize: 11, fontWeight: "700" }, accountName: { color: ink, fontSize: 13, fontWeight: "600" },
  panelSafe: { flex: 1, backgroundColor: "#f6f8f7", paddingTop: 8, paddingBottom: 8 }, panelHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 14, padding: 16, borderBottomWidth: 1, borderColor: "#dfe5ea" }, panelContent: { padding: 20, paddingBottom: 40 }, field: { marginBottom: 16 }, fieldLabel: { color: ink, fontSize: 13, fontWeight: "600", marginBottom: 8 }, input: { borderWidth: 1, borderColor: "#dce3e9", backgroundColor: "white", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, minHeight: 48, fontSize: 15, color: ink }, submit: { backgroundColor: green, minHeight: 50, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 16 }, submitText: { color: "white", fontSize: 14, fontWeight: "700" }, disabled: { opacity: 0.5 }, empty: { color: "#718096", padding: 18, textAlign: "center", fontSize: 13 }, emptyState: { paddingVertical: 32 },
});
