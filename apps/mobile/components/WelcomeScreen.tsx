import { useThemedStyles, useTheme } from "../theme";
import { useState } from "react";
import { ActivityIndicator, Alert, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import familyLogo from "../assets/icon.png";

type Props = {
  apiUrl: string;
  signInPage: boolean;
  onShowSignIn: () => void;
  onShowRegister: () => void;
  onBack: () => void;
  email: string;
  password: string;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  signIn: () => void;
  busy: boolean;
};
const green = "#317f37";
const serif = Platform.OS === "ios" ? "Georgia" : "serif";

export function WelcomeScreen(props: Props) {
  const s = useThemedStyles(lightStyles);
  const theme = useTheme();
  const [showPassword, setShowPassword] = useState(false);
  const open = (path: string) => { void Linking.openURL(`${props.apiUrl}${path}`).catch(() => Alert.alert("Unable to open page", "Please try again.")); };
  const logo = <View style={s.brand}><Image source={familyLogo} alt="" style={s.logo} /><Text style={s.brandText}>Family Loan Ledger</Text></View>;
  const button = (label: string, onPress: () => void, tone: "soft" | "green" | "gold" = "soft") => <Pressable key={label} accessibilityRole="button" onPress={onPress} style={[s.navButton, tone === "green" && s.primary, tone === "gold" && s.gold]}><Text style={[s.navText, tone === "green" && s.white]}>{label}</Text></Pressable>;

  if (props.signInPage) return <ScrollView contentContainerStyle={s.loginPage} keyboardShouldPersistTaps="handled">
    <View style={s.card}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to welcome screen" onPress={props.onBack}>{logo}</Pressable>
      <View style={s.lock}><Feather name="lock" size={23} color={theme.color(green)} /></View>
      <Text style={s.loginHeading}>Welcome back</Text>
      <Text style={s.subheading}>Sign in to your private family ledger.</Text>
      <Text style={s.label}>Email address</Text>
      <TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Email address" style={s.input} value={props.email} onChangeText={props.onEmailChange} placeholder="you@example.com"  keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" />
      <Text style={s.label}>Password</Text>
      <View style={s.passwordRow}><TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")} accessibilityLabel="Password" style={s.passwordInput} value={props.password} onChangeText={props.onPasswordChange} placeholder="••••••••"  secureTextEntry={!showPassword} autoCapitalize="none" autoComplete="current-password" textContentType="password" onSubmitEditing={props.signIn} /><Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"} onPress={() => setShowPassword((value) => !value)} style={s.eye}><Feather name={showPassword ? "eye-off" : "eye"} color={theme.color("#7b8595")} size={20} /></Pressable></View>
      <Pressable accessibilityRole="button" style={[s.signIn, props.busy && s.disabled]} onPress={props.signIn} disabled={props.busy || !props.email || !props.password}>{props.busy ? <ActivityIndicator color="white" /> : <Text style={s.signInText}>Sign in</Text>}</Pressable>
      <Pressable accessibilityRole={Platform.OS === "android" ? "button" : "link"} onPress={() => Platform.OS === "android" ? props.onShowRegister() : open("/become-parent")} style={s.secondary}><Text style={s.secondaryText}>{Platform.OS === "android" ? "Create a free family account" : "Become a parent lender"}</Text></Pressable>
      {Platform.OS !== "android" && <View style={s.demoRow}><Text style={s.small}>Just looking around?</Text><Pressable accessibilityRole="link" onPress={() => open("/demo")} style={s.demoLink}><Text style={s.link}>Open the interactive demo →</Text></Pressable></View>}
    </View>
    <Pressable accessibilityRole="button" onPress={props.onBack} style={s.back}><Feather name="arrow-left" size={15} color={theme.color(green)} /><Text style={s.link}>Back to home</Text></Pressable>
    <View style={s.legalRow}>{[ ["Privacy", "/privacy"], ["Terms", "/terms"], ["Delete account", "/delete-account"] ].map(([label, path]) => <Pressable key={label} accessibilityRole="link" onPress={() => open(path)} style={s.legalLink}><Text style={s.small}>{label}</Text></Pressable>)}</View>
    <Text style={s.copyright}>Copyright 2026 JR Studios, LLC</Text>
  </ScrollView>;

  return <ScrollView contentContainerStyle={s.welcomePage}>
    {logo}
    <View style={s.nav}>
      {Platform.OS !== "android" && <>{button("Contact", () => open("/#contact"))}{button("Demo", () => open("/demo"), "gold")}{button("Video", () => open("/#explainer-video"))}{button("Pricing", () => open("/pricing"))}</>}
      {button("Sign in", props.onShowSignIn)}
      {button(Platform.OS === "android" ? "Create free account" : "Become a parent lender", () => Platform.OS === "android" ? props.onShowRegister() : open("/become-parent"), "green")}
    </View>
    <View style={s.hero}>
      <View style={s.badge}><Feather name="star" color={theme.color(green)} size={14} /><Text style={s.badgeText}>Family finance, made thoughtful</Text></View>
      <Text style={s.heroHeading}>Keep family loans clear.{`\n`}<Text style={s.heroEmphasis}>Keep family, family.</Text></Text>
      <Text style={s.heroBody}>A shared ledger for parents who lend and children who want clarity—with automatic interest, transparent balances, and respectful boundaries.</Text>
      <Pressable accessibilityRole={Platform.OS === "android" ? "button" : "link"} onPress={() => Platform.OS === "android" ? props.onShowRegister() : open("/become-parent")} style={s.heroButton}><Text style={s.signInText}>{Platform.OS === "android" ? "Create a free family account" : "Become a parent lender"}</Text><Feather name="arrow-right" size={19} color="white" /></Pressable>
      {Platform.OS !== "android" && <Pressable accessibilityRole="link" onPress={() => open("/demo")} style={s.explore}><Text style={s.link}>Explore the family demo</Text></Pressable>}
      <View style={s.trust}><Feather name="shield" color={theme.color("#7a8799")} size={16} /><Text style={s.trustText}>Parent-controlled</Text></View>
      <View style={s.trust}><Feather name="lock" color={theme.color("#7a8799")} size={16} /><Text style={s.trustText}>Read-only child access</Text></View>
      <View style={s.trust}><Feather name="file-text" color={theme.color("#7a8799")} size={16} /><Text style={s.trustText}>Transparent family balances</Text></View>
    </View>
    <View style={s.legalRow}>{[ ["User guide", "/guide"], ["Legal", "/legal"], ["Privacy", "/privacy"] ].map(([label, path]) => <Pressable key={label} accessibilityRole="link" onPress={() => open(path)} style={s.legalLink}><Text style={s.small}>{label}</Text></Pressable>)}</View>
    <Text style={s.copyright}>Copyright 2026 JR Studios, LLC</Text>
  </ScrollView>;
}

const lightStyles = StyleSheet.create({
  welcomePage: { flexGrow: 1, backgroundColor: "#eef5ef", padding: 16, paddingBottom: 28 }, brand: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 15 }, logo: { width: 42, height: 42, borderRadius: 14 }, brandText: { color: "#203347", fontSize: 18, fontWeight: "700", flexShrink: 1 },
  nav: { flexDirection: "row", flexWrap: "wrap", gap: 9 }, navButton: { width: "48%", flexGrow: 1, minHeight: 45, padding: 10, borderRadius: 12, backgroundColor: "#f9fbfa", borderWidth: 1, borderColor: "#dfe5ea", alignItems: "center", justifyContent: "center" }, navText: { color: "#203347", fontSize: 11, fontWeight: "600", textAlign: "center" }, primary: { backgroundColor: green, borderColor: green }, gold: { backgroundColor: "#d1ae40", borderColor: "#d1ae40" }, white: { color: "white" },
  hero: { paddingTop: 54, paddingBottom: 22 }, badge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#d6e9d8", borderRadius: 24, paddingHorizontal: 11, paddingVertical: 9 }, badgeText: { textTransform: "uppercase", letterSpacing: 1.2, fontSize: 9, color: green, fontWeight: "700", flexShrink: 1 }, heroHeading: { color: "#2d3948", fontSize: 44, lineHeight: 48, fontWeight: "700", fontFamily: serif, letterSpacing: -1.6, marginTop: 22 }, heroEmphasis: { color: green, fontStyle: "italic" }, heroBody: { color: "#7b899a", fontSize: 16, lineHeight: 26, marginTop: 24, marginBottom: 28 }, heroButton: { backgroundColor: green, borderRadius: 12, minHeight: 51, padding: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 13 }, explore: { alignItems: "center", padding: 22 }, link: { color: green, fontSize: 12, fontWeight: "600" }, trust: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }, trustText: { color: "#6e7e91", fontSize: 12 },
  loginPage: { flexGrow: 1, justifyContent: "center", padding: 14, paddingVertical: 24, backgroundColor: "#f6f8f7" }, card: { backgroundColor: "white", borderWidth: 1, borderColor: "#dfe5ea", borderRadius: 24, padding: 22 }, lock: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#edf5ef", alignItems: "center", justifyContent: "center", marginTop: 32, marginBottom: 15 }, loginHeading: { fontFamily: serif, fontSize: 34, lineHeight: 41, fontWeight: "700", color: "#29384a" }, subheading: { color: "#7b899a", fontSize: 13, lineHeight: 20, marginTop: 5, marginBottom: 28 }, label: { color: "#243a47", fontSize: 12, fontWeight: "600", marginBottom: 8 }, input: { minHeight: 47, borderRadius: 12, borderWidth: 1, borderColor: "#dfe5ea", paddingHorizontal: 14, paddingVertical: 12, marginBottom: 20, fontSize: 14, color: "#29384a" }, passwordRow: { flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1, borderColor: "#dfe5ea", marginBottom: 22 }, passwordInput: { flex: 1, minHeight: 47, paddingHorizontal: 14, paddingVertical: 12, color: "#29384a", fontSize: 14 }, eye: { width: 46, minHeight: 47, alignItems: "center", justifyContent: "center" }, signIn: { minHeight: 50, backgroundColor: green, borderRadius: 12, alignItems: "center", justifyContent: "center" }, signInText: { color: "white", fontWeight: "700", fontSize: 14 }, secondary: { backgroundColor: "#f0f4f2", borderWidth: 1, borderColor: "#e0e7e3", borderRadius: 12, minHeight: 50, alignItems: "center", justifyContent: "center", marginTop: 10 }, secondaryText: { color: "#24384a", fontWeight: "600", fontSize: 14 }, demoRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", borderTopWidth: 1, borderColor: "#e1e6eb", marginTop: 28, paddingTop: 17, gap: 5 }, demoLink: { paddingVertical: 8 }, small: { color: "#8290a0", fontSize: 10 }, back: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, padding: 16 }, legalRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 8 }, legalLink: { padding: 9 }, copyright: { textAlign: "center", color: "#89958d", fontSize: 10, marginTop: 9 }, disabled: { opacity: 0.6 },
});
