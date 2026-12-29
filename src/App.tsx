import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader } from "lucide-react";
import { ThemeProvider } from "@/context/Theme";
import { AppProvider, useApp } from "@/context/App";
import { CartProvider } from "@/context/Cart";
import { WishlistProvider } from "@/context/Wishlist";
import { CartDrawer } from "@/components/CartDrawer";
import { DynamicIsland } from "@/components/DynamicIsland";
import { Footer, GoldTicker, Header, Toasts } from "@/components/Chrome";
import { StoreDrawer } from "@/components/StoreDrawer";
import { Hero, SixMoods } from "@/sections/Showroom";
import { PickASilk, TryTheLook } from "@/sections/Looks";
import { RackDetailModal, TheRack } from "@/sections/Rack";
import { BridalCollection, MuseFilm, MuseReels } from "@/sections/FilmReelsBridal";
import { Checkout, OrderSuccess } from "@/pages/Checkout";
import { OrderTracking } from "@/pages/OrderTracking";
import { OneTapVerify } from "@/pages/OneTapVerify";
import { AdminDashboard } from "@/pages/AdminDashboard";
import { PALETTE } from "@/data/catalog";
import { spring } from "@/utils/motion";

/**
 * The nine heritage-showroom sections, in scroll order:
 * hero → six moods → try the look → pick a silk → the rack → muse film →
 * muse reels → bridal. The rack detail modal is the single product surface,
 * opened by any section, and carries the silk loupe plus finishing options.
 */

function Showroom() {
  const [rackItem, setRackItem] = useState<string | null>(null);
  const [storeOpen, setStoreOpen] = useState(false);
  const reduced = useReducedMotion();

  // The curtain preloader was replaced by the hero; keep the page reachable fast.
  useEffect(() => {
    document.title = "Priya's Boutique — Woven for the Divine · Proddatur";
  }, []);

  return (
    <>
      <Hero />
      <SixMoods onOpen={(p) => setRackItem(p.id)} />
      <TryTheLook onOpen={(p) => setRackItem(p.id)} />
      <PickASilk />
      <div id="the-rack-anchor">
        <TheRack onOpen={setRackItem} />
      </div>
      <MuseFilm />
      <MuseReels />
      <BridalCollection onOpen={setRackItem} />

      {/* closing strip */}
      <section className="relative overflow-hidden bg-[#FAF6F0] py-16">
        <div className="mx-auto grid max-w-[100rem] gap-8 px-4 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <p className="eyebrow text-crimson/70">Post-delivery</p>
            <h2 className="mt-3 font-display text-[clamp(1.9rem,4.4vw,3.1rem)] leading-[1.08] text-[#141010]">
              What lands in the studio&rsquo;s WhatsApp
              <span className="italic text-crimson"> the next morning.</span>
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Lakshmi R.", "Proddatur", "The korvai border is flawless — and the tracking page moved on its own when Priya confirmed my UTR."],
              ["Anitha S.", "Kadapa", "Bridal lehenga stitched to the measurements I typed in. First fitting, perfect fit."],
              ["Meera K.", "Bengaluru", "Drove to Proddatur, tried six silks, bought the Kanchi Rani. Same price online."],
            ].map(([name, city, quote], i) => (
              <motion.blockquote
                key={name}
                initial={{ opacity: 0, y: reduced ? 0 : 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ ...spring.gentle, delay: reduced ? 0 : i * 0.07 }}
                className="rounded-2xl border hairline bg-white p-4 dark:bg-black/25"
              >
                <p className="font-display text-[15.5px] italic leading-relaxed text-[#141010] dark:text-ivory">“{quote}”</p>
                <footer className="eyebrow mt-3 text-[#6f6257]">
                  {name} · {city}
                </footer>
              </motion.blockquote>
            ))}
          </div>
        </div>
      </section>

      <RackDetailModal productId={rackItem} onClose={() => setRackItem(null)} onNavigate={setRackItem} />
      <StoreDrawer open={storeOpen} onClose={() => setStoreOpen(false)} />

      {/* expose the store drawer to the navbar/footer without another context */}
      <StoreBridge onOpen={() => setStoreOpen(true)} />
    </>
  );
}

/** Lets the fixed chrome open the showroom drawer that lives inside the page. */
function StoreBridge({ onOpen }: { onOpen: () => void }) {
  useEffect(() => {
    (window as unknown as { __openStore?: () => void }).__openStore = onOpen;
    return () => {
      delete (window as unknown as { __openStore?: () => void }).__openStore;
    };
  }, [onOpen]);
  return null;
}

function Router() {
  const { route } = useApp();
  switch (route.name) {
    case "checkout":
      return <Checkout />;
    case "success":
      return <OrderSuccess />;
    case "track":
      return <OrderTracking orderId={route.orderId} />;
    case "verify":
      return <OneTapVerify orderId={route.orderId} token={route.token} />;
    case "admin":
      return <AdminDashboard />;
    default:
      return <Showroom />;
  }
}

function Boot({ label = "Opening the showroom" }: { label?: string }) {
  return (
    <div className="grid min-h-[72vh] place-items-center" style={{ background: PALETTE.ivory }}>
      <div className="text-center">
        <Loader className="mx-auto h-8 w-8 animate-spin text-gold-3" strokeWidth={1.6} />
        <p className="eyebrow mt-4 text-[#6f6257]">{label}</p>
      </div>
    </div>
  );
}

function Shell() {
  const { route, ready, shopConfig } = useApp();
  const [query, setQuery] = useState("");
  const openStore = () => (window as unknown as { __openStore?: () => void }).__openStore?.();

  const isShowroom = route.name === "storefront";
  const offline = shopConfig.maintenance_mode && route.name !== "admin" && route.name !== "verify";
  const bare = route.name === "verify";

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0]">
      <DynamicIsland />
      {!bare && <Header query={query} onQuery={setQuery} onVisitStore={openStore} solid={!isShowroom} />}
      <main>
        {!ready ? (
          <Boot />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={route.name + ("orderId" in route ? route.orderId : "")}
              initial={{ opacity: 0, y: isShowroom ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isShowroom ? 0 : -6 }}
              transition={spring.gentle}
            >
              {offline ? <MaintenanceScreen /> : <Router />}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
      {!bare && <Footer onVisitStore={openStore} />}
      {!bare && isShowroom && <GoldTicker />}
      <CartDrawer />
      <Toasts />
      <div className="h-9" aria-hidden />
    </div>
  );
}

function MaintenanceScreen() {
  return (
    <div className="grid min-h-[72vh] place-items-center bg-[#FDF9F0] px-6 text-center text-[#2D1216]">
      <div className="max-w-lg rounded-[2rem] border border-[#2D1216]/10 bg-[#FDF9F0] p-10 shadow-2xl">
        <p className="eyebrow text-[#9A6F1B]">Priya’s Boutique</p>
        <h1 className="mt-4 font-display text-[38px]">The loom is being prepared.</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-[#2D1216]/70">Our showroom is briefly offline for a careful maintenance pass. Please return shortly; your silk selection will be waiting.</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <WishlistProvider>
          <CartProvider>
            <Shell />
          </CartProvider>
        </WishlistProvider>
      </AppProvider>
    </ThemeProvider>
  );
}
