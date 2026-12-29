"""Idempotent catalog seeder for Priya's Boutique.

    python seed.py                                   # uses DATABASE_URL from .env
    DATABASE_URL=sqlite:///./test_boutique.db python seed.py
    python seed.py --export ../src/data/products.json  # also emit the FE fixture

22 products across the five studio collections: Sarees, Lehengas, Pattu Sarees,
Banaras Sarees and Pattu Dresses. Photography is hot-linked from Pexels so the
bundle stays light; the storefront falls back to a woven-gradient when a URL 404s.
"""

from __future__ import annotations

import argparse
import json
import os
import sys

from app.database import session_scope
from app.models import Coupon, Product, WeavePart

PX = "https://images.pexels.com/photos/{id}/pexels-photo-{id}.{ext}?auto=compress&cs=tinysrgb&fit=crop&w={w}&h={h}"


def photo(pid: int, ext: str = "jpeg", w: int = 900, h: int = 1200) -> str:
    return PX.format(id=pid, ext=ext, w=w, h=h)


# Macro weave shots used by the Silk Weave Loupe.
MACRO = {
    "zari": photo(4614231, "jpeg", 1200, 1200),
    "silk": photo(12081258, "jpeg", 1200, 1200),
    "yarn": photo(4614119, "jpeg", 1200, 1200),
    "roll": photo(20531147, "jpeg", 1200, 1200),
    "shelf": photo(18359546, "jpeg", 1200, 1200),
}

SAREE_SIZES = ["Free Size"]
FIT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"]

PRODUCTS: list[dict] = [
    # ---------------------------------------------------------------- Sarees
    dict(
        id="PB-SAR-001", name="Ambara Organza Handblock Saree", category="Sarees",
        sub_category="Organza", price=5490, mrp=7990, fabric="Pure organza silk",
        color_name="Rose Ash", color_hex="#C97C8C",
        variants=[{"name": "Rose Ash", "hex": "#C97C8C"}, {"name": "Sea Foam", "hex": "#8FBFA9"}, {"name": "Ivory", "hex": "#EFE4D2"}],
        sizes=SAREE_SIZES, images=[photo(6842791), photo(29049398), MACRO["silk"]],
        weave_macro_image=MACRO["silk"], occasion="Cocktail", rating=4.6, reviews=118, stock=11,
        description="Crisp organza with hand-blocked scallops and a narrow satin edging so the never-frays border stays sharp for years.",
        style_note="Airy 5.5 m drape with a 0.8 m blouse piece. Falls best with a structured lining.",
        tags=["Lightweight", "New In"], is_featured=True, is_new=True,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-SAR-002", name="Kashmiri Firozi Georgette Saree", category="Sarees",
        sub_category="Georgette", price=4290, mrp=6490, fabric="Pure georgette",
        color_name="Firozi Blue", color_hex="#2B3A67",
        variants=[{"name": "Firozi Blue", "hex": "#2B3A67"}, {"name": "Wine", "hex": "#6B2240"}],
        sizes=SAREE_SIZES, images=[photo(37715980), photo(39164375), MACRO["yarn"]],
        weave_macro_image=MACRO["yarn"], occasion="Office wear", rating=4.5, reviews=203, stock=17,
        description="Fluid georgette with a tonal shadow-work jaali — the saree that photographs beautifully on a 34° Proddatur afternoon.",
        style_note="Softly falling, zero bulk. Our most-worn weekday silk-blend.",
        tags=["Bestseller"], is_featured=True, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-SAR-003", name="Rangoli Designer Party Saree", category="Sarees",
        sub_category="Designer Party Wear", price=7890, mrp=11490, fabric="Satin chiffon + aari work",
        color_name="Deep Plum", color_hex="#5B2333",
        variants=[{"name": "Deep Plum", "hex": "#5B2333"}, {"name": "Obsidian", "hex": "#231F20"}],
        sizes=SAREE_SIZES, images=[photo(28943670), photo(27575104), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Reception", rating=4.8, reviews=86, stock=7,
        description="Aari-embroidered yoke with sequin scatters across the body, finished with a pre-stitched one-shoulder drape.",
        style_note="Arrives pre-draped — pin it once and you are done.",
        tags=["Hand Embroidered"], is_featured=True, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=True,
    ),
    dict(
        id="PB-SAR-004", name="Madisar Tamil Ikat Saree", category="Sarees",
        sub_category="Handloom", price=3690, mrp=5290, fabric="Cotton-silk ikat",
        color_name="Madder Brown", color_hex="#A8462F",
        variants=[{"name": "Madder Brown", "hex": "#A8462F"}, {"name": "Indigo", "hex": "#26415E"}],
        sizes=SAREE_SIZES, images=[photo(37706758), photo(34621854), MACRO["roll"]],
        weave_macro_image=MACRO["roll"], occasion="Daily wear", rating=4.4, reviews=141, stock=22,
        description="Resist-dyed ikat from the Pochampally clusters — the motif edges blur slightly by design, never by mistake.",
        style_note="Breaks in after two washes and then lives in your wardrobe for a decade.",
        tags=["Handloom Mark"], is_featured=False, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-SAR-005", name="Noor Tussar Art-Silk Saree", category="Sarees",
        sub_category="Art Silk", price=3190, mrp=4590, fabric="Tussar art silk",
        color_name="Mustard", color_hex="#C99A2E",
        variants=[{"name": "Mustard", "hex": "#C99A2E"}, {"name": "Olive", "hex": "#6E7B3F"}],
        sizes=SAREE_SIZES, images=[photo(38796456, "png"), photo(1322993), MACRO["silk"]],
        weave_macro_image=MACRO["silk"], occasion="Festive", rating=4.5, reviews=97, stock=19,
        description="Slubby tussar texture with a hand-painted border — raw, warm and endlessly flattering on every skin tone.",
        tags=["Studio Exclusive"], is_featured=False, is_new=True,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),

    # -------------------------------------------------------------- Lehengas
    dict(
        id="PB-LEH-001", name="Rajwada Zardozi Bridal Lehenga", category="Lehengas",
        sub_category="Bridal Zardozi", price=64990, mrp=89990, fabric="Raw silk + hand zardozi",
        color_name="Sindoor Red", color_hex="#9B1C1C",
        variants=[{"name": "Sindoor Red", "hex": "#9B1C1C"}, {"name": "Royal Maroon", "hex": "#6A0F2A"}],
        sizes=FIT_SIZES[:5], images=[photo(8110411), photo(16328174), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Wedding", rating=5.0, reviews=64, stock=3,
        description="Sixteen-panel lehenga carrying hand zardozi kalanjar across the border, a full can-can and a 4-metre sequin dupatta.",
        style_note="Includes made-to-measure stitching and one complimentary alteration within 30 days.",
        tags=["Couture", "Made to Measure"], is_featured=True, is_new=False,
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-LEH-002", name="Gulmohar Mirror-Work Lehenga", category="Lehengas",
        sub_category="Festive Mirror-Work", price=24990, mrp=33990, fabric="Georgette + Kutchi mirror",
        color_name="Rani Pink", color_hex="#C2185B",
        variants=[{"name": "Rani Pink", "hex": "#C2185B"}, {"name": "Peacock", "hex": "#0E7490"}],
        sizes=FIT_SIZES[:5], images=[photo(16328174), photo(35872916), MACRO["shelf"]],
        weave_macro_image=MACRO["shelf"], occasion="Sangeet", rating=4.9, reviews=152, stock=5,
        description="Abhla mirror work set by hand across the flare with a scalloped blouse that sits exactly on the shoulder.",
        style_note="The twill-weight georgette holds a flare without a petticoat if you prefer it lighter.",
        tags=["Bestseller"], is_featured=True, is_new=False,
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-LEH-003", name="Nur Pastel Floral Lehenga Set", category="Lehengas",
        sub_category="Pastel Floral", price=16490, mrp=22990, fabric="Organza + thread work",
        color_name="Blush Ivory", color_hex="#EEDCD4",
        variants=[{"name": "Blush Ivory", "hex": "#EEDCD4"}, {"name": "Powder Blue", "hex": "#8FA9C7"}, {"name": "Sage", "hex": "#A9C4A0"}],
        sizes=FIT_SIZES[:5], images=[photo(35872916), photo(15026766), MACRO["silk"]],
        weave_macro_image=MACRO["silk"], occasion="Reception", rating=4.7, reviews=118, stock=8,
        description="Tonally embroidered florals on sheer organza — the pastel that reads champagne in daylight and ivory indoors.",
        tags=["New In"], is_featured=False, is_new=True,
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-LEH-004", name="Zeenat Velvet Lehenga", category="Lehengas",
        sub_category="Bridal Zardozi", price=38990, mrp=51990, fabric="Velvet + dabka sitara",
        color_name="Emerald", color_hex="#0F5132",
        variants=[{"name": "Emerald", "hex": "#0F5132"}, {"name": "Midnight", "hex": "#191A3C"}],
        sizes=FIT_SIZES[:5], images=[photo(25811178), photo(25389117), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Winter wedding", rating=4.8, reviews=47, stock=4,
        description="Winter-weight velvet with dabka-and-sitara aari on the borders, lined through the flare in shantoon for a clean fall.",
        tags=["Couture"], is_featured=False, is_new=False,
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-LEH-005", name="Sohani Photo-Lehenga with Dupatta", category="Lehengas",
        sub_category="Pastel Floral", price=12990, mrp=17990, fabric="Silk cotton + pearl work",
        color_name="Champagne", color_hex="#D9B382",
        variants=[{"name": "Champagne", "hex": "#D9B382"}, {"name": "Lilac", "hex": "#B9A7D0"}],
        sizes=FIT_SIZES, images=[photo(21881566), photo(27155546), MACRO["roll"]],
        weave_macro_image=MACRO["roll"], occasion="Engagement", rating=4.6, reviews=93, stock=10,
        description="Studio-favourite engagement lehenga: pearl-scattered bodice, 20-kali flare, and a light dupatta you can actually dance in.",
        tags=["Value Buy"], is_featured=True, is_new=False,
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),

    # ---------------------------------------------------------- Pattu Sarees
    dict(
        id="PB-PAT-001", name="Kanchi Korvai Temple Saree", category="Pattu Sarees",
        sub_category="Kanjivaram Pure Silk", price=18490, mrp=26990, fabric="Pure Kanjivaram mulberry silk",
        color_name="Temple Maroon", color_hex="#7B1E3B",
        variants=[{"name": "Temple Maroon", "hex": "#7B1E3B"}, {"name": "Banarasi Gold", "hex": "#C9A227"}, {"name": "Peacock Green", "hex": "#1B5E4B"}],
        sizes=SAREE_SIZES, images=[photo(17152210), photo(12992077), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Wedding", rating=4.9, reviews=276, stock=6,
        description="Woven on a pit loom in Kanchipuram over 21 days. Three-shuttle korvai border in pure zari with a hand-picked karbu.",
        style_note="Silk Mark certified. Comes with an unstitched blouse piece in the same weave.",
        tags=["Handwoven", "Pure Zari", "Silk Mark"], is_featured=True, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-PAT-002", name="Gadwal Rudraksha Pattu Saree", category="Pattu Sarees",
        sub_category="Gadwal", price=11490, mrp=15990, fabric="Gadwal silk-cotton",
        color_name="Mustard & Maroon", color_hex="#B8860B",
        variants=[{"name": "Mustard & Maroon", "hex": "#B8860B"}, {"name": "Rust & Ivory", "hex": "#B4552D"}],
        sizes=SAREE_SIZES, images=[photo(34621854), photo(37706758), MACRO["yarn"]],
        weave_macro_image=MACRO["yarn"], occasion="Festive", rating=4.7, reviews=164, stock=9,
        description="Body in cotton, pallu in silk — the Gadwal trick that makes a festive saree wearable through a humid summer pooja.",
        tags=["Handloom Mark", "Lightweight"], is_featured=True, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-PAT-003", name="Devasthanam Temple Border Saree", category="Pattu Sarees",
        sub_category="Temple Border", price=13990, mrp=18990, fabric="Kanchipuram silk",
        color_name="Saffron & Green", color_hex="#EA8C1C",
        variants=[{"name": "Saffron & Green", "hex": "#EA8C1C"}, {"name": "Red & Gold", "hex": "#8C2B2B"}],
        sizes=SAREE_SIZES, images=[photo(29049398), photo(17152210), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Wedding", rating=4.8, reviews=131, stock=7,
        description="Island temple borders in interlocked zari with a chequered body — the South Indian bride's default for a muhurtham.",
        tags=["Pure Zari"], is_featured=False, is_new=True,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-PAT-004", name="Meenakshi Silk Mark Pattu Saree", category="Pattu Sarees",
        sub_category="Kanjivaram Pure Silk", price=21990, mrp=29990, fabric="Pure mulberry silk, 980 g",
        color_name="Royal Blue", color_hex="#1E3A8A",
        variants=[{"name": "Royal Blue", "hex": "#1E3A8A"}, {"name": "Parrot Green", "hex": "#166534"}],
        sizes=SAREE_SIZES, images=[photo(27575104), photo(39164375), MACRO["silk"]],
        weave_macro_image=MACRO["silk"], occasion="Wedding", rating=4.9, reviews=88, stock=4,
        description="A heavy 980-gram saree with a 5-inch pallu carrying 240 hand-woven motifs. This one is an heirloom, not a purchase.",
        style_note="Heaviest drape we stock. Ask for the lining recommendation at checkout.",
        tags=["Heirloom", "Silk Mark"], is_featured=True, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-PAT-005", name="Korvai Rose Quartz Pattu Saree", category="Pattu Sarees",
        sub_category="Temple Border", price=9990, mrp=13990, fabric="Kanchipuram silk",
        color_name="Rose Quartz", color_hex="#D98BA0",
        variants=[{"name": "Rose Quartz", "hex": "#D98BA0"}, {"name": "Antique Gold", "hex": "#C9A227"}],
        sizes=SAREE_SIZES, images=[photo(25389117), photo(28943670), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Reception", rating=4.6, reviews=107, stock=12,
        description="A lighter-weight pattu in a blush body with a contrast gold korvai border — the one mothers-in-law approve of.",
        tags=["New In"], is_featured=False, is_new=True,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),

    # -------------------------------------------------------- Banaras Sarees
    dict(
        id="PB-BAN-001", name="Varanasi Katan Silk Jangla Saree", category="Banaras Sarees",
        sub_category="Katan Silk", price=14490, mrp=20490, fabric="Katan silk with real zari",
        color_name="Wine & Gold", color_hex="#6B2240",
        variants=[{"name": "Wine & Gold", "hex": "#6B2240"}, {"name": "Teal", "hex": "#115E59"}],
        sizes=SAREE_SIZES, images=[photo(12992077), photo(27575104), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Wedding", rating=4.9, reviews=198, stock=8,
        description="Full jangla jaal in katan silk — vines, leaves and creepers edge to edge, hand-drawn on the jacquard cards in Madanpura.",
        tags=["Bestseller", "Pure Zari"], is_featured=True, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-BAN-002", name="Kadhuan Brocade Zari Saree", category="Banaras Sarees",
        sub_category="Brocade Zari", price=22490, mrp=30990, fabric="Kadhuan brocade silk",
        color_name="Antique Gold", color_hex="#C9A227",
        variants=[{"name": "Antique Gold", "hex": "#C9A227"}, {"name": "Silver Mist", "hex": "#9CA3AF"}],
        sizes=SAREE_SIZES, images=[photo(28943670), photo(17152210), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Wedding", rating=5.0, reviews=71, stock=3,
        description="Hand-inserted kadhuan butis — each motif is a separate extra-weft, which is why a single saree takes the weaver 45 days.",
        style_note="The reverse shows small floats. That is proof of kadhuan, not a defect.",
        tags=["Heirloom", "Handwoven"], is_featured=True, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-BAN-003", name="Camelia Tissue Banarasi Saree", category="Banaras Sarees",
        sub_category="Tissue Banarasi", price=8490, mrp=11990, fabric="Tissue silk with zari",
        color_name="Champagne Rose", color_hex="#E5B4A0",
        variants=[{"name": "Champagne Rose", "hex": "#E5B4A0"}, {"name": "Aqua", "hex": "#7FB6B2"}],
        sizes=SAREE_SIZES, images=[photo(6842791), photo(35872916), MACRO["silk"]],
        weave_macro_image=MACRO["silk"], occasion="Sangeet", rating=4.7, reviews=176, stock=14,
        description="Translucent tissue with a metallic sheen that catches string lights — the guest saree that gets complimented first.",
        tags=["Lightweight", "New In"], is_featured=False, is_new=True,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-BAN-004", name="Tanchoi Peacock Banarasi Saree", category="Banaras Sarees",
        sub_category="Katan Silk", price=16990, mrp=23490, fabric="Tanchoi silk",
        color_name="Peacock Green", color_hex="#1B5E4B",
        variants=[{"name": "Peacock Green", "hex": "#1B5E4B"}, {"name": "Mustard", "hex": "#C99A2E"}],
        sizes=SAREE_SIZES, images=[photo(39164375), photo(15014986), MACRO["yarn"]],
        weave_macro_image=MACRO["yarn"], occasion="Festive", rating=4.8, reviews=92, stock=6,
        description="Reversible tanchoi weave with myrtle-and-peacock figures — no floats on the back, so both sides are wearable.",
        tags=["Handwoven"], is_featured=True, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
    dict(
        id="PB-BAN-005", name="Cutwork Tissue Banarasi Saree", category="Banaras Sarees",
        sub_category="Tissue Banarasi", price=9490, mrp=13490, fabric="Tissue with cutwork zari",
        color_name="Ivory & Gold", color_hex="#EFE4D2",
        variants=[{"name": "Ivory & Gold", "hex": "#EFE4D2"}, {"name": "Dusty Rose", "hex": "#C9899B"}],
        sizes=SAREE_SIZES, images=[photo(15026766), photo(21881566), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Reception", rating=4.6, reviews=124, stock=11,
        description="Cutwork zari that leaves tiny open channels along the border, so the ivory tissue reads intricate rather than plain.",
        tags=["Staff Pick"], is_featured=False, is_new=False,
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),

    # -------------------------------------------------------- Pattu Dresses
    dict(
        id="PB-PAV-001", name="Langa Voni Half Saree", category="Pattu Dresses",
        sub_category="Langa Voni / Half Sarees", price=7490, mrp=10490, fabric="Pattu silk with zari border",
        color_name="Mango & Cream", color_hex="#E0A82E",
        variants=[{"name": "Mango & Cream", "hex": "#E0A82E"}, {"name": "Coral", "hex": "#E07A5F"}],
        sizes=FIT_SIZES[:4], images=[photo(34091727), photo(34077588), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Coming of age", rating=4.8, reviews=143, stock=9,
        description="Three-piece langa voni — pattu lehenga, matching voni with a 3-yard pallu, and a stitched ravike with adjustable backs.",
        style_note="Made for a girl growing into it: the ravike is let out free for two years.",
        tags=["Bestseller"], is_featured=True, is_new=False,
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-PAV-002", name="Pavadai Dhavani Silk Set", category="Pattu Dresses",
        sub_category="Pattu Pavadai", price=4290, mrp=5990, fabric="Pattu silk (kids)",
        color_name="Sky & Gold", color_hex="#8FA9C7",
        variants=[{"name": "Sky & Gold", "hex": "#8FA9C7"}, {"name": "Rose", "hex": "#D98BA0"}],
        sizes=["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y"], images=[photo(34076976), photo(34077589), MACRO["silk"]],
        weave_macro_image=MACRO["silk"], occasion="Blessing ceremony", rating=4.7, reviews=188, stock=16,
        description="Little-girl pavadai with a soft zari dhavani and an elasticated waist that survives an entire function of hugs.",
        tags=["Kids", "New In"], is_featured=False, is_new=True,
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-PAV-003", name="Anarkali Pattu Dress with Dupatta", category="Pattu Dresses",
        sub_category="Silk Anarkalis", price=9890, mrp=13990, fabric="Silk tissue + aari yoke",
        color_name="Deep Maroon", color_hex="#6A0F2A",
        variants=[{"name": "Deep Maroon", "hex": "#6A0F2A"}, {"name": "Indigo", "hex": "#26415E"}],
        sizes=FIT_SIZES[:5], images=[photo(12992077), photo(8770996), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Sangeet", rating=4.9, reviews=101, stock=6,
        description="56-inch silk anarkali with 24 kali panels, a hand-aari yoke and a net dupatta with a hand-knotted tassel.",
        style_note="Floor length is stitched to your measurement — add your height at checkout.",
        tags=["Hand Embroidered", "Made to Measure"], is_featured=True, is_new=False,
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-PAV-004", name="Kanchi Pavadai with Bhavanasi", category="Pattu Dresses",
        sub_category="Pattu Pavadai", price=6790, mrp=9290, fabric="Pattu silk, korvai border",
        color_name="Parrot Green", color_hex="#166534",
        variants=[{"name": "Parrot Green", "hex": "#166534"}, {"name": "Rose", "hex": "#D98BA0"}],
        sizes=["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y"], images=[photo(34077589), photo(33824984), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Namakaranam", rating=4.8, reviews=74, stock=12, is_featured=False, is_new=True,
        description="Three-piece pavadai with a korvai-bordered lehenga, a stitched choli and a 2.5 m bhavanasi with a hand-knotted tassel.",
        tags=["Kids", "Handwoven"], includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-BAN-006", name="Kadhuan Jangla Tissue Saree", category="Banaras Sarees",
        sub_category="Brocade Zari", price=19990, mrp=27490, fabric="Kadhuan tissue with real zari",
        color_name="Silver Mist", color_hex="#9CA3AF",
        variants=[{"name": "Silver Mist", "hex": "#9CA3AF"}, {"name": "Antique Gold", "hex": "#C9A227"}],
        sizes=["Free Size"], images=[photo(15026766), photo(21881566), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Reception", rating=4.9, reviews=66, stock=5, is_featured=True, is_new=False,
        description="A full jangla in kadhuan tissue — every motif an extra-weft, which is why the weaver asks for eleven days.",
        tags=["Handwoven", "Pure Zari"], includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=False,
    ),
]

# ------------------------------------------------- 10. HANDLOOM LAYERS -----
# Body + border + pallu are priced here; the API is the only place a total is
# ever computed, so the storefront can preview freely but never set its own price.
WEAVE_PARTS: list[dict] = [
    # ---- BODY
    dict(id="WP-BODY-RANI", kind="body", name="Kanchi Rani Pattu", fabric="Mulberry silk, 980 GSM", hex="#6B0F1A", hex_secondary="#D4AF37", price=18490, weight_gsm=980, loom_days=21, image=photo(17152210, "jpeg", 700, 900), blurb="Pit-loomed in Kanchipuram. Heavy, opaque, sounds like rain when it moves.", sort_order=1),
    dict(id="WP-BODY-KATAN", kind="body", name="Banaras Katan", fabric="Katan silk, jangla jaal", hex="#4A1F2B", hex_secondary="#C9A227", price=14490, weight_gsm=760, loom_days=16, image=photo(12992077, "jpeg", 700, 900), blurb="Vines edge to edge off Madanpura jacquard cards.", sort_order=2),
    dict(id="WP-BODY-TANCHOI", kind="body", name="Tanchoi Myrtle", fabric="Reversible tanchoi silk", hex="#1B5E4B", hex_secondary="#D9B382", price=16990, weight_gsm=700, loom_days=18, image=photo(39164375, "jpeg", 700, 900), blurb="No floats on the reverse — both sides wearable.", sort_order=3),
    dict(id="WP-BODY-TISSUE", kind="body", name="Camelia Tissue", fabric="Tissue silk, cutwork zari", hex="#E5B4A0", hex_secondary="#D4AF37", price=8490, weight_gsm=340, loom_days=9, image=photo(28943670, "jpeg", 700, 900), blurb="Airy and metallic; reads champagne under string lights.", sort_order=4),
    # ---- BORDER
    dict(id="WP-BRDR-TEMPLE", kind="border", name="Peacock Meroon Temple", fabric="Korvai interlocked border", hex="#8B1522", hex_secondary="#D4AF37", price=6490, weight_gsm=240, loom_days=6, image=photo(29049398, "jpeg", 700, 900), blurb="Four-inch temple korvai with mayil butis in pure zari.", sort_order=1),
    dict(id="WP-BRDR-ANTIQUE", kind="border", name="Antique Gold Zari", fabric="Real zari, 3-inch", hex="#A8841C", hex_secondary="#F4E3B8", price=4990, weight_gsm=180, loom_days=4, image=photo(4614231, "jpeg", 700, 900), blurb="Tarnish-prone, which is exactly how you tell real zari.", sort_order=2),
    dict(id="WP-BRDR-JANGALA", kind="border", name="Jangla Meenakari", fabric="Woven floral jaal", hex="#1E3A8A", hex_secondary="#D4AF37", price=5790, weight_gsm=210, loom_days=5, image=photo(12081258, "jpeg", 700, 900), blurb="Banarasi creepers running the full five metres.", sort_order=3),
    dict(id="WP-BRDR-NARROW", kind="border", name="Narrow Ruga Chikan", fabric="Contrast satin piping", hex="#B76E79", hex_secondary="#FAF6F0", price=2490, weight_gsm=90, loom_days=2, image=photo(4614119, "jpeg", 700, 900), blurb="A one-inch line for people who want the body to speak.", sort_order=4),
    # ---- PALLU
    dict(id="WP-PALLU-TISSUE", kind="pallu", name="Rich Tissue Brocade", fabric="Five-brocade aanchal", hex="#D4AF37", hex_secondary="#6B0F1A", price=7990, weight_gsm=300, loom_days=7, image=photo(20531147, "jpeg", 700, 900), blurb="Five butis per square span — the workhorse of a wedding pallu.", sort_order=1),
    dict(id="WP-PALLU-COIN", kind="pallu", name="Temple Coin Border", fabric="Kadhuan sipu work", hex="#C9A227", hex_secondary="#4A1F2B", price=6790, weight_gsm=260, loom_days=6, image=photo(18359546, "jpeg", 700, 900), blurb="Hand-inserted coins across a 24-inch aanchal.", sort_order=2),
    dict(id="WP-PALLU-ANULAKSHMI", kind="pallu", name="Anulakshmi Ganga-Pallu", fabric="Alternating zari strips", hex="#8B1522", hex_secondary="#E5B4A0", price=9490, weight_gsm=330, loom_days=9, image=photo(34621854, "jpeg", 700, 900), blurb="River-and-bank stripes only Kanchi weavers set.", sort_order=3),
    dict(id="WP-PALLU-PLAIN", kind="pallu", name="Self Tonal Pallu", fabric="Body weave, no extra weft", hex="#6B0F1A", hex_secondary="#8B1522", price=1990, weight_gsm=140, loom_days=2, image=photo(37715980, "jpeg", 700, 900), blurb="For a quiet saree. Cheapest way to shorten the loom time.", sort_order=4),
]

# Readymade blouses sold alongside the drapes — the rack's "Blouses" chip and the
# blouse row in every Try-the-Look bundle resolve to these.
PRODUCTS += [
    dict(
        id="PB-BLO-001", name="Temple Gold Raw Silk Blouse", category="Sarees",
        sub_category="Blouses", price=2290, mrp=3190, fabric="Raw silk, zari cuff",
        color_name="Deep Maroon", color_hex="#5C0F1C",
        variants=[{"name": "Deep Maroon", "hex": "#5C0F1C"}, {"name": "Antique Gold", "hex": "#C9A227"}],
        sizes=["34", "36", "38", "40", "42"], images=[photo(27575104, "jpeg", 800, 1100), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Wedding", rating=4.8, reviews=176, stock=22,
        is_featured=False, is_new=False, tags=["Readymade", "Blouses"],
        description="Elbow-length sleeve, hidden hooks and a zari cuff. Boned and lined, so it holds under a heavy pattu.",
        style_note="Sizes 34-42 are ready to ship; anything else is cut to your bust measurement in four days.",
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-BLO-002", name="Kanjivaram Bridal Blouse", category="Sarees",
        sub_category="Blouses", price=3190, mrp=4290, fabric="Kanjivaram silk brocade",
        color_name="Antique Red", color_hex="#8C2B2B",
        variants=[{"name": "Antique Red", "hex": "#8C2B2B"}, {"name": "Temple Green", "hex": "#1B5E4B"}],
        sizes=["34", "36", "38", "40", "42"], images=[photo(25389117, "jpeg", 800, 1100), MACRO["zari"]],
        weave_macro_image=MACRO["zari"], occasion="Wedding", rating=4.9, reviews=94, stock=9,
        is_featured=False, is_new=False, tags=["Made to Measure", "Blouses", "Zari & Brocade"],
        description="Heavy zari brocade cut to match our Kanjivarams, with a deep back and a hook-and-eye placket.",
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
    dict(
        id="PB-BLO-003", name="Petal Sleeve Organza Blouse", category="Sarees",
        sub_category="Blouses", price=1490, mrp=2090, fabric="Organza with shantoon lining",
        color_name="Powder Blue", color_hex="#8FA9C7",
        variants=[{"name": "Powder Blue", "hex": "#8FA9C7"}, {"name": "Ivory", "hex": "#EFE4D2"}],
        sizes=["34", "36", "38", "40", "42"], images=[photo(15026766, "jpeg", 800, 1100), MACRO["silk"]],
        weave_macro_image=MACRO["silk"], occasion="Reception", rating=4.6, reviews=63, stock=15,
        is_featured=False, is_new=True, tags=["New In", "Blouses"],
        description="Sheer organza with petal sleeves and a full shantoon lining so it never reads see-through on camera.",
        includes_blouse_piece=False, fall_pico_available=False, custom_stitching_available=True,
    ),
]

# Checks and half-sarees get rack chips, so tag the pieces that qualify.
for _row in PRODUCTS:
    _tags = _row.setdefault("tags", [])
    if _row["id"] in ("PB-SAR-004", "PB-BAN-006", "PB-SAR-005"):
        if "Checked Sarees" not in _tags:
            _tags.append("Checked Sarees")
    if _row["id"] in ("PB-PAV-001", "PB-PAV-002", "PB-PAV-004"):
        if "Half Sarees" not in _tags:
            _tags.append("Half Sarees")
    if _row["id"] in ("PB-BAN-002", "PB-BAN-001", "PB-PAT-004", "PB-PAT-003", "PB-LEH-001"):
        if "Zari & Brocade" not in _tags:
            _tags.append("Zari & Brocade")
    if _row["id"] in ("PB-PAT-001", "PB-PAT-002", "PB-BAN-001", "PB-SAR-002", "PB-BAN-004", "PB-SAR-001"):
        if "Silk Sarees" not in _tags:
            _tags.append("Silk Sarees")

# The bespoke loom piece. price=0 deliberately: the API recomputes every bespoke
# line from WeavePart rows, so this row can never be used to buy silk cheaply.
PRODUCTS.append(
    dict(
        id="PB-WOV-001", name="Bespoke Handloom Saree — Built by You", category="Sarees",
        sub_category="Custom Loom Order", price=32970, mrp=41990, fabric="Selected at the loom",
        color_name="Crimson & Gold", color_hex="#6B0F1A",
        variants=[{"name": "Crimson & Gold", "hex": "#6B0F1A"}, {"name": "Monsoon Teal", "hex": "#1B5E4B"}, {"name": "Champagne Tissue", "hex": "#E5B4A0"}],
        sizes=["Free Size"], images=[photo(4614231, "jpeg", 900, 1200), photo(12081258, "jpeg", 900, 1200), photo(20531147, "jpeg", 900, 1200)],
        weave_macro_image=photo(35285958, "jpeg", 1200, 1200), occasion="Made to order",
        rating=4.9, reviews=57, stock=40, is_featured=True, is_new=False,
        description="Choose a body, a border and a pallu. We put your name on the warp and the loom starts the day your UPI clears. Shown price is the default Rani + Temple + Tissue build; the loom service reprices every combination.",
        style_note="Priced per layer by the loom service — never from the client. Real range ₹12,970 – ₹34,470, 12–34 days on the frame.",
        tags=["Made to Measure", "Handloom Mark"],
        includes_blouse_piece=True, fall_pico_available=True, custom_stitching_available=True,
    )
)

COUPONS: list[dict] = [
    {"code": "PRIYA10", "kind": "pct", "value": 10.0, "min_order": 2000.0, "label": "10% off above ₹2,000"},
    {"code": "FIRSTSTITCH", "kind": "flat", "value": 500.0, "min_order": 3000.0, "label": "₹500 off above ₹3,000"},
    {"code": "ZARI2500", "kind": "flat", "value": 2500.0, "min_order": 20000.0, "label": "₹2,500 off on silk above ₹20,000"},
    {"code": "UPI50", "kind": "flat", "value": 50.0, "min_order": 1000.0, "label": "₹50 instant UPI cashback"},
]

CARE_DEFAULT = "Dry clean only. Store wrapped in muslin away from direct sunlight so the zari does not tarnish."


def build_products() -> list[dict]:
    out: list[dict] = []
    for row in PRODUCTS:
        data = dict(row)
        data.setdefault("care", CARE_DEFAULT)
        out.append(data)
    return out


def weave_range() -> tuple[float, float]:
    """Cheapest and richest legitimate body+border+pallu totals."""
    by_kind: dict[str, list[float]] = {"body": [], "border": [], "pallu": []}
    for part in WEAVE_PARTS:
        by_kind[part["kind"]].append(part["price"])
    return (
        sum(min(v) for v in by_kind.values()),
        sum(max(v) for v in by_kind.values()),
    )


def run(database_url: str | None = None) -> int:
    from app.database import init_db

    init_db(database_url)
    rows = build_products()

    with session_scope(database_url) as db:
        for payload in rows:
            product = db.get(Product, payload["id"])
            if product is None:
                product = Product(id=payload["id"])
                db.add(product)
            for key, value in payload.items():
                if key != "id" and hasattr(product, key):
                    setattr(product, key, value)
            # keep the macro shot reachable as a gallery frame too
            if payload.get("weave_macro_image") and payload["weave_macro_image"] not in (product.images or []):
                product.images = [*(product.images or []), payload["weave_macro_image"]]

        for payload in WEAVE_PARTS:
            part = db.get(WeavePart, payload["id"])
            if part is None:
                part = WeavePart(id=payload["id"])
                db.add(part)
            for key, value in payload.items():
                if key != "id":
                    setattr(part, key, value)
            part.active = True

        for payload in COUPONS:
            coupon = db.get(Coupon, payload["code"])
            if coupon is None:
                coupon = Coupon(code=payload["code"])
                db.add(coupon)
            for key, value in payload.items():
                if key != "code":
                    setattr(coupon, key, value)
            coupon.active = True

    return len(rows)


def export_fixture(path: str) -> None:
    """Emit the storefront fixture so TS and SQL never drift apart.

    Carries the editorial campaign + loom layers too, so the offline mirror in
    src/api/localServer.ts serves byte-identical content to FastAPI.
    """
    from app.content import editorial_payload

    payload = {
        "products": build_products(),
        "coupons": COUPONS,
        "weave_parts": WEAVE_PARTS,
        "editorial": editorial_payload(),
        "macros": MACRO,
    }
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=1)
    print(f"Wrote storefront fixture -> {path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed the boutique catalog")
    parser.add_argument("--export", metavar="PATH", help="also write a JSON fixture for the frontend")
    args = parser.parse_args()

    target = os.environ.get("DATABASE_URL", "sqlite:///./priyas_boutique.db")
    count = run(target)
    print(f"Seeded {count} products and {len(COUPONS)} coupons into {target}")
    if args.export:
        export_fixture(args.export)
    sys.exit(0)
