import { useThemedStyles, useTheme } from "../theme";
import { useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { Entry } from "../types";
import { ledgerUpdate, type EntryEditFields } from "../ledger-edit";

type Props = {
  entry: Entry;
  accountName: string;
  annualRate: number;
  request: (path: string, options?: RequestInit) => Promise<unknown>;
  onSaved: () => Promise<void>;
  onClose: () => void;
  recordActivity: () => void;
};

export function LedgerEntryEditor({ entry, accountName, annualRate, request, onSaved, onClose, recordActivity }: Props) {
  const s = useThemedStyles(lightStyles);
  const theme = useTheme();
  const [fields, setFields] = useState<EntryEditFields>({
    type: entry.type,
    amount: String(entry.type === "Payment" ? Math.abs(entry.amount) : entry.amount),
    description: entry.description,
    date: entry.date,
    rate: String(entry.rate ?? annualRate),
  });
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const rateChange = entry.type === "Rate change";
  const close = () => { if (!savingRef.current) onClose(); };

  async function save() {
    if (savingRef.current) return;
    let body: ReturnType<typeof ledgerUpdate>;
    try {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      body = ledgerUpdate(fields, today);
    } catch (error) {
      Alert.alert("Check the entry", error instanceof Error ? error.message : "Please check the fields.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await request(`/api/transactions/${encodeURIComponent(entry.id)}`, { method: "PATCH", body: JSON.stringify(body) });
    } catch (error) {
      Alert.alert("Unable to save changes", error instanceof Error ? error.message : "Please try again.");
      savingRef.current = false;
      setSaving(false);
      return;
    }
    // Close after the write succeeds so a failed refresh cannot submit it again.
    try { await onSaved(); }
    catch { Alert.alert("Changes saved", "Pull down to refresh the ledger and see the updated balance."); }
    finally { onClose(); }
  }

  function field(key: Exclude<keyof EntryEditFields, "type">, label: string, numeric = false) {
    return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput keyboardAppearance={theme.mode} selectionColor={theme.color("#317f37")} placeholderTextColor={theme.color("#718077")}
      accessibilityLabel={label}
      style={s.input}
      editable={!saving}
      value={fields[key]}
      onChangeText={(value) => { recordActivity(); setFields((current) => ({ ...current, [key]: value })); }}
      autoCapitalize={key === "description" ? "sentences" : "none"}
      keyboardType={numeric ? key === "amount" && fields.type === "Adjustment" ? "numbers-and-punctuation" : "decimal-pad" : "default"}
    /></View>;
  }

  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaProvider><SafeAreaView style={s.safe} onTouchStartCapture={recordActivity}>
      <View style={s.header}><View style={s.flex}><Text style={s.title}>{rateChange ? "Edit APR change" : "Edit ledger entry"}</Text><Text style={s.note}>{accountName}</Text></View><Pressable accessibilityRole="button" disabled={saving} onPress={close} style={s.cancel}><Text style={s.link}>Cancel</Text></Pressable></View>
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" onScrollBeginDrag={recordActivity}>
          {!rateChange && <><Text style={s.label}>Entry type</Text><View style={s.types}>{(["Loan", "Payment", "Interest", "Adjustment"] as const).map((type) => <Pressable key={type} accessibilityRole="button" accessibilityState={{ selected: fields.type === type }} disabled={saving} onPress={() => { recordActivity(); setFields((current) => ({ ...current, type, amount: type === "Adjustment" ? current.amount : current.amount.replace(/^-/, "") })); }} style={[s.type, fields.type === type && s.selected]}><Text style={[s.link, fields.type === type && s.white]}>{type}</Text></Pressable>)}</View>{field("amount", fields.type === "Adjustment" ? "Amount (negative allowed)" : "Amount in dollars", true)}{field("description", "Description")}</>}
          {field("date", "Effective date (YYYY-MM-DD)")}
          {fields.type !== "Payment" && field("rate", "Annual percentage rate (%)", true)}
          <Text style={s.note}>{rateChange ? "Changing this APR or its date updates the account’s rate history." : "The account balance and running ledger will refresh after saving."}</Text>
          <Pressable accessibilityRole="button" disabled={saving} onPress={save} style={[s.save, saving && s.disabled]}>{saving ? <ActivityIndicator color="white" /> : <Text style={s.white}>Save changes</Text>}</Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView></SafeAreaProvider>
  </Modal>;
}

const lightStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f6f8f7" }, flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", padding: 16, borderBottomWidth: 1, borderColor: "#dfe5ea", gap: 12 },
  title: { color: "#2d3948", fontSize: 20, fontWeight: "700" }, note: { color: "#718096", fontSize: 13, lineHeight: 20, marginTop: 5 },
  cancel: { minHeight: 44, padding: 12, justifyContent: "center" }, link: { color: "#317f37", fontWeight: "600", fontSize: 13 },
  content: { padding: 20, paddingBottom: 40 }, field: { marginBottom: 18 }, label: { color: "#2d3948", fontSize: 13, fontWeight: "600", marginBottom: 8 },
  input: { borderWidth: 1, borderColor: "#dce3e9", borderRadius: 12, padding: 14, minHeight: 48, backgroundColor: "white", color: "#2d3948", fontSize: 15 },
  types: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 }, type: { borderWidth: 1, borderColor: "#dce3e9", borderRadius: 10, minHeight: 44, padding: 12, justifyContent: "center" }, selected: { backgroundColor: "#317f37", borderColor: "#317f37" },
  white: { color: "white", fontWeight: "700", fontSize: 14 }, save: { backgroundColor: "#317f37", minHeight: 50, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 22 }, disabled: { opacity: 0.5 },
});
