import { useThemedStyles, useTheme } from "../theme";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

export function FreeRegistrationScreen({ apiUrl, onBack, onCreated }: { apiUrl: string; onBack: () => void; onCreated: (email: string) => void }) {
  const s = useThemedStyles(lightStyles);
  const theme = useTheme();
  const [name, setName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function register() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${apiUrl}/api/auth/register-parent`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-KinLedger-Client": "native" },
        body: JSON.stringify({ name, familyName, email, password, plan: "FREE", termsAcknowledgment: accepted, legalAcknowledgment: accepted }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to create your family account.");
      setPassword(""); onCreated(email.trim().toLowerCase());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create your family account."); }
    finally { setBusy(false); }
  }
  const legal = (path: string) => void Linking.openURL(`${apiUrl}${path}`).catch(() => setError("Unable to open this page."));
  return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <Pressable accessibilityRole="button" disabled={busy} onPress={onBack} style={s.linkButton}><Text style={s.link}>← Back</Text></Pressable>
    <Text style={s.heading}>Create your free family account</Text>
    <Text style={s.body}>For parent administrators. Start with one parent and one child account. No payment is required. You can choose a Google Play family subscription after signing in.</Text>
    <Text style={s.label}>Your name</Text><TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Your name" autoComplete="name" value={name} onChangeText={setName} style={s.input} />
    <Text style={s.label}>Family workspace name</Text><TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Family workspace name" value={familyName} onChangeText={setFamilyName} style={s.input} />
    <Text style={s.label}>Email address</Text><TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Email address" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} style={s.input} />
    <Text style={s.label}>Password (12 or more characters)</Text><TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="New account password" secureTextEntry autoCapitalize="none" autoComplete="new-password" value={password} onChangeText={setPassword} style={s.input} />
    <View style={s.links}><Pressable accessibilityRole="link" onPress={() => legal("/terms")} style={s.linkButton}><Text style={s.link}>Terms of Service</Text></Pressable><Pressable accessibilityRole="link" onPress={() => legal("/legal")} style={s.linkButton}><Text style={s.link}>Legal &amp; Loan Disclaimer</Text></Pressable><Pressable accessibilityRole="link" onPress={() => legal("/privacy")} style={s.linkButton}><Text style={s.link}>Privacy notice</Text></Pressable></View>
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} onPress={() => setAccepted(!accepted)} style={s.accept}><Text style={s.body}>{accepted ? "☑" : "☐"} I agree to the Terms of Service and acknowledge the Legal &amp; Loan Disclaimer.</Text></Pressable>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <Pressable accessibilityRole="button" disabled={busy || !accepted || !name.trim() || !familyName.trim() || !email.trim() || password.length < 12} onPress={() => void register()} style={[s.button, (busy || !accepted) && s.disabled]}>{busy ? <ActivityIndicator color="white" /> : <Text style={s.white}>Create free account</Text>}</Pressable>
  </ScrollView>;
}
const lightStyles = StyleSheet.create({ page: { padding: 22, gap: 12, backgroundColor: "#f6f7f3", flexGrow: 1 }, heading: { fontSize: 28, fontWeight: "700", color: "#203347" }, body: { fontSize: 14, lineHeight: 22, color: "#425449" }, label: { fontSize: 13, fontWeight: "600", color: "#203347" }, input: { minHeight: 48, borderWidth: 1, borderColor: "#9baa9e", borderRadius: 9, backgroundColor: "white", padding: 12, color: "#203347", fontSize: 16 }, linkButton: { minHeight: 44, paddingVertical: 10 }, link: { color: "#215c43", textDecorationLine: "underline" }, links: { flexDirection: "row", flexWrap: "wrap", gap: 15 }, accept: { minHeight: 48, paddingVertical: 10 }, button: { minHeight: 50, alignItems: "center", justifyContent: "center", backgroundColor: "#215c43", padding: 12, borderRadius: 9 }, white: { color: "white", fontWeight: "700", fontSize: 15 }, error: { color: "#9d2424" }, disabled: { opacity: 0.5 } });
