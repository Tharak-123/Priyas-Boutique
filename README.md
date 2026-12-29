# Priya's Boutique — Woven for the Divine

> Heritage silk showroom · **Proddatur, Andhra Pradesh**


A cinematic heritage-showroom storefront for a luxury Indian ethnic-wear house
(**Sarees, Lehengas, Pattu Sarees, Banaras Sarees, Pattu Dresses**), backed by a
FastAPI + SQLAlchemy + SQLite service with reservation-locked UPI checkout, HMAC
one-tap owner verification over WhatsApp, and Server-Sent Events order tracking.

![CI/CD](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-blue) ![backend](https://img.shields.io/badge/FastAPI-SQLAlchemy%202.0-6B0F1A) ![frontend](https://img.shields.io/badge/React%2019-R3F%20%2F%20Framer-D4AF37) ![tests](https://img.shields.io/badge/tests-61%20passing-15803d)

---

## Run it — one command

```bash
./run.sh              # backend :8000 + frontend :5173
./run.sh --reseed     # wipe and re-seed the SQLite catalog first
./run.sh --status     # health-check both servers
./run.sh --stop       # stop both
```

Logs: `.logs/uvicorn.log`, `.logs/vite.log`.

| Surface | URL |
| --- | --- |
| Storefront | http://localhost:5173 |
| Swagger | http://localhost:8000/docs |
| Order tracking (SSE) | http://localhost:5173/#/track/<ORDER_ID> |
| Owner one-tap verify | http://localhost:5173/#/verify/<ORDER_ID>?token=<TOKEN> |
| Admin console | http://localhost:5173/#/admin — password `Priya@1999` |

Routing is hash-based (`#/track/...`), which is why the WhatsApp deep links the
backend mints carry the fragment — they work on refresh and on a phone opened
straight from the chat.

---

## Manual setup

### Backend

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env            # then set VERIFICATION_SECRET + ADMIN_PASSWORD
python seed.py                  # 26 products + 12 loom layers + 4 coupons
python seed.py --export ../src/data/fixture.json   # storefront fixture
uvicorn app.main:app --reload   # http://localhost:8000/docs
pytest -q                       # 61 tests
```

### Frontend

```bash
npm install
npm run dev                     # http://localhost:5173
npm run build                   # dist/
```

`frontend/.env.local` (or root `.env.local`):

```
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

If that origin does not answer `/health`, the client transparently falls back to
`src/api/localServer.ts`, an in-browser mirror of the same contract (reservations,
idempotency, HMAC tokens, event log, broadcast) running on localStorage — so the
built single-file artifact stays fully explorable with no backend at all.

---

## The nine showroom sections

| # | Anchor | What is live |
| --- | --- | --- |
| 1 | `#hero` | Full-bleed Proddatur showroom plate with a drifting WebGL silk ribbon, glass pill navbar (`<BrandLogo />`, wishlist + bag badges, **Visit the Store**), monumental *"Woven for the Divine."*, **Try the Look** / **Browse the Rack** CTAs, and a maroon ticker of gold section names |
| 2 | `#archive` | Six **gopuram-arched** windows with a kalash finial crown, arch labels `WEDDING EDIT · KANCHIPURAM ICONS · BANARASI HEIRLOOMS · PATTU DRESSES · BRIDAL LEHENGAS · FESTIVE ZARI`, right-aligned *"Woven by hand, worn for a lifetime."*, hover lift + gold glow |
| 3 | `#try-the-look` | Eight full-length models on a drag/arrow carousel — centre sharp, neighbours blur and fade. **In this look** panel lists Saree, Blouse, Choker, Jhumkas, Ottiyanam, Bangles with thumbnail, price, heart and `+`. Bundle at 10% off, **Add full look to bag**, counter `7 of 8 · Ivory Elephant` |
| 4 | `#pick-a-silk` | Fanned colour arc of tall saree cards, huge condensed title *behind* the model, soft cast shadow, price bottom-left, heart top-right, round black `+`. Cursor-driven 3D tilt, press-down on tap |
| 5 | `#the-rack` | *"Every silk, on the rail."* Chrome rod, wooden hangers, six filter chips with live counts (`All pieces · Silk Sarees · Half Sarees · Blouses · Checked Sarees · Zari & Brocade`); hovering pulls a hanger forward and reveals name + price |
| 6 | rack detail modal | Clicking a hanger **lifts it off the rail** to centre, blurring the rest. Spaced-caps title, price, **Front / Back** toggle, **2.5× silk-weave loupe**, size chips `34–42`, Fall & Pico / stitching drawer, wishlist, **See availability → Proddatur, Andhra Pradesh**, arrows + `Close ×` |
| 7 | `#muse-film` | *"Feel the drape"* in a maroon-to-gold gradient, 16:9 brand film in a thin gold frame with corner brackets and a **Sound off / Sound on** pill, flanked by two photo columns scrolling in opposite directions and masked into white, **Purchase the Collection** below |
| 8 | `#muse-reels` | *"Silk, in motion."* Five vertical reels on a 3D curved arc, centre largest and facing forward with play button + animated gold progress bar; each shows number, duration, fabric, title and **Proddatur, Andhra Pradesh**. Prev / Pause-Play / Next controls; tapping the centre reel opens full screen **with sound** |
| 9 | `#bridal` | *"For the muhurtham and every vow after."* Arch-topped cards on a curved carousel — centre upright with a gold border, sides tilted away and faded, discount tags, name, fabric & pallu note, gold price, arrows, **Add to cart**, heart |
| — | footer | Embossed gold `PRIYA'S BOUTIQUE` wordmark, korvai zari band, showroom address, WhatsApp support, and the **Developer Showcase** modal |

Global chrome: floating frosted **glass pill** navbar, bottom gold ticker marquee, morphing Dynamic-Island pill driven by SSE, and the reusable **`<BrandLogo />`** temple-lotus monogram (navbar, footer, invoice, drawer, favicon).

## Design system

| Token | Value |
| --- | --- |
| Royal crimson / crimson-2 | `#6B0F1A` / `#8B1522` |
| Warm ivory | `#FAF6F0` |
| Deep obsidian | `#141010` |
| Champagne gold | `#D4AF37` |

Type: **Playfair Display** (display) · **Cormorant Garamond** (editorial italics) ·
**Inter** (UI) · **IBM Plex Mono** for references. Every rupee figure carries
`tabular-nums`. Dark mode is a first-class palette, not an inversion.

Signature textures: `.brocade`, `.zari-cloth`, `.korvai-band` (interlocked diamonds),
`.arch` / `.arch-frame` (temple silhouette), `.sheen-sweep` (specular pass on hover).

### 3D and motion

One shared silk shader (`src/three/silkShader.ts`) serves every surface by switching
uniforms rather than shipping four near-duplicate materials: three summed sines in
the vertex pass, then warp/weft grain, korvai selvedge, brushed anisotropic streak,
fresnel rim and optional brocade butis in the fragment pass.

- `dpr={[1, 1.5]}` on every canvas, rendering paused via IntersectionObserver when off-screen
- `React.lazy` + `Suspense` for all four scenes, each inside `WebGLErrorBoundary` with a hand-written CSS fallback
- iOS-spring vocabulary in `src/utils/motion.ts` (`stiffness: 320, damping: 30`)
- `prefers-reduced-motion` disables fly-to-cart arcs, shader drift, auto-advance and the curtain

**Fly-to-cart** (`src/utils/flyToCart.ts`) samples a cubic bezier from the product
thumbnail to the header bag, animates the clone with the Web Animations API, springs
the badge on landing, and supports rapid multi-taps without leaking nodes.

---

## Backend

```
backend/app/
├── main.py            FastAPI factory, CORS, timing header, reservation sweeper
├── config.py          pydantic-settings env contract
├── database.py        engine, sessions, init_db(), SQLite PRAGMAs
├── models.py          Product · Coupon · Order · OrderItem · OrderEvent
│                      StockReservation · IdempotencyRecord · NotificationLog
│                      UtrRecord · WeavePart
├── schemas.py         Pydantic v2 contracts
├── content.py         editorial campaign data (moods, looks, reels, bridal, rail)
├── routers/           products · orders · reservations · coupons · admin
│                      weave · editorial
└── services/          orders · catalog · payments · signing · sse · whatsapp
```

### Checkout mechanics

- **`X-Idempotency-Key`** — replays return the original order and, importantly, do
  *not* re-send the owner WhatsApp alert.
- **10-minute reservation** — `POST /api/v1/reservations` decrements stock inside a
  transaction; a background sweeper plus a per-request sweep release expired holds.
- **Unique UTR** — `utr_records` has a UNIQUE constraint; a second order claiming the
  same reference is a 409.
- **Server-side bespoke pricing** — a loom line sends three part *ids* only. The
  `WeaveSelection` schema has no price field, so a spoofed `"price": 1` is dropped
  before it reaches the database.
- **State machine** — `PLACED → PAYMENT_CONFIRMED → PACKED → OUT_FOR_DELIVERY →
  DELIVERED`, with `PAYMENT_REJECTED` / `CANCELLED` terminal branches; every move is
  an immutable `order_events` row.

### Dual WhatsApp engine

`WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` switch the service to **live** mode
(WhatsApp Business Cloud via `httpx.AsyncClient`). Left blank it runs in **demo**
mode: the exact payload is written to `notification_logs` and returned as a
clickable `wa.me` deep link, surfaced on the success screen and in the admin console.

**Owner alert** fires on checkout with order ID, customer, address, item list
including Fall & Pico / stitching flags, billed total, submitted UTR and the
signed single-use verification link.

**Customer updates** fire automatically on all five milestones — order placed,
payment confirmed, packed, out for delivery, delivered (plus a rejection notice).

### One-tap verification tokens

`<base64(order_id:expiry)>.<truncated HMAC-SHA256>`, TTL 24h, **single-use**. Rejected
when: malformed, undecodable, issued for another order, signature mismatch, expired,
already consumed, or when the order has nothing pending. `POST
/api/v1/admin/orders/{id}/resend-alert` mints a fresh link *and re-binds* the stored
fingerprint, which invalidates any earlier forwarded copy.

---

## Environment

| Variable | Kind | Notes |
| --- | --- | --- |
| `MERCHANT_UPI_ID` | var | UPI `pa` |
| `MERCHANT_NAME` | var | UPI `pn` |
| `OWNER_WHATSAPP_NUMBER` | var | alert destination |
| `FRONTEND_BASE_URL` | var | base for `#/verify` + `#/track` links |
| `VITE_API_BASE_URL` | var | read by the storefront |
| `DATABASE_URL` | secret | SQLite now, Postgres-portable |
| `VERIFICATION_SECRET` | secret | ≥16 chars, validated at boot |
| `ADMIN_PASSWORD` / `JWT_SECRET` | secret | admin session |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | secret | blank ⇒ demo mode |
| `RESERVATION_TTL` / `VERIFY_TOKEN_TTL` | var | 600s / 86400s |

---

## Edge cases covered by the suite

Empty-cart guard · invalid and below-minimum coupons · duplicate UTR rejection ·
`X-Idempotency-Key` replay safety (no second order, no second stock deduction, no
second alert) · expired / tampered / wrong-order / already-used verification tokens
· expired reservation release · rejection restoring reserved stock · illegal state
transitions · Indian phone and PIN validation · bespoke line refusing a spoofed
price · every editorial product reference resolving · WebGL and missing-image
fallbacks.

```bash
cd backend && pytest -q      # 61 passed
```
