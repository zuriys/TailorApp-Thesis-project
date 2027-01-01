import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from "react";
import { AppState } from "react-native";
import { supabase } from "../config/supabase";

const WATCHED_TABLES = ["orders", "products", "profiles", "tailor_profiles"];

const INITIAL_VERSIONS = {
  orders: 0,
  products: 0,
  profiles: 0,
  tailor_profiles: 0,
};

const RealtimeContext = createContext({
  versions: INITIAL_VERSIONS,
  isConnected: false,
  bumpTables: () => {},
});

export function RealtimeProvider({ children, enabled = true }) {
  const [versions, setVersions] = useState(INITIAL_VERSIONS);
  const [isConnected, setIsConnected] = useState(false);

  const pendingTablesRef = useRef(new Set());
  const debounceTimerRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);

  const flushUpdates = useCallback(() => {
    const tablesToBump = Array.from(pendingTablesRef.current);
    pendingTablesRef.current.clear();
    debounceTimerRef.current = null;

    if (tablesToBump.length === 0) return;

    setVersions((prev) => {
      const next = { ...prev };
      for (const table of tablesToBump) {
        next[table] = (next[table] || 0) + 1;
      }
      return next;
    });
  }, []);

  const bumpTables = useCallback(
    (tables = WATCHED_TABLES, delay = 300) => {
      tables.forEach((t) => pendingTablesRef.current.add(t));
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(flushUpdates, delay);
    },
    [flushUpdates],
  );

  // 1. Listener Supabase Realtime global (hanya aktif setelah user login)
  useEffect(() => {
    if (!enabled) {
      setIsConnected(false);
      return undefined;
    }

    const channel = supabase.channel("taylormate-global-realtime");

    WATCHED_TABLES.forEach((table) => {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          bumpTables([table], 300);
        },
      );
    });

    channel.subscribe((status) => {
      setIsConnected(status === "SUBSCRIBED");
    });

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingTablesRef.current.clear();
      supabase.removeChannel(channel);
      setIsConnected(false);
    };
  }, [enabled, bumpTables]);

  // 2. Refresh otomatis saat aplikasi kembali dari background ke foreground
  useEffect(() => {
    if (!enabled) return undefined;

    const subscription = AppState.addEventListener("change", (nextState) => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextState === "active"
      ) {
        bumpTables(WATCHED_TABLES, 150);
      }
      appStateRef.current = nextState;
    });

    return () => subscription.remove();
  }, [enabled, bumpTables]);

  const value = useMemo(
    () => ({ versions, isConnected, bumpTables }),
    [versions, isConnected, bumpTables],
  );

  return (
    <RealtimeContext.Provider value={value}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  return useContext(RealtimeContext);
}

export function useRealtimeRefresh(tables, onChange, enabled = true) {
  const { versions } = useContext(RealtimeContext);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const triggerKey = tables.map((tbl) => versions[tbl] || 0).join("-");
  const prevKeyRef = useRef(triggerKey);

  useEffect(() => {
    if (!enabled) return;
    if (prevKeyRef.current === triggerKey) return;
    prevKeyRef.current = triggerKey;
    onChangeRef.current?.();
  }, [triggerKey, enabled]);
}
