import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as api from "@/api/client";
import { ensureTransport } from "@/api/client";
import { CONFIG } from "@/data/catalog";
import type { Editorial, Facets, Order, Product, ShopConfig } from "@/types";

export type Route =
  | { name: "storefront" }
  | { name: "checkout" }
  | { name: "success"; orderId: string }
  | { name: "track"; orderId: string }
  | { name: "verify"; orderId: string; token: string }
  | { name: "admin" };

export interface IslandEvent {
  id: string;
  title: string;
  detail: string;
  tone: "gold" | "emerald" | "rose" | "sky";
  href?: string;
  progress?: number;
}

export interface Toast {
  id: string;
  title: string;
  message?: string;
  tone: "success" | "info" | "warn";
}

interface AppValue {
  ready: boolean;
  mode: "remote" | "local";
  products: Product[];
  shopConfig: ShopConfig;
  facets: Facets | null;
  loading: boolean;
  refresh: () => Promise<void>;
  route: Route;
  navigate: (route: Route) => void;
  editorial: Editorial | null;
  orders: Order[];
  addOrder: (order: Order) => void;
  patchOrder: (order: Order) => void;
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
  island: IslandEvent | null;
  pushIsland: (event: Omit<IslandEvent, "id">) => void;
  clearIsland: () => void;
  lastOrder: Order | null;
  setLastOrder: (order: Order | null) => void;
  adminAuthed: boolean;
  setAdminAuthed: (v: boolean) => void;
}

const AppCtx = createContext<AppValue | null>(null);
const uid = () => Math.random().toString(36).slice(2, 10);

function parseHash(): Route {
  const hash = (typeof window !== "undefined" ? window.location.hash : "").replace(/^#\/?/, "");
  const [path, queryString] = hash.split("?");
  const params = new URLSearchParams(queryString ?? "");
  const segments = path.split("/").filter(Boolean);
  switch (segments[0]) {
    case "checkout":
      return { name: "checkout" };
    case "success":
      return segments[1] ? { name: "success", orderId: segments[1] } : { name: "storefront" };
    case "track":
      return segments[1] ? { name: "track", orderId: segments[1].toUpperCase() } : { name: "storefront" };
    case "verify":
      return segments[1]
        ? { name: "verify", orderId: segments[1].toUpperCase(), token: params.get("token") ?? "" }
        : { name: "storefront" };
    case "admin":
      return { name: "admin" };
    default:
      return { name: "storefront" };
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"remote" | "local">("local");
  const [products, setProducts] = useState<Product[]>([]);
  const [shopConfig, setShopConfig] = useState<ShopConfig>(CONFIG);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [editorial, setEditorial] = useState<Editorial | null>(null);
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState<Route>(parseHash);
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("pb.orders") ?? "[]") as Order[];
    } catch {
      return [];
    }
  });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [island, setIsland] = useState<IslandEvent | null>(null);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [adminAuthed, setAdminAuthed] = useState(false);
  const islandTimer = useRef<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [result, edit] = await Promise.all([api.getProducts({ limit: 100 }), api.getEditorial()]);
      setProducts(result.items);
      setFacets(result.facets);
      setEditorial(edit);
      try {
        localStorage.setItem("pb.catalog", JSON.stringify(result.items));
      } catch {
        /* wishlist reads this */
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await ensureTransport();
      const config = await api.getConfig().catch(() => null);
      if (config) setShopConfig(config);
      await refresh();
      if (!cancelled) {
        setMode(api.getMode());
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash());
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("pb.orders", JSON.stringify(orders.slice(0, 40)));
    } catch {
      /* ignore */
    }
  }, [orders]);

  const navigate = useCallback((next: Route) => {
    const hash =
      next.name === "storefront"
        ? "#/"
        : next.name === "checkout"
          ? "#/checkout"
          : next.name === "admin"
            ? "#/admin"
            : next.name === "track"
              ? `#/track/${next.orderId}`
              : next.name === "success"
                ? `#/success/${next.orderId}`
                : `#/verify/${next.orderId}?token=${next.token}`;
    if (window.location.hash === hash) setRoute(next);
    else window.location.hash = hash;
  }, []);

  const dismissToast = useCallback((id: string) => setToasts((p) => p.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = uid();
      setToasts((prev) => [...prev.slice(-2), { ...t, id }]);
      window.setTimeout(() => dismissToast(id), 4600);
    },
    [dismissToast],
  );

  const clearIsland = useCallback(() => {
    window.clearTimeout(islandTimer.current);
    setIsland(null);
  }, []);

  const pushIsland = useCallback(
    (event: Omit<IslandEvent, "id">) => {
      window.clearTimeout(islandTimer.current);
      setIsland({ ...event, id: uid() });
      islandTimer.current = window.setTimeout(() => setIsland(null), 6500);
    },
    [],
  );

  const addOrder = useCallback((order: Order) => setOrders((prev) => [order, ...prev]), []);
  const patchOrder = useCallback(
    (order: Order) =>
      setOrders((prev) => prev.map((existing) => (existing.id === order.id ? order : existing))),
    [],
  );

  const value = useMemo<AppValue>(
    () => ({
      ready,
      mode,
      products,
      shopConfig,
      facets,
      loading,
      refresh,
      route,
      navigate,
      editorial,
      orders,
      addOrder,
      patchOrder,
      toasts,
      toast,
      dismissToast,
      island,
      pushIsland,
      clearIsland,
      lastOrder,
      setLastOrder,
      adminAuthed,
      setAdminAuthed,
    }),
    [
      ready,
      mode,
      products,
      shopConfig,
      facets,
      loading,
      refresh,
      route,
      navigate,
      editorial,
      orders,
      addOrder,
      patchOrder,
      toasts,
      toast,
      dismissToast,
      island,
      pushIsland,
      clearIsland,
      lastOrder,
      adminAuthed,
    ],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): AppValue {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function useProduct(id: string): Product | undefined {
  const { products } = useApp();
  return useMemo(() => products.find((p) => p.id === id), [products, id]);
}
