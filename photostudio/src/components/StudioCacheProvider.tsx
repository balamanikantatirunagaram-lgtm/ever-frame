"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Profile } from "@/lib/types";
import type {
  EventAnalyticsSummary,
  StudioAnalyticsSummary,
  StudioEventListItem,
  StudioPhotoItem,
} from "@/lib/studio-data";

export interface CachedEventDetail {
  event: Record<string, unknown> & { id: string };
  drive: Record<string, unknown> | null;
  photos?: StudioPhotoItem[];
  analytics?: EventAnalyticsSummary | null;
  updatedAt: number;
}

interface CacheState {
  profile: Profile | null;
  profileUpdatedAt: number;
  events: StudioEventListItem[] | null;
  eventsUpdatedAt: number;
  analytics: StudioAnalyticsSummary | null;
  analyticsUpdatedAt: number;
  eventDetails: Record<string, CachedEventDetail>;
}

interface StudioCacheContextValue {
  profile: Profile | null;
  events: StudioEventListItem[] | null;
  analytics: StudioAnalyticsSummary | null;
  setProfile: (profile: Profile) => void;
  revalidateProfile: () => Promise<Profile | null>;
  setEvents: (events: StudioEventListItem[]) => void;
  revalidateEvents: (force?: boolean) => Promise<StudioEventListItem[] | null>;
  invalidateEvents: () => void;
  setAnalytics: (summary: StudioAnalyticsSummary) => void;
  getEventDetail: (id: string) => CachedEventDetail | undefined;
  setEventDetail: (id: string, detail: Omit<CachedEventDetail, "updatedAt">) => void;
  patchEventDetail: (id: string, patch: Partial<Omit<CachedEventDetail, "updatedAt">>) => void;
  invalidateEventDetail: (id: string) => void;
}

const STALE_MS = 30_000;

const StudioCacheContext = createContext<StudioCacheContextValue | null>(null);

export function StudioCacheProvider({
  initialProfile,
  children,
}: {
  initialProfile: Profile;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<CacheState>(() => ({
    profile: initialProfile,
    profileUpdatedAt: Date.now(),
    events: null,
    eventsUpdatedAt: 0,
    analytics: null,
    analyticsUpdatedAt: 0,
    eventDetails: {},
  }));

  const stateRef = useRef(state);
  stateRef.current = state;

  const inflightEvents = useRef<Promise<StudioEventListItem[] | null> | null>(null);
  const inflightProfile = useRef<Promise<Profile | null> | null>(null);

  const setProfile = useCallback((profile: Profile) => {
    setState((prev) => ({
      ...prev,
      profile,
      profileUpdatedAt: Date.now(),
    }));
  }, []);

  const revalidateProfile = useCallback(async (): Promise<Profile | null> => {
    if (inflightProfile.current) return inflightProfile.current;
    const p = fetch("/api/profile", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { profile?: Profile };
        if (data.profile) {
          setProfile(data.profile);
          return data.profile;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        inflightProfile.current = null;
      });
    inflightProfile.current = p;
    return p;
  }, [setProfile]);

  const setEvents = useCallback((events: StudioEventListItem[]) => {
    setState((prev) => ({
      ...prev,
      events,
      eventsUpdatedAt: Date.now(),
    }));
  }, []);

  const invalidateEvents = useCallback(() => {
    setState((prev) => ({
      ...prev,
      eventsUpdatedAt: 0,
    }));
  }, []);

  const revalidateEvents = useCallback(
    async (force = false): Promise<StudioEventListItem[] | null> => {
      const cur = stateRef.current;
      if (!force && cur.events && Date.now() - cur.eventsUpdatedAt < STALE_MS) {
        return cur.events;
      }
      if (inflightEvents.current) return inflightEvents.current;

      const p = fetch("/api/events", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return null;
          const data = (await res.json()) as { events?: StudioEventListItem[] };
          if (Array.isArray(data.events)) {
            setEvents(data.events);
            return data.events;
          }
          return null;
        })
        .catch(() => null)
        .finally(() => {
          inflightEvents.current = null;
        });

      inflightEvents.current = p;
      return p;
    },
    [setEvents],
  );

  const setAnalytics = useCallback((analytics: StudioAnalyticsSummary) => {
    setState((prev) => ({
      ...prev,
      analytics,
      analyticsUpdatedAt: Date.now(),
    }));
  }, []);

  const getEventDetail = useCallback((id: string) => stateRef.current.eventDetails[id], []);

  const setEventDetail = useCallback(
    (id: string, detail: Omit<CachedEventDetail, "updatedAt">) => {
      setState((prev) => ({
        ...prev,
        eventDetails: {
          ...prev.eventDetails,
          [id]: {
            ...detail,
            updatedAt: Date.now(),
          },
        },
      }));
    },
    [],
  );

  const patchEventDetail = useCallback(
    (id: string, patch: Partial<Omit<CachedEventDetail, "updatedAt">>) => {
      setState((prev) => {
        const existing = prev.eventDetails[id];
        if (!existing) return prev;
        return {
          ...prev,
          eventDetails: {
            ...prev.eventDetails,
            [id]: {
              ...existing,
              ...patch,
              updatedAt: Date.now(),
            },
          },
        };
      });
    },
    [],
  );

  const invalidateEventDetail = useCallback((id: string) => {
    setState((prev) => {
      const existing = prev.eventDetails[id];
      if (!existing) return prev;
      return {
        ...prev,
        eventDetails: {
          ...prev.eventDetails,
          [id]: { ...existing, updatedAt: 0 },
        },
      };
    });
  }, []);

  // Keep cached profile and events fresh when user returns to the tab.
  useEffect(() => {
    function onFocus() {
      const cur = stateRef.current;
      const now = Date.now();
      if (now - cur.profileUpdatedAt > STALE_MS) {
        void revalidateProfile();
      }
      if (cur.events && now - cur.eventsUpdatedAt > STALE_MS) {
        void revalidateEvents(true);
      }
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [revalidateEvents, revalidateProfile]);

  const value = useMemo<StudioCacheContextValue>(
    () => ({
      profile: state.profile,
      events: state.events,
      analytics: state.analytics,
      setProfile,
      revalidateProfile,
      setEvents,
      revalidateEvents,
      invalidateEvents,
      setAnalytics,
      getEventDetail,
      setEventDetail,
      patchEventDetail,
      invalidateEventDetail,
    }),
    [
      state.profile,
      state.events,
      state.analytics,
      setProfile,
      revalidateProfile,
      setEvents,
      revalidateEvents,
      invalidateEvents,
      setAnalytics,
      getEventDetail,
      setEventDetail,
      patchEventDetail,
      invalidateEventDetail,
    ],
  );

  return <StudioCacheContext.Provider value={value}>{children}</StudioCacheContext.Provider>;
}

export function useStudioCache() {
  const ctx = useContext(StudioCacheContext);
  if (!ctx) {
    throw new Error("useStudioCache must be used within StudioCacheProvider");
  }
  return ctx;
}
