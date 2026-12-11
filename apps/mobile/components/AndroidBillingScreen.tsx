import { useThemedStyles, useTheme } from "../theme";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ProductSubscriptionAndroid, Purchase } from "expo-iap";

type Store = typeof import("expo-iap");
type BillingContext = {
  enabled: boolean; isOwner: boolean; canPurchase: boolean; managedBy: string | null;
  active: boolean; pending: boolean; plan: string; expiresAt: string | null; cancelAtPeriodEnd: boolean;
  obfuscatedAccountId: string | null;
  products: Array<{ id: string; plan: "MONTHLY" | "YEARLY" }>;
};
type Props = { request: (path: string, options?: RequestInit) => Promise<unknown>; onChanged: () => Promise<void>; onClose: () => void };

function baseOffer(product: ProductSubscriptionAndroid, plan: "MONTHLY" | "YEARLY") {
  const period = plan === "MONTHLY" ? "P1M" : "P1Y";
  return product.subscriptionOffers.find((offer) => {
    const phases = offer.pricingPhasesAndroid?.pricingPhaseList;
    return !!offer.offerTokenAndroid && !offer.installmentPlanDetailsAndroid && phases?.length === 1 && phases[0].recurrenceMode === 1 && phases[0].billingPeriod === period;
  });
}

export function AndroidBillingScreen(props: Props) {
  const s = useThemedStyles(lightStyles);
  const theme = useTheme();
  const current = useRef(props);
  useEffect(() => { current.current = props; });
  const store = useRef<Store | null>(null);
  const contextRef = useRef<BillingContext | null>(null);
  const processing = useRef(new Set<string>());
  const [context, setContext] = useState<BillingContext | null>(null);
  const [products, setProducts] = useState<ProductSubscriptionAndroid[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadContext() {
    const value = await current.current.request("/api/billing/google-play") as BillingContext;
    contextRef.current = value;
    setContext(value);
    return value;
  }

  async function verify(purchase: Purchase) {
    const sdk = store.current;
    if (!sdk || purchase.storeId !== "play" || !contextRef.current?.products.some((item) => item.id === purchase.productId)) return;
    if (purchase.purchaseState === "pending" && !purchase.purchaseToken) { setMessage("Your purchase is pending approval or payment. Restore purchases after Google confirms it."); setBusy(false); return; }
    if (!["purchased", "pending"].includes(purchase.purchaseState) || !purchase.purchaseToken || processing.current.has(purchase.purchaseToken)) return;
    const token = purchase.purchaseToken;
    processing.current.add(token);
    setBusy(true); setError("");
    try {
      const result = await current.current.request("/api/billing/google-play", { method: "POST", body: JSON.stringify({ action: "verify", purchaseToken: token }) }) as { verified: boolean; active: boolean; pending: boolean };
      if (!result.verified || !result.active) {
        await loadContext();
        setMessage(result.pending ? "Your purchase is pending. Access will update after Google confirms it." : "This subscription is not currently active.");
        return;
      }
      await sdk.finishTransaction({ purchase, isConsumable: false });
      await current.current.onChanged();
      await loadContext();
      setMessage("Your Google Play subscription is verified. Family access is active.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify the purchase. Use Restore purchases to retry.");
    } finally { processing.current.delete(token); setBusy(false); }
  }
  const verifyRef = useRef(verify);
  useEffect(() => { verifyRef.current = verify; });

  useEffect(() => {
    let disposed = false;
    let updates: { remove(): void } | undefined;
    let errors: { remove(): void } | undefined;
    void (async () => {
      const value = await loadContext();
      if (!value.enabled || !value.isOwner || disposed) return;
      // Native billing is loaded only inside the Android administrator screen.
      const sdk = await import("expo-iap");
      if (disposed) return;
      store.current = sdk;
      updates = sdk.purchaseUpdatedListener((purchase) => { if (!disposed) void verifyRef.current(purchase); });
      errors = sdk.purchaseErrorListener((cause) => {
        if (disposed) return;
        if (cause.code !== sdk.ErrorCode.UserCancelled) setError("Google Play could not complete the purchase. Please try again.");
        setBusy(false);
      });
      const ready = await sdk.initConnection();
      if (!ready || disposed) return;
      setConnected(true);
      const items = await sdk.fetchProducts({ skus: value.products.map((item) => item.id), type: "subs" });
      if (!disposed) setProducts((items ?? []).filter((item): item is ProductSubscriptionAndroid => item.platform === "android" && item.type === "subs"));
    })().catch(() => { if (!disposed) setError("Google Play subscriptions could not be loaded. Check your connection and use an app installed from Google Play."); })
      .finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; updates?.remove(); errors?.remove(); void store.current?.endConnection(); store.current = null; };
  }, []);

  async function subscribe(product: ProductSubscriptionAndroid, plan: "MONTHLY" | "YEARLY") {
    const sdk = store.current;
    const offer = baseOffer(product, plan);
    if (!sdk || !context?.canPurchase || !offer?.offerTokenAndroid) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const prepared = await current.current.request("/api/billing/google-play", { method: "POST", body: JSON.stringify({ action: "prepare" }) }) as BillingContext;
      if (!prepared.obfuscatedAccountId || !prepared.canPurchase) throw new Error("This family cannot start a new subscription right now.");
      await sdk.requestPurchase({ type: "subs", request: { google: {
        skus: [product.id], obfuscatedAccountId: prepared.obfuscatedAccountId,
        subscriptionOffers: [{ sku: product.id, offerToken: offer.offerTokenAndroid }],
      } } });
      // Completion, cancellation and pending payments arrive through listeners.
    } catch { setError("Unable to open Google Play checkout. Please try again."); setBusy(false); }
  }
  async function restore() {
    const sdk = store.current;
    if (!sdk) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const purchases = (await sdk.getAvailablePurchases()).filter((purchase) => context?.products.some((item) => item.id === purchase.productId));
      if (!purchases.length) setMessage("No available family subscription was found for this Google Play account.");
      for (const purchase of purchases) await verify(purchase);
      await loadContext();
    } catch { setError("Unable to restore purchases. Use the Google Play account that purchased this family subscription."); }
    finally { setBusy(false); }
  }
  return <ScrollView contentContainerStyle={s.page}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={props.onClose} style={s.linkButton}><Text style={s.link}>← Back to family</Text></Pressable>
    <Text style={s.heading}>Family subscription</Text>
    <Text style={s.body}>One subscription covers up to 4 parent administrators and 10 child accounts, with no dashboard ads.</Text>
    {(busy || loading) && <ActivityIndicator color={theme.color("#215c43")} />}
    {!!message && <Text accessibilityLiveRegion="polite" style={s.notice}>{message}</Text>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {context && !context.isOwner && <Text style={s.body}>Only the original parent administrator can manage family billing.</Text>}
    {context && !context.enabled && <Text style={s.body}>Google Play subscriptions are not available yet. Your current family access continues.</Text>}
    {context?.active && <Text style={s.notice}>Your family has {context.plan === "LEGACY" ? "grandfathered" : context.plan.toLowerCase()} access{context.expiresAt ? ` through ${new Date(context.expiresAt).toLocaleDateString()}` : ""}.{context.cancelAtPeriodEnd ? " Renewal is turned off." : ""}</Text>}
    {context?.pending && <Text style={s.notice}>A Google Play payment is pending. Access will update after Google confirms the payment. You can check its status in Google Play.</Text>}
    {context?.canPurchase && context.products.map((item) => {
      const product = products.find((product) => product.id === item.id);
      const offer = product && baseOffer(product, item.plan);
      const phase = offer?.pricingPhasesAndroid?.pricingPhaseList[0];
      return <View key={item.id} style={s.card}>
        <Text style={s.title}>{item.plan === "MONTHLY" ? "Monthly" : "Yearly"} family plan</Text>
        <Text style={s.body}>{phase ? `${phase.formattedPrice} per ${item.plan === "MONTHLY" ? "month" : "year"}` : "Price unavailable from Google Play"}</Text>
        <Pressable accessibilityRole="button" disabled={busy || !connected || !product || !offer} onPress={() => product && void subscribe(product, item.plan)} style={[s.button, (busy || !offer) && s.disabled]}><Text style={s.buttonText}>Subscribe {item.plan === "MONTHLY" ? "monthly" : "yearly"}</Text></Pressable>
      </View>;
    })}
    {context?.enabled && context.isOwner && <Pressable accessibilityRole="button" disabled={busy || !connected} onPress={() => void restore()} style={s.linkButton}><Text style={s.link}>Restore purchases</Text></Pressable>}
    {context?.managedBy === "GOOGLE_PLAY" && <Pressable accessibilityRole="link" onPress={() => void Linking.openURL("https://play.google.com/store/account/subscriptions?package=com.familyloanledger.app").catch(() => setError("Unable to open Google Play subscription settings."))} style={s.linkButton}><Text style={s.link}>Manage or cancel in Google Play</Text></Pressable>}
    {context?.managedBy === "STRIPE" && <Text style={s.body}>Your existing subscription is managed by its original billing provider. You can continue using that access here.</Text>}
    <Text style={s.small}>Subscriptions renew automatically each month or year at the price shown by Google Play until canceled. Cancel in Google Play before renewal to avoid the next charge. Access continues through the paid period. The free plan remains available without subscribing.</Text>
  </ScrollView>;
}
const lightStyles = StyleSheet.create({
  page: { padding: 20, gap: 16, backgroundColor: "#f6f7f3", flexGrow: 1 }, heading: { fontSize: 29, fontWeight: "700", color: "#203347" }, body: { fontSize: 15, lineHeight: 23, color: "#425449" },
  card: { borderWidth: 1, borderColor: "#dce3da", borderRadius: 14, padding: 18, gap: 12, backgroundColor: "white" }, title: { fontSize: 20, fontWeight: "700", color: "#215c43" },
  button: { minHeight: 48, backgroundColor: "#215c43", borderRadius: 9, padding: 12, alignItems: "center", justifyContent: "center" }, buttonText: { color: "white", fontWeight: "700" },
  linkButton: { minHeight: 44, paddingVertical: 12 }, link: { color: "#215c43", textDecorationLine: "underline", fontSize: 15 }, small: { fontSize: 12, lineHeight: 19, color: "#667568" }, notice: { fontSize: 14, lineHeight: 22, color: "#215c43" }, error: { fontSize: 14, lineHeight: 22, color: "#9d2424" }, disabled: { opacity: 0.45 },
});
