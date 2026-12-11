import { useThemedStyles, useTheme, ThemeProvider } from "./theme";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  ActivityIndicator,
  Alert,
  Linking,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from "react-native-safe-area-context";
import { FreePlanBanner } from "./components/FreePlanBanner";
import { FamilyDashboard } from "./components/FamilyDashboard";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { AndroidBillingScreen } from "./components/AndroidBillingScreen";
import { FreeRegistrationScreen } from "./components/FreeRegistrationScreen";
import type { HomeData } from "./types";

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "https://familyloanledger.com").replace(/\/$/, "");
const TOKEN_KEY = "kinledger.session";
const PASSWORD_CHANGE_KEY = "kinledger.mustChangePassword";
const LAST_ACTIVITY_KEY = "kinledger.lastActivity";
const GREEN = "#215c43";
const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
const WARNING_BEFORE_MS = 60 * 1000;

function todayDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

type NewEntryType = "LOAN" | "PAYMENT" | "ADJUSTMENT";

async function api<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-KinLedger-Client": "native",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "Something went wrong. Please try again.");
  return body as T;
}

export default function App() {
  return <ThemeProvider><ThemedApp /></ThemeProvider>;
}

function ThemedApp() {
  const styles = useThemedStyles(lightStyles);
  const theme = useTheme();
  const [token, setToken] = useState<string | null>(null);
  const [restoringSession, setRestoringSession] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [passwordChangeRequested, setPasswordChangeRequested] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [showBilling, setShowBilling] = useState(false);
  const [data, setData] = useState<HomeData | null>(null);
  const [entryAccount, setEntryAccount] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<NewEntryType>("LOAN");
  const [entryAmount, setEntryAmount] = useState("");
  const [entryDescription, setEntryDescription] = useState("");
  const [entryDate, setEntryDate] = useState(todayDate());
  const [showDeletion, setShowDeletion] = useState(false);
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deletionConfirmation, setDeletionConfirmation] = useState("");
  const [deletionMessage, setDeletionMessage] = useState("");
  const [hasPendingDeletionRequest, setHasPendingDeletionRequest] = useState(false);
  const [deletionComplete, setDeletionComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [idleWarning, setIdleWarning] = useState(false);
  const [idleRemainingMs, setIdleRemainingMs] = useState(IDLE_TIMEOUT_MS);
  const lastActivityAt = useRef(0);
  const idleSignOutStarted = useRef(false);

  const recordActivity = useCallback(() => {
    lastActivityAt.current = Date.now();
    idleSignOutStarted.current = false;
    void SecureStore.setItemAsync(LAST_ACTIVITY_KEY, String(lastActivityAt.current));
    setIdleRemainingMs(IDLE_TIMEOUT_MS);
    setIdleWarning(false);
  }, []);

  const loadHome = useCallback(async (activeToken: string) => {
    const result = await api<HomeData>("/api/mobile/home", {}, activeToken);
    setData(result);
  }, []);

  const signOut = useCallback(async () => {
    try {
      if (token) await api("/api/auth/logout", { method: "POST" }, token);
    } catch {
      // Clear local credentials even if the server cannot be reached; the token still expires within 24 hours.
    } finally {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(PASSWORD_CHANGE_KEY);
      await SecureStore.deleteItemAsync(LAST_ACTIVITY_KEY);
      setToken(null);
      setData(null);
      setMustChangePassword(false);
      setPasswordChangeRequested(false);
      setShowSignIn(false);
      setShowRegister(false);
      setShowBilling(false);
      setShowDeletion(false);
      setEntryAccount(null);
      setPassword("");
      setNewPassword("");
    }
  }, [token]);

  useEffect(() => {
    Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY),
      SecureStore.getItemAsync(PASSWORD_CHANGE_KEY),
      SecureStore.getItemAsync(LAST_ACTIVITY_KEY),
    ])
      .then(([savedToken, savedPasswordChange, savedLastActivity]) => {
        if (!savedToken) return;
        lastActivityAt.current = Number(savedLastActivity) || Date.now();
        setToken(savedToken);
        if (savedPasswordChange === "true") {
          setMustChangePassword(true);
          return;
        }
        return loadHome(savedToken).catch(async () => {
          await SecureStore.deleteItemAsync(TOKEN_KEY);
          await SecureStore.deleteItemAsync(PASSWORD_CHANGE_KEY);
          await SecureStore.deleteItemAsync(LAST_ACTIVITY_KEY);
          setToken(null);
        });
      })
      .catch(() => setToken(null))
      .finally(() => setRestoringSession(false));
  }, [loadHome]);

  useEffect(() => {
    if (!token) return;
    const checkIdle = () => {
      const remaining = IDLE_TIMEOUT_MS - (Date.now() - lastActivityAt.current);
      setIdleRemainingMs(Math.max(0, remaining));
      if (remaining <= 0) {
        setIdleWarning(false);
        if (!idleSignOutStarted.current) {
          idleSignOutStarted.current = true;
          void signOut();
        }
      } else {
        setIdleWarning(remaining <= WARNING_BEFORE_MS);
      }
    };
    const interval = setInterval(checkIdle, 1000);
    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active") checkIdle();
    });
    checkIdle();
    return () => {
      clearInterval(interval);
      appStateSubscription.remove();
    };
  }, [token, signOut]);

  const trackTextInput = (update: (value: string) => void) => (value: string) => {
    recordActivity();
    update(value);
  };

  useEffect(() => {
    if (!showDeletion || !token) return;
    api<{ requests: { id: string; status: string }[] }>("/api/account/deletion-request", {}, token)
      .then(({ requests }) => setHasPendingDeletionRequest(requests.some((item) => item.status === "PENDING")))
      .catch(() => setHasPendingDeletionRequest(false));
  }, [showDeletion, token]);

  async function signIn() {
    setBusy(true);
    try {
      const result = await api<{ token: string; role: string; mustChangePassword: boolean }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (result.role === "SUPER_USER") {
        Alert.alert("Use the web console", "Super-user accounts are managed on the Family Loan Ledger website.");
        setBusy(false);
        return;
      }
      await SecureStore.setItemAsync(TOKEN_KEY, result.token);
      await SecureStore.setItemAsync(PASSWORD_CHANGE_KEY, String(result.mustChangePassword));
      lastActivityAt.current = Date.now();
      await SecureStore.setItemAsync(LAST_ACTIVITY_KEY, String(lastActivityAt.current));
      setToken(result.token);
      setMustChangePassword(result.mustChangePassword);
      setPassword("");
      if (!result.mustChangePassword) await loadHome(result.token);
    } catch (error) {
      Alert.alert("Unable to sign in", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function updatePassword() {
    setBusy(true);
    try {
      const result = await api<{ token?: string }>(
        "/api/auth/change-password",
        { method: "POST", body: JSON.stringify({ currentPassword: password, newPassword }) },
        token ?? undefined,
      );
      if (result.token) {
        await SecureStore.setItemAsync(TOKEN_KEY, result.token);
        await SecureStore.deleteItemAsync(PASSWORD_CHANGE_KEY);
        setToken(result.token);
        await loadHome(result.token);
      }
      setMustChangePassword(false);
      setPasswordChangeRequested(false);
      setPassword("");
      setNewPassword("");
    } catch (error) {
      Alert.alert("Unable to change password", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    if (!token) return;
    setRefreshing(true);
    try {
      await loadHome(token);
    } catch (error) {
      Alert.alert("Unable to refresh", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setRefreshing(false);
    }
  }

  async function saveEntry(accountId: string) {
    const amount = Number(entryAmount);
    const invalidAmount = !Number.isFinite(amount) || amount === 0 || (entryType !== "ADJUSTMENT" && amount < 0);
    const parsedDate = new Date(`${entryDate}T12:00:00Z`);
    const invalidDate = !/^\d{4}-\d{2}-\d{2}$/.test(entryDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== entryDate;
    if (invalidAmount || invalidDate || !entryDescription.trim()) {
      Alert.alert("Check the entry", "Enter a valid date, description, and non-zero amount. Adjustments may be negative.");
      return;
    }
    setBusy(true);
    try {
      await api(
        "/api/transactions",
        {
          method: "POST",
          body: JSON.stringify({
            accountId,
            type: entryType,
            amount,
            description: entryDescription.trim(),
            effectiveAt: entryDate,
          }),
        },
        token ?? undefined,
      );
      setEntryAccount(null);
      setEntryAmount("");
      setEntryDescription("");
      await loadHome(token!);
    } catch (error) {
      Alert.alert("Unable to save entry", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function requestDeletion() {
    if (!token || !deletionPassword || deletionConfirmation !== "DELETE") {
      Alert.alert("Confirm account deletion", "Enter your password and type DELETE to confirm.");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ status: "PENDING" | "COMPLETED"; message: string }>(
        "/api/account/deletion-request",
        { method: "POST", body: JSON.stringify({ password: deletionPassword, confirmation: deletionConfirmation }) },
        token,
      );
      setDeletionPassword("");
      setDeletionConfirmation("");
      if (result.status === "COMPLETED") {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
        await SecureStore.deleteItemAsync(PASSWORD_CHANGE_KEY);
        setToken(null);
        setData(null);
        setDeletionComplete(true);
      } else {
        setDeletionMessage(result.message);
        setHasPendingDeletionRequest(true);
      }
    } catch (error) {
      Alert.alert("Unable to delete account", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelDeletionRequest() {
    if (!token) return;
    setBusy(true);
    try {
      await api("/api/account/deletion-request", { method: "DELETE" }, token);
      setHasPendingDeletionRequest(false);
      setDeletionMessage("Your pending deletion request was cancelled.");
    } catch (error) {
      Alert.alert("Unable to cancel request", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <SafeAreaView style={styles.safe} edges={["top", "bottom", "left", "right"]} onTouchStartCapture={recordActivity}>
      <Modal visible={idleWarning && Boolean(token)} transparent animationType="fade" onRequestClose={recordActivity}>
        <View style={styles.idleOverlay}>
          <View style={styles.idleDialog}>
            <Text style={styles.idleTitle}>Still there?</Text>
            <Text style={styles.body}>
              You’ll be signed out in {Math.floor(idleRemainingMs / 60000)}:{String(Math.ceil((idleRemainingMs % 60000) / 1000)).padStart(2, "0")} due to inactivity.
            </Text>
            <Pressable style={styles.button} onPress={recordActivity} accessibilityRole="button">
              <Text style={styles.buttonText}>Stay signed in</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <StatusBar barStyle={theme.mode === "dark" ? "light-content" : "dark-content"} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {restoringSession ? (
          <View style={styles.loading}><ActivityIndicator size="large" color={theme.color(GREEN)} /><Text style={styles.body}>Opening your family ledger…</Text></View>
        ) : deletionComplete ? (
          <View style={styles.deletionContent}>
            <View style={styles.brandMark}><Text style={styles.markText}>F</Text></View>
            <Text style={styles.brand}>Family Loan Ledger</Text>
            <Text style={styles.authTitle}>Account deleted</Text>
            <Text style={styles.intro}>Your sign-in and identifying account details were removed. Your family’s shared loan ledger remains with identifying details removed.</Text>
            <Text style={styles.footer}>Copyright 2026 JR Studios, LLC</Text>
          </View>
        ) : token && data && showDeletion && !mustChangePassword ? (
          <ScrollView contentContainerStyle={styles.deletionContent} keyboardShouldPersistTaps="handled">
            <Pressable onPress={() => { setShowDeletion(false); setDeletionMessage(""); }} accessibilityRole="button">
              <Text style={styles.link}>← Back to family ledger</Text>
            </Pressable>
            <Text style={styles.brand}>Family Loan Ledger</Text>
            <Text style={styles.authTitle}>Account &amp; privacy</Text>
            <Text style={styles.intro}>Deleting your account removes your sign-in and identifying details. Shared loan entries stay with your family, with your identity anonymized.</Text>
            {data.viewer.role === "ADMIN" && (
              <View style={styles.deletionNotice}>
                <Text style={styles.entryTitle}>Family administrator access</Text>
                <Text style={styles.body}>If you are the only family administrator, deletion will wait until family access can be transferred. Add a co-parent before submitting to complete deletion right away.</Text>
              </View>
            )}
            {deletionMessage ? <View style={styles.deletionNotice}><Text style={styles.body}>{deletionMessage}</Text></View> : null}
            {hasPendingDeletionRequest && (
              <Pressable style={styles.cancelButton} onPress={cancelDeletionRequest} disabled={busy}>
                <Text style={styles.cancelButtonText}>{busy ? "Please wait…" : "Cancel pending request"}</Text>
              </Pressable>
            )}
            <Text style={styles.sectionTitle}>Confirm with your current password</Text>
            <TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} style={styles.input} value={deletionPassword} onChangeText={trackTextInput(setDeletionPassword)} placeholder="Current password" secureTextEntry autoCapitalize="none" />
            <Text style={styles.body}>For immediate deletion, type DELETE below. This cannot be undone.</Text>
            <TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} style={styles.input} value={deletionConfirmation} onChangeText={trackTextInput(setDeletionConfirmation)} placeholder="Type DELETE" autoCapitalize="characters" />
            <Pressable style={styles.dangerButton} onPress={requestDeletion} disabled={busy || !deletionPassword || deletionConfirmation !== "DELETE" || hasPendingDeletionRequest}>
              {busy ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>{hasPendingDeletionRequest ? "Deletion request pending" : "Delete my account"}</Text>}
            </Pressable>
            <Pressable onPress={() => API_URL && Linking.openURL(`${API_URL}/privacy`)} style={styles.centerLink} accessibilityRole="link">
              <Text style={styles.link}>Read the privacy notice</Text>
            </Pressable>
            <Pressable onPress={() => API_URL && Linking.openURL(`${API_URL}/terms`)} style={styles.centerLink} accessibilityRole="link">
              <Text style={styles.link}>Terms of Service</Text>
            </Pressable>
            <Text style={styles.footer}>Copyright 2026 JR Studios, LLC</Text>
          </ScrollView>
        ) : token && data && !mustChangePassword && !passwordChangeRequested ? (
          <>
            <FamilyDashboard
              data={data}
              apiUrl={API_URL}
              refreshing={refreshing}
              refresh={refresh}
              request={(path, options) => api(path, options, token)}
              onAddEntry={(accountId) => { setEntryDate(todayDate()); setEntryAccount(accountId); }}
              onPrivacy={() => setShowDeletion(true)}
              onChangePassword={() => setPasswordChangeRequested(true)}
              onBilling={() => setShowBilling(true)}
              onSignOut={signOut}
              recordActivity={recordActivity}
              banner={data.viewer.role === "ADMIN" && data.advertising?.showBanner === true ? <FreePlanBanner key={token} /> : undefined}
            />
            {Platform.OS === "android" && showBilling && data.viewer.role === "ADMIN" && <Modal visible animationType="slide" onRequestClose={() => undefined}>
              <SafeAreaProvider><SafeAreaView style={styles.safe} onTouchStartCapture={recordActivity}>
                <AndroidBillingScreen key={token} request={(path, options) => api(path, options, token)} onChanged={refresh} onClose={() => setShowBilling(false)} />
              </SafeAreaView></SafeAreaProvider>
            </Modal>}
            <Modal visible={entryAccount !== null} animationType="slide" onRequestClose={() => { if (!busy) setEntryAccount(null); }}>
              <SafeAreaProvider>
                <SafeAreaView style={styles.safe} onTouchStartCapture={recordActivity}>
                  <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
                    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                      <Pressable accessibilityRole="button" onPress={() => setEntryAccount(null)} disabled={busy} style={styles.cancelButton}><Text style={styles.link}>← Back to account</Text></Pressable>
                      <Text style={styles.authTitle}>New ledger entry</Text>
                      <Text style={styles.intro}>{data.accounts.find((item) => item.id === entryAccount)?.name}</Text>
                      <View style={styles.typeRow}>
                        {(["LOAN", "PAYMENT", "ADJUSTMENT"] as const).map((type) => (
                          <Pressable key={type} accessibilityRole="button" accessibilityState={{ selected: entryType === type }} onPress={() => setEntryType(type)} style={[styles.typeButton, entryType === type && styles.typeButtonSelected]}>
                            <Text style={[styles.typeText, entryType === type && styles.typeTextSelected]}>{type === "LOAN" ? "Loan" : type === "PAYMENT" ? "Payment" : "Adjustment"}</Text>
                          </Pressable>
                        ))}
                      </View>
                      <Text style={styles.fieldLabel}>Amount</Text>
                      <TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Amount" style={styles.input} value={entryAmount} onChangeText={trackTextInput(setEntryAmount)} placeholder={entryType === "ADJUSTMENT" ? "Amount (negative allowed)" : "Amount in dollars"} keyboardType={entryType === "ADJUSTMENT" ? "numbers-and-punctuation" : "decimal-pad"} />
                      <Text style={styles.fieldLabel}>Description</Text>
                      <TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Description" style={styles.input} value={entryDescription} onChangeText={trackTextInput(setEntryDescription)} placeholder="Description" />
                      <Text style={styles.fieldLabel}>Effective date</Text>
                      <TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Effective date" style={styles.input} value={entryDate} onChangeText={trackTextInput(setEntryDate)} placeholder="YYYY-MM-DD" autoCapitalize="none" />
                      <Pressable accessibilityRole="button" style={styles.button} onPress={() => entryAccount && saveEntry(entryAccount)} disabled={busy}>{busy ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>Save entry</Text>}</Pressable>
                    </ScrollView>
                  </KeyboardAvoidingView>
                </SafeAreaView>
              </SafeAreaProvider>
            </Modal>
          </>
        ) : mustChangePassword || passwordChangeRequested ? (
          <ScrollView contentContainerStyle={styles.authContent} keyboardShouldPersistTaps="handled">
            {!mustChangePassword && <Pressable accessibilityRole="button" onPress={() => { setPasswordChangeRequested(false); setPassword(""); setNewPassword(""); }} style={styles.cancelButton}><Text style={styles.link}>← Back to account</Text></Pressable>}
            <Text style={styles.brand}>Family Loan Ledger</Text>
            <Text style={styles.authTitle}>Choose a new password</Text>
            <Text style={styles.intro}>{mustChangePassword ? "Your temporary password must be replaced before you continue." : "Enter your current password and choose a new one."}</Text>
            <TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Current password" style={styles.input} value={password} onChangeText={trackTextInput(setPassword)} placeholder={mustChangePassword ? "Temporary password" : "Current password"} secureTextEntry autoCapitalize="none" />
            <TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} style={styles.input} value={newPassword} onChangeText={trackTextInput(setNewPassword)} placeholder="New password (12+ characters)" secureTextEntry autoCapitalize="none" />
            <Pressable style={styles.button} onPress={updatePassword} disabled={busy}>
              {busy ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>Save new password</Text>}
            </Pressable>
            <Pressable onPress={signOut} style={styles.centerLink}><Text style={styles.link}>Sign out</Text></Pressable>
            <Text style={styles.footer}>Copyright 2026 JR Studios, LLC</Text>
          </ScrollView>
        ) : token && !data ? (
          <View style={styles.loading}><ActivityIndicator size="large" color={theme.color(GREEN)} /><Text style={styles.body}>Loading your family…</Text></View>
        ) : showRegister && Platform.OS === "android" ? (
          <FreeRegistrationScreen apiUrl={API_URL} onBack={() => setShowRegister(false)} onCreated={(createdEmail) => { setEmail(createdEmail); setShowRegister(false); setShowSignIn(true); }} />
        ) : (
          <WelcomeScreen
            apiUrl={API_URL}
            signInPage={showSignIn}
            onShowSignIn={() => setShowSignIn(true)}
            onShowRegister={() => setShowRegister(true)}
            onBack={() => setShowSignIn(false)}
            email={email}
            password={password}
            onEmailChange={trackTextInput(setEmail)}
            onPasswordChange={trackTextInput(setPassword)}
            signIn={signIn}
            busy={busy}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
    </SafeAreaProvider>
  );
}

const lightStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f6f7f3", paddingTop: 8, paddingBottom: 8 },
  idleOverlay: { flex: 1, backgroundColor: "rgba(12, 26, 18, 0.54)", justifyContent: "center", padding: 22 },
  idleDialog: { backgroundColor: "#fff", borderRadius: 20, padding: 24, gap: 14 },
  idleTitle: { color: "#173c2a", fontSize: 22, fontWeight: "800" },
  flex: { flex: 1 },
  content: { padding: 22, paddingTop: 18, paddingBottom: 40 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 38 },
  headerActions: { alignItems: "flex-end", gap: 8 },
  brand: { color: GREEN, fontSize: 23, fontWeight: "800", letterSpacing: -0.5 },
  subtitle: { color: "#65736b", fontSize: 13, marginTop: 3 },
  greeting: { color: "#1c2b22", fontSize: 28, fontWeight: "700", letterSpacing: -0.7 },
  intro: { color: "#66746b", fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 22 },
  accountCard: { backgroundColor: "#fff", borderRadius: 20, padding: 19, marginBottom: 15, borderWidth: 1, borderColor: "#e7ebe5" },
  emptyCard: { backgroundColor: "#fff", borderRadius: 20, padding: 22, borderWidth: 1, borderColor: "#e7ebe5" },
  accountTop: { flexDirection: "row", alignItems: "flex-start", paddingBottom: 17, borderBottomWidth: 1, borderBottomColor: "#edf0eb" },
  accountName: { color: "#1e3025", fontSize: 18, fontWeight: "700" },
  rate: { color: "#718077", fontSize: 12, marginTop: 5 },
  balance: { color: GREEN, fontSize: 21, fontWeight: "800", marginLeft: 8 },
  sectionTitle: { color: "#526258", fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8, marginTop: 17, marginBottom: 5 },
  entryRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10, marginTop: 5, borderWidth: 1, borderColor: "#f0f2ee" },
  entryPayment: { backgroundColor: "#eaf5ff", borderColor: "#cfe4f7" },
  entryLoan: { backgroundColor: "#fff0f0", borderColor: "#f1d0d0" },
  entryTitle: { color: "#29382e", fontSize: 14, fontWeight: "600" },
  entryMeta: { color: "#78847d", fontSize: 12, marginTop: 4 },
  entryAmount: { color: "#29382e", fontSize: 14, fontWeight: "700", marginLeft: 8 },
  addButton: { alignSelf: "flex-start", backgroundColor: "#eaf2ec", paddingVertical: 11, paddingHorizontal: 13, borderRadius: 11, marginTop: 13 },
  addButtonText: { color: GREEN, fontWeight: "700", fontSize: 13 },
  entryForm: { borderTopWidth: 1, borderTopColor: "#edf0eb", marginTop: 15, paddingTop: 4 },
  typeRow: { flexDirection: "row", gap: 7, marginBottom: 11 },
  typeButton: { borderWidth: 1, borderColor: "#dfe5dd", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9 },
  typeButtonSelected: { borderColor: GREEN, backgroundColor: "#eaf2ec" },
  typeText: { color: "#59675e", fontSize: 12, fontWeight: "600" },
  typeTextSelected: { color: GREEN },
  body: { color: "#718077", fontSize: 14, lineHeight: 21 },
  footer: { color: "#859087", fontSize: 12, textAlign: "center", marginTop: 20 },
  link: { color: GREEN, fontSize: 14, fontWeight: "700" },
  secondaryLink: { color: "#76837a", fontSize: 12, fontWeight: "600" },
  authContent: { flexGrow: 1, justifyContent: "center", padding: 26, paddingBottom: 40 },
  brandMark: { alignSelf: "center", backgroundColor: GREEN, width: 54, height: 54, borderRadius: 17, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  markText: { color: "#fff", fontSize: 29, fontWeight: "800" },
  authTitle: { color: "#1c2b22", fontSize: 27, lineHeight: 34, fontWeight: "700", marginTop: 34 },
  input: { backgroundColor: "#fff", borderColor: "#dfe5dd", borderWidth: 1, borderRadius: 13, paddingHorizontal: 15, paddingVertical: 15, fontSize: 15, color: "#1c2b22", marginBottom: 12 },
  fieldLabel: { color: "#29382e", fontSize: 13, fontWeight: "600", marginBottom: 8 },
  button: { minHeight: 52, alignItems: "center", justifyContent: "center", backgroundColor: GREEN, borderRadius: 14, marginTop: 4 },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  centerLink: { alignSelf: "center", padding: 16 },
  deletionContent: { flexGrow: 1, justifyContent: "center", padding: 26, paddingBottom: 40 },
  deletionNotice: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#e7ebe5", borderRadius: 14, padding: 15, marginBottom: 16, gap: 5 },
  dangerButton: { minHeight: 52, alignItems: "center", justifyContent: "center", backgroundColor: "#a33f36", borderRadius: 14, marginTop: 4 },
  cancelButton: { alignSelf: "flex-start", paddingVertical: 10, marginBottom: 10 },
  cancelButtonText: { color: "#526258", fontSize: 13, fontWeight: "700" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
});
