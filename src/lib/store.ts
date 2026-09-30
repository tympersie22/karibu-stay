import { hotelLabel } from "./localization";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Room,
  Stay,
  Locale,
  seedRooms,
  seedStays,
  validateStay,
  checkInError,
  balance,
  validCharge,
} from "./domain";
export type Campaign = {
  id: string;
  property: string;
  name: string;
  audience: string;
  subject: string;
  body: string;
  channel: string;
  status: "draft" | "scheduled";
};
export type Seo = {
  title: string;
  description: string;
  swTitle: string;
  swDescription: string;
};
export const initialSeo: Seo = {
  title: "Stone Town House | Boutique hotel in Zanzibar",
  description:
    "Stay in the heart of Stone Town. Thoughtful rooms, rooftop breakfasts and a warm Zanzibar welcome. Explore rooms and book directly.",
  swTitle: "Stone Town House | Hoteli ya kipekee Zanzibar",
  swDescription:
    "Karibu Stone Town. Vyumba vizuri, kifungua kinywa na ukarimu wa Zanzibar. Chagua chumba na uweke nafasi moja kwa moja.",
};
type State = {
  locale: Locale;
  theme: "light" | "dark" | "system";
  property: string;
  hydrated: boolean;
  rooms: Room[];
  stays: Stay[];
  campaigns: Campaign[];
  seo: Record<string, Seo>;
  plan: string;
  notes: Record<string, string>;
  payments: {
    id: string;
    stay: string;
    amount: number;
    method: string;
    createdAt: string;
  }[];
  onboarded: boolean;
  setHydrated: () => void;
  setLocale: (v: Locale) => void;
  setTheme: (v: State["theme"]) => void;
  setProperty: (v: string) => void;
  setPlan: (v: string) => void;
  setNote: (v: string) => void;
  finishWelcome: () => void;
  addStay: (v: Omit<Stay, "id">) => { error?: string; id?: string };
  checkIn: (id: string) => string | null;
  checkOut: (id: string) => string | null;
  recordPayment: (id: string, amount: number, method: string) => string | null;
  addExtra: (id: string, amount: number) => void;
  updateRoom: (id: string, patch: Partial<Pick<Room, "cleaning" | "repairDone">>) => void;
  releaseRoom: (id: string) => boolean;
  saveCampaign: (v: Omit<Campaign, "id">) => string;
  saveSeo: (v: Seo) => void;
};
export const useHotel = create<State>()(
  persist(
    (set, get) => ({
      locale: "en",
      theme: "light",
      property: "zanzibar",
      hydrated: false,
      rooms: seedRooms,
      stays: seedStays,
      campaigns: [],
      seo: {
        zanzibar: initialSeo,
        mainland: {
          ...initialSeo,
          title: "Arusha Garden Lodge | Your safari begins here",
          description:
            "A peaceful garden stay in Arusha. Spacious cottages, fresh breakfasts and thoughtful local hosts. Book your stay directly.",
          swTitle: "Arusha Garden Lodge | Mwanzo wa safari yako",
          swDescription:
            "Pumzika katika bustani tulivu Arusha. Vyumba vikubwa, kifungua kinywa na ukarimu wa wenyeji. Weka nafasi moja kwa moja.",
        },
      },
      plan: "Essential",
      notes: {},
      payments: [],
      onboarded: false,
      setHydrated: () => set({ hydrated: true }),
      setLocale: (locale) => set({ locale }),
      setTheme: (theme) => set({ theme }),
      setProperty: (property) => set({ property }),
      setPlan: (plan) => set({ plan }),
      setNote: (note) =>
        set({ notes: { ...get().notes, [get().property]: note } }),
      finishWelcome: () => set({ onboarded: true }),
      addStay: (v) => {
        const error = validateStay(v, get().rooms, get().stays);
        if (error) return { error };
        const id = `K${Date.now().toString().slice(-7)}`;
        set({ stays: [...get().stays, { ...v, id, name: v.name.trim() }] });
        return { id };
      },
      checkIn: (id) => {
        const s = get().stays.find((s) => s.id === id);
        if (!s || s.property !== get().property) return "missing";
        const r = get().rooms.find((r) => r.id === s.room);
        if (!r) return "missing";
        const e = checkInError(s, r, get().stays);
        if (e) return e;
        set({
          stays: get().stays.map((s) =>
            s.id === id ? { ...s, status: "inhouse" } : s,
          ),
        });
        return null;
      },
      checkOut: (id) => {
        const s = get().stays.find((s) => s.id === id);
        if (!s || s.property !== get().property || s.status !== "inhouse") return "status";
        if (balance(s) > 0) return "balance";
        set({
          stays: get().stays.map((s) =>
            s.id === id ? { ...s, status: "departed" } : s,
          ),
          rooms: get().rooms.map((r) =>
            r.id === s.room ? { ...r, cleaning: "dirty" } : r,
          ),
        });
        return null;
      },
      recordPayment: (id, amount, method) => {
        const s = get().stays.find((s) => s.id === id);
        if (
          !s ||
          s.property !== get().property ||
          !validCharge(amount) ||
          amount > balance(s)
        )
          return "amount";
        set({
          stays: get().stays.map((s) =>
            s.id === id ? { ...s, paid: s.paid + amount } : s,
          ),
          payments: [
            ...get().payments,
            {
              id: `P${Date.now()}`,
              stay: id,
              amount,
              method,
              createdAt: new Date().toISOString(),
            },
          ],
        });
        return null;
      },
      addExtra: (id, amount) =>
        set({
          stays: get().stays.map((s) =>
            s.id === id && s.property === get().property && validCharge(amount)
              ? { ...s, extras: s.extras + amount }
              : s,
          ),
        }),
      updateRoom: (id, patch) =>
        set({
          rooms: get().rooms.map((r) =>
            r.id === id && r.property === get().property ? { ...r, ...patch } : r,
          ),
        }),
      releaseRoom: (id) => {
        const r = get().rooms.find((r) => r.id === id);
        if (!r || r.property !== get().property || r.cleaning !== "ready" || (r.blocked && !r.repairDone))
          return false;
        set({
          rooms: get().rooms.map((r) =>
            r.id === id ? { ...r, blocked: false, issue: undefined } : r,
          ),
        });
        return true;
      },
      saveCampaign: (v) => {
        const id = `C${Date.now()}`;
        set({ campaigns: [{ ...v, property: get().property, id }, ...get().campaigns] });
        return id;
      },
      saveSeo: (v) => set({ seo: { ...get().seo, [get().property]: v } }),
    }),
    {
      name: "karibu-demo-v2",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated, ...state }) => state,
      onRehydrateStorage: () => (state) => state?.setHydrated(),
    },
  ),
);
export function useCopy() {
  const locale = useHotel((s) => s.locale);
  return (en: string, sw: string) => (locale === "sw" ? sw : en);
}

export function useHotelText() {
  const locale = useHotel((s) => s.locale);
  return (value: string) => hotelLabel(value, locale);
}
