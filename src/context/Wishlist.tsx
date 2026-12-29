import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Product } from "@/types";

const KEY = "pb.wishlist.v2";

interface WishlistValue {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (product: Product) => void;
  items: Product[];
  count: number;
  syncStock: () => void;
  showOnly: boolean;
  setShowOnly: (v: boolean) => void;
}

const WishlistCtx = createContext<WishlistValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[];
    } catch {
      return [];
    }
  });
  const [snapshot, setSnapshot] = useState<Product[]>([]);
  const [showOnly, setShowOnly] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(ids));
    } catch {
      /* ignore */
    }
  }, [ids]);

  const syncStock = useCallback(() => {
    try {
      setSnapshot(JSON.parse(localStorage.getItem("pb.catalog") ?? "[]") as Product[]);
    } catch {
      /* ignore */
    }
  }, []);

  const toggle = useCallback((product: Product) => {
    setIds((prev) => (prev.includes(product.id) ? prev.filter((id) => id !== product.id) : [...prev, product.id]));
  }, []);

  const value = useMemo<WishlistValue>(
    () => ({
      ids,
      has: (id: string) => ids.includes(id),
      toggle,
      items: snapshot.filter((p) => ids.includes(p.id)),
      count: ids.length,
      syncStock,
      showOnly,
      setShowOnly,
    }),
    [ids, toggle, snapshot, syncStock, showOnly],
  );

  return <WishlistCtx.Provider value={value}>{children}</WishlistCtx.Provider>;
}

export function useWishlist(): WishlistValue {
  const ctx = useContext(WishlistCtx);
  if (!ctx) throw new Error("useWishlist must be used inside WishlistProvider");
  return ctx;
}
