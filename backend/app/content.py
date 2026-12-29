"""Editorial campaign content for the heritage showroom experience.

Everything the nine sections render lives here: the showroom hero, the six
gopuram arches, the eight styled looks on the Try-the-Look stage, the fanned
Pick-a-Silk arc, the curated rack collections behind the filter chips, the muse
film, the five reels and the bridal carousel.

Anything carrying a price or stock points at a real ``products.id`` so a card can
never deep-link into a phantom SKU; pure accessories (choker, jhumkas, ottiyanam,
bangles) are studio add-ons priced on the line they belong to.
"""

from __future__ import annotations

from app.config import settings

PX = "https://images.pexels.com/photos/{id}/pexels-photo-{id}.{ext}?auto=compress&cs=tinysrgb&fit=crop&w={w}&h={h}"


def photo(pid: int, ext: str = "jpeg", w: int = 900, h: int = 1200) -> str:
    return PX.format(id=pid, ext=ext, w=w, h=h)


STORE = f"{settings.store_city}, {settings.store_state}"

MACRO = {
    "zari": photo(4614231, "jpeg", 1200, 1200),
    "silk": photo(12081258, "jpeg", 1200, 1200),
    "yarn": photo(4614119, "jpeg", 1200, 1200),
    "roll": photo(20531147, "jpeg", 1200, 1200),
    "shelf": photo(18359546, "jpeg", 1200, 1200),
    "loom": photo(35285958, "jpeg", 1400, 900),
    "studio": photo(17329670, "jpeg", 1600, 900),
}

# ============================================================ 1. HERO ======
HERO = {
    "image": photo(4427652, "jpeg", 1800, 1100),
    "fallback_images": [photo(4427641, "jpeg", 1800, 1100), photo(33276443, "jpeg", 1800, 1100)],
    "headline": "Woven for the Divine.",
    "location": STORE,
    "ticker": ["TRY THE LOOK", "PURE ZARI", "BRIDAL", "PATTU SAREES", "BANARASI", "LEHENGAS"],
}

# ===================================================== 2. SIX MOODS ========
# Labels are the archive's own taxonomy, not the merchandising categories.
MOODS = [
    {"key": "wedding-edit", "label": "WEDDING EDIT", "title": "Wedding Edit", "caption": "Shot silks for the muhurtham", "product_id": "PB-PAT-001", "image": photo(17152210), "hex": "#5C0F1C"},
    {"key": "kanchipuram-icons", "label": "KANCHIPURAM ICONS", "title": "Kanchipuram Icons", "caption": "Korvai borders, three shuttles", "product_id": "PB-PAT-003", "image": photo(29049398), "hex": "#B8860B"},
    {"key": "banarasi-heirlooms", "label": "BANARASI HEIRLOOMS", "title": "Banarasi Heirlooms", "caption": "Kadhuan butis from Madanpura", "product_id": "PB-BAN-002", "image": photo(12992077), "hex": "#4A1F2B"},
    {"key": "pattu-dresses", "label": "PATTU DRESSES", "title": "Pattu Dresses", "caption": "Langa voni and pavadai sets", "product_id": "PB-PAV-001", "image": photo(34091727), "hex": "#C99A2E"},
    {"key": "bridal-lehengas", "label": "BRIDAL LEHENGAS", "title": "Bridal Lehengas", "caption": "Zardozi under a full can-can", "product_id": "PB-LEH-001", "image": photo(8110411), "hex": "#8B1522"},
    {"key": "festive-zari", "label": "FESTIVE ZARI", "title": "Festive Zari", "caption": "Mirror work for a Sangeet night", "product_id": "PB-LEH-002", "image": photo(16328174), "hex": "#C2185B"},
]

# =================================================== 3. TRY THE LOOK =======
# Eight full-length models. Companions are the six rows of the "In this look"
# panel; only the saree and blouse are real SKUs that can be added to the bag.
def _look(key, name, hero_id, image, hue, blouse_id, blouse_price, companions):
    return {
        "key": key,
        "name": name,
        "hero_product_id": hero_id,
        "blouse_product_id": blouse_id,
        "blouse_price": blouse_price,
        "image": image,
        "hue": hue,
        "companions": companions,
    }

def _acc(key, label, detail, price, image):
    return {"key": key, "label": label, "detail": detail, "price": price, "image": image}

LOOKS = [
    _look("ivory-elephant", "Ivory Elephant", "PB-PAT-001", photo(17152210), "#5C0F1C", "PB-BLO-001", 2290, [
        _acc("choker", "Temple Gold Choker", "Kundan, 14 g antique finish", 8400, photo(15014986, "jpeg", 500, 620)),
        _acc("jhumkas", "Nagapada Jhumkas", "Oxidised post, pearl fringe", 3400, photo(25389117, "jpeg", 500, 620)),
        _acc("otttiyanam", "Ottiyanam Waist Belt", "Adjustable temple work", 5900, photo(27155546, "jpeg", 500, 620)),
        _acc("bangles", "Kanchi Bangle Set", "Six glass, two gold-tone", 2650, photo(21881566, "jpeg", 500, 620)),
    ]),
    _look("meenakshi-rose", "Meenakshi Rose", "PB-PAT-005", photo(25389117), "#D98BA0", "PB-BLO-002", 2290, [
        _acc("choker", "Rose Quartz Choker", "Uncut stones, gold vermeil", 7200, photo(15026766, "jpeg", 500, 620)),
        _acc("jhumkas", "Pearl Chandbali", "Freshwater drop", 2800, photo(6842791, "jpeg", 500, 620)),
        _acc("otttiyanam", "Drape Chain", "Worn over the pallu", 2100, photo(34621854, "jpeg", 500, 620)),
        _acc("bangles", "Rough Diamond Pair", "Gift boxed", 4200, photo(34077588, "jpeg", 500, 620)),
    ]),
    _look("monsoon-teal", "Monsoon Teal", "PB-BAN-004", photo(39164375), "#1B5E4B", "PB-BLO-003", 1490, [
        _acc("choker", "Jangla Collar", "Tonal beads, hook clasp", 6100, photo(27575104, "jpeg", 500, 620)),
        _acc("jhumkas", "Peacock Drops", "Meenakari enamel", 3900, photo(37715980, "jpeg", 500, 620)),
        _acc("otttiyanam", "Kamarbandh", "Beaded, two tone", 3200, photo(1322993, "jpeg", 500, 620)),
        _acc("bangles", "Pastel Lac Dozen", "Hand dipped", 1450, photo(33824984, "jpeg", 500, 620)),
    ]),
    _look("palace-check", "Palace Check", "PB-SAR-004", photo(37706758), "#B4552D", "PB-BLO-001", 2290, [
        _acc("choker", "Ilkal Bead Choker", "Hand knotted", 2400, photo(34076976, "jpeg", 500, 620)),
        _acc("jhumkas", "Brass Bell Jhumkas", "Traditional cast", 1650, photo(8770996, "jpeg", 500, 620)),
        _acc("otttiyanam", "Kasuti Waist Band", "Chikkan work", 2200, photo(39164312, "jpeg", 500, 620)),
        _acc("bangles", "White Shell Set", "Six pairs", 950, photo(34091706, "jpeg", 500, 620)),
    ]),
    _look("kanchi-rani", "Kanchi Rani", "PB-PAT-004", photo(27575104), "#1E3A8A", "PB-BLO-002", 2290, [
        _acc("choker", "Nine-Malai Choker", "Layered temple gold", 12800, photo(16328174, "jpeg", 500, 620)),
        _acc("jhumkas", "Kundan Chandelier", "Bridal weight", 6400, photo(8110411, "jpeg", 500, 620)),
        _acc("otttiyanam", "Vaddanam", "Kundan centre, pearl border", 9600, photo(25811178, "jpeg", 500, 620)),
        _acc("bangles", "Bridal Red Set", "Glass, felt lined", 3100, photo(35872916, "jpeg", 500, 620)),
    ]),
    _look("bengal-garden", "Bengal Garden", "PB-SAR-003", photo(28943670), "#5B2333", "PB-BLO-003", 1490, [
        _acc("choker", "Aari Thread Collar", "Sequin scatter", 3800, photo(35521738, "jpeg", 500, 620)),
        _acc("jhumkas", "Dew Drop Crystal", "Lightweight, all night", 1950, photo(21881566, "jpeg", 500, 620)),
        _acc("otttiyanam", "Ribbon Belt", "Satin, self bow", 1400, photo(15026766, "jpeg", 500, 620)),
        _acc("bangles", "Metallic Cuff", "Pair, boxed", 2600, photo(34077589, "jpeg", 500, 620)),
    ]),
    _look("tissue-noor", "Tissue Noor", "PB-BAN-003", photo(6842791), "#E5B4A0", "PB-BLO-003", 1490, [
        _acc("choker", "Cutwork Collar", "Silver mist finish", 5400, photo(12992077, "jpeg", 500, 620)),
        _acc("jhumkas", "Tissue Drop Earrings", "Matching zari", 2900, photo(37715980, "jpeg", 500, 620)),
        _acc("otttiyanam", "Pearl Strand Belt", "Double row", 4800, photo(27155546, "jpeg", 500, 620)),
        _acc("bangles", "Champagne Bangles", "Set of eight", 1900, photo(38796456, "png", 500, 620)),
    ]),
    _look("gadwal-morning", "Gadwal Morning", "PB-PAT-002", photo(34621854), "#3F6B4C", "PB-BLO-001", 2290, [
        _acc("choker", "Rudraksha Long Hara", "Hand knotted", 3300, photo(17152210, "jpeg", 500, 620)),
        _acc("jhumkas", "Earthen Bell Pair", "Oxidised", 1250, photo(1322993, "jpeg", 500, 620)),
        _acc("otttiyanam", "Cotton Kamarbandh", "Woven, tasselled", 1700, photo(39164312, "jpeg", 500, 620)),
        _acc("bangles", "Wood Bangle Set", "Sandalwood tone", 1100, photo(33824984, "jpeg", 500, 620)),
    ]),
]

# ==================================================== 4. PICK A SILK =======
# Fanned arc of solid-colour cards, each with a bold condensed name behind the
# model. Product ids resolve to real SKUs so the "+" drops a genuine line.
PICK_A_SILK = [
    {"key": "palace-check", "name": "Palace Check", "product_id": "PB-SAR-004", "color": "#B4552D", "model": photo(37706758), "note": "Ilkal handloom"},
    {"key": "bengal-garden", "name": "Bengal Garden", "product_id": "PB-SAR-003", "color": "#5B2333", "model": photo(28943670), "note": "Aari yoke, satin chiffon"},
    {"key": "kanchi-rani", "name": "Kanchi Rani", "product_id": "PB-PAT-004", "color": "#1E3A8A", "model": photo(27575104), "note": "980 GSM mulberry"},
    {"key": "meena-blue", "name": "Meena Indigo", "product_id": "PB-SAR-002", "color": "#2B3A67", "model": photo(37715980), "note": "Georgette shadow jaali"},
    {"key": "camelia", "name": "Camelia Tissue", "product_id": "PB-BAN-003", "color": "#E5B4A0", "model": photo(6842791), "note": "Cutwork zari"},
    {"key": "rameswaram", "name": "Rameswaram", "product_id": "PB-PAT-003", "color": "#B8860B", "model": photo(29049398), "note": "Temple island border"},
    {"key": "gadwal-fern", "name": "Gadwal Fern", "product_id": "PB-PAT-002", "color": "#3F6B4C", "model": photo(34621854), "note": "Silk-cotton body"},
    {"key": "kadhuan-silver", "name": "Kadhuan Silver", "product_id": "PB-BAN-002", "color": "#6E7B8A", "model": photo(12992077), "note": "Extra-weft butis"},
]

# ======================================================== 5. THE RACK ======
# Curated rack collections. Explicit id lists keep chip counts honest — a chip
# never renders with a number the rail cannot actually show.
RAIL_PRODUCTS = [
    "PB-PAT-001", "PB-BAN-001", "PB-SAR-002", "PB-LEH-002", "PB-PAT-002",
    "PB-BAN-004", "PB-SAR-001", "PB-LEH-003", "PB-BLO-001", "PB-BLO-003",
]

RACK_FILTERS = [
    {"key": "all", "label": "All pieces", "product_ids": RAIL_PRODUCTS},
    {"key": "silk-sarees", "label": "Silk Sarees", "product_ids": ["PB-PAT-001", "PB-PAT-002", "PB-BAN-001", "PB-SAR-002", "PB-BAN-004", "PB-SAR-001"]},
    {"key": "half-sarees", "label": "Half Sarees", "product_ids": ["PB-PAV-001", "PB-PAV-002", "PB-PAV-004"]},
    {"key": "blouses", "label": "Blouses", "product_ids": ["PB-BLO-001", "PB-BLO-002", "PB-BLO-003"]},
    {"key": "checked", "label": "Checked Sarees", "product_ids": ["PB-SAR-004", "PB-BAN-006", "PB-SAR-005"]},
    {"key": "zari-brocade", "label": "Zari & Brocade", "product_ids": ["PB-BAN-002", "PB-BAN-001", "PB-PAT-004", "PB-PAT-003", "PB-LEH-001"]},
]

RACK_CAPTIONS = {
    "explore": "Explore the collection",
    "showcase": "Studio showcase imagery",
    "location": STORE,
}

# ======================================================= 7. MUSE FILM ======
MUSE_FILM = {
    "title": "Feel the drape",
    "poster": photo(4427641, "jpeg", 1600, 900),
    "clip": "https://videos.pexels.com/video-files/39590453/16874697_1080_1920_60fps.mp4",
    "poster_landscape": photo(4427652, "jpeg", 1600, 900),
    "caption": "Eleven minutes inside the Proddatur showroom, one bolt at a time.",
    "location": STORE,
    "side_column_left": [photo(17152210), photo(28943670), photo(34621854), photo(12992077), photo(25389117), photo(39164375)],
    "side_column_right": [photo(8110411), photo(16328174), photo(34091727), photo(27575104), photo(37706758), photo(6842791)],
}

# ======================================================= 8. MUSE REELS =====
REELS = [
    {
        "key": "kanjivaram", "number": "01", "title": "Kanjivaram Korvai",
        "caption": "Twenty-one days on a pit loom", "fabric": "Pure mulberry silk",
        "duration": "0:06", "location": STORE, "product_id": "PB-PAT-001",
        "poster": photo(17152210), "clip": "https://videos.pexels.com/video-files/41358395/17735401_2160_3840_60fps.mp4", "hue": "#5C0F1C",
    },
    {
        "key": "banarasi", "number": "02", "title": "Kadhuan Banarasi",
        "caption": "Every butis inserted by hand", "fabric": "Brocade silk",
        "duration": "0:07", "location": STORE, "product_id": "PB-BAN-002",
        "poster": photo(12992077), "clip": "https://videos.pexels.com/video-files/38197128/16215662_2160_3840_60fps.mp4", "hue": "#4A1F2B",
    },
    {
        "key": "pattu-pavadai", "number": "03", "title": "Pattu Pavadai",
        "caption": "Blessing-day silks", "fabric": "Pattu with zari border",
        "duration": "0:18", "location": STORE, "product_id": "PB-PAV-002",
        "poster": photo(34091727), "clip": "https://videos.pexels.com/video-files/39590453/16874697_1080_1920_60fps.mp4", "hue": "#C99A2E",
    },
    {
        "key": "bridal", "number": "04", "title": "Bridal Zardozi",
        "caption": "Sixteen panels, one can-can", "fabric": "Raw silk, hand zardozi",
        "duration": "0:10", "location": STORE, "product_id": "PB-LEH-001",
        "poster": photo(8110411), "clip": "https://videos.pexels.com/video-files/41721571/17875463_2160_3840_30fps.mp4", "hue": "#8B1522",
    },
    {
        "key": "zari", "number": "05", "title": "Zari Under Light",
        "caption": "How real gold thread reads", "fabric": "Tissue with cutwork",
        "duration": "0:27", "location": STORE, "product_id": "PB-BAN-003",
        "poster": "https://images.pexels.com/videos/6117521/pexels-photo-6117521.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=630",
        "clip": "https://videos.pexels.com/video-files/6117521/6117521-hd_1078_1920_30fps.mp4", "hue": "#B99AA6",
    },
]

# ====================================================== 9. BRIDAL ==========
BRIDAL = [
    {"key": "bridal-pattu", "name": "Kanchi Korvai Temple", "fabric": "Pure mulberry silk · 5-inch korvai pallu", "product_id": "PB-PAT-001", "image": photo(17152210), "glow": "#D4AF37", "discount": None},
    {"key": "zardozi-lehenga", "name": "Rajwada Zardozi Lehenga", "fabric": "Raw silk · hand zardozi kalanjar", "product_id": "PB-LEH-001", "image": photo(8110411), "glow": "#8B1522", "discount": "BRIDAL10"},
    {"key": "kalyanam", "name": "Devasthanam Kalyanam", "fabric": "Kanchipuram silk · island temple borders", "product_id": "PB-PAT-003", "image": photo(29049398), "glow": "#C9A227", "discount": None},
    {"key": "velvet-muhurtham", "name": "Zeenat Velvet Muhurtham", "fabric": "Velvet · dabka and sitara aari", "product_id": "PB-LEH-004", "image": photo(25811178), "glow": "#5B2333", "discount": "GOWN15"},
    {"key": "meenakshi", "name": "Meenakshi Silk Mark", "fabric": "980 GSM mulberry · 240 pallu motifs", "product_id": "PB-PAT-004", "image": photo(27575104), "glow": "#1E3A8A", "discount": None},
    {"key": "jangla", "name": "Varanasi Jangla Katan", "fabric": "Katan silk · full vine jaal", "product_id": "PB-BAN-001", "image": photo(12992077), "glow": "#A8841C", "discount": "ZARI2500"},
]

WEAVE_SHOWCASE = {
    "loom_image": MACRO["loom"],
    "default": {"body": "WP-BODY-RANI", "border": "WP-BRDR-TEMPLE", "pallu": "WP-PALLU-TISSUE"},
}

STORE_INFO = {
    "city": settings.store_city,
    "state": settings.store_state,
    "label": STORE,
    "address": settings.store_address,
    "phone": settings.store_phone,
    "hours": settings.store_hours,
    "maps_query": f"{settings.store_city}, {settings.store_state}",
    "wafer": "In-store trials are walk-in. Bridal fittings are by appointment.",
}


def editorial_payload() -> dict:
    return {
        "store": STORE_INFO,
        "hero": HERO,
        "moods": MOODS,
        "looks": LOOKS,
        "pick_a_silk": PICK_A_SILK,
        "moods_tagline": "Woven by hand, worn for a lifetime.",
        "rail": RAIL_PRODUCTS,
        "rack_filters": RACK_FILTERS,
        "rack_captions": RACK_CAPTIONS,
        "muse_film": MUSE_FILM,
        "reels": REELS,
        "bridal": BRIDAL,
        "weave": WEAVE_SHOWCASE,
        "macros": MACRO,
    }
