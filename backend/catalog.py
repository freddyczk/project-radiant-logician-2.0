"""Single source of truth for Tama-Neko v2.2 Phase 2 (Lucky Tails Sanctuary).

Math breakdown (strictly enforced at import time):
    12 SEA & East Asia species x 6 coat colors x 3 patterns x 5 accessories x 5 collars
    = 12 x 450
    = 5,400 deterministic combinations (combo_id 1 .. 5400)

Also houses:
- Legacy species metadata fallback (`dove`, `hamster`) so existing v2.1 pets stay intact.
- 8 Lucky Traits (Lv. 1..30 each) & care-action trait XP progression.
- 5-stage real-time pet aging (Infant, Kid, Teen, Rookie, Mature).
- Wishing Bowl ("Wish to Have") adoption roller with hidden internal weights (3 / 6 / 8).
- User Avatar builder & optional Fortune Networking Profile option definitions.
"""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
import math
import random
from typing import Any, Optional

TOTAL_COMBINATIONS: int = 5400
MAX_PET_LEVEL: int = 88
MAX_TRAIT_LEVEL: int = 30
TRAIT_XP_PER_LEVEL: int = 30
DEFAULT_COLLAR_COLOR: str = "crimson_red"
MIN_WISHING_BOWL_COINS: int = 33

# 12 SEA & East Asia Real-Life Lucky Species (ordered deterministically for combo_id 1..5400)
SPECIES_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "id": "cat",
        "key": "cat",
        "name": "Calico Maneki Cat",
        "label": "Calico Maneki Cat",
        "code": "CAT",
        "tier": "standard",
        "active_period": "balanced",
        "region": "Japan & Southeast Asia",
        "accent_hex": "#E05A47",
        "origin": "Edo-period Japanese Maneki-neko & beloved kopitiam/shophouse cats across SEA",
        "lucky_story": (
            "Welcoming calico shop cats became iconic symbols of warm hospitality from Kyoto "
            "to Penang because attentive hosts naturally draw loyal friends and steady business."
        ),
        "modern_meaning": (
            "Balanced goodwill, welcoming energy, and spotting everyday opportunities day or night."
        ),
        "sound_bank": [
            "*Meow~* (tilts head and blinks slowly)",
            "*Prrr...* (curls up neatly and tucks both front paws underneath)",
            "*Mrrp?* (perks ears forward and listens closely)",
            "*Mew!* (stretches front paws out with a soft, contented sigh)",
            "*Purr-purr~* (nudges your hand gently with its cheek)",
            "*Chirp~* (watches a warm sunbeam drift across the floor)",
        ],
    },
    {
        "id": "oyen",
        "key": "oyen",
        "name": 'Orange Tabby "Oyen"',
        "label": 'Orange Tabby "Oyen"',
        "code": "OYN",
        "tier": "standard",
        "active_period": "day",
        "region": "Malaysia & Nusantara",
        "accent_hex": "#F97316",
        "origin": "Malaysia's famously fearless, sunny neighborhood ginger tabby ('Si Oyen')",
        "lucky_story": (
            "Known across Malaysian mamak stalls and neighbourhoods for walking anywhere with "
            "total confidence, Oyen reminds people that cheerful boldness opens unexpected doors."
        ),
        "modern_meaning": (
            "Fearless optimism, friendly charisma, and diving into new projects with heart."
        ),
        "sound_bank": [
            "*Meow-row!* (struts proudly across the room like it owns the place)",
            "*Mrrrow~* (flops onto its side in a bright patch of midday sun)",
            "*Chirrup!* (investigates a new cardboard box with zero hesitation)",
            "*Prrr-bzz~* (bumps its orange forehead cheerfully against your elbow)",
            "*Mew-mew!* (trots over briskly whenever snacks might be nearby)",
            "*Brrrp?* (tilts head brightly with unshakable Oyen confidence)",
        ],
    },
    {
        "id": "scottish_fold",
        "key": "scottish_fold",
        "name": "Scottish Fold",
        "label": "Scottish Fold",
        "code": "SCF",
        "tier": "standard",
        "active_period": "night",
        "region": "East Asia & SEA Homes",
        "accent_hex": "#8B5CF6",
        "origin": "Cherished indoor owl-eared cat popular in Tokyo, Seoul, KL & Singapore",
        "lucky_story": (
            "With its round owl-like face and softly folded ears, the Scottish Fold became a "
            "modern favorite for calm evening company during late-night study and creative work."
        ),
        "modern_meaning": (
            "Calm evening focus, gentle serenity, and cozy emotional steadiness."
        ),
        "sound_bank": [
            "*Mew~* (tucks neatly into a soft owl-round loaf with folded ears)",
            "*Prrr...* (blinks big round eyes calmly under warm lamp light)",
            "*Trill~* (stretches gently on a cozy evening cushion)",
            "*Soft meow* (sits upright like a polite little Buddha cat)",
            "*Purr~* (rests a velvet paw quietly beside your notebook)",
            "*Mrrp~* (listens peacefully to the quiet hum of the evening)",
        ],
    },
    {
        "id": "shiba",
        "key": "shiba",
        "name": "Shiba Inu",
        "label": "Shiba Inu",
        "code": "SHB",
        "tier": "standard",
        "active_period": "day",
        "region": "Japan",
        "accent_hex": "#D98A3A",
        "origin": "Traditional Japanese companion and hearth-guardian breed",
        "lucky_story": (
            "Families across Japan treasured sturdy Shiba companions for their steady alertness, "
            "tidy habits, and steadfast loyalty through every season."
        ),
        "modern_meaning": (
            "Loyalty, grounded confidence, and building steady fortune through consistency."
        ),
        "sound_bank": [
            "*Arf!* (tilts head attentively with perky triangular ears)",
            "*Woof~* (wags its curled tail in a crisp, cheerful arc)",
            "*Huff-huff* (drops into a playful bow with a bright grin)",
            "*Awoo~* (offers a tiny, polite Shiba greeting)",
            "*Sniff!* (trots a proud little circle before sitting neatly)",
            "*Yip!* (looks up warmly, ready for the next task)",
        ],
    },
    {
        "id": "corgi",
        "key": "corgi",
        "name": "Pembroke Corgi",
        "label": "Pembroke Corgi",
        "code": "CRG",
        "tier": "standard",
        "active_period": "day",
        "region": "East Asia & SEA Cities",
        "accent_hex": "#EA580C",
        "origin": "Joyful herding companion adored in Taipei, Seoul, Bangkok & Kuala Lumpur",
        "lucky_story": (
            "Renowned for big-hearted energy packed into short, tireless legs, Corgis became "
            "beloved urban companions symbolizing upbeat teamwork and unstoppable momentum."
        ),
        "modern_meaning": (
            "Cheerful teamwork, steady daily momentum, and lifting the mood of any room."
        ),
        "sound_bank": [
            "*Boof!* (wiggles its fluffy loaf tail with pure daytime enthusiasm)",
            "*Arf-arf!* (does a happy tippy-tap dance on short sturdy paws)",
            "*Huff~* (sploots flat on the cool floor with a huge sunny smile)",
            "*Yip!* (perks giant upright ears to catch every encouraging word)",
            "*Woof-woof~* (trots eagerly beside you like a tiny team captain)",
            "*Snorfle~* (nudges your ankle playfully to invite a quick stretch break)",
        ],
    },
    {
        "id": "pomeranian",
        "key": "pomeranian",
        "name": "Pomeranian",
        "label": "Pomeranian",
        "code": "POM",
        "tier": "standard",
        "active_period": "day",
        "region": "Taiwan, Korea & SEA",
        "accent_hex": "#F59E0B",
        "origin": "Fluffy cloud-maned companion treasured across East & Southeast Asian homes",
        "lucky_story": (
            "Its sunny lion-like ruff and bright fox grin earned the Pomeranian a reputation "
            "for radiating approachable confidence and sparkling social warmth."
        ),
        "modern_meaning": (
            "Radiant charm, bright communication, and spirited confidence in small packages."
        ),
        "sound_bank": [
            "*Yip-yip!* (spins in a tiny joyful circle, ruff puffing like a cloud)",
            "*Arf~* (flashes a sparkling, upbeat smile with pricked ears)",
            "*Tip-tap* (prances lightly across the sunlit meadow)",
            "*Boof~* (fluffs its golden mane and tilts its head curiously)",
            "*Yip!* (bounces gently on its front paws to cheer you on)",
            "*Pant-smile~* (beams warmly with bright dark button eyes)",
        ],
    },
    {
        "id": "arowana",
        "key": "arowana",
        "name": "Golden Arowana",
        "label": "Golden Arowana",
        "code": "ARW",
        "tier": "standard",
        "active_period": "day",
        "region": "Malaysia & Southeast Asia",
        "accent_hex": "#D97706",
        "origin": "Malaysian Bukit Merah & SEA 'Dragon Fish' emblem of household prosperity",
        "lucky_story": (
            "Native to Southeast Asian rivers and prized in Malaysian and Singaporean homes, "
            "the Golden Arowana symbolizes crisp foresight, dignity, and well-tended prosperity."
        ),
        "modern_meaning": (
            "Strategic clarity, poised leadership, and nurturing long-term prosperity."
        ),
        "sound_bank": [
            "*Swish~* (glides with majestic poise, twin barbels sensing the current)",
            "*Bloop~* (catches a shimmer of daylight across lustrous golden scales)",
            "*Ripple...* (turns smoothly with calm, deliberate precision)",
            "*Splash!* (rises effortlessly toward the sunlit surface and dives back cleanly)",
            "*Glide~* (patrols its crystal sanctuary waters with serene focus)",
            "*Shimmer~* (fans its sleek tail fin in a confident sweeping arc)",
        ],
    },
    {
        "id": "goldfish",
        "key": "goldfish",
        "name": "Koi / Ryukin Goldfish",
        "label": "Koi / Ryukin Goldfish",
        "code": "GLD",
        "tier": "standard",
        "active_period": "day",
        "region": "East Asia & SEA Courtyards",
        "accent_hex": "#EF4444",
        "origin": "Classic East Asian courtyard pond Koi & household Ryukin ornamental fish",
        "lucky_story": (
            "Koi and Ryukin goldfish symbolize household surplus and calm stewardship because "
            "flourishing ponds reward clean habits, patience, and balanced daily care."
        ),
        "modern_meaning": (
            "Flowing abundance, calm focus, and steady perseverance in daily craft."
        ),
        "sound_bank": [
            "*Bloop-bloop~* (glides in a smooth figure-eight through clear water)",
            "*Swish-swish* (fans its flowing Ryukin tail with calm poise)",
            "*Glub~* (blows a tiny silver bubble and watches it rise)",
            "*Splash!* (darts cheerfully near the surface with shimmering fins)",
            "*Bob-bob* (peeks curiously through the clear water at you)",
            "*Ripple~* (circles peacefully past a smooth river pebble)",
        ],
    },
    {
        "id": "sugar_glider",
        "key": "sugar_glider",
        "name": "Sugar Glider",
        "label": "Sugar Glider",
        "code": "SGL",
        "tier": "standard",
        "active_period": "night",
        "region": "Malaysia, Indonesia & Nusantara",
        "accent_hex": "#6366F1",
        "origin": "Pocket nocturnal glider beloved by pet keepers across Malaysia & Indonesia",
        "lucky_story": (
            "Social, agile, and deeply bonded to its colony, the Sugar Glider glides gracefully "
            "between branches after dusk—celebrated for trusting leaps and close friendships."
        ),
        "modern_meaning": (
            "Brave creative leaps, close community bonds, and wide-eyed nighttime curiosity."
        ),
        "sound_bank": [
            "*Crab-crab!* (peeks out of a cozy pouch with huge starry night eyes)",
            "*Yip-bark~* (spreads its soft gliding membrane and hops lightly)",
            "*Chirp-chirp~* (clings happily with tiny nimble paws and twitches its ears)",
            "*Swoosh!* (glides smoothly from a perch onto a soft cushion)",
            "*Sniff-sniff* (nibbles a sweet slice of apple under the moonlight)",
            "*Purr-chitter~* (curls its long fluffy tail neatly around its paws)",
        ],
    },
    {
        "id": "hedgehog",
        "key": "hedgehog",
        "name": "Pygmy Hedgehog",
        "label": "Pygmy Hedgehog",
        "code": "HDG",
        "tier": "standard",
        "active_period": "night",
        "region": "SEA & Global Homes",
        "accent_hex": "#8B5A3C",
        "origin": "Beloved twilight pocket companion and folklore symbol of home protection",
        "lucky_story": (
            "Welcomed as gentle evening guardians, hedgehogs remind us that strong, healthy "
            "boundaries let a kind heart stay calm, safe, and self-reliant."
        ),
        "modern_meaning": (
            "Healthy boundaries, home protection, and quiet, self-reliant good fortune."
        ),
        "sound_bank": [
            "*Snuffle-snuffle* (pokes its tiny dark nose curiously forward)",
            "*Huff-puff~* (relaxes its spines smoothly and settles in)",
            "*Pitter-patter* (trots softly on tiny feet in a curious loop)",
            "*Sniff!* (twitches whiskers while investigating a cozy spot)",
            "*Chirp-sniff~* (curls up comfortably with a quiet little sigh)",
            "*Tap-tap* (looks up warmly with bright, observant button eyes)",
        ],
    },
    {
        "id": "rabbit",
        "key": "rabbit",
        "name": "Lop Rabbit",
        "label": "Lop Rabbit",
        "code": "RAB",
        "tier": "standard",
        "active_period": "night",
        "region": "East Asia & SEA",
        "accent_hex": "#A87CE6",
        "origin": "East Asian Mid-Autumn Moon Rabbit folklore & gentle household lop companions",
        "lucky_story": (
            "Celebrated across East and Southeast Asia during Mooncake festivals, the Moon "
            "Rabbit embodies diligent craft, gentle abundance, and graceful renewal."
        ),
        "modern_meaning": (
            "Agility, gentle abundance, and embracing fresh starts without panic."
        ),
        "sound_bank": [
            "*Sniff-sniff~* (wiggles velvety lop ears and twitches its nose)",
            "*Thump-thump* (taps a back foot lightly, then settles down calmly)",
            "*Munch-munch* (nibbles a crisp clover leaf with quiet focus)",
            "*Hop!* (does a happy little leap and lands softly)",
            "*Churr~* (purrs softly while relaxing on a cozy cushion)",
            "*Nuzzle~* (rests its chin gently across its front paws)",
        ],
    },
    {
        "id": "tortoise",
        "key": "tortoise",
        "name": "Star Tortoise",
        "label": "Star Tortoise",
        "code": "TRT",
        "tier": "standard",
        "active_period": "day",
        "region": "South, Southeast & East Asia",
        "accent_hex": "#16A34A",
        "origin": "Asian household symbol of endurance, patterned star-shell beauty & longevity",
        "lucky_story": (
            "Admired for outliving storms and rushing rivals alike, tortoises represent "
            "durable wisdom: small, unhurried steps compound into remarkable distance."
        ),
        "modern_meaning": (
            "Longevity, grounded patience, and steady, compounding progress."
        ),
        "sound_bank": [
            "*Huff~* (blinks unhurriedly and stretches its neck toward the sunlight)",
            "*Crunch-crunch* (takes a slow, satisfied bite of crisp greens)",
            "*Shuffle-shuffle* (pads steadily two deliberate steps forward)",
            "*Sigh~* (basks peacefully on a warm stone)",
            "*Tap-tap* (nudges a smooth pebble with calm curiosity)",
            "*Blink... blink* (watches the room with quiet, patient eyes)",
        ],
    },
)

# Legacy v2.1 species preserved safely for existing user rows (not listed in new Wishing Bowl)
LEGACY_SPECIES_FALLBACK: dict[str, dict[str, Any]] = {
    "dove": {
        "id": "dove",
        "key": "dove",
        "name": "White Dove",
        "label": "White Dove",
        "code": "DOV",
        "tier": "standard",
        "active_period": "day",
        "region": "Legacy Sanctuary Companion",
        "accent_hex": "#38BDF8",
        "origin": "Classic v2.1 companion symbolizing peace and clear communication",
        "lucky_story": "Honored as a legacy Lucky Tails companion bringing calm bearings.",
        "modern_meaning": "Peace of mind, welcome news, and clear communication.",
        "sound_bank": [
            "*Coo~* (fluffs soft feathers and nods gently)",
            "*Coo-roo~* (tilts head curiously with a calm blink)",
            "*Flutter-flutter* (preens a neat wing feather)",
        ],
    },
    "hamster": {
        "id": "hamster",
        "key": "hamster",
        "name": "Golden Hamster",
        "label": "Golden Hamster",
        "code": "HAM",
        "tier": "standard",
        "active_period": "night",
        "region": "Legacy Sanctuary Companion",
        "accent_hex": "#EAB308",
        "origin": "Classic v2.1 pocket companion symbolizing cozy thrift and preparation",
        "lucky_story": "Honored as a legacy Lucky Tails companion with smart saving habits.",
        "modern_meaning": "Resourcefulness, smart saving habits, and cozy prosperity.",
        "sound_bank": [
            "*Squeak!* (tucks cheeks neatly and wiggles tiny pink paws)",
            "*Chitter-chitter~* (grooms its whiskers briskly with both paws)",
            "*Nibble-nibble* (holds a sunflower seed carefully in both hands)",
        ],
    },
}

# 6 realistic coat/scale color choices.
COAT_COLORS: tuple[dict[str, str], ...] = (
    {
        "key": "ivory_cream",
        "label": "Ivory Cream",
        "code": "IVR",
        "hex": "#F6F0E4",
        "shadow_hex": "#DDD2BC",
        "highlight_hex": "#FFFDF9",
        "stroke_hex": "#6B5D4D",
    },
    {
        "key": "warm_ginger",
        "label": "Warm Ginger",
        "code": "GNG",
        "hex": "#DF8B42",
        "shadow_hex": "#B66524",
        "highlight_hex": "#F7B97E",
        "stroke_hex": "#683812",
    },
    {
        "key": "chestnut_brown",
        "label": "Chestnut Brown",
        "code": "CHS",
        "hex": "#8B5A3C",
        "shadow_hex": "#633C25",
        "highlight_hex": "#B58262",
        "stroke_hex": "#3F2415",
    },
    {
        "key": "slate_black",
        "label": "Charcoal Black",
        "code": "BLK",
        "hex": "#343844",
        "shadow_hex": "#1F222B",
        "highlight_hex": "#565C6E",
        "stroke_hex": "#16181F",
    },
    {
        "key": "silver_grey",
        "label": "Soft Silver Grey",
        "code": "SLV",
        "hex": "#B7BFC9",
        "shadow_hex": "#8E98A6",
        "highlight_hex": "#DCE2E9",
        "stroke_hex": "#4B5461",
    },
    {
        "key": "golden_honey",
        "label": "Golden Honey",
        "code": "HNY",
        "hex": "#E8B84B",
        "shadow_hex": "#C49123",
        "highlight_hex": "#FCE091",
        "stroke_hex": "#6B4C0E",
    },
)

# 3 realistic pattern choices.
COAT_PATTERNS: tuple[dict[str, str], ...] = (
    {"key": "solid", "label": "Solid", "code": "SLD", "hex": "#C7B299"},
    {"key": "bicolor", "label": "Bicolor / Patches", "code": "BIC", "hex": "#FFFBF2"},
    {"key": "dappled", "label": "Tabby / Dappled", "code": "DPL", "hex": "#8C6849"},
)

# 5 realistic lucky accessory choices.
ACCESSORIES: tuple[dict[str, str], ...] = (
    {"key": "gold_bell", "label": "Gold Bell", "code": "GBL", "hex": "#F4C430", "accent_hex": "#B8860B"},
    {"key": "lucky_coin", "label": "Brass Coin Tag", "code": "BCN", "hex": "#D9A441", "accent_hex": "#8C6219"},
    {"key": "red_ribbon", "label": "Silk Ribbon Bow", "code": "RBN", "hex": "#D93B48", "accent_hex": "#FDE68A"},
    {"key": "lucky_knot", "label": "Woven Knot Charm", "code": "KNT", "hex": "#C83E3B", "accent_hex": "#F59E0B"},
    {"key": "clover_tag", "label": "Tiny Clover Tag", "code": "CLV", "hex": "#34A853", "accent_hex": "#B7E4C7"},
)

# 5 realistic collar / band color choices.
COLLAR_COLORS: tuple[dict[str, str], ...] = (
    {"key": "crimson_red", "label": "Crimson Red", "code": "RED", "hex": "#D9383A", "accent_hex": "#991B1B"},
    {"key": "imperial_gold", "label": "Imperial Gold", "code": "GLD", "hex": "#EAB308", "accent_hex": "#92400E"},
    {"key": "jade_green", "label": "Jade Green", "code": "JDE", "hex": "#16A34A", "accent_hex": "#14532D"},
    {"key": "royal_navy", "label": "Royal Navy", "code": "NVY", "hex": "#2563EB", "accent_hex": "#1E3A8A"},
    {"key": "blossom_pink", "label": "Blossom Pink", "code": "PNK", "hex": "#EC4899", "accent_hex": "#9D174D"},
)

# 8 Lucky Traits (Lv. 1..30 each)
LUCKY_TRAITS: tuple[dict[str, str], ...] = (
    {"key": "Prosperous", "label": "Prosperous", "icon": "🪙", "color": "#D97706", "summary": "Steady abundance & resourceful habits"},
    {"key": "Playful", "label": "Playful", "icon": "🎈", "color": "#EA580C", "summary": "Lighthearted energy & joyful sparks"},
    {"key": "Loyal", "label": "Loyal", "icon": "🛡️", "color": "#2563EB", "summary": "Faithful presence & dependable trust"},
    {"key": "Gentle", "label": "Gentle", "icon": "🌿", "color": "#16A34A", "summary": "Warm kindness & soothing patience"},
    {"key": "Curious", "label": "Curious", "icon": "🔎", "color": "#7C3AED", "summary": "Alert observation & fresh discoveries"},
    {"key": "Bold", "label": "Bold", "icon": "⚡", "color": "#DC2626", "summary": "Courageous first steps & upbeat grit"},
    {"key": "Wise", "label": "Wise", "icon": "📖", "color": "#0284C7", "summary": "Clear perspective & calm judgment"},
    {"key": "Charming", "label": "Charming", "icon": "✨", "color": "#DB2777", "summary": "Magnetic warmth & effortless rapport"},
)
LUCKY_TRAIT_NAMES: tuple[str, ...] = tuple(item["key"] for item in LUCKY_TRAITS)
_LUCKY_TRAIT_CANONICAL: dict[str, str] = {name.lower(): name for name in LUCKY_TRAIT_NAMES}

# Trait XP awarded per care action (plus +4 bonus to the pet's Primary Trait)
CARE_ACTION_TRAIT_XP: dict[str, dict[str, int]] = {
    "feed": {"Prosperous": 12, "Gentle": 8},
    "play": {"Playful": 12, "Bold": 8},
    "bless": {"Wise": 12, "Curious": 8},
    "pet": {"Loyal": 12, "Charming": 8},
    "chat": {"Curious": 4, "Charming": 4},
}
PRIMARY_TRAIT_CARE_BONUS_XP: int = 4
PRIMARY_TRAIT_CHAT_BONUS_XP: int = 2

# 5-Stage Real-Time Pet Aging schedule (exact day thresholds)
AGE_STAGES: tuple[dict[str, Any], ...] = (
    {
        "key": "infant",
        "label": "Infant",
        "weeks_label": "Weeks 0–2",
        "min_days": 0,
        "max_days": 13,
        "description": "Tiny newborn proportions with big sparkling eyes",
    },
    {
        "key": "kid",
        "label": "Kid",
        "weeks_label": "Weeks 2–5",
        "min_days": 14,
        "max_days": 34,
        "description": "Playful compact proportions and bright rosy cheeks",
    },
    {
        "key": "teen",
        "label": "Teen",
        "weeks_label": "Weeks 5–8",
        "min_days": 35,
        "max_days": 55,
        "description": "Taller, lively stance full of growing curiosity",
    },
    {
        "key": "rookie",
        "label": "Rookie",
        "weeks_label": "Weeks 8–14",
        "min_days": 56,
        "max_days": 97,
        "description": "Near full size with a subtle lucky aura",
    },
    {
        "key": "mature",
        "label": "Mature",
        "weeks_label": "Week 14+",
        "min_days": 98,
        "max_days": None,
        "description": "Full final proportions with radiant charm sheen",
    },
)

# Hidden internal Wishing Bowl weights (3 / 6 / 8) — NEVER returned in API payloads.
_WISHING_BOWL_WEIGHTS: dict[str, int] = {
    "gender": 3,
    "collar_color": 3,
    "trait_secondary": 6,
    "trait_primary": 6,
    "trait_tertiary": 8,
    "primary_trait": 8,
}

# Custom User Avatar Builder options (v2.2 Kawaii Cartoon Overhaul — gender-specific presets)
AVATAR_OPTIONS: dict[str, Any] = {
    "gender": [
        {"key": "female", "label": "Female ♀"},
        {"key": "male", "label": "Male ♂"},
    ],
    "skinTone": [
        {"key": "porcelain", "label": "Porcelain Ivory", "hex": "#FDE8D7", "shadow_hex": "#EAC4A9", "highlight_hex": "#FFF5EC"},
        {"key": "warm_peach", "label": "Warm Peach", "hex": "#F6CFAF", "shadow_hex": "#DDA47D", "highlight_hex": "#FFE4CE"},
        {"key": "golden_tan", "label": "Golden Tan", "hex": "#DFAD7C", "shadow_hex": "#BE8550", "highlight_hex": "#F1C89E"},
        {"key": "caramel", "label": "Caramel Bronze", "hex": "#B5794C", "shadow_hex": "#8F562E", "highlight_hex": "#CF956A"},
        {"key": "espresso", "label": "Deep Espresso", "hex": "#7A4B31", "shadow_hex": "#57311D", "highlight_hex": "#966144"},
    ],
    "eyewear": [
        {"key": "none", "label": "None"},
        {"key": "retro_round", "label": "Retro Round Glasses"},
        {"key": "clear_frames", "label": "Cute Clear Frames"},
        {"key": "wire_rim", "label": "Stylish Wire-Rim"},
        {"key": "half_rim", "label": "Half-Rim Browline"},
        {"key": "tinted_shades", "label": "Cool Tinted Shades"},
    ],
    "byGender": {
        "male": {
            "hairstyle": [
                {"key": "comma_hair", "label": "Soft K-Pop Comma Hair"},
                {"key": "wolf_cut", "label": "Fluffy Wolf Cut"},
                {"key": "curtain_bangs", "label": "Textured Curtain Bangs"},
                {"key": "side_swept_crop", "label": "Handsome Side-Swept Crop"},
                {"key": "messy_shaggy", "label": "Cute Messy Shaggy"},
                {"key": "quiff_undercut", "label": "Neat Quiff Undercut"},
            ],
            "hairColor": [
                {"key": "espresso_black", "label": "Espresso Black", "hex": "#2C2729", "shadow_hex": "#1A1618", "highlight_hex": "#554D52"},
                {"key": "warm_chestnut", "label": "Warm Chestnut", "hex": "#6E422C", "shadow_hex": "#4D2B1B", "highlight_hex": "#9B674B"},
                {"key": "ash_mocha", "label": "Ash Mocha", "hex": "#6A5A52", "shadow_hex": "#4B3E38", "highlight_hex": "#96847B"},
                {"key": "silver_slate", "label": "Soft Silver Slate", "hex": "#8F9AA8", "shadow_hex": "#647080", "highlight_hex": "#C3CCD6"},
                {"key": "honey_brown", "label": "Honey Brown", "hex": "#A5703E", "shadow_hex": "#7B4E24", "highlight_hex": "#D09D68"},
                {"key": "midnight_navy", "label": "Midnight Navy", "hex": "#283655", "shadow_hex": "#182238", "highlight_hex": "#4B608C"},
            ],
            "attire": [
                {"key": "varsity_jacket", "label": "Lucky Varsity Jacket"},
                {"key": "smart_blazer", "label": "Smart Casual Blazer"},
                {"key": "knit_overshirt", "label": "Cozy Knit Overshirt"},
                {"key": "zip_hoodie", "label": "Streetwear Zip Hoodie"},
                {"key": "batik_shirt", "label": "Modern Nusantara Batik Shirt"},
                {"key": "cardigan_vest", "label": "Preppy Cardigan Vest"},
            ],
            "attireColor": [
                {"key": "royal_navy", "label": "Royal Navy", "hex": "#264273", "shadow_hex": "#1A2F54", "accent_hex": "#F6C85F"},
                {"key": "forest_sage", "label": "Forest Sage", "hex": "#3B7A5D", "shadow_hex": "#285741", "accent_hex": "#FDE68A"},
                {"key": "imperial_gold", "label": "Imperial Gold", "hex": "#D99B26", "shadow_hex": "#AA7514", "accent_hex": "#FFF8E7"},
                {"key": "charcoal_slate", "label": "Charcoal Slate", "hex": "#475569", "shadow_hex": "#2E3847", "accent_hex": "#E2E8F0"},
                {"key": "terracotta_brick", "label": "Terracotta Brick", "hex": "#C45B3F", "shadow_hex": "#963E28", "accent_hex": "#FDE8D0"},
                {"key": "crisp_cream", "label": "Crisp Cream", "hex": "#EFE6D4", "shadow_hex": "#D5C7AE", "accent_hex": "#2D4A6E"},
            ],
            "headgear": [
                {"key": "none", "label": "None"},
                {"key": "neko_ears", "label": "Neko Cat Ears"},
                {"key": "sanctuary_cap", "label": "Sanctuary Cap"},
                {"key": "lucky_scarf", "label": "Lucky Scarf"},
                {"key": "sporty_bandana", "label": "Sporty Bandana"},
                {"key": "fisherman_beanie", "label": "Cozy Fisherman Beanie"},
            ],
        },
        "female": {
            "hairstyle": [
                {"key": "airy_long", "label": "Airy Layered Long"},
                {"key": "wavy_bob", "label": "Fluffy Wavy Bob"},
                {"key": "half_up_ribbon", "label": "Half-Up Ribbon Waves"},
                {"key": "high_twin_tails", "label": "Cute High Twin Tails"},
                {"key": "korean_lob", "label": "Pretty Korean Lob"},
                {"key": "braided_ponytail", "label": "Side-Swept Braided Ponytail"},
            ],
            "hairColor": [
                {"key": "cocoa_black", "label": "Soft Cocoa Black", "hex": "#332B2E", "shadow_hex": "#1F191C", "highlight_hex": "#61555A"},
                {"key": "caramel_milk_tea", "label": "Caramel Milk Tea", "hex": "#B68356", "shadow_hex": "#8C5E36", "highlight_hex": "#DFB388"},
                {"key": "rose_brown", "label": "Rose Brown", "hex": "#8E545A", "shadow_hex": "#65353B", "highlight_hex": "#BE8288"},
                {"key": "honey_gold", "label": "Honey Gold", "hex": "#D5A353", "shadow_hex": "#A87A30", "highlight_hex": "#F5CE86"},
                {"key": "lavender_ash", "label": "Lavender Ash", "hex": "#8C82A6", "shadow_hex": "#645B7D", "highlight_hex": "#BDB4D4"},
                {"key": "berry_plum", "label": "Berry Plum", "hex": "#6B3654", "shadow_hex": "#482037", "highlight_hex": "#9C5D82"},
            ],
            "attire": [
                {"key": "academy_cardigan", "label": "Kawaii Academy Cardigan"},
                {"key": "cropped_hoodie", "label": "Pastel Cropped Hoodie"},
                {"key": "puff_blouse", "label": "Puff-Sleeve Sanctuary Blouse"},
                {"key": "tailored_blazer", "label": "Chic Tailored Blazer"},
                {"key": "kebaya_batik", "label": "Modern Nusantara Kebaya/Batik"},
                {"key": "sweater_vest", "label": "Cute Knit Sweater Vest"},
            ],
            "attireColor": [
                {"key": "blossom_pink", "label": "Blossom Pink", "hex": "#F28FB0", "shadow_hex": "#D6678D", "accent_hex": "#FFFDF7"},
                {"key": "buttercream_gold", "label": "Buttercream Gold", "hex": "#F2C96B", "shadow_hex": "#D4A440", "accent_hex": "#FFFBEB"},
                {"key": "sage_mint", "label": "Sage Mint", "hex": "#7BC4A4", "shadow_hex": "#529C7D", "accent_hex": "#FFFDF7"},
                {"key": "sky_lavender", "label": "Sky Lavender", "hex": "#A59CE3", "shadow_hex": "#7D73C4", "accent_hex": "#FEF3C7"},
                {"key": "crimson_berry", "label": "Crimson Berry", "hex": "#C94563", "shadow_hex": "#9B2B45", "accent_hex": "#FDE68A"},
                {"key": "ivory_pearl", "label": "Ivory Pearl", "hex": "#F5EFE3", "shadow_hex": "#DDD2BF", "accent_hex": "#E07A96"},
            ],
            "headgear": [
                {"key": "none", "label": "None"},
                {"key": "neko_ears", "label": "Neko Cat Ears"},
                {"key": "sanctuary_beret", "label": "Sanctuary Beret"},
                {"key": "blossom_clip", "label": "Blossom Hair Clip / Bow"},
                {"key": "lucky_scarf", "label": "Lucky Scarf"},
                {"key": "pastel_beanie", "label": "Pastel Knit Beanie"},
            ],
        },
    },
}

DEFAULT_AVATAR_CONFIG_BY_GENDER: dict[str, dict[str, str]] = {
    "female": {
        "gender": "female",
        "skinTone": "warm_peach",
        "hairstyle": "airy_long",
        "hairColor": "cocoa_black",
        "attire": "academy_cardigan",
        "attireColor": "blossom_pink",
        "eyewear": "none",
        "headgear": "none",
    },
    "male": {
        "gender": "male",
        "skinTone": "warm_peach",
        "hairstyle": "comma_hair",
        "hairColor": "espresso_black",
        "attire": "varsity_jacket",
        "attireColor": "royal_navy",
        "eyewear": "none",
        "headgear": "none",
    },
}
DEFAULT_AVATAR_CONFIG: dict[str, str] = dict(DEFAULT_AVATAR_CONFIG_BY_GENDER["female"])

_LEGACY_SKIN_MAP: dict[str, str] = {
    "golden_honey": "golden_tan",
}
_LEGACY_HAIR_MAP: dict[str, dict[str, str]] = {
    "female": {
        "classic_bob": "wavy_bob",
        "flowing_long": "airy_long",
        "spiky_short": "wavy_bob",
        "cozy_bun": "half_up_ribbon",
        "wavy_part": "korean_lob",
        "twin_puffs": "high_twin_tails",
    },
    "male": {
        "classic_bob": "curtain_bangs",
        "flowing_long": "wolf_cut",
        "spiky_short": "messy_shaggy",
        "cozy_bun": "quiff_undercut",
        "wavy_part": "comma_hair",
        "twin_puffs": "side_swept_crop",
    },
}
_LEGACY_ATTIRE_MAP: dict[str, dict[str, str]] = {
    "female": {
        "hoodie": "cropped_hoodie",
        "haori": "academy_cardigan",
        "blazer": "tailored_blazer",
        "sweater": "sweater_vest",
        "batik": "kebaya_batik",
    },
    "male": {
        "hoodie": "zip_hoodie",
        "haori": "varsity_jacket",
        "blazer": "smart_blazer",
        "sweater": "knit_overshirt",
        "batik": "batik_shirt",
    },
}

NETWORKING_GOALS: tuple[str, ...] = (
    "Job Opportunities",
    "Business / Startup",
    "Friendship",
    "Mentorship",
    "Good Vibes Only",
)

# 13 SEA & East Asia Fortune World Plaza Rooms (Original Overworld Map Landmarks)
FORTUNE_WORLD_COUNTRIES: tuple[dict[str, Any], ...] = (
    {
        "id": "malaysia",
        "code": "MY",
        "name": "Malaysia",
        "landmark": "Kek Lok Si Pagoda",
        "hub": "Kek Lok Si Pagoda · Penang & KL",
        "ambience": "Hilltop lantern pagodas, warm kopitiam breeze, and welcoming community spirit.",
        "flag": "🇲🇾",
        "x": 30,
        "y": 73,
        "accent_hex": "#F59E0B",
    },
    {
        "id": "singapore",
        "code": "SG",
        "name": "Singapore",
        "landmark": "Merlion Fountain",
        "hub": "Merlion Fountain · Marina Bay",
        "ambience": "Sparkling waterfront breeze, garden walkways, and bustling crossroads energy.",
        "flag": "🇸🇬",
        "x": 34,
        "y": 81,
        "accent_hex": "#0EA5E9",
    },
    {
        "id": "indonesia",
        "code": "ID",
        "name": "Indonesia",
        "landmark": "Tirta Empul Spring",
        "hub": "Tirta Empul Spring · Bali & Nusantara",
        "ambience": "Clear mountain courtyard springs, frangipani blossoms, and calm renewal.",
        "flag": "🇮🇩",
        "x": 45,
        "y": 89,
        "accent_hex": "#10B981",
    },
    {
        "id": "thailand",
        "code": "TH",
        "name": "Thailand",
        "landmark": "Erawan Shrine",
        "hub": "Erawan Shrine · Bangkok",
        "ambience": "Golden jasmine garlands, warm evening lamps, and joyful city rhythm.",
        "flag": "🇹🇭",
        "x": 27,
        "y": 54,
        "accent_hex": "#EAB308",
    },
    {
        "id": "philippines",
        "code": "PH",
        "name": "Philippines",
        "landmark": "Binondo Arch",
        "hub": "Binondo Arch · Manila",
        "ambience": "Festive crimson arches, friendly street food lanes, and generous smiles.",
        "flag": "🇵🇭",
        "x": 63,
        "y": 63,
        "accent_hex": "#EF4444",
    },
    {
        "id": "vietnam",
        "code": "VN",
        "name": "Vietnam",
        "landmark": "Hoan Kiem Tower",
        "hub": "Hoan Kiem Tower · Hanoi",
        "ambience": "Jade lakeside reflections, willow breezes, and timeless tortoise legends.",
        "flag": "🇻🇳",
        "x": 44,
        "y": 52,
        "accent_hex": "#16A34A",
    },
    {
        "id": "japan",
        "code": "JP",
        "name": "Japan",
        "landmark": "Gotokuji Temple",
        "hub": "Gotokuji Temple · Tokyo",
        "ambience": "Rows of serene Maneki-neko charms nestled beneath whispering cedar trees.",
        "flag": "🇯🇵",
        "x": 86,
        "y": 29,
        "accent_hex": "#EC4899",
    },
    {
        "id": "south_korea",
        "code": "KR",
        "name": "South Korea",
        "landmark": "Namsan Wish Locks",
        "hub": "Namsan Wish Locks · Seoul",
        "ambience": "Panoramic hilltop terraces lined with colorful keepsake wish padlocks.",
        "flag": "🇰🇷",
        "x": 72,
        "y": 27,
        "accent_hex": "#6366F1",
    },
    {
        "id": "taiwan",
        "code": "TW",
        "name": "Taiwan",
        "landmark": "Jiufen Lantern Alley",
        "hub": "Jiufen Lantern Alley · New Taipei",
        "ambience": "Misty mountainside stone steps glowing softly with warm tea-house lanterns.",
        "flag": "🇹🇼",
        "x": 65,
        "y": 44,
        "accent_hex": "#F97316",
    },
    {
        "id": "hong_kong",
        "code": "HK",
        "name": "Hong Kong",
        "landmark": "Wong Tai Sin Garden",
        "hub": "Wong Tai Sin Garden · Kowloon",
        "ambience": "Koi bridges, pavilions, and bright harbor energy where good wishes gather.",
        "flag": "🇭🇰",
        "x": 54,
        "y": 44,
        "accent_hex": "#DC2626",
    },
    {
        "id": "china",
        "code": "CN",
        "name": "China",
        "landmark": "Temple of Heaven",
        "hub": "Temple of Heaven · Beijing",
        "ambience": "Azure-roofed circular halls, cypress parks, and peaceful morning tai chi.",
        "flag": "🇨🇳",
        "x": 52,
        "y": 24,
        "accent_hex": "#2563EB",
    },
    {
        "id": "brunei",
        "code": "BN",
        "name": "Brunei",
        "landmark": "Kampong Ayer",
        "hub": "Kampong Ayer · Bandar Seri Begawan",
        "ambience": "Golden-hour river walkways, stilt boardwalks, and calm Borneo hospitality.",
        "flag": "🇧🇳",
        "x": 51,
        "y": 75,
        "accent_hex": "#D97706",
    },
    {
        "id": "cambodia",
        "code": "KH",
        "name": "Cambodia",
        "landmark": "Angkor Lotus Terrace",
        "hub": "Angkor Lotus Terrace · Siem Reap",
        "ambience": "Sunlit carved stone terraces overlooking peaceful blooming lotus ponds.",
        "flag": "🇰🇭",
        "x": 36,
        "y": 60,
        "accent_hex": "#8B5CF6",
    },
)

_PLAZA_BY_ID: dict[str, dict[str, Any]] = {
    entry["id"]: entry for entry in FORTUNE_WORLD_COUNTRIES
}
VALID_PLAZA_IDS: tuple[str, ...] = tuple(entry["id"] for entry in FORTUNE_WORLD_COUNTRIES)

WISHING_BOARD_CATEGORIES: tuple[str, ...] = (
    "Career",
    "Studies",
    "Health & Calm",
    "Family",
    "Personal Growth",
    "Good Vibes",
)

FORTUNE_BOARD_CATEGORIES: tuple[str, ...] = (
    "Job Lead",
    "Collaboration",
    "Mentorship",
    "Startup / Side Project",
    "Good News",
    "Practical Tip",
)

_COMPLEMENTARY_TRAIT_PAIRS: set[frozenset[str]] = {
    frozenset({"Prosperous", "Wise"}),
    frozenset({"Playful", "Bold"}),
    frozenset({"Loyal", "Gentle"}),
    frozenset({"Curious", "Charming"}),
}


def get_plaza_info(plaza_id: str) -> dict[str, Any]:
    """Validate and return metadata for one of the 13 Fortune World plazas."""
    key = str(plaza_id or "").strip().lower()
    if key not in _PLAZA_BY_ID:
        raise ValueError(
            f"Unknown plaza '{plaza_id}'. Valid plazas: {', '.join(VALID_PLAZA_IDS)}."
        )
    return deepcopy(_PLAZA_BY_ID[key])


def compute_pet_friend_match(
    pet_a: dict[str, Any],
    pet_b: dict[str, Any],
    profile_a: dict[str, Any] | None = None,
    profile_b: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compare two companions' genders, traits, and keeper profiles for Pet-Friend Match.

    Awards exact bond tiers (+13, +18, +26, or +33) + Curious / Charming / Bold trait XP.
    """
    gender_a = str(pet_a.get("gender") or "female").strip().lower()
    gender_b = str(pet_b.get("gender") or "female").strip().lower()
    species_a = str(pet_a.get("species") or "cat").strip().lower()
    species_b = str(pet_b.get("species") or "cat").strip().lower()
    trait_a = normalize_trait_name(pet_a.get("primary_trait"))
    trait_b = normalize_trait_name(pet_b.get("primary_trait"))

    net_a = sanitize_networking_profile((profile_a or {}).get("networking_profile"))
    net_b = sanitize_networking_profile((profile_b or {}).get("networking_profile"))

    sparks = 0
    reasons: list[str] = []

    # Spark 1: Opposite gender charm OR same-species kinship
    if gender_a != gender_b:
        sparks += 1
        reasons.append("Balanced Yin-Yang companion pair (♂ + ♀)")
    elif species_a == species_b:
        sparks += 1
        reasons.append("Same-species sanctuary kinship")

    # Spark 2: Matching or complementary Primary Lucky Traits
    if trait_a == trait_b:
        sparks += 1
        reasons.append(f"Shared {trait_a} lucky trait spark")
    elif frozenset({trait_a, trait_b}) in _COMPLEMENTARY_TRAIT_PAIRS:
        sparks += 1
        reasons.append(f"Complementary {trait_a} + {trait_b} harmony")

    # Spark 3: Keeper profile resonance OR matching active Day/Night rhythm
    try:
        period_a = get_species_info(species_a).get("active_period", "day")
        period_b = get_species_info(species_b).get("active_period", "day")
    except ValueError:
        period_a, period_b = "day", "day"

    shared_goal = (
        net_a["show_on_fortune_world"]
        and net_b["show_on_fortune_world"]
        and net_a["networking_goal"] == net_b["networking_goal"]
    )
    shared_industry = (
        bool(net_a["industry"])
        and bool(net_b["industry"])
        and net_a["industry"].lower() == net_b["industry"].lower()
    )
    if shared_industry:
        sparks += 1
        reasons.append(f"Keepers share the {net_a['industry']} field")
    elif shared_goal:
        sparks += 1
        reasons.append(f"Keepers share the '{net_a['networking_goal']}' vibe")
    elif period_a == period_b or period_a == "balanced" or period_b == "balanced":
        sparks += 1
        reasons.append("Matching Day/Night sanctuary rhythm")

    if not reasons:
        reasons.append("Cheerful new plaza introduction!")

    tier_table: dict[int, tuple[int, str, dict[str, int]]] = {
        0: (13, "Friendly Hello", {"Curious": 6, "Charming": 6, "Bold": 4}),
        1: (18, "Warm Harmony", {"Curious": 9, "Charming": 9, "Bold": 6}),
        2: (26, "Lucky Resonance", {"Curious": 12, "Charming": 12, "Bold": 9}),
        3: (33, "Golden Soul-Paws", {"Curious": 16, "Charming": 16, "Bold": 12}),
    }
    bond_awarded, match_tier, trait_xp = tier_table[min(3, max(0, sparks))]

    return {
        "bond_awarded": bond_awarded,
        "match_tier": match_tier,
        "sparks": sparks,
        "reasons": reasons,
        "trait_xp_gains": trait_xp,
    }

# Grounded, friendly companion name suggestions exposed via GET /catalog/appearances.
SUGGESTED_NAMES: tuple[dict[str, str], ...] = (
    {"name": "Fuku", "meaning": "Good fortune and everyday blessings (Japanese)"},
    {"name": "Oyen", "meaning": "Beloved Malaysian nickname for sunny, fearless ginger companions"},
    {"name": "Mochi", "meaning": "Sweet rice cake symbolizing warmth, coziness, and togetherness"},
    {"name": "Huat", "meaning": "Hokkien & Malaysian cheerful wish for thriving prosperity"},
    {"name": "Kibo", "meaning": "Hope and steady optimism for what comes next (Japanese)"},
    {"name": "Sora", "meaning": "Open sky, clear perspective, and fresh possibilities"},
    {"name": "Hana", "meaning": "Blossom; patient daily growth and simple joy"},
    {"name": "Yuki", "meaning": "Snow or kindness; calm clarity and gentle poise"},
    {"name": "Kuro", "meaning": "Deep charcoal; classic endearing name for dark-coated pets"},
    {"name": "Meko", "meaning": "Playful, warm companion nickname with gentle charm"},
    {"name": "Ren", "meaning": "Lotus; calm resilience and focus on busy days"},
    {"name": "Tora", "meaning": "Tiger; upbeat courage, energy, and determination"},
    {"name": "Pip", "meaning": "Small seed; humble starts that compound into big wins"},
    {"name": "Clover", "meaning": "Meadow leaf treasured for attentive curiosity and good timing"},
    {"name": "Haru", "meaning": "Springtime; renewal, curiosity, and fresh beginnings"},
    {"name": "Koko", "meaning": "Warmhearted; affectionate name evoking comfort at home"},
)

# Fast lookup structures populated once at import time.
_SPECIES_BY_KEY: dict[str, dict[str, Any]] = {entry["id"]: entry for entry in SPECIES_CATALOG}
_COLOR_BY_KEY: dict[str, dict[str, str]] = {item["key"]: item for item in COAT_COLORS}
_PATTERN_BY_KEY: dict[str, dict[str, str]] = {item["key"]: item for item in COAT_PATTERNS}
_ACCESSORY_BY_KEY: dict[str, dict[str, str]] = {item["key"]: item for item in ACCESSORIES}
_COLLAR_BY_KEY: dict[str, dict[str, str]] = {item["key"]: item for item in COLLAR_COLORS}

_VALID_PRIMARY_KEYS: tuple[str, ...] = tuple(item["key"] for item in COAT_COLORS)
_VALID_SECONDARY_KEYS: tuple[str, ...] = tuple(item["key"] for item in COAT_PATTERNS)
_VALID_TERTIARY_KEYS: tuple[str, ...] = tuple(item["key"] for item in ACCESSORIES)
_VALID_COLLAR_KEYS: tuple[str, ...] = tuple(item["key"] for item in COLLAR_COLORS)

_COMBOS_BY_ID: dict[int, dict[str, Any]] = {}
_COMBOS_BY_TUPLE: dict[tuple[str, str, str, str, str], dict[str, Any]] = {}
_COMBO_IDS_BY_SPECIES: dict[str, list[int]] = {}
_SPECIES_RANGES: dict[str, dict[str, Any]] = {}


def _build_catalog() -> None:
    """Build and strictly verify all 5,400 deterministic pet combinations."""
    combo_id = 1
    seen_codes: set[str] = set()

    for sp in SPECIES_CATALOG:
        sp_id: str = sp["id"]
        start_id = combo_id
        species_ids: list[int] = []

        for primary in COAT_COLORS:
            for secondary in COAT_PATTERNS:
                for tertiary in ACCESSORIES:
                    for collar in COLLAR_COLORS:
                        appearance_code = (
                            f"{sp['code']}-{primary['code']}-"
                            f"{secondary['code']}-{tertiary['code']}-{collar['code']}"
                        )
                        if appearance_code in seen_codes:
                            raise RuntimeError(
                                f"Duplicate appearance_code detected: {appearance_code}"
                            )
                        seen_codes.add(appearance_code)

                        record: dict[str, Any] = {
                            "species": sp_id,
                            "tier": "standard",
                            "trait_primary": primary["key"],
                            "trait_secondary": secondary["key"],
                            "trait_tertiary": tertiary["key"],
                            "collar_color": collar["key"],
                            "combo_id": combo_id,
                            "appearance_code": appearance_code,
                            "labels": {
                                "species": sp["name"],
                                "tier": "Realistic",
                                "trait_primary": primary["label"],
                                "trait_secondary": secondary["label"],
                                "trait_tertiary": tertiary["label"],
                                "collar_color": collar["label"],
                                "summary": (
                                    f"{primary['label']} {secondary['label']} {sp['name']} "
                                    f"with {tertiary['label']} ({collar['label']} Band)"
                                ),
                            },
                            "colors": {
                                "primary_hex": primary["hex"],
                                "shadow_hex": primary["shadow_hex"],
                                "highlight_hex": primary["highlight_hex"],
                                "stroke_hex": primary["stroke_hex"],
                                "secondary_hex": secondary["hex"],
                                "tertiary_hex": tertiary["hex"],
                                "tertiary_accent_hex": tertiary["accent_hex"],
                                "collar_hex": collar["hex"],
                                "collar_accent_hex": collar["accent_hex"],
                                "species_accent_hex": sp["accent_hex"],
                            },
                            "species_info": {
                                "id": sp_id,
                                "name": sp["name"],
                                "active_period": sp["active_period"],
                                "region": sp["region"],
                                "origin": sp["origin"],
                                "lucky_story": sp["lucky_story"],
                                "modern_meaning": sp["modern_meaning"],
                            },
                        }

                        key_tuple = (
                            sp_id,
                            primary["key"],
                            secondary["key"],
                            tertiary["key"],
                            collar["key"],
                        )
                        _COMBOS_BY_ID[combo_id] = record
                        _COMBOS_BY_TUPLE[key_tuple] = record
                        species_ids.append(combo_id)
                        combo_id += 1

        end_id = combo_id - 1
        _COMBO_IDS_BY_SPECIES[sp_id] = species_ids
        _SPECIES_RANGES[sp_id] = {
            "id": sp_id,
            "name": sp["name"],
            "label": sp["name"],
            "tier": "standard",
            "active_period": sp["active_period"],
            "count": len(species_ids),
            "combo_id_start": start_id,
            "combo_id_end": end_id,
        }

    if len(_COMBOS_BY_ID) != TOTAL_COMBINATIONS:
        raise RuntimeError(
            f"Catalog must contain exactly {TOTAL_COMBINATIONS} combinations, "
            f"got {len(_COMBOS_BY_ID)}."
        )
    if len(seen_codes) != TOTAL_COMBINATIONS:
        raise RuntimeError(
            f"Catalog must contain exactly {TOTAL_COMBINATIONS} unique appearance codes, "
            f"got {len(seen_codes)}."
        )


_build_catalog()


def _normalize_key(value: str, field_name: str) -> str:
    """Validate and normalize an option identifier string."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field_name} must be a non-empty string.")
    return value.strip().lower()


def get_species_info(species: str) -> dict[str, Any]:
    """Return full species metadata (supports all 12 active species + legacy v2.1 pets)."""
    sp_key = _normalize_key(species, "species")
    if sp_key in _SPECIES_BY_KEY:
        return deepcopy(_SPECIES_BY_KEY[sp_key])
    if sp_key in LEGACY_SPECIES_FALLBACK:
        return deepcopy(LEGACY_SPECIES_FALLBACK[sp_key])
    valid = ", ".join(_SPECIES_BY_KEY.keys())
    raise ValueError(f"Unknown species '{species}'. Valid options: {valid}.")


def normalize_trait_name(value: Optional[str]) -> str:
    """Normalize a Lucky Trait name to its canonical title-case key, defaulting to Prosperous."""
    if not value or not isinstance(value, str):
        return "Prosperous"
    return _LUCKY_TRAIT_CANONICAL.get(value.strip().lower(), "Prosperous")


def normalize_traits_levels(raw: Any) -> dict[str, int]:
    """Ensure all 8 Lucky Traits exist with integer levels clamped to 1..30."""
    source = raw if isinstance(raw, dict) else {}
    out: dict[str, int] = {}
    for name in LUCKY_TRAIT_NAMES:
        val = source.get(name, 1)
        try:
            lvl = int(val)
        except (TypeError, ValueError):
            lvl = 1
        out[name] = max(1, min(MAX_TRAIT_LEVEL, lvl))
    return out


def normalize_traits_xp(raw: Any) -> dict[str, int]:
    """Ensure all 8 Lucky Traits exist with non-negative XP counters."""
    source = raw if isinstance(raw, dict) else {}
    out: dict[str, int] = {}
    for name in LUCKY_TRAIT_NAMES:
        val = source.get(name, 0)
        try:
            xp = int(val)
        except (TypeError, ValueError):
            xp = 0
        out[name] = max(0, xp)
    return out


def apply_trait_xp(
    traits_levels: Any,
    traits_xp: Any,
    action: str,
    primary_trait: str = "Prosperous",
) -> tuple[dict[str, int], dict[str, int], dict[str, int], list[dict[str, Any]]]:
    """Award trait XP for a care/chat action and level up any trait crossing 30 XP (max Lv.30).

    Returns:
        (updated_levels, updated_xp, xp_gains_by_trait, trait_level_ups)
    """
    levels = normalize_traits_levels(traits_levels)
    xp_map = normalize_traits_xp(traits_xp)
    base_gains = dict(CARE_ACTION_TRAIT_XP.get(action, {}))
    canon_primary = normalize_trait_name(primary_trait)

    if base_gains:
        bonus = PRIMARY_TRAIT_CHAT_BONUS_XP if action == "chat" else PRIMARY_TRAIT_CARE_BONUS_XP
        base_gains[canon_primary] = base_gains.get(canon_primary, 0) + bonus

    level_ups: list[dict[str, Any]] = []
    for trait_name, gain in base_gains.items():
        if gain <= 0 or trait_name not in levels:
            continue
        cur_lvl = levels[trait_name]
        if cur_lvl >= MAX_TRAIT_LEVEL:
            xp_map[trait_name] = 0
            continue
        total_xp = xp_map[trait_name] + gain
        new_lvl = cur_lvl
        while total_xp >= TRAIT_XP_PER_LEVEL and new_lvl < MAX_TRAIT_LEVEL:
            total_xp -= TRAIT_XP_PER_LEVEL
            new_lvl += 1
        if new_lvl >= MAX_TRAIT_LEVEL:
            total_xp = 0
        levels[trait_name] = new_lvl
        xp_map[trait_name] = total_xp
        if new_lvl > cur_lvl:
            level_ups.append({"trait": trait_name, "old_level": cur_lvl, "new_level": new_lvl})

    return levels, xp_map, base_gains, level_ups


def build_trait_progress(
    traits_levels: Any,
    traits_xp: Any,
    primary_trait: str = "Prosperous",
) -> list[dict[str, Any]]:
    """Build UI-friendly ordered list of all 8 Lucky Traits with level (1..30) and XP progress."""
    levels = normalize_traits_levels(traits_levels)
    xp_map = normalize_traits_xp(traits_xp)
    canon_primary = normalize_trait_name(primary_trait)
    result: list[dict[str, Any]] = []
    for meta in LUCKY_TRAITS:
        name = meta["key"]
        lvl = levels[name]
        xp = 0 if lvl >= MAX_TRAIT_LEVEL else min(TRAIT_XP_PER_LEVEL - 1, xp_map[name])
        result.append(
            {
                "name": name,
                "label": meta["label"],
                "icon": meta["icon"],
                "color": meta["color"],
                "summary": meta["summary"],
                "level": lvl,
                "max_level": MAX_TRAIT_LEVEL,
                "xp": xp,
                "xp_per_level": TRAIT_XP_PER_LEVEL,
                "is_primary": name == canon_primary,
            }
        )
    return result


def compute_pet_age_info(
    adopted_at: datetime | str | None,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Compute real-time pet age and 5-stage growth tier from `adopted_at`.

    Stages:
        * Days  0–13 (Weeks 0–2)  : infant  (Infant)
        * Days 14–34 (Weeks 2–5)  : kid     (Kid)
        * Days 35–55 (Weeks 5–8)  : teen    (Teen)
        * Days 56–97 (Weeks 8–14) : rookie  (Rookie)
        * Day  98+   (Week 14+)   : mature  (Mature)
    """
    utc_now = now_utc or datetime.now(timezone.utc)
    if utc_now.tzinfo is None:
        utc_now = utc_now.replace(tzinfo=timezone.utc)

    parsed: datetime | None = None
    if isinstance(adopted_at, datetime):
        parsed = adopted_at if adopted_at.tzinfo else adopted_at.replace(tzinfo=timezone.utc)
    elif isinstance(adopted_at, str) and adopted_at.strip():
        try:
            iso = adopted_at.strip().replace("Z", "+00:00")
            dt_val = datetime.fromisoformat(iso)
            parsed = dt_val if dt_val.tzinfo else dt_val.replace(tzinfo=timezone.utc)
        except ValueError:
            parsed = None

    if parsed is None:
        age_days = 0
    else:
        delta_seconds = (utc_now.astimezone(timezone.utc) - parsed.astimezone(timezone.utc)).total_seconds()
        age_days = max(0, int(delta_seconds // 86400))

    age_weeks = age_days // 7
    stage = AGE_STAGES[-1]
    for candidate in AGE_STAGES:
        max_d = candidate["max_days"]
        if age_days >= candidate["min_days"] and (max_d is None or age_days <= max_d):
            stage = candidate
            break

    if age_days < 14:
        unit = "day" if age_days == 1 else "days"
        age_short = f"{age_days} {unit}"
    else:
        unit = "week" if age_weeks == 1 else "weeks"
        age_short = f"{age_weeks} {unit}"

    return {
        "age_days": age_days,
        "age_weeks": age_weeks,
        "stage_key": stage["key"],
        "stage_label": stage["label"],
        "stage_weeks_label": stage["weeks_label"],
        "stage_description": stage["description"],
        "display_label": f"Age: {age_short} · {stage['label']}",
    }


def _wish_fulfillment_probability(weight: int, coin_offering: int) -> float:
    """Compute hidden internal probability for a wish slot given weight (3/6/8) and offering."""
    extra = max(0, int(coin_offering) - MIN_WISHING_BOWL_COINS)
    base_prob = max(0.20, 0.76 - 0.065 * float(weight))
    boost = (1.0 - base_prob) * (1.0 - math.exp(-extra / (14.0 * float(weight))))
    return min(0.97, base_prob + boost)


def roll_wishing_bowl_adoption(
    species: str,
    wished_primary: str,
    wished_secondary: str,
    wished_tertiary: str,
    wished_collar: str,
    wished_gender: str,
    wished_primary_trait: str,
    coin_offering: int,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """Run the Wishing Bowl ("Wish to Have") adoption roll.

    - Species is 100% guaranteed.
    - All 6 wish slots roll independently using hidden internal weights (3 / 6 / 8)
      boosted smoothly by `coin_offering` (>= 33 Lucky Coins).
    - Never exposes raw internal weights in the returned dict.
    """
    roller = rng or random.Random()
    offering = max(MIN_WISHING_BOWL_COINS, int(coin_offering))

    # Validate wished inputs cleanly first so invalid values raise 400 immediately
    validate_and_resolve_appearance(
        species=species,
        trait_primary=wished_primary,
        trait_secondary=wished_secondary,
        trait_tertiary=wished_tertiary,
        collar_color=wished_collar,
    )

    norm_gender = "male" if str(wished_gender).strip().lower() == "male" else "female"
    norm_trait = normalize_trait_name(wished_primary_trait)

    slot_specs: list[tuple[str, str, str, tuple[str, ...], dict[str, str]]] = [
        (
            "trait_primary",
            "Coat Color",
            wished_primary.strip().lower(),
            _VALID_PRIMARY_KEYS,
            {k: v["label"] for k, v in _COLOR_BY_KEY.items()},
        ),
        (
            "trait_secondary",
            "Coat Pattern",
            wished_secondary.strip().lower(),
            _VALID_SECONDARY_KEYS,
            {k: v["label"] for k, v in _PATTERN_BY_KEY.items()},
        ),
        (
            "trait_tertiary",
            "Lucky Accessory",
            wished_tertiary.strip().lower(),
            _VALID_TERTIARY_KEYS,
            {k: v["label"] for k, v in _ACCESSORY_BY_KEY.items()},
        ),
        (
            "collar_color",
            "Collar / Band",
            wished_collar.strip().lower(),
            _VALID_COLLAR_KEYS,
            {k: v["label"] for k, v in _COLLAR_BY_KEY.items()},
        ),
        (
            "gender",
            "Gender",
            norm_gender,
            ("female", "male"),
            {"female": "Female ♀", "male": "Male ♂"},
        ),
        (
            "primary_trait",
            "Primary Trait",
            norm_trait,
            LUCKY_TRAIT_NAMES,
            {name: name for name in LUCKY_TRAIT_NAMES},
        ),
    ]

    rolled_values: dict[str, str] = {}
    outcomes: list[dict[str, Any]] = []
    granted_count = 0

    for field, label, wished_val, options, label_map in slot_specs:
        weight = _WISHING_BOWL_WEIGHTS[field]
        prob = _wish_fulfillment_probability(weight, offering)
        fulfilled = roller.random() < prob

        if fulfilled:
            chosen = wished_val
            granted_count += 1
        else:
            alternatives = [opt for opt in options if opt != wished_val]
            chosen = roller.choice(alternatives) if alternatives else wished_val

        rolled_values[field] = chosen
        outcomes.append(
            {
                "field": field,
                "label": label,
                "wished": wished_val,
                "wished_label": label_map.get(wished_val, wished_val),
                "rolled": chosen,
                "rolled_label": label_map.get(chosen, chosen),
                "fulfilled": fulfilled,
            }
        )

    resolved = validate_and_resolve_appearance(
        species=species,
        trait_primary=rolled_values["trait_primary"],
        trait_secondary=rolled_values["trait_secondary"],
        trait_tertiary=rolled_values["trait_tertiary"],
        collar_color=rolled_values["collar_color"],
    )

    return {
        "appearance": resolved,
        "gender": rolled_values["gender"],
        "primary_trait": rolled_values["primary_trait"],
        "coin_offering": offering,
        "wishes_granted_count": granted_count,
        "total_wishes": len(slot_specs),
        "outcomes": outcomes,
    }


def sanitize_avatar_config(raw: Any) -> dict[str, str]:
    """Validate & normalize avatar config with gender-specific rules + legacy migration.

    Persists canonical keys:
      gender, skinTone, hairstyle, hairColor, attire, attireColor, eyewear, headgear
    Automatically migrates legacy snake_case keys (`skin_tone`, `hair_color`, `attire_color`)
    and legacy combined `accessory` (`glasses`/`round_glasses`, `cap`/`sanctuary_cap`, `scarf`/`lucky_scarf`).
    """
    source = raw if isinstance(raw, dict) else {}
    raw_gender = str(source.get("gender") or "female").strip().lower()
    gender = "male" if raw_gender == "male" else "female"

    defaults = DEFAULT_AVATAR_CONFIG_BY_GENDER[gender]
    gender_opts = AVATAR_OPTIONS["byGender"][gender]

    # Shared Skin Tone (accepts skinTone or legacy skin_tone + golden_honey -> golden_tan)
    raw_skin = str(source.get("skinTone") or source.get("skin_tone") or defaults["skinTone"]).strip().lower()
    raw_skin = _LEGACY_SKIN_MAP.get(raw_skin, raw_skin)
    valid_skins = {item["key"] for item in AVATAR_OPTIONS["skinTone"]}
    skin_tone = raw_skin if raw_skin in valid_skins else defaults["skinTone"]

    # Gender-specific Hairstyle
    raw_hair = str(source.get("hairstyle") or defaults["hairstyle"]).strip().lower()
    raw_hair = _LEGACY_HAIR_MAP[gender].get(raw_hair, raw_hair)
    valid_hairs = {item["key"] for item in gender_opts["hairstyle"]}
    hairstyle = raw_hair if raw_hair in valid_hairs else defaults["hairstyle"]

    # Gender-specific Hair Color
    raw_hair_col = str(source.get("hairColor") or source.get("hair_color") or defaults["hairColor"]).strip().lower()
    valid_hair_cols = {item["key"] for item in gender_opts["hairColor"]}
    hair_color = raw_hair_col if raw_hair_col in valid_hair_cols else defaults["hairColor"]

    # Gender-specific Attire
    raw_attire = str(source.get("attire") or defaults["attire"]).strip().lower()
    raw_attire = _LEGACY_ATTIRE_MAP[gender].get(raw_attire, raw_attire)
    valid_attires = {item["key"] for item in gender_opts["attire"]}
    attire = raw_attire if raw_attire in valid_attires else defaults["attire"]

    # Gender-specific Attire Color
    raw_attire_col = str(source.get("attireColor") or source.get("attire_color") or defaults["attireColor"]).strip().lower()
    valid_attire_cols = {item["key"] for item in gender_opts["attireColor"]}
    attire_color = raw_attire_col if raw_attire_col in valid_attire_cols else defaults["attireColor"]

    # Split Eyewear & Headgear (with graceful migration of legacy combined `accessory`)
    raw_eyewear = str(source.get("eyewear") or "").strip().lower()
    raw_headgear = str(source.get("headgear") or "").strip().lower()
    legacy_acc = str(source.get("accessory") or "").strip().lower()

    if not raw_eyewear and legacy_acc in ("glasses", "round_glasses", "retro_round"):
        raw_eyewear = "retro_round"
    if not raw_headgear and legacy_acc:
        if legacy_acc in ("cap", "sanctuary_cap"):
            raw_headgear = "sanctuary_cap" if gender == "male" else "sanctuary_beret"
        elif legacy_acc in ("scarf", "lucky_scarf"):
            raw_headgear = "lucky_scarf"
        elif legacy_acc == "neko_ears":
            raw_headgear = "neko_ears"

    valid_eyewear = {item["key"] for item in AVATAR_OPTIONS["eyewear"]}
    valid_headgear = {item["key"] for item in gender_opts["headgear"]}

    eyewear = raw_eyewear if raw_eyewear in valid_eyewear else defaults["eyewear"]
    headgear = raw_headgear if raw_headgear in valid_headgear else defaults["headgear"]

    return {
        "gender": gender,
        "skinTone": skin_tone,
        "hairstyle": hairstyle,
        "hairColor": hair_color,
        "attire": attire,
        "attireColor": attire_color,
        "eyewear": eyewear,
        "headgear": headgear,
    }


def sanitize_networking_profile(raw: Any) -> dict[str, Any]:
    """Validate and normalize optional real-life Fortune Networking Card fields."""
    source = raw if isinstance(raw, dict) else {}
    show_flag = bool(source.get("show_on_fortune_world", False))
    job_role = str(source.get("job_role") or "").strip()[:80]
    industry = str(source.get("industry") or "").strip()[:80]
    area_city = str(source.get("area_city") or "").strip()[:80]
    raw_goal = str(source.get("networking_goal") or "Good Vibes Only").strip()
    goal = raw_goal if raw_goal in NETWORKING_GOALS else "Good Vibes Only"
    bio = str(source.get("bio") or "").strip()[:240]
    return {
        "show_on_fortune_world": show_flag,
        "job_role": job_role,
        "industry": industry,
        "area_city": area_city,
        "networking_goal": goal,
        "bio": bio,
    }


def validate_and_resolve_appearance(
    species: str,
    trait_primary: str,
    trait_secondary: str,
    trait_tertiary: str,
    collar_color: str = DEFAULT_COLLAR_COLOR,
) -> dict[str, Any]:
    """Validate a 5-axis pet selection and return its deterministic 5,400-combo record.

    Raises:
        ValueError: If any species, color, pattern, accessory, or collar_color is invalid.
    """
    sp_key = _normalize_key(species, "species")
    if sp_key not in _SPECIES_BY_KEY:
        raise ValueError(
            f"Unknown species '{species}'. Valid options: {', '.join(_SPECIES_BY_KEY.keys())}."
        )

    p_key = _normalize_key(trait_primary, "trait_primary")
    s_key = _normalize_key(trait_secondary, "trait_secondary")
    t_key = _normalize_key(trait_tertiary, "trait_tertiary")
    c_key = _normalize_key(collar_color, "collar_color")

    if p_key not in _VALID_PRIMARY_KEYS:
        raise ValueError(
            f"Invalid coat color '{trait_primary}'. Valid options: {', '.join(_VALID_PRIMARY_KEYS)}."
        )
    if s_key not in _VALID_SECONDARY_KEYS:
        raise ValueError(
            f"Invalid pattern '{trait_secondary}'. Valid options: {', '.join(_VALID_SECONDARY_KEYS)}."
        )
    if t_key not in _VALID_TERTIARY_KEYS:
        raise ValueError(
            f"Invalid accessory '{trait_tertiary}'. Valid options: {', '.join(_VALID_TERTIARY_KEYS)}."
        )
    if c_key not in _VALID_COLLAR_KEYS:
        raise ValueError(
            f"Invalid collar_color '{collar_color}'. Valid options: {', '.join(_VALID_COLLAR_KEYS)}."
        )

    return deepcopy(_COMBOS_BY_TUPLE[(sp_key, p_key, s_key, t_key, c_key)])


def resolve_by_combo_id(combo_id: int) -> dict[str, Any]:
    """Look up a full deterministic appearance record by combo_id (1..5400)."""
    if isinstance(combo_id, bool) or not isinstance(combo_id, int):
        raise ValueError(f"combo_id must be an integer between 1 and {TOTAL_COMBINATIONS}.")
    if combo_id < 1 or combo_id > TOTAL_COMBINATIONS:
        raise ValueError(
            f"combo_id {combo_id} is out of range (must be between 1 and {TOTAL_COMBINATIONS})."
        )
    return deepcopy(_COMBOS_BY_ID[combo_id])


def random_appearance(species: Optional[str] = None) -> dict[str, Any]:
    """Pick a random valid appearance from all 5,400 combinations (or one species)."""
    if species is None:
        return resolve_by_combo_id(random.randint(1, TOTAL_COMBINATIONS))

    sp_key = _normalize_key(species, "species")
    if sp_key not in _COMBO_IDS_BY_SPECIES:
        raise ValueError(
            f"Unknown species '{species}'. Valid options: {', '.join(_SPECIES_BY_KEY.keys())}."
        )
    return resolve_by_combo_id(random.choice(_COMBO_IDS_BY_SPECIES[sp_key]))


def list_all_combinations() -> list[dict[str, Any]]:
    """Return a copy of all 5,400 appearance records ordered by combo_id."""
    return [deepcopy(_COMBOS_BY_ID[cid]) for cid in range(1, TOTAL_COMBINATIONS + 1)]


def get_catalog_summary() -> dict[str, Any]:
    """Return JSON-serializable catalog metadata, 12 species stories, 8 traits, aging, and avatar options."""
    species_list: list[dict[str, Any]] = []
    for sp in SPECIES_CATALOG:
        sp_range = _SPECIES_RANGES[sp["id"]]
        species_list.append(
            {
                "id": sp["id"],
                "key": sp["key"],
                "name": sp["name"],
                "label": sp["label"],
                "code": sp["code"],
                "tier": sp["tier"],
                "active_period": sp["active_period"],
                "region": sp["region"],
                "accent_hex": sp["accent_hex"],
                "origin": sp["origin"],
                "lucky_story": sp["lucky_story"],
                "modern_meaning": sp["modern_meaning"],
                "sound_bank": list(sp["sound_bank"]),
                "count": sp_range["count"],
                "combo_id_start": sp_range["combo_id_start"],
                "combo_id_end": sp_range["combo_id_end"],
            }
        )

    colors_list = [dict(item) for item in COAT_COLORS]
    patterns_list = [dict(item) for item in COAT_PATTERNS]
    accessories_list = [dict(item) for item in ACCESSORIES]
    collars_list = [dict(item) for item in COLLAR_COLORS]

    return {
        "total_combinations": TOTAL_COMBINATIONS,
        "max_level": MAX_PET_LEVEL,
        "max_trait_level": MAX_TRAIT_LEVEL,
        "trait_xp_per_level": TRAIT_XP_PER_LEVEL,
        "min_wishing_bowl_coins": MIN_WISHING_BOWL_COINS,
        "formula": "12 SEA/East Asia species x 6 coat colors x 3 patterns x 5 accessories x 5 collars = 5,400",
        "breakdown_by_species": deepcopy(_SPECIES_RANGES),
        "species": species_list,
        "colors": colors_list,
        "patterns": patterns_list,
        "accessories": accessories_list,
        "collar_colors": collars_list,
        "lucky_traits": [dict(item) for item in LUCKY_TRAITS],
        "age_stages": [dict(item) for item in AGE_STAGES],
        "avatar_options": deepcopy(AVATAR_OPTIONS),
        "networking_goals": list(NETWORKING_GOALS),
        "fortune_world_countries": [dict(item) for item in FORTUNE_WORLD_COUNTRIES],
        "wishing_board_categories": list(WISHING_BOARD_CATEGORIES),
        "fortune_board_categories": list(FORTUNE_BOARD_CATEGORIES),
        "traits": {
            "slot_labels": {
                "trait_primary": "Coat Color",
                "trait_secondary": "Coat Pattern",
                "trait_tertiary": "Lucky Charm",
                "collar_color": "Collar / Band Color",
            },
            "trait_primary": colors_list,
            "trait_secondary": patterns_list,
            "trait_tertiary": accessories_list,
            "collar_color": collars_list,
        },
        "suggested_names": [dict(item) for item in SUGGESTED_NAMES],
    }


if __name__ == "__main__":
    all_combos = list_all_combinations()
    all_combo_ids = {item["combo_id"] for item in all_combos}
    all_codes = {item["appearance_code"] for item in all_combos}

    assert len(all_combos) == 5400, f"Expected 5400 combos, got {len(all_combos)}"
    assert all_combo_ids == set(range(1, 5401)), "combo_id set does not match 1..5400"
    assert len(all_codes) == 5400, f"Expected 5400 unique codes, got {len(all_codes)}"
    assert len(SPECIES_CATALOG) == 12, "Expected 12 regional species"
    assert len(LUCKY_TRAITS) == 8, "Expected 8 Lucky Traits"
    assert len(AGE_STAGES) == 5, "Expected 5 aging stages"
    assert len(FORTUNE_WORLD_COUNTRIES) == 13, "Expected 13 Fortune World regions"

    summary = get_catalog_summary()
    assert summary["total_combinations"] == 5400
    assert summary["max_level"] == 88
    assert summary["min_wishing_bowl_coins"] == 33

    for item in all_combos:
        by_traits = validate_and_resolve_appearance(
            item["species"],
            item["trait_primary"],
            item["trait_secondary"],
            item["trait_tertiary"],
            item["collar_color"],
        )
        by_id = resolve_by_combo_id(item["combo_id"])
        assert by_traits == item == by_id

    print("CATALOG OK: 5400 unique SEA & East Asia lucky pet combinations verified.")
