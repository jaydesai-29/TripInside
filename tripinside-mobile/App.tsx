import React, { useEffect, useState } from "react";
import { AppState, BackHandler, Linking, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import SEED_TRIPS_RAW from "./src/data/seedTrips.json";
import { FloatingDock } from "./src/components/FloatingDock";
import { TripDetailSheet, type PackItem, type SplitExpense } from "./src/components/TripDetailSheet";
import { TripSwitcherSheet } from "./src/components/TripSwitcherSheet";
import { PassportSheet } from "./src/components/PassportSheet";
import { VaultSheet, type VaultEntry } from "./src/components/VaultSheet";
import { WelcomeSheet } from "./src/components/WelcomeSheet";
import { CloudSyncSheet } from "./src/components/CloudSyncSheet";
import { AuthSheet } from "./src/components/AuthSheet";
import { StudentHubSheet } from "./src/components/StudentHubSheet";
import { ErrorBoundary } from "./src/components/ErrorBoundary";
import { loadApiBase, loadStoredUser, saveStoredUser, setSessionToken, type StoredUser } from "./src/lib/apiConfig";
import { verifySession } from "./src/lib/backendClient";
import { loadSecureVault, saveSecureVault } from "./src/lib/secureVault";
import { enqueueSync, flushSyncQueue, loadSyncState } from "./src/lib/offlineQueue";
import { syncLiveFxRates } from "./src/lib/format";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ExploreScreen } from "./src/screens/ExploreScreen";
import { RoutesScreen } from "./src/screens/RoutesScreen";
import { PlanBScreen } from "./src/screens/PlanBScreen";
import { SafetyScreen } from "./src/screens/SafetyScreen";
import { AiCopilotScreen } from "./src/screens/AiCopilotScreen";
import { ThemeProvider, useTheme } from "./src/theme/ThemeContext";
import type { CurrencyCode, Destination, TabId, Trip } from "./src/types";

const SEED_TRIPS = SEED_TRIPS_RAW as Trip[];
const CURRENCIES: CurrencyCode[] = ["INR", "USD", "EUR", "GBP"];
const WISHLIST_KEY = "ti_mob_wishlist_v1";
const CURRENCY_KEY = "ti_mob_currency_v1";
const TRIPS_KEY = "ti_mob_trips_v2";
const EXP_KEY = "ti_mob_expenses_v1";
const PACK_KEY = "ti_mob_pack_v1";
const ONBOARD_KEY = "ti_mob_onboard_v1";

const DEFAULT_PACK: PackItem[] = [
  { id: "p1", label: "ID / Passport & hotel copies", done: true },
  { id: "p2", label: "Power bank & universal adapter", done: false },
  { id: "p3", label: "Light rain jacket / scarf", done: false },
  { id: "p4", label: "Basic meds, ORS & sanitizer", done: false },
  { id: "p5", label: "Comfortable walking shoes", done: false },
];

function TripInsideShell() {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const [tab, setTab] = useState<TabId>("home");
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [wishlist, setWishlist] = useState<string[]>(["udaipur", "santorini"]);
  const [selectedDest, setSelectedDest] = useState<Destination | null>(null);
  const [trips, setTrips] = useState<Trip[]>(SEED_TRIPS);
  const [activeTripId, setActiveTripId] = useState<string>(SEED_TRIPS[0].id);
  const [backupTrip, setBackupTrip] = useState<Trip | null>(null);
  const [tripSheetOpen, setTripSheetOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [passportOpen, setPassportOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [studentOpen, setStudentOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [cloudUser, setCloudUser] = useState<StoredUser | null>(null);
  const [pendingSync, setPendingSync] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [, setFxTick] = useState(0);
  const [aiSeedPrompt, setAiSeedPrompt] = useState<string | null>(null);
  const [corridorSeed, setCorridorSeed] = useState<{ from: string; to: string; nonce: number } | null>(null);
  const [safetySeed, setSafetySeed] = useState<{ country?: string; city?: string; nonce: number } | null>(null);
  const [planBUsed, setPlanBUsed] = useState(false);
  const [vaultItems, setVaultItems] = useState<VaultEntry[]>([
    { id: "v0", kind: "Flight", title: "Sample — Add your PNR", refCode: "TI2026X", expiryOrDate: "Editable" },
  ]);
  const [expenses, setExpenses] = useState<SplitExpense[]>([
    { id: "e1", label: "Lakeside Dinner", paidBy: "You", amountLocal: 3600 },
  ]);
  const [packItems, setPackItems] = useState<PackItem[]>(DEFAULT_PACK);

  const activeTrip = trips.find((t) => t.id === activeTripId) ?? trips[0];

  // Native Android hardware/gesture Back returns to Home tab instead of quitting app
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (tripSheetOpen) { setTripSheetOpen(false); return true; }
      if (switcherOpen) { setSwitcherOpen(false); return true; }
      if (passportOpen) { setPassportOpen(false); return true; }
      if (vaultOpen) { setVaultOpen(false); return true; }
      if (cloudOpen) { setCloudOpen(false); return true; }
      if (authOpen) { setAuthOpen(false); return true; }
      if (studentOpen) { setStudentOpen(false); return true; }
      if (selectedDest) { setSelectedDest(null); return true; }
      if (tab !== "home") { setTab("home"); return true; }
      return false;
    });
    return () => sub.remove();
  }, [tab, tripSheetOpen, switcherOpen, passportOpen, vaultOpen, cloudOpen, authOpen, studentOpen, selectedDest]);

  useEffect(() => {
    void (async () => {
      try {
        const w = await AsyncStorage.getItem(WISHLIST_KEY);
        if (w) setWishlist(JSON.parse(w));
        const cur = await AsyncStorage.getItem(CURRENCY_KEY);
        if (cur && CURRENCIES.includes(cur as CurrencyCode)) setCurrency(cur as CurrencyCode);
        const trs = await AsyncStorage.getItem(TRIPS_KEY);
        if (trs) {
          const parsed = JSON.parse(trs) as Trip[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setTrips(parsed);
            setActiveTripId(parsed[0].id);
          }
        }
        const ex = await AsyncStorage.getItem(EXP_KEY);
        if (ex) setExpenses(JSON.parse(ex));
        const pk = await AsyncStorage.getItem(PACK_KEY);
        if (pk) setPackItems(JSON.parse(pk));
        const secureVault = await loadSecureVault<VaultEntry[]>();
        if (Array.isArray(secureVault)) setVaultItems(secureVault);
        const seen = await AsyncStorage.getItem(ONBOARD_KEY);
        if (!seen) setWelcomeOpen(true);
        await loadApiBase();
        const savedUser = await loadStoredUser();
        if (savedUser) setCloudUser(savedUser);
        const sState = await loadSyncState();
        setPendingSync(sState.pending.length);
        setLastSyncedAt(sState.lastSyncedAt);
        // Verify stored Bearer token against backend on boot (clears revoked sessions cleanly)
        const checked = await verifySession();
        if (!checked.offline) {
          setCloudUser(checked.user);
        }
      } catch {
        // ignore storage errors
      }
    })();
    void syncLiveFxRates().then((ok) => {
      if (ok) setFxTick((n) => n + 1);
    });
  }, []);

  const toggleCurrency = () => {
    const next = CURRENCIES[(CURRENCIES.indexOf(currency) + 1) % CURRENCIES.length];
    setCurrency(next);
    void AsyncStorage.setItem(CURRENCY_KEY, next);
  };

  const toggleWishlist = (id: string) => {
    setWishlist((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      void AsyncStorage.setItem(WISHLIST_KEY, JSON.stringify(next));
      return next;
    });
  };

  const persistTrips = (next: Trip[]) => {
    setTrips(next);
    void AsyncStorage.setItem(TRIPS_KEY, JSON.stringify(next));
    void enqueueSync("trips").then((q) => setPendingSync(q.length));
  };

  const persistActiveTrip = (next: Trip) => {
    persistTrips(trips.map((t) => (t.id === next.id ? next : t)));
  };

  const persistExpenses = (next: SplitExpense[]) => {
    setExpenses(next);
    void AsyncStorage.setItem(EXP_KEY, JSON.stringify(next));
    void enqueueSync("vault").then((q) => setPendingSync(q.length));
  };

  const persistPack = (next: PackItem[]) => {
    setPackItems(next);
    void AsyncStorage.setItem(PACK_KEY, JSON.stringify(next));
    void enqueueSync("vault").then((q) => setPendingSync(q.length));
  };

  const persistVault = (next: VaultEntry[]) => {
    setVaultItems(next);
    void saveSecureVault(next);
    void enqueueSync("vault").then((q) => setPendingSync(q.length));
  };

  // Handle OAuth deep-link callback: tripinside://auth?token=...&id=...&email=...&name=...
  useEffect(() => {
    const consumeUrl = async (rawUrl: string | null | undefined) => {
      if (!rawUrl || !rawUrl.startsWith("tripinside://auth")) return;
      try {
        const parsed = new URL(rawUrl);
        const token = parsed.searchParams.get("token");
        const email = parsed.searchParams.get("email");
        const name = parsed.searchParams.get("name") || "Traveler";
        const id = parsed.searchParams.get("id") || `usr_${Date.now()}`;
        if (token && email) {
          await setSessionToken(token);
          const u: StoredUser = { id, email, name };
          await saveStoredUser(u);
          setCloudUser(u);
          setAuthOpen(false);
        }
      } catch {
        // ignore malformed deep link
      }
    };
    void Linking.getInitialURL().then(consumeUrl);
    const sub = Linking.addEventListener("url", (ev) => {
      void consumeUrl(ev.url);
    });
    return () => sub.remove();
  }, []);

  // Auto-reverify session & flush offline outbox whenever app returns to foreground
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && cloudUser) {
        void verifySession().then((checked) => {
          if (!checked.offline && !checked.user) {
            setCloudUser(null);
            return;
          }
          if (pendingSync > 0) {
            void flushSyncQueue(trips, { expenses, packItems, vaultItems, wishlistIds: wishlist }).then((r) => {
              setPendingSync(r.remaining.length);
              if (r.lastSyncedAt) setLastSyncedAt(r.lastSyncedAt);
            });
          }
        });
      }
    });
    return () => sub.remove();
  }, [cloudUser, pendingSync, trips, expenses, packItems, vaultItems, wishlist]);

  const packPct = packItems.length
    ? Math.round((packItems.filter((p) => p.done).length / packItems.length) * 100)
    : 0;

  const handleAddDestToTrip = (dest: Destination) => {
    const exists = activeTrip.cities.some((c) => c.name.toLowerCase() === dest.name.toLowerCase());
    const cityId = exists
      ? activeTrip.cities.find((c) => c.name.toLowerCase() === dest.name.toLowerCase())!.id
      : `city_${Date.now()}`;
    const nextCities = exists
      ? activeTrip.cities
      : [...activeTrip.cities, { id: cityId, name: dest.name, country: dest.country, days: dest.suggestedDays }];
    const nextDay = Math.max(0, ...activeTrip.activities.map((a) => a.dayIndex)) + 1;
    const addedActs = dest.highlights.slice(0, 2).map((h, i) => ({
      id: `act_${Date.now()}_${i}`,
      cityId,
      dayIndex: nextDay,
      title: h.title,
      category: h.category,
      startTime: h.startTime,
      endTime: h.endTime,
      costUsd: h.costUsd,
      notes: h.notes,
    }));
    persistActiveTrip({ ...activeTrip, cities: nextCities, activities: [...activeTrip.activities, ...addedActs] });
  };

  const openDestination = (dest: Destination) => {
    setSelectedDest(dest);
    setTab("explore");
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <View style={{ flex: 1 }}>
        {tab === "home" ? (
          <HomeScreen
            activeTrip={activeTrip}
            tripCount={trips.length}
            currency={currency}
            wishlistCount={wishlist.length}
            planBActive={Boolean(backupTrip)}
            authUser={cloudUser}
            pendingSync={pendingSync}
            onToggleCurrency={toggleCurrency}
            onNavigate={setTab}
            onOpenDestination={openDestination}
            onOpenTripSheet={() => setTripSheetOpen(true)}
            onOpenTripSwitcher={() => setSwitcherOpen(true)}
            onOpenPassport={() => setPassportOpen(true)}
            onOpenCloud={() => setAuthOpen(true)}
            onOpenStudentHub={() => setStudentOpen(true)}
            onOpenCorridor={(from, to) => {
              setCorridorSeed({ from, to, nonce: Date.now() });
              setTab("routes");
            }}
            onQuickSearch={() => setTab("explore")}
            onRefreshLive={async () => {
              const ok = await syncLiveFxRates();
              if (ok) setFxTick((n) => n + 1);
            }}
          />
        ) : tab === "explore" ? (
          <ExploreScreen
            currency={currency}
            wishlist={wishlist}
            activeTripTitle={activeTrip.title}
            selectedDest={selectedDest}
            onSelectDest={setSelectedDest}
            onToggleWishlist={toggleWishlist}
            onAddDestToTrip={handleAddDestToTrip}
            onAskAiAbout={(dest) => {
              setAiSeedPrompt(`Plan ${dest.name} with top highlights and budget`);
              setTab("ai");
            }}
            onRouteTo={(dest) => {
              const origin = activeTrip.cities[0]?.name && activeTrip.cities[0].name.toLowerCase() !== dest.name.toLowerCase()
                ? activeTrip.cities[0].name
                : "Ahmedabad";
              setCorridorSeed({ from: origin, to: dest.name, nonce: Date.now() });
              setTab("routes");
            }}
            onRouteCorridor={(from, to) => {
              setCorridorSeed({ from, to, nonce: Date.now() });
              setTab("routes");
            }}
            onAskAiPrompt={(prompt) => {
              setAiSeedPrompt(prompt);
              setTab("ai");
            }}
            onOpenPlanB={() => setTab("planb")}
            onOpenSafetyFor={(dest) => {
              setSafetySeed({ country: dest.country, city: dest.name, nonce: Date.now() });
              setTab("safety");
            }}
          />
        ) : tab === "routes" ? (
          <RoutesScreen
            currency={currency}
            initialCorridor={corridorSeed}
            onOpenStudentHub={() => setStudentOpen(true)}
            onAskAi={(prompt) => {
              setAiSeedPrompt(prompt);
              setTab("ai");
            }}
          />
        ) : tab === "planb" ? (
          <PlanBScreen
            trip={activeTrip}
            backupTrip={backupTrip}
            currency={currency}
            onApplyPlanB={(next) => {
              if (!backupTrip) setBackupTrip(activeTrip);
              setPlanBUsed(true);
              persistActiveTrip(next);
            }}
            onUndoPlanB={() => {
              if (backupTrip) {
                persistActiveTrip(backupTrip);
                setBackupTrip(null);
              }
            }}
            onOpenSafety={(city, country) => {
              setSafetySeed({ city, country, nonce: Date.now() });
              setTab("safety");
            }}
            onAskAi={(prompt) => {
              setAiSeedPrompt(prompt);
              setTab("ai");
            }}
          />
        ) : tab === "safety" ? (
          <SafetyScreen
            vaultCount={vaultItems.length}
            defaultCountry={safetySeed?.country ?? activeTrip.cities[0]?.country}
            defaultCity={safetySeed?.city ?? activeTrip.cities[0]?.name}
            seedNonce={safetySeed?.nonce}
            onOpenVault={() => setVaultOpen(true)}
            onOpenPlanB={() => setTab("planb")}
            onAskAi={(prompt) => {
              setAiSeedPrompt(prompt);
              setTab("ai");
            }}
          />
        ) : (
          <AiCopilotScreen
            currency={currency}
            activeTripsSummary={trips.map((t) => `${t.title}: ${t.cities.map((c) => c.name).join("→")}`).join(" | ")}
            activeCity={activeTrip.cities[0]?.name}
            activeCountry={activeTrip.cities[0]?.country}
            initialPrompt={aiSeedPrompt}
            onConsumePrompt={() => setAiSeedPrompt(null)}
            onBack={() => setTab("home")}
          />
        )}
      </View>

      <FloatingDock active={tab} onSelect={setTab} bottomInset={insets.bottom} />

      <TripDetailSheet
        visible={tripSheetOpen}
        trip={activeTrip}
        currency={currency}
        expenses={expenses}
        packItems={packItems}
        onClose={() => setTripSheetOpen(false)}
        onAddStop={(item) => persistActiveTrip({ ...activeTrip, activities: [...activeTrip.activities, item] })}
        onDeleteStop={(id) => persistActiveTrip({ ...activeTrip, activities: activeTrip.activities.filter((a) => a.id !== id) })}
        onAddExpense={(exp) => persistExpenses([exp, ...expenses])}
        onDeleteExpense={(id) => persistExpenses(expenses.filter((e) => e.id !== id))}
        onTogglePack={(id) => persistPack(packItems.map((p) => (p.id === id ? { ...p, done: !p.done } : p)))}
        onAddPack={(label) => persistPack([{ id: `p_${Date.now()}`, label, done: false }, ...packItems])}
        onDeletePack={(id) => persistPack(packItems.filter((p) => p.id !== id))}
      />

      <TripSwitcherSheet
        visible={switcherOpen}
        trips={trips}
        activeTripId={activeTrip.id}
        currency={currency}
        onClose={() => setSwitcherOpen(false)}
        onSelectTrip={(id) => {
          setBackupTrip(null);
          setActiveTripId(id);
        }}
        onCreateTrip={(newTrip) => {
          setBackupTrip(null);
          persistTrips([newTrip, ...trips]);
          setActiveTripId(newTrip.id);
        }}
        onDeleteTrip={(id) => {
          const next = trips.filter((t) => t.id !== id);
          if (next.length > 0) {
            persistTrips(next);
            if (activeTripId === id) setActiveTripId(next[0].id);
          }
        }}
      />
      <PassportSheet
        visible={passportOpen}
        trips={trips}
        wishlist={wishlist}
        packPct={packPct}
        planBUsed={planBUsed || Boolean(backupTrip)}
        onClose={() => setPassportOpen(false)}
      />

      <VaultSheet
        visible={vaultOpen}
        items={vaultItems}
        onClose={() => setVaultOpen(false)}
        onAdd={(item) => persistVault([item, ...vaultItems])}
        onDelete={(id) => persistVault(vaultItems.filter((x) => x.id !== id))}
      />

      <StudentHubSheet
        visible={studentOpen}
        currency={currency}
        onClose={() => setStudentOpen(false)}
        onOpenRoutes={(from, to) => {
          if (from && to) {
            setCorridorSeed({ from, to, nonce: Date.now() });
          }
          setTab("routes");
        }}
        onOpenSafety={() => {
          setSafetySeed({ country: activeTrip.cities[0]?.country ?? "India", city: activeTrip.cities[0]?.name, nonce: Date.now() });
          setTab("safety");
        }}
      />

      <AuthSheet
        visible={authOpen}
        user={cloudUser}
        pendingCount={pendingSync}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setAuthOpen(false)}
        onAuthChange={setCloudUser}
        onManualSync={async () => {
          const r = await flushSyncQueue(trips, { expenses, packItems, vaultItems, wishlistIds: wishlist });
          setPendingSync(r.remaining.length);
          if (r.lastSyncedAt) setLastSyncedAt(r.lastSyncedAt);
        }}
        onOpenSecuritySettings={() => setCloudOpen(true)}
      />

      <CloudSyncSheet
        visible={cloudOpen}
        user={cloudUser}
        trips={trips}
        vaultPayload={{ expenses, packItems, vaultItems, wishlistIds: wishlist }}
        pendingCount={pendingSync}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setCloudOpen(false)}
        onUserChange={setCloudUser}
        onAccountWiped={() => {
          setTrips(SEED_TRIPS);
          setActiveTripId(SEED_TRIPS[0].id);
          setExpenses([]);
          setPackItems(DEFAULT_PACK);
          setVaultItems([]);
          setWishlist([]);
          setPendingSync(0);
          setLastSyncedAt(null);
          void saveSecureVault([]);
          void AsyncStorage.multiRemove([
            TRIPS_KEY,
            EXP_KEY,
            PACK_KEY,
            WISHLIST_KEY,
            "ti_mob_ai_history_v1",
            "ti_mob_sync_queue_v1",
            "ti_mob_vault_v1",
          ]);
        }}
        onPulledTrips={(next) => {
          setTrips(next);
          setActiveTripId(next[0].id);
          void AsyncStorage.setItem(TRIPS_KEY, JSON.stringify(next));
        }}
        onPulledVault={(vault) => {
          if (Array.isArray(vault.expenses)) {
            setExpenses(vault.expenses as SplitExpense[]);
            void AsyncStorage.setItem(EXP_KEY, JSON.stringify(vault.expenses));
          }
          if (Array.isArray(vault.packItems)) {
            setPackItems(vault.packItems as PackItem[]);
            void AsyncStorage.setItem(PACK_KEY, JSON.stringify(vault.packItems));
          }
          if (Array.isArray(vault.vaultItems)) {
            setVaultItems(vault.vaultItems as VaultEntry[]);
            void saveSecureVault(vault.vaultItems);
          }
          if (Array.isArray(vault.wishlistIds)) {
            setWishlist(vault.wishlistIds as string[]);
            void AsyncStorage.setItem(WISHLIST_KEY, JSON.stringify(vault.wishlistIds));
          }
        }}
        onSyncMeta={(cnt, ts) => {
          setPendingSync(cnt);
          setLastSyncedAt(ts);
        }}
      />

      <WelcomeSheet
        visible={welcomeOpen}
        currency={currency}
        onSelectCurrency={(c) => {
          setCurrency(c);
          void AsyncStorage.setItem(CURRENCY_KEY, c);
        }}
        onComplete={() => {
          setWelcomeOpen(false);
          void AsyncStorage.setItem(ONBOARD_KEY, "1");
        }}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorBoundary>
          <TripInsideShell />
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
