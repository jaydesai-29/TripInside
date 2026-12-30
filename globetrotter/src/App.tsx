import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Toaster, toast } from "sonner";
import { Navbar } from "./components/Navbar";
import { ScrollChrome } from "./components/ScrollChrome";
import { ErrorBoundary } from "./components/ErrorBoundary";

gsap.registerPlugin(ScrollTrigger);
import { HomeView } from "./components/HomeView";
import { ShareModal } from "./components/ShareModal";
import { CreateTripModal } from "./components/CreateTripModal";
import { CommandPalette } from "./components/CommandPalette";
import { TravelAssistant } from "./components/TravelAssistant";
import { fireConfetti } from "./lib/confetti";
import { COMMUNITY_TEMPLATES, SEED_TRIPS } from "./data/seedTrips";
import { TRAVEL_AGENTS } from "./data/services";
import type {
  AppRoute,
  AuthUser,
  BookingReceipt,
  CurrencyCode,
  DestinationTemplate,
  EmergencyContact,
  FareWatchItem,
  LuggageItem,
  SavedBookingRef,
  ServicePlan,
  SplitExpense,
  TravelAgent,
  TravelDocument,
  Trip,
  UserSettings,
  UserVaultPayload,
} from "./types";
import { BrandLogo } from "./components/BrandLogo";
import {
  fetchCurrentUser,
  pullCloudTrips,
  pullCloudVault,
  pushCloudTrips,
  pushCloudVault,
} from "./lib/apiClient";
import { addDays, applyLiveFxRates, getFxMeta, uid } from "./lib/utils";
import { fetchLiveFxRates } from "./lib/services";

const IS_FB_CONFIGURED = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
    import.meta.env.VITE_FIREBASE_APP_ID &&
    import.meta.env.VITE_FIREBASE_PROJECT_ID
);
const FB_SESSION_HINT = "ti_fb_session";

const TripsView = lazy(() =>
  import("./components/TripsView").then((m) => ({ default: m.TripsView }))
);
const DiscoverView = lazy(() =>
  import("./components/DiscoverView").then((m) => ({ default: m.DiscoverView }))
);
const PlannerView = lazy(() =>
  import("./components/PlannerView").then((m) => ({ default: m.PlannerView }))
);
const CommunityView = lazy(() =>
  import("./components/CommunityView").then((m) => ({ default: m.CommunityView }))
);
const SettingsView = lazy(() =>
  import("./components/SettingsView").then((m) => ({ default: m.SettingsView }))
);
const LegalView = lazy(() =>
  import("./components/LegalView").then((m) => ({ default: m.LegalView }))
);
const SharedTripView = lazy(() =>
  import("./components/SharedTripView").then((m) => ({ default: m.SharedTripView }))
);
const SharedBatchView = lazy(() =>
  import("./components/SharedBatchView").then((m) => ({ default: m.SharedBatchView }))
);
const AuthModal = lazy(() =>
  import("./components/AuthModal").then((m) => ({ default: m.AuthModal }))
);
const TripBuilderView = lazy(() =>
  import("./components/TripBuilderView").then((m) => ({ default: m.TripBuilderView }))
);
const BudgetView = lazy(() =>
  import("./components/BudgetView").then((m) => ({ default: m.BudgetView }))
);
const CalendarView = lazy(() =>
  import("./components/CalendarView").then((m) => ({ default: m.CalendarView }))
);
const BookingsView = lazy(() =>
  import("./components/BookingsView").then((m) => ({ default: m.BookingsView }))
);
const InsideToolsView = lazy(() =>
  import("./components/InsideToolsView").then((m) => ({ default: m.InsideToolsView }))
);

const TRIPS_STORAGE_KEY = "tripinside_trips_v1";
const SETTINGS_STORAGE_KEY = "tripinside_settings_v1";
const RECEIPTS_STORAGE_KEY = "tripinside_receipts_v1";
const SPLIT_STORAGE_KEY = "tripinside_split_expenses_v1";
const AGENTS_STORAGE_KEY = "tripinside_agents_v1";
const BOOKING_REFS_KEY = "tripinside_booking_refs_v1";
const FARE_WATCH_KEY = "tripinside_fare_watches_v1";
const DOCS_KEY = "tripinside_documents_v1";
const LUGGAGE_KEY = "tripinside_luggage_v1";
const CONTACTS_KEY = "tripinside_contacts_v1";
const WISHLIST_KEY = "tripinside_wishlist_v1";

function loadJsonArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as T[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadBookingRefs(): SavedBookingRef[] {
  try {
    const raw = localStorage.getItem(BOOKING_REFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedBookingRef[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadFareWatches(): FareWatchItem[] {
  try {
    const raw = localStorage.getItem(FARE_WATCH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FareWatchItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const DEFAULT_SETTINGS: UserSettings = {
  name: "Traveler",
  homeCity: "Ahmedabad",
  currency: "INR",
  units: "km",
};

function loadAgents(): TravelAgent[] {
  try {
    const raw = localStorage.getItem(AGENTS_STORAGE_KEY);
    if (!raw) return TRAVEL_AGENTS;
    const parsed = JSON.parse(raw) as TravelAgent[];
    return Array.isArray(parsed) ? parsed : TRAVEL_AGENTS;
  } catch {
    return TRAVEL_AGENTS;
  }
}

function loadReceipts(): BookingReceipt[] {
  try {
    const raw =
      localStorage.getItem(RECEIPTS_STORAGE_KEY) ??
      localStorage.getItem("globetrotter_receipts_v1");
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BookingReceipt[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSplitExpenses(): SplitExpense[] {
  try {
    const raw = localStorage.getItem(SPLIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SplitExpense[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadTrips(): Trip[] {
  try {
    const raw =
      localStorage.getItem(TRIPS_STORAGE_KEY) ??
      localStorage.getItem("globetrotter_trips_v1");
    if (!raw) return SEED_TRIPS;
    const parsed = JSON.parse(raw) as Trip[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_TRIPS;
  } catch {
    return SEED_TRIPS;
  }
}

function loadSettings(): UserSettings {
  try {
    const raw =
      localStorage.getItem(SETTINGS_STORAGE_KEY) ??
      localStorage.getItem("globetrotter_settings_v1");
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function App() {
  const [trips, setTrips] = useState<Trip[]>(loadTrips);
  const [settings, setSettings] = useState<UserSettings>(loadSettings);
  const [receipts, setReceipts] = useState<BookingReceipt[]>(loadReceipts);
  const [splitExpenses, setSplitExpenses] = useState<SplitExpense[]>(loadSplitExpenses);
  const [agents, setAgents] = useState<TravelAgent[]>(loadAgents);
  const [bookingRefs, setBookingRefs] = useState<SavedBookingRef[]>(loadBookingRefs);
  const [fareWatches, setFareWatches] = useState<FareWatchItem[]>(loadFareWatches);
  const [documents, setDocuments] = useState<TravelDocument[]>(() => loadJsonArray<TravelDocument>(DOCS_KEY));
  const [luggage, setLuggage] = useState<LuggageItem[]>(() => loadJsonArray<LuggageItem>(LUGGAGE_KEY));
  const [contacts, setContacts] = useState<EmergencyContact[]>(() => loadJsonArray<EmergencyContact>(CONTACTS_KEY));
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => loadJsonArray<string>(WISHLIST_KEY));
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [, setFxVersion] = useState(0);

  const buildVault = (): UserVaultPayload => ({
    documents,
    luggage,
    contacts,
    wishlistIds,
    splitExpenses,
    bookingRefs,
    fareWatches,
  });

  const runCloudSync = async (direction: "push" | "pull" = "push") => {
    setSyncStatus("syncing");
    try {
      if (IS_FB_CONFIGURED && authUser) {
        const fb = await import("./lib/firebase");
        if (direction === "pull") {
          const data = await fb.pullUserDataFromFirestore(authUser.id);
          if (data?.trips && data.trips.length > 0) setTrips(data.trips);
          else await fb.syncTripsToFirestore(authUser.id, trips);
          if (data?.vault) {
            if (Array.isArray(data.vault.documents)) setDocuments(data.vault.documents);
            if (Array.isArray(data.vault.luggage)) setLuggage(data.vault.luggage);
            if (Array.isArray(data.vault.contacts)) setContacts(data.vault.contacts);
            if (Array.isArray(data.vault.wishlistIds)) setWishlistIds(data.vault.wishlistIds);
            if (Array.isArray(data.vault.splitExpenses)) setSplitExpenses(data.vault.splitExpenses);
            if (Array.isArray(data.vault.bookingRefs)) setBookingRefs(data.vault.bookingRefs);
            if (Array.isArray(data.vault.fareWatches)) setFareWatches(data.vault.fareWatches);
          } else {
            await fb.syncVaultToFirestore(authUser.id, buildVault());
          }
        } else {
          await Promise.all([
            fb.syncTripsToFirestore(authUser.id, trips),
            fb.syncVaultToFirestore(authUser.id, buildVault()),
          ]);
        }
        setSyncStatus("synced");
        setLastSyncedAt(new Date().toISOString());
        return;
      }

      if (direction === "pull") {
        const [cloudTrips, cloudVault] = await Promise.all([pullCloudTrips(), pullCloudVault()]);
        if (cloudTrips && cloudTrips.length > 0) setTrips(cloudTrips);
        else await pushCloudTrips(trips);

        if (cloudVault) {
          if (Array.isArray(cloudVault.documents)) setDocuments(cloudVault.documents);
          if (Array.isArray(cloudVault.luggage)) setLuggage(cloudVault.luggage);
          if (Array.isArray(cloudVault.contacts)) setContacts(cloudVault.contacts);
          if (Array.isArray(cloudVault.wishlistIds)) setWishlistIds(cloudVault.wishlistIds);
          if (Array.isArray(cloudVault.splitExpenses)) setSplitExpenses(cloudVault.splitExpenses);
          if (Array.isArray(cloudVault.bookingRefs)) setBookingRefs(cloudVault.bookingRefs);
          if (Array.isArray(cloudVault.fareWatches)) setFareWatches(cloudVault.fareWatches);
        } else {
          await pushCloudVault(buildVault());
        }
      } else {
        const [okTrips, okVault] = await Promise.all([pushCloudTrips(trips), pushCloudVault(buildVault())]);
        if (!okTrips || !okVault) throw new Error("sync failed");
      }
      setSyncStatus("synced");
      setLastSyncedAt(new Date().toISOString());
    } catch {
      setSyncStatus("error");
    }
  };

  // Hydrate accessible display preferences on initial boot
  useEffect(() => {
    try {
      if (localStorage.getItem("ti_pref_large_font") === "1") document.documentElement.dataset.font = "large";
      if (localStorage.getItem("ti_pref_reduced_motion") === "1") document.documentElement.dataset.motion = "reduced";
    } catch {
      // ignore
    }
  }, []);

  // Surface OAuth callback error messages cleanly if redirected back with ?auth_error=
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authErr = params.get("auth_error");
    if (authErr) {
      showToast(authErr, "error");
      params.delete("auth_error");
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
      window.history.replaceState({}, "", next);
    }
  }, []);

  // Hydrate authenticated session on mount without blocking guests with Firebase SDK (750kB)
  useEffect(() => {
    if (IS_FB_CONFIGURED) {
      let hasHint = false;
      try {
        hasHint = localStorage.getItem(FB_SESSION_HINT) === "1";
      } catch {
        hasHint = false;
      }
      if (!hasHint) return;
      let active = true;
      let unsub: (() => void) | undefined;
      void import("./lib/firebase").then((fb) => {
        if (!active) return;
        unsub = fb.observeFirebaseAuth((user) => {
          setAuthUser(user);
          if (user) {
            try { localStorage.setItem(FB_SESSION_HINT, "1"); } catch { /* ignore */ }
            void runCloudSync("pull");
          } else {
            try { localStorage.removeItem(FB_SESSION_HINT); } catch { /* ignore */ }
          }
        });
      });
      return () => {
        active = false;
        unsub?.();
      };
    }
    let active = true;
    void fetchCurrentUser().then((user) => {
      if (!active || !user) return;
      setAuthUser(user);
      void runCloudSync("pull");
    });
    return () => {
      active = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist new vault slices locally
  useEffect(() => {
    try { localStorage.setItem(DOCS_KEY, JSON.stringify(documents)); } catch { /* ignore */ }
  }, [documents]);
  useEffect(() => {
    try { localStorage.setItem(LUGGAGE_KEY, JSON.stringify(luggage)); } catch { /* ignore */ }
  }, [luggage]);
  useEffect(() => {
    try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts)); } catch { /* ignore */ }
  }, [contacts]);
  useEffect(() => {
    try { localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlistIds)); } catch { /* ignore */ }
  }, [wishlistIds]);

  // Debounced auto-sync when signed in
  useEffect(() => {
    if (!authUser) return;
    const timer = window.setTimeout(() => {
      void runCloudSync("push");
    }, 1200);
    return () => window.clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trips, documents, luggage, contacts, wishlistIds, splitExpenses, bookingRefs, fareWatches, authUser?.id]);

  // Hydrate real daily FX rates from Frankfurter (ECB) on load
  useEffect(() => {
    let active = true;
    void fetchLiveFxRates().then((res) => {
      if (active && res) {
        applyLiveFxRates(res.rates, res.date);
        setFxVersion((v) => v + 1);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  const [route, setRoute] = useState<AppRoute>(() => {
    const params = new URLSearchParams(window.location.search);
    const share = params.get("share");
    if (share) return { view: "shared", encoded: share };
    return { view: "home" };
  });
  const [batchToken, setBatchToken] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("batch");
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [shareTripId, setShareTripId] = useState<string | null>(null);
  const [lenisInstance, setLenisInstance] = useState<Lenis | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const showToast = (msg: string, type: "default" | "success" | "error" = "default") => {
    if (type === "error") toast.error(msg);
    else if (type === "success") toast.success(msg);
    else toast(msg);
  };

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(trips));
    } catch {
      // ignore quota errors
    }
  }, [trips]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(receipts));
    } catch {
      // ignore quota errors
    }
  }, [receipts]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_STORAGE_KEY, JSON.stringify(splitExpenses));
    } catch {
      // ignore quota errors
    }
  }, [splitExpenses]);

  useEffect(() => {
    try {
      localStorage.setItem(AGENTS_STORAGE_KEY, JSON.stringify(agents));
    } catch {
      // ignore quota errors
    }
  }, [agents]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKING_REFS_KEY, JSON.stringify(bookingRefs));
    } catch {
      // ignore quota errors
    }
  }, [bookingRefs]);

  useEffect(() => {
    try {
      localStorage.setItem(FARE_WATCH_KEY, JSON.stringify(fareWatches));
    } catch {
      // ignore quota errors
    }
  }, [fareWatches]);

  // Lenis smooth scroll synced cleanly with GSAP ScrollTrigger (single autoRaf driver).
  // respectReducedMotion keeps scroll sync active while disabling smoothing for reduced motion.
  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      duration: 1.0,
      anchors: { offset: -84 },
      autoToggle: true,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
      respectReducedMotion: true,
    });
    lenisRef.current = lenis;
    setLenisInstance(lenis);
    lenis.on("scroll", ScrollTrigger.update);

    const onPopState = () => {
      lenis.reset();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      lenis.off("scroll", ScrollTrigger.update);
      lenis.destroy();
      lenisRef.current = null;
      setLenisInstance(null);
    };
  }, []);

  // Pause background Lenis scroll while modal overlays are open
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (authOpen || createOpen || commandOpen || Boolean(shareTripId)) {
      lenis.stop();
    } else {
      lenis.start();
    }
  }, [authOpen, createOpen, commandOpen, shareTripId]);

  const navigate = (next: AppRoute) => {
    if (next.view !== "shared" && window.location.search.includes("share=")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
    setRoute(next);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
      requestAnimationFrame(() => ScrollTrigger.refresh());
    } else {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  const handleUpdateTrip = (updated: Trip) => {
    setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  };

  const handleCreateTrip = (trip: Trip) => {
    setTrips((prev) => [trip, ...prev]);
    fireConfetti();
    navigate({ view: "trip", tripId: trip.id });
    showToast(`Created "${trip.title}"`, "success");
  };

  const handleDuplicateTrip = (tripId: string) => {
    const source = trips.find((t) => t.id === tripId);
    if (!source) return;
    const copy = cloneTripWithNewIds(source, `${source.title} (Copy)`, settings.name);
    setTrips((prev) => [copy, ...prev]);
    showToast(`Duplicated "${source.title}"`);
  };

  const handleDeleteTrip = (tripId: string) => {
    const target = trips.find((t) => t.id === tripId);
    setTrips((prev) => prev.filter((t) => t.id !== tripId));
    if (route.view === "trip" && route.tripId === tripId) {
      navigate({ view: "trips" });
    }
    if (target) showToast(`Removed "${target.title}"`);
  };

  const handleAddDestinationToTrip = (tripId: string, dest: DestinationTemplate) => {
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return;
    const last = trip.cities[trip.cities.length - 1];
    const arrival = last ? last.departureDate : trip.startDate;
    const departure = addDays(arrival, Math.max(1, dest.suggestedDays - 1));
    const cityId = uid("city");
    const newCity = {
      id: cityId,
      name: dest.name,
      country: dest.country,
      lat: dest.lat,
      lng: dest.lng,
      arrivalDate: arrival,
      departureDate: departure,
      notes: dest.tagline,
      color: "#0B6E99",
      heroTone: dest.gradient,
    };
    const newActs = dest.highlights.map((h, i) => ({
      id: uid("act"),
      cityId,
      dayIndex: (i % dest.suggestedDays) + 1,
      title: h.title,
      category: h.category,
      startTime: h.startTime,
      endTime: h.endTime,
      costUsd: h.costUsd,
      notes: h.notes,
      votes: 1,
    }));
    handleUpdateTrip({
      ...trip,
      endDate: departure > trip.endDate ? departure : trip.endDate,
      cities: [...trip.cities, newCity],
      activities: [...trip.activities, ...newActs],
      updatedAt: new Date().toISOString(),
    });
    showToast(`Added ${dest.name} to "${trip.title}"`);
    navigate({ view: "trip", tripId: trip.id });
  };

  const handleCloneTemplate = (tpl: Trip) => {
    const cloned = cloneTripWithNewIds(tpl, `${tpl.title}`, settings.name);
    setTrips((prev) => [cloned, ...prev]);
    navigate({ view: "trip", tripId: cloned.id });
    showToast(`Cloned "${tpl.title}" to My Trips`);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(trips, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tripinside-trips.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported trips to JSON", "success");
  };

  const handleImportJson = (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("Invalid file");
      const validTrips = parsed.filter(
        (t): t is Trip =>
          Boolean(t) &&
          typeof t === "object" &&
          typeof (t as Trip).id === "string" &&
          typeof (t as Trip).title === "string" &&
          Array.isArray((t as Trip).cities) &&
          Array.isArray((t as Trip).activities) &&
          Number.isFinite((t as Trip).budgetUsd)
      );
      if (validTrips.length === 0) throw new Error("No valid trips found");
      setTrips((prev) => [...validTrips, ...prev]);
      showToast(`Imported ${validTrips.length} verified trip(s)`);
    } catch {
      showToast("Invalid or corrupted trip JSON file", "error");
    }
  };

  const handleCurrencyChange = (currency: CurrencyCode) => {
    setSettings((prev) => ({ ...prev, currency }));
  };

  const handleAssignAgent = (tripId: string, agentId: string | null) => {
    setTrips((prev) =>
      prev.map((t) =>
        t.id === tripId
          ? { ...t, assignedAgentId: agentId, updatedAt: new Date().toISOString() }
          : t
      )
    );
    showToast(agentId ? "Travel agent assigned to trip" : "Travel agent removed from trip");
  };

  const handleSelectPlan = (tripId: string, planId: ServicePlan["id"]) => {
    setTrips((prev) =>
      prev.map((t) =>
        t.id === tripId
          ? { ...t, selectedPlanId: planId, updatedAt: new Date().toISOString() }
          : t
      )
    );
    showToast(`Plan updated to ${planId.toUpperCase()}`);
  };

  const handleCreateReceipt = (receipt: BookingReceipt) => {
    setReceipts((prev) => [receipt, ...prev]);
    showToast(receipt.status === "PAID" ? `Payment confirmed: ${receipt.id}` : `Request logged: ${receipt.id}`);
  };

  const handleAddAgent = (agent: TravelAgent) => {
    setAgents((prev) => [agent, ...prev]);
    showToast(`Added partner "${agent.name}"`);
  };

  const handleDeleteAgent = (agentId: string) => {
    setAgents((prev) => prev.filter((a) => a.id !== agentId));
    setTrips((prev) =>
      prev.map((t) => (t.assignedAgentId === agentId ? { ...t, assignedAgentId: null } : t))
    );
    showToast("Removed travel partner");
  };

  const handleAddSplitExpense = (exp: SplitExpense) => {
    setSplitExpenses((prev) => [exp, ...prev]);
    showToast(`Added shared expense "${exp.title}"`);
  };

  const handleDeleteSplitExpense = (id: string) => {
    setSplitExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const handlePushChecklistItems = (tripId: string, labels: string[]) => {
    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== tripId) return t;
        const existing = new Set(t.checklist.map((c) => c.label.toLowerCase()));
        const additions = labels
          .filter((l) => !existing.has(l.toLowerCase()))
          .map((label) => ({ id: uid("chk"), label, done: false }));
        if (additions.length === 0) return t;
        return {
          ...t,
          checklist: [...t.checklist, ...additions],
          updatedAt: new Date().toISOString(),
        };
      })
    );
    showToast("Packing & document checklist synced to trip");
  };

  const handleAddTransitToTrip = (
    tripId: string,
    mode: { id: string; label: string; bestClass: string; inTransitHours: number; verdict: string },
    from: { name: string },
    to: { name: string },
    totalCostUsd: number
  ) => {
    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== tripId) return t;
        const targetCity =
          t.cities.find((c) => c.name.toLowerCase() === to.name.toLowerCase()) ??
          t.cities[0];
        if (!targetCity) return t;
        const endHour = Math.min(23, 8 + Math.max(1, Math.round(mode.inTransitHours)));
        return {
          ...t,
          activities: [
            ...t.activities,
            {
              id: uid("act"),
              cityId: targetCity.id,
              dayIndex: 1,
              title: `${mode.label}: ${from.name} → ${to.name}`,
              category: "transit",
              startTime: "08:00",
              endTime: `${String(endHour).padStart(2, "0")}:00`,
              costUsd: totalCostUsd,
              notes: `${mode.bestClass} • ${mode.verdict}`,
              votes: 1,
            },
          ],
          updatedAt: new Date().toISOString(),
        };
      })
    );
    showToast(`Added ${mode.label} (${from.name} → ${to.name}) to itinerary`);
  };

  const activeTrip =
    route.view === "trip" || route.view === "budget" || route.view === "calendar"
      ? trips.find((t) => t.id === route.tripId) ?? null
      : null;

  const shareTrip = shareTripId ? trips.find((t) => t.id === shareTripId) ?? null : null;
  const communityList = [...COMMUNITY_TEMPLATES, ...trips.filter((t) => t.isPublic)];

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9FB]">
      <ScrollChrome lenis={lenisInstance} />
      <Navbar
        route={route}
        currency={settings.currency}
        tripCount={trips.length}
        authUser={authUser}
        onNavigate={navigate}
        onCurrencyChange={handleCurrencyChange}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
      />

      {isOffline ? (
        <div role="status" className="no-print border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          Offline mode — your saved trips, PNR Vault, safety guides & visas continue working from browser storage.
        </div>
      ) : null}

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:bg-[#0B6E99] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <main id="main-content" className="flex-1">
        <ErrorBoundary>
        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl space-y-4 px-4 py-12" aria-busy="true" aria-label="Loading view">
              <div className="h-36 animate-pulse rounded-3xl bg-[#E2E8F0]/60 dark:bg-white/5" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="h-44 animate-pulse rounded-2xl bg-[#E2E8F0]/50 dark:bg-white/5" />
                <div className="h-44 animate-pulse rounded-2xl bg-[#E2E8F0]/50 dark:bg-white/5" />
                <div className="hidden h-44 animate-pulse rounded-2xl bg-[#E2E8F0]/50 dark:bg-white/5 lg:block" />
              </div>
            </div>
          }
        >
        <div
          key={
            route.view === "trip" || route.view === "budget" || route.view === "calendar"
              ? `${route.view}-${route.tripId}`
              : route.view === "legal"
                ? `legal-${route.page}`
                : route.view
          }
          className="gt-view-enter"
        >
        {route.view === "home" ? (
          <HomeView
            trips={trips}
            homeCity={settings.homeCity}
            currency={settings.currency}
            units={settings.units}
            onNavigate={navigate}
            onOpenCreate={() => setCreateOpen(true)}
          />
        ) : route.view === "trips" ? (
          <TripsView
            trips={trips}
            currency={settings.currency}
            units={settings.units}
            wishlistCount={wishlistIds.length}
            authorName={settings.name}
            onNavigate={navigate}
            onOpenCreate={() => setCreateOpen(true)}
            onCreateImportedTrip={handleCreateTrip}
            onDuplicate={handleDuplicateTrip}
            onDelete={handleDeleteTrip}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onLoadStarters={() => {
              setTrips(SEED_TRIPS);
              showToast("Starter itineraries loaded");
            }}
          />
        ) : route.view === "discover" ? (
          <DiscoverView
            trips={trips}
            currency={settings.currency}
            wishlistIds={wishlistIds}
            initialTab={route.tab}
            onToggleWishlist={(destId) =>
              setWishlistIds((prev) =>
                prev.includes(destId) ? prev.filter((x) => x !== destId) : [...prev, destId]
              )
            }
            onAddDestinationToTrip={handleAddDestinationToTrip}
            onNavigate={navigate}
          />
        ) : route.view === "planner" ? (
          <PlannerView
            authorName={settings.name}
            homeCity={settings.homeCity}
            currency={settings.currency}
            onCreated={handleCreateTrip}
          />
        ) : route.view === "inside" ? (
          <InsideToolsView
            trips={trips}
            currency={settings.currency}
            units={settings.units}
            homeCity={settings.homeCity}
            defaultAuthor={settings.name}
            splitExpenses={splitExpenses}
            documents={documents}
            luggage={luggage}
            contacts={contacts}
            initialTab={route.tab}
            initialFrom={route.from}
            initialTo={route.to}
            handoffNonce={route.nonce}
            onChangeDocuments={setDocuments}
            onChangeLuggage={setLuggage}
            onChangeContacts={setContacts}
            onAddSplitExpense={handleAddSplitExpense}
            onDeleteSplitExpense={handleDeleteSplitExpense}
            onPushChecklistItems={handlePushChecklistItems}
            onAddTransitToTrip={handleAddTransitToTrip}
            onUpdateTrip={handleUpdateTrip}
            onNavigate={navigate}
          />
        ) : route.view === "bookings" ? (
          <BookingsView
            trips={trips}
            agents={agents}
            receipts={receipts}
            bookingRefs={bookingRefs}
            fareWatches={fareWatches}
            homeCity={settings.homeCity}
            currency={settings.currency}
            customerName={settings.name}
            onAddAgent={handleAddAgent}
            onDeleteAgent={handleDeleteAgent}
            onAssignAgent={handleAssignAgent}
            onSelectPlan={handleSelectPlan}
            onCreateReceipt={handleCreateReceipt}
            onAddBookingRef={(item) => {
              setBookingRefs((prev) => [item, ...prev]);
              showToast(`Saved PNR ${item.pnr}`);
            }}
            onDeleteBookingRef={(id) => setBookingRefs((prev) => prev.filter((r) => r.id !== id))}
            onAddFareWatch={(item) => {
              setFareWatches((prev) => [item, ...prev]);
              showToast(`Watching ${item.from} → ${item.to}`);
            }}
            onDeleteFareWatch={(id) => setFareWatches((prev) => prev.filter((w) => w.id !== id))}
            onNavigate={navigate}
          />
        ) : route.view === "legal" ? (
          <LegalView page={route.page} onNavigate={navigate} />
        ) : route.view === "community" ? (
          <CommunityView
            templates={communityList}
            currency={settings.currency}
            onClone={handleCloneTemplate}
          />
        ) : route.view === "settings" ? (
          <SettingsView
            settings={settings}
            authUser={authUser}
            onSave={(next) => {
              setSettings(next);
              showToast("Preferences saved");
            }}
            onOpenAuth={() => setAuthOpen(true)}
            onAuthCleared={() => {
              setAuthUser(null);
              setSyncStatus("idle");
            }}
          />
        ) : batchToken ? (
          <SharedBatchView
            token={batchToken}
            onClose={() => {
              setBatchToken(null);
              window.history.replaceState({}, "", window.location.pathname);
            }}
          />
        ) : route.view === "shared" ? (
          <SharedTripView
            encoded={route.encoded}
            currency={settings.currency}
            units={settings.units}
            onClone={handleCloneTemplate}
            onGoHome={() => navigate({ view: "home" })}
          />
        ) : route.view === "trip" && activeTrip ? (
          <TripBuilderView
            trip={activeTrip}
            agents={agents}
            currency={settings.currency}
            units={settings.units}
            homeCity={settings.homeCity}
            authorName={settings.name}
            onNavigate={navigate}
            onUpdateTrip={handleUpdateTrip}
            onOpenShare={() => setShareTripId(activeTrip.id)}
          />
        ) : route.view === "budget" && activeTrip ? (
          <BudgetView
            trip={activeTrip}
            currency={settings.currency}
            onNavigate={navigate}
            onUpdateBudgetUsd={(budgetUsd) => handleUpdateTrip({ ...activeTrip, budgetUsd })}
          />
        ) : route.view === "calendar" && activeTrip ? (
          <CalendarView trip={activeTrip} currency={settings.currency} onNavigate={navigate} />
        ) : (
          <div className="mx-auto max-w-lg px-4 py-20 text-center">
            <h1 className="font-display text-2xl font-bold text-[#0F1D2B]">Trip not found</h1>
            <button
              type="button"
              onClick={() => navigate({ view: "trips" })}
              className="mt-5 cursor-pointer rounded-xl bg-[#0B6E99] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Back to My Trips
            </button>
          </div>
        )}
        </div>
        </Suspense>
        </ErrorBoundary>
      </main>

      <footer className="no-print border-t border-[#E2E8F0] bg-[#FFFDF9] px-4 py-12 text-xs text-[#4B6075] dark:border-[#1E3348] dark:bg-[#0B141E] dark:text-[#9EB0C4]">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => navigate({ view: "home" })}
                className="cursor-pointer rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99]"
              >
                <BrandLogo size={34} withWordmark />
              </button>
              <p className="max-w-xs leading-relaxed">
                Calm multi-city trip planning, real satellite 3D Atlas, Plan B disruption swaps, and live Safety Radar — zero hidden markup.
              </p>
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                {getFxMeta().live ? `FX live · ${getFxMeta().date}` : `FX ref · ${getFxMeta().date}`}
              </div>
            </div>

            <div>
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F1D2B] dark:text-white">
                Explore &amp; Plan
              </h2>
              <ul className="mt-3 space-y-2 font-medium">
                <li><button type="button" onClick={() => navigate({ view: "planner" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Blueprint Studio</button></li>
                <li><button type="button" onClick={() => navigate({ view: "discover" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">110 Destinations</button></li>
                <li><button type="button" onClick={() => navigate({ view: "discover", tab: "globe" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Real-World 3D Atlas</button></li>
                <li><button type="button" onClick={() => navigate({ view: "trips" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">My Trips</button></li>
                <li><button type="button" onClick={() => navigate({ view: "community" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Templates &amp; Community</button></li>
              </ul>
            </div>

            <div>
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F1D2B] dark:text-white">
                Trip Intelligence
              </h2>
              <ul className="mt-3 space-y-2 font-medium">
                <li><button type="button" onClick={() => navigate({ view: "inside", tab: "routes" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Route Compare (Air / Rail / UR)</button></li>
                <li><button type="button" onClick={() => navigate({ view: "inside", tab: "student" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Student &amp; College Hub</button></li>
                <li><button type="button" onClick={() => navigate({ view: "inside", tab: "planb" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Plan B Swap Engine</button></li>
                <li><button type="button" onClick={() => navigate({ view: "inside", tab: "radar" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Safety Radar &amp; SOS</button></li>
                <li><button type="button" onClick={() => navigate({ view: "inside", tab: "split" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">True Cost &amp; Bill Splitter</button></li>
                <li><button type="button" onClick={() => navigate({ view: "bookings" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Booking Desk &amp; PNR Vault</button></li>
              </ul>
            </div>

            <div>
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F1D2B] dark:text-white">
                Legal &amp; Support
              </h2>
              <nav aria-label="Legal and support" className="mt-3 flex flex-col items-start gap-2 font-medium">
                <button type="button" onClick={() => navigate({ view: "legal", page: "privacy" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Privacy Policy</button>
                <button type="button" onClick={() => navigate({ view: "legal", page: "terms" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Terms of Service</button>
                <button type="button" onClick={() => navigate({ view: "legal", page: "refunds" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Refunds &amp; Disclaimers</button>
                <button type="button" onClick={() => navigate({ view: "legal", page: "contact" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Contact &amp; Help</button>
                <button type="button" onClick={() => navigate({ view: "settings" })} className="cursor-pointer transition-colors hover:text-[#0B6E99]">Preferences &amp; Security</button>
              </nav>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-6 text-[11px] dark:border-[#1E3348] lg:pr-40">
            <p>
              © {new Date().getFullYear()} <strong className="text-[#0F1D2B] dark:text-white">TripInside</strong>. All rights reserved.
            </p>
            <p>Data powered by Frankfurter/ECB · Open-Meteo · OSRM · OpenStreetMap · Esri</p>
          </div>
        </div>
      </footer>

      {createOpen ? (
        <CreateTripModal
          currency={settings.currency}
          authorName={settings.name}
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreateTrip}
        />
      ) : null}

      {shareTrip ? (
        <ShareModal
          trip={shareTrip}
          onClose={() => setShareTripId(null)}
          onTogglePublic={(isPublic) => handleUpdateTrip({ ...shareTrip, isPublic })}
          onPreviewShared={(encoded) => navigate({ view: "shared", encoded })}
        />
      ) : null}

      {authOpen ? (
        <Suspense fallback={null}>
        <AuthModal
          user={authUser}
          syncStatus={syncStatus}
          lastSyncedAt={lastSyncedAt}
          onClose={() => setAuthOpen(false)}
          onAuthChange={(user) => {
            setAuthUser(user);
            if (user) {
              try { localStorage.setItem(FB_SESSION_HINT, "1"); } catch { /* ignore */ }
              setSettings((s) => ({ ...s, name: user.name, homeCity: user.homeCity }));
              showToast(`Signed in as ${user.name}`);
              void runCloudSync("pull");
            } else {
              try { localStorage.removeItem(FB_SESSION_HINT); } catch { /* ignore */ }
              setSyncStatus("idle");
              showToast("Signed out — local mode active");
            }
          }}
          onManualSync={() => void runCloudSync("push")}
        />
        </Suspense>
      ) : null}

      <CommandPalette
        open={commandOpen}
        trips={trips}
        onClose={() => setCommandOpen(false)}
        onNavigate={navigate}
        onCurrencyChange={handleCurrencyChange}
        onOpenCreate={() => setCreateOpen(true)}
      />

      <TravelAssistant
        trips={trips}
        currency={settings.currency}
        homeCity={settings.homeCity || "Ahmedabad"}
        onNavigate={navigate}
      />

      <Toaster
        position="bottom-center"
        richColors
        closeButton
        toastOptions={{
          style: {
            fontFamily: "var(--font-sans)",
            borderRadius: "12px",
          },
        }}
      />
    </div>
  );
}

function cloneTripWithNewIds(source: Trip, newTitle: string, authorName: string): Trip {
  const cityIdMap = new Map<string, string>();
  const cities = source.cities.map((c) => {
    const newId = uid("city");
    cityIdMap.set(c.id, newId);
    return { ...c, id: newId };
  });
  const activities = source.activities.map((a) => ({
    ...a,
    id: uid("act"),
    cityId: cityIdMap.get(a.cityId) ?? a.cityId,
  }));
  const now = new Date().toISOString();
  return {
    ...source,
    id: uid("trip"),
    title: newTitle,
    authorName,
    isPublic: false,
    cities,
    activities,
    comments: [],
    checklist: source.checklist.map((c) => ({ ...c, id: uid("chk") })),
    createdAt: now,
    updatedAt: now,
  };
}
