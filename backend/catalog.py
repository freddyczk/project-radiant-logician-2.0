"""Single source of truth for Tama-Neko 2: Kounkaie (v2.3.1).

Math breakdown (strictly enforced at import time):
    12 species x 8 coat colors x 4 patterns x 5 charms x 5 collars = 9,600 raw pool
    Deterministically sliced uniformly per species (8 species x 741 + 4 species x 740)
    = EXACTLY 8,888 unique 1-of-1 companions (catalog_serial #0001 .. #8888),
    ready for expandable +88 Bonus Drops per landmark.

Proportionate 13-Landmark Native Sanctuary Split:
    native_region = VALID_PLAZA_IDS[(catalog_serial - 1) % 13]
    -> 9 landmarks x 684 + 4 landmarks x 683 = 6,156 + 2,732 = 8,888 total!
    Every landmark sanctuary naturally hosts 56-57 unique variants of every species.
"""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timedelta, timezone
import math
import random
from typing import Any, Optional

TOTAL_COMBINATIONS: int = 8888
MAX_PET_LEVEL: int = 88
MAX_TRAIT_LEVEL: int = 30
TRAIT_XP_PER_LEVEL: int = 30
MAX_OWNED_PETS: int = 8
ADOPTION_COOLDOWN_DAYS: int = 8
MAX_LOVE_SCORE: float = 8.0
DEFAULT_LOVE_SCORE: float = 1.0
LOVE_XP_BONUS_PER_HEART: float = 0.05
LOVE_DECAY_GRACE_HOURS: float = 24.0
LOVE_DECAY_PER_DAY: float = 0.25
GIFT_EXPIRY_HOURS: int = 48
BONUS_DROP_BATCH_SIZE: int = 88
STOCK_ALERT_RATIO: float = 0.10
DEFAULT_COLLAR_COLOR: str = "crimson_red"
DEFAULT_REGION_ID: str = "titiwangsa_range"
MIN_WISHING_BOWL_COINS: int = 33
RELEASE_GRATIS_BASE_COINS: int = 20

# 12 Lucky Species mapped strictly to the 13 Landmark Fortune Places (zero country names)
SPECIES_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "id": "cat",
        "key": "cat",
        "name": "Calico Maneki Cat",
        "label": "Calico Maneki Cat",
        "code": "CAT",
        "tier": "standard",
        "active_period": "balanced",
        "region": "Mount Fuji",
        "accent_hex": "#E05A47",
        "origin": "Classic beckoning shrine shop cat of the Snowpeak foothills",
        "lucky_story": (
            "Beloved along cedar-lined mountain trails and cozy corner teahouses for "
            "welcoming good friends and happy surprises."
        ),
        "modern_meaning": (
            "Warm, welcoming, and always waving good luck your way—day or night."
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
        "region": "Titiwangsa Range",
        "accent_hex": "#F97316",
        "origin": "Beloved sunny ginger tabby of misty highland cafés",
        "lucky_story": (
            "Famous for strolling into any room like it owns the place, Oyen brings "
            "fearless cheer wherever it naps."
        ),
        "modern_meaning": (
            "Bold, cheeky, and always first to chase a good omen."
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
        "region": "Hallasan Mountain",
        "accent_hex": "#8B5CF6",
        "origin": "Cozy owl-eared indoor cat of quiet wildflower-ridge cottages",
        "lucky_story": (
            "With its round owl face and softly folded ears, it turns quiet evenings "
            "into peaceful company."
        ),
        "modern_meaning": (
            "Soft-spoken, round-eyed, and pure calm for quiet nights."
        ),
        "sound_bank": [
            "*Mew~* (tucks neatly into a soft owl-round loaf with folded ears)",
            "*Prrr...* (blinks big round eyes calmly under warm lamp light)",
            "*Trill~* (stretches gently on a cozy evening cushion)",
            "*Soft meow* (sits upright like a polite little lantern guardian)",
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
        "region": "Mount Fuji",
        "accent_hex": "#D98A3A",
        "origin": "Loyal highland-trail companion with a signature curled tail",
        "lucky_story": (
            "Treasured for tidy habits, bright alertness, and sticking by your side "
            "through every season."
        ),
        "modern_meaning": (
            "Loyal, proud, and always cheering on your daily wins."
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
        "region": "Sun Moon Lake",
        "accent_hex": "#EA580C",
        "origin": "Big-hearted little loaf beloved along sunlit alpine lake paths",
        "lucky_story": (
            "Short legs, endless bounce—Corgis are tiny hype-captains who brighten "
            "every walk."
        ),
        "modern_meaning": (
            "Upbeat, bouncy, and guaranteed to lift the mood of any room."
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
        "region": "Victoria Harbour",
        "accent_hex": "#F59E0B",
        "origin": "Fluffy cloud-maned pocket pup of glowing waterfront promenades",
        "lucky_story": (
            "Tiny fluffball, massive personality—famous for sparkling charm and "
            "happy twirls."
        ),
        "modern_meaning": (
            "Fluffy, chatty, and overflowing with sunny confidence."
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
        "region": "Titiwangsa Range",
        "accent_hex": "#D97706",
        "origin": "Golden river swimmer prized for shimmering scales and poise",
        "lucky_story": (
            "Gliding smoothly through crystal mountain waters, the Arowana is a classic emblem "
            "of steady fortune."
        ),
        "modern_meaning": (
            "Graceful, sharp-eyed, and a shimmering sign of good timing."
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
        "region": "Li River Karsts",
        "accent_hex": "#EF4444",
        "origin": "Classic jade-pond Koi and flowing-tail Ryukin beneath limestone peaks",
        "lucky_story": (
            "Flourishing ponds reward gentle daily care—making Koi timeless symbols "
            "of calm abundance."
        ),
        "modern_meaning": (
            "Serene, graceful, and bringing steady good flow to busy days."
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
        "region": "Mount Bromo",
        "accent_hex": "#6366F1",
        "origin": "Wide-eyed twilight pocket glider of warm caldera cloud forests",
        "lucky_story": (
            "Fearlessly gliding from branch to branch after sunset, it celebrates "
            "playful leaps and close bonds."
        ),
        "modern_meaning": (
            "Curious, cuddly, and brave enough to take playful leaps."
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
        "region": "Doi Inthanon",
        "accent_hex": "#8B5A3C",
        "origin": "Gentle twilight pocket friend of misty summit cloud forests",
        "lucky_story": (
            "A tiny evening guardian that reminds you a soft heart can keep sturdy "
            "boundaries too."
        ),
        "modern_meaning": (
            "Cozy, self-reliant, and quietly guarding your peace."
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
        "region": "Sun Moon Lake",
        "accent_hex": "#A87CE6",
        "origin": "Velvety Moon Rabbit companion of lantern-lit crescent waters",
        "lucky_story": (
            "Honored during lantern-lit moon festivals as a gentle symbol of renewal "
            "and sweet beginnings."
        ),
        "modern_meaning": (
            "Gentle, nimble, and always ready for a fresh start."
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
        "region": "Tonle Sap Lake",
        "accent_hex": "#16A34A",
        "origin": "Star-shelled companion of calm mirror-still lotus waters",
        "lucky_story": (
            "Never rushed and never rattled—proof that slow, happy steps still go "
            "the farthest."
        ),
        "modern_meaning": (
            "Unhurried, wise, and steady through every season."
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
        "region": "Marina Bay",
        "accent_hex": "#38BDF8",
        "origin": "Classic waterfront companion symbolizing peace and clear communication",
        "lucky_story": "A cherished classic companion bringing calm skies.",
        "modern_meaning": "Peaceful, clear-headed, and bearing welcome news.",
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
        "region": "Ha Long Bay",
        "accent_hex": "#EAB308",
        "origin": "Classic pocket companion symbolizing cozy thrift and preparation",
        "lucky_story": "A cherished classic pocket friend with cozy, thrifty charm.",
        "modern_meaning": "Clever, cozy, and always tucking away little wins.",
        "sound_bank": [
            "*Squeak!* (tucks cheeks neatly and wiggles tiny pink paws)",
            "*Chitter-chitter~* (grooms its whiskers briskly with both paws)",
            "*Nibble-nibble* (holds a sunflower seed carefully in both hands)",
        ],
    },
}

# 8 realistic coat/scale color choices.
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
    {
        "key": "cinnamon_fawn",
        "label": "Cinnamon Fawn",
        "code": "CNM",
        "hex": "#C98E63",
        "shadow_hex": "#9E6841",
        "highlight_hex": "#E7BC9B",
        "stroke_hex": "#5B3820",
    },
    {
        "key": "pearl_mist",
        "label": "Pearl Mist",
        "code": "PRL",
        "hex": "#E8EFF5",
        "shadow_hex": "#C5D2DF",
        "highlight_hex": "#FFFFFF",
        "stroke_hex": "#5B6877",
    },
)

# 4 realistic pattern choices.
COAT_PATTERNS: tuple[dict[str, str], ...] = (
    {"key": "solid", "label": "Solid", "code": "SLD", "hex": "#C7B299"},
    {"key": "bicolor", "label": "Bicolor / Patches", "code": "BIC", "hex": "#FFFBF2"},
    {"key": "dappled", "label": "Tabby / Dappled", "code": "DPL", "hex": "#8C6849"},
    {"key": "tuxedo", "label": "Tuxedo / Frost", "code": "TXD", "hex": "#475569"},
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
                {"key": "comma_hair", "label": "Soft Comma Hair"},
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
                {"key": "batik_shirt", "label": "Modern Heritage Batik Shirt"},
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
                {"key": "korean_lob", "label": "Pretty Layered Lob"},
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
                {"key": "kebaya_batik", "label": "Modern Heritage Kebaya/Batik"},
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

# 13 Landmark-Only Fortune Places & Local Adoption Sanctuaries (zero country names!)
FORTUNE_WORLD_COUNTRIES: tuple[dict[str, Any], ...] = (
    {
        "id": "titiwangsa_range",
        "code": "TWR",
        "name": "Titiwangsa Range",
        "landmark": "Titiwangsa Range",
        "sanctuary_name": "Highland Mist Sanctuary",
        "hub": "Highland Mist Sanctuary",
        "vibe": "Misty forest mountain spine",
        "ambience": "Cool mossy ridgelines, drifting clouds, and cozy lantern-lit highland trails.",
        "icon": "⛰️",
        "flag": "⛰️",
        "x": 28,
        "y": 72,
        "lat": 4.65,
        "lng": 101.35,
        "accent_hex": "#10B981",
    },
    {
        "id": "marina_bay",
        "code": "MBY",
        "name": "Marina Bay",
        "landmark": "Marina Bay",
        "sanctuary_name": "Harbor Light Pavilion",
        "hub": "Harbor Light Pavilion",
        "vibe": "Calm waterfront & glowing skyline",
        "ambience": "Breezy sunlit boardwalks, shimmering reflections, and sparkling evening lights.",
        "icon": "🌊",
        "flag": "🌊",
        "x": 36,
        "y": 81,
        "lat": 1.2834,
        "lng": 103.8607,
        "accent_hex": "#0EA5E9",
    },
    {
        "id": "mount_fuji",
        "code": "MFJ",
        "name": "Mount Fuji",
        "landmark": "Mount Fuji",
        "sanctuary_name": "Snowpeak Lucky Shrine",
        "hub": "Snowpeak Lucky Shrine",
        "vibe": "Symmetrical snow-capped peak",
        "ambience": "Crisp mountain air, cedar shrines, and a serene snow-crowned horizon.",
        "icon": "🗻",
        "flag": "🗻",
        "x": 87,
        "y": 29,
        "lat": 35.3606,
        "lng": 138.7274,
        "accent_hex": "#EC4899",
    },
    {
        "id": "doi_inthanon",
        "code": "DIN",
        "name": "Doi Inthanon",
        "landmark": "Doi Inthanon",
        "sanctuary_name": "Cloudcrest Haven",
        "hub": "Cloudcrest Haven",
        "vibe": "Cloud-forest summit & waterfalls",
        "ambience": "Fern-draped waterfalls, golden summit pagodas, and gentle mountain mist.",
        "icon": "🌿",
        "flag": "🌿",
        "x": 22,
        "y": 49,
        "lat": 18.5880,
        "lng": 98.4867,
        "accent_hex": "#22C55E",
    },
    {
        "id": "mount_bromo",
        "code": "MBR",
        "name": "Mount Bromo",
        "landmark": "Mount Bromo",
        "sanctuary_name": "Sunrise Caldera Lodge",
        "hub": "Sunrise Caldera Lodge",
        "vibe": "Golden sunrise over volcanic caldera",
        "ambience": "Amber dawn skies above a vast sea of silver clouds and quiet highland ridges.",
        "icon": "🌋",
        "flag": "🌋",
        "x": 49,
        "y": 89,
        "lat": -7.9425,
        "lng": 112.9530,
        "accent_hex": "#F97316",
    },
    {
        "id": "ha_long_bay",
        "code": "HLB",
        "name": "Ha Long Bay",
        "landmark": "Ha Long Bay",
        "sanctuary_name": "Emerald Karst Refuge",
        "hub": "Emerald Karst Refuge",
        "vibe": "Emerald waters & limestone karsts",
        "ambience": "Still jade waters weaving quietly around towering mossy limestone pillars.",
        "icon": "🏝️",
        "flag": "🏝️",
        "x": 45,
        "y": 47,
        "lat": 20.9101,
        "lng": 107.1839,
        "accent_hex": "#14B8A6",
    },
    {
        "id": "mayon_volcano",
        "code": "MYV",
        "name": "Mayon Volcano",
        "landmark": "Mayon Volcano",
        "sanctuary_name": "Twin-Peak Hearth",
        "hub": "Twin-Peak Hearth",
        "vibe": "Perfect volcanic cone above green plains",
        "ambience": "Sweeping emerald meadows leading up to a graceful symmetrical peak.",
        "icon": "🔥",
        "flag": "🔥",
        "x": 69,
        "y": 64,
        "lat": 13.2548,
        "lng": 123.6861,
        "accent_hex": "#EF4444",
    },
    {
        "id": "tonle_sap_lake",
        "code": "TSL",
        "name": "Tonle Sap Lake",
        "landmark": "Tonle Sap Lake",
        "sanctuary_name": "Mirror-Water Haven",
        "hub": "Mirror-Water Haven",
        "vibe": "Mirror-still inland lake",
        "ambience": "Warm lotus-dotted reflections, floating timber decks, and peaceful sunsets.",
        "icon": "🪷",
        "flag": "🪷",
        "x": 35,
        "y": 60,
        "lat": 12.8833,
        "lng": 104.0667,
        "accent_hex": "#8B5CF6",
    },
    {
        "id": "kuang_si_falls",
        "code": "KSF",
        "name": "Kuang Si Falls",
        "landmark": "Kuang Si Falls",
        "sanctuary_name": "Turquoise Falls Sanctuary",
        "hub": "Turquoise Falls Sanctuary",
        "vibe": "Tiered milky-turquoise jungle pools",
        "ambience": "Sun-dappled limestone terraces cascading into cool turquoise forest pools.",
        "icon": "💧",
        "flag": "💧",
        "x": 33,
        "y": 45,
        "lat": 19.7494,
        "lng": 101.9918,
        "accent_hex": "#06B6D4",
    },
    {
        "id": "li_river_karsts",
        "code": "LRK",
        "name": "Li River Karsts",
        "landmark": "Li River Karsts",
        "sanctuary_name": "Jade River Pavilion",
        "hub": "Jade River Pavilion",
        "vibe": "Jade river & painterly limestone peaks",
        "ambience": "Bamboo rafts drifting slowly past misty ink-wash peaks and willow banks.",
        "icon": "🏞️",
        "flag": "🏞️",
        "x": 49,
        "y": 34,
        "lat": 25.2736,
        "lng": 110.2900,
        "accent_hex": "#16A34A",
    },
    {
        "id": "hallasan_mountain",
        "code": "HLM",
        "name": "Hallasan Mountain",
        "landmark": "Hallasan Mountain",
        "sanctuary_name": "Meadow Breeze Shrine",
        "hub": "Meadow Breeze Shrine",
        "vibe": "Volcanic island peak & wildflowers",
        "ambience": "Breezy hillside blooms, stone trail markers, and wide sunlit island skies.",
        "icon": "🌼",
        "flag": "🌼",
        "x": 73,
        "y": 30,
        "lat": 33.3617,
        "lng": 126.5292,
        "accent_hex": "#6366F1",
    },
    {
        "id": "sun_moon_lake",
        "code": "SML",
        "name": "Sun Moon Lake",
        "landmark": "Sun Moon Lake",
        "sanctuary_name": "Crescent Basin Lodge",
        "hub": "Crescent Basin Lodge",
        "vibe": "Alpine sun-and-crescent basin",
        "ambience": "Misty morning reflections, tea-scented breezes, and glowing lakeside lanterns.",
        "icon": "🌙",
        "flag": "🌙",
        "x": 66,
        "y": 44,
        "lat": 23.8517,
        "lng": 120.9159,
        "accent_hex": "#F59E0B",
    },
    {
        "id": "victoria_harbour",
        "code": "VHB",
        "name": "Victoria Harbour",
        "landmark": "Victoria Harbour",
        "sanctuary_name": "Evening Glow Pavilion",
        "hub": "Evening Glow Pavilion",
        "vibe": "Mountain-and-water glowing harbor",
        "ambience": "Lantern-lit harbor piers framed by lush peaks and gentle starry waves.",
        "icon": "🏮",
        "flag": "🏮",
        "x": 56,
        "y": 44,
        "lat": 22.2908,
        "lng": 114.1733,
        "accent_hex": "#DC2626",
    },
)

LANDMARK_FORTUNE_PLACES = FORTUNE_WORLD_COUNTRIES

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
    """Validate and return metadata for one of the 13 Fortune Places."""
    key = str(plaza_id or "").strip().lower()
    if key not in _PLAZA_BY_ID:
        raise ValueError(
            f"Unknown region '{plaza_id}'. Valid regions: {', '.join(VALID_PLAZA_IDS)}."
        )
    return deepcopy(_PLAZA_BY_ID[key])


def sanitize_region_id(region_id: Optional[str], default: str = DEFAULT_REGION_ID) -> str:
    """Return a valid Fortune Place ID or fall back cleanly to `default`."""
    key = str(region_id or "").strip().lower()
    return key if key in _PLAZA_BY_ID else default


def get_native_region_for_serial(catalog_serial: int) -> str:
    """Return the permanent native Landmark Fortune Place for any positive catalog_serial.

    Uses exact round-robin partitioning: (serial - 1) % 13
    -> First 9 landmarks get 684 unique companions each (6,156)
    -> Last 4 landmarks get 683 unique companions each (2,732)
    -> Total = 8,888 exact (and scales seamlessly for future +88 Bonus Drops)!
    """
    if isinstance(catalog_serial, bool) or not isinstance(catalog_serial, int):
        raise ValueError("catalog_serial must be a positive integer.")
    if catalog_serial < 1:
        raise ValueError(f"catalog_serial {catalog_serial} must be >= 1.")
    return VALID_PLAZA_IDS[(catalog_serial - 1) % len(VALID_PLAZA_IDS)]


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return great-circle distance in kilometers between two WGS84 coordinates."""
    r_km = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return r_km * c


def compute_travel_quote(
    from_region: str,
    to_region: str,
    home_region: Optional[str] = None,
    *,
    home_return_count: int = 0,
    home_return_window_start: datetime | str | None = None,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Compute Haversine distance & Golden Coin fare with 24-hour rolling Return-Home tiers.

    Returning to `home_region` within any rolling 24-hour window from the first return:
      - 1st return home: FREE (0%)
      - 2nd return home: 50% of normal distance cost
      - 3rd return home: 80% of normal distance cost
      - 4th+ return home: 100% of normal distance cost
    Once 24 hours have passed since `home_return_window_start`, the counter resets cleanly to 0.
    """
    src = get_plaza_info(from_region)
    dst = get_plaza_info(to_region)
    norm_home = sanitize_region_id(home_region, default="") if home_region else ""
    utc_now = now_utc or datetime.now(timezone.utc)
    if utc_now.tzinfo is None:
        utc_now = utc_now.replace(tzinfo=timezone.utc)

    # Evaluate rolling 24-hour window for Return Home counter
    parsed_start: datetime | None = None
    if isinstance(home_return_window_start, datetime):
        parsed_start = (
            home_return_window_start
            if home_return_window_start.tzinfo
            else home_return_window_start.replace(tzinfo=timezone.utc)
        )
    elif isinstance(home_return_window_start, str) and home_return_window_start.strip():
        try:
            dt_val = datetime.fromisoformat(home_return_window_start.strip().replace("Z", "+00:00"))
            parsed_start = dt_val if dt_val.tzinfo else dt_val.replace(tzinfo=timezone.utc)
        except ValueError:
            parsed_start = None

    window_expired = parsed_start is None or (utc_now - parsed_start) >= timedelta(hours=24)
    active_returns = 0 if window_expired else max(0, int(home_return_count or 0))
    resets_at = (
        None
        if window_expired or parsed_start is None
        else (parsed_start + timedelta(hours=24)).isoformat()
    )

    if src["id"] == dst["id"]:
        return {
            "from_region": src["id"],
            "to_region": dst["id"],
            "distance_km": 0,
            "base_fare": 0,
            "fare": 0,
            "is_homecoming": False,
            "already_here": True,
            "return_home_multiplier": 0.0,
            "return_home_tier_label": "",
            "active_home_returns_24h": active_returns,
            "home_window_resets_at": resets_at,
        }

    dist_km = int(round(haversine_km(src["lat"], src["lng"], dst["lat"], dst["lng"])))
    base_fare = max(12, min(88, int(round(10.0 + (dist_km / 68.0)))))
    is_homecoming = bool(norm_home and dst["id"] == norm_home)

    multiplier = 1.0
    tier_label = ""
    if is_homecoming:
        if active_returns == 0:
            multiplier = 0.0
            tier_label = "FREE (1st return home in 24h)"
        elif active_returns == 1:
            multiplier = 0.50
            tier_label = "50% Fare (2nd return home in 24h)"
        elif active_returns == 2:
            multiplier = 0.80
            tier_label = "80% Fare (3rd return home in 24h)"
        else:
            multiplier = 1.0
            tier_label = "Standard Fare (4th+ return home in 24h)"
        fare = 0 if multiplier == 0.0 else max(1, int(math.floor(base_fare * multiplier + 0.5)))
    else:
        fare = base_fare

    return {
        "from_region": src["id"],
        "to_region": dst["id"],
        "distance_km": dist_km,
        "base_fare": base_fare,
        "fare": fare,
        "is_homecoming": is_homecoming,
        "already_here": False,
        "return_home_multiplier": multiplier,
        "return_home_tier_label": tier_label,
        "active_home_returns_24h": active_returns,
        "home_window_resets_at": resets_at,
    }


def compute_release_gratis_coins(level: int, affinity: int = 50) -> int:
    """Compute the Gratis Golden Coins thank-you bonus when entrusting a companion to its Sanctuary."""
    lvl = max(1, min(MAX_PET_LEVEL, int(level or 1)))
    bond = max(0, min(100, int(affinity or 0)))
    level_bonus = min(40, (lvl - 1) * 2)
    bond_bonus = 5 if bond >= 80 else 0
    return RELEASE_GRATIS_BASE_COINS + level_bonus + bond_bonus


def compute_effective_love_score(
    stored_love: float | int | None,
    last_interaction_at: datetime | str | None,
    now_utc: datetime | None = None,
) -> float:
    """Compute live Love Meter (0.0..8.0 hearts) accounting for gentle neglect decay after 24h."""
    base = DEFAULT_LOVE_SCORE if stored_love is None else float(stored_love)
    base = max(0.0, min(MAX_LOVE_SCORE, base))

    utc_now = now_utc or datetime.now(timezone.utc)
    if utc_now.tzinfo is None:
        utc_now = utc_now.replace(tzinfo=timezone.utc)

    parsed: datetime | None = None
    if isinstance(last_interaction_at, datetime):
        parsed = (
            last_interaction_at
            if last_interaction_at.tzinfo
            else last_interaction_at.replace(tzinfo=timezone.utc)
        )
    elif isinstance(last_interaction_at, str) and last_interaction_at.strip():
        try:
            dt_val = datetime.fromisoformat(last_interaction_at.strip().replace("Z", "+00:00"))
            parsed = dt_val if dt_val.tzinfo else dt_val.replace(tzinfo=timezone.utc)
        except ValueError:
            parsed = None

    if parsed is None:
        return round(base, 2)

    elapsed_hours = max(0.0, (utc_now - parsed).total_seconds() / 3600.0)
    if elapsed_hours <= LOVE_DECAY_GRACE_HOURS:
        return round(base, 2)

    neglected_days = (elapsed_hours - LOVE_DECAY_GRACE_HOURS) / 24.0
    decayed = max(0.0, base - (neglected_days * LOVE_DECAY_PER_DAY))
    return round(decayed, 2)


def compute_love_xp_multiplier(love_score: float) -> float:
    """Return XP speed multiplier from Love Hearts (+5% per whole Love Heart, max +40% at 8)."""
    whole_hearts = max(0, min(int(MAX_LOVE_SCORE), int(math.floor(float(love_score or 0.0)))))
    return round(1.0 + (whole_hearts * LOVE_XP_BONUS_PER_HEART), 2)


def compute_care_love_gain(
    action: str,
    *,
    checked_in_today: bool = False,
    rng: random.Random | None = None,
) -> float:
    """Compute gentle randomized Love Heart gain for daily care, boosted by daily login."""
    roller = rng or random.Random()
    ranges: dict[str, tuple[float, float]] = {
        "feed": (0.16, 0.28),
        "play": (0.14, 0.24),
        "bless": (0.10, 0.18),
        "pet": (0.06, 0.12),
        "chat": (0.05, 0.10),
    }
    low, high = ranges.get(action, (0.06, 0.12))
    gain = roller.uniform(low, high)
    if checked_in_today:
        gain *= 1.20
    return round(gain, 2)


def compute_checkin_love_gain(
    *,
    is_main_pet: bool = False,
    rng: random.Random | None = None,
) -> float:
    """Compute daily-login Love Heart boost awarded on daily check-in."""
    roller = rng or random.Random()
    low, high = (0.28, 0.48) if is_main_pet else (0.14, 0.26)
    return round(roller.uniform(low, high), 2)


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
    {"name": "Fuku", "meaning": "Good fortune and cozy everyday blessings"},
    {"name": "Oyen", "meaning": "Cheerful nickname for sunny, fearless ginger companions"},
    {"name": "Mochi", "meaning": "Sweet rice cake evoking warmth, softness, and togetherness"},
    {"name": "Huat", "meaning": "Joyful wish for thriving energy and bright beginnings"},
    {"name": "Kibo", "meaning": "Hope and steady optimism for what comes next"},
    {"name": "Sora", "meaning": "Open sky, clear perspective, and fresh possibilities"},
    {"name": "Hana", "meaning": "Blossom; patient daily growth and simple joy"},
    {"name": "Yuki", "meaning": "Snowlight and kindness; calm clarity and gentle poise"},
    {"name": "Kuro", "meaning": "Deep charcoal; classic endearing name for dark-coated pets"},
    {"name": "Meko", "meaning": "Playful, warm companion nickname with gentle charm"},
    {"name": "Ren", "meaning": "Lotus; calm resilience and focus on busy days"},
    {"name": "Tora", "meaning": "Tiger; upbeat courage, energy, and determination"},
    {"name": "Pip", "meaning": "Small seed; humble starts that grow into big wins"},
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
_COMBO_IDS_BY_REGION: dict[str, list[int]] = {rid: [] for rid in VALID_PLAZA_IDS}
_COMBO_IDS_BY_REGION_SPECIES: dict[tuple[str, str], list[int]] = {}
_SPECIES_RANGES: dict[str, dict[str, Any]] = {}
_REGION_QUOTAS: dict[str, int] = {}


def _build_catalog() -> None:
    """Build and strictly verify all 8,888 unique deterministic 1-of-1 companions.

    Raw Cartesian pool per species = 8 coats x 4 patterns x 5 charms x 5 collars = 800.
    To hit EXACTLY 8,888 across 12 species:
      - First 8 species receive 741 unique serials each (5,928)
      - Last 4 species receive 740 unique serials each (2,960)
      - Total = 8,888 exact!
    Within each species, we sample `quota` indices uniformly across 0..799 via
    `raw_idx = (k * 800) // quota`, keeping every coat, pattern, charm & collar balanced.
    Native habitat is permanently assigned via `VALID_PLAZA_IDS[(serial - 1) % 13]`:
      - First 9 regions get 684 companions each (6,156)
      - Last 4 regions get 683 companions each (2,732)
      - Total = 8,888 exact, with 56-57 variants of every species in every region!
    """
    all_raw_tuples: list[tuple[dict[str, str], dict[str, str], dict[str, str], dict[str, str]]] = [
        (primary, secondary, tertiary, collar)
        for primary in COAT_COLORS
        for secondary in COAT_PATTERNS
        for tertiary in ACCESSORIES
        for collar in COLLAR_COLORS
    ]
    raw_per_species = len(all_raw_tuples)  # 8 x 4 x 5 x 5 = 800
    num_species = len(SPECIES_CATALOG)  # 12
    base_per_species, extra_species = divmod(TOTAL_COMBINATIONS, num_species)  # 740, rem 8

    serial = 1
    seen_codes: set[str] = set()

    for sp_idx, sp in enumerate(SPECIES_CATALOG):
        sp_id: str = sp["id"]
        quota = base_per_species + (1 if sp_idx < extra_species else 0)
        start_id = serial
        species_ids: list[int] = []

        for k in range(quota):
            raw_idx = (k * raw_per_species) // quota
            primary, secondary, tertiary, collar = all_raw_tuples[raw_idx]

            appearance_code = (
                f"{sp['code']}-{primary['code']}-"
                f"{secondary['code']}-{tertiary['code']}-{collar['code']}"
            )
            if appearance_code in seen_codes:
                raise RuntimeError(f"Duplicate appearance_code detected: {appearance_code}")
            seen_codes.add(appearance_code)

            native_region = VALID_PLAZA_IDS[(serial - 1) % len(VALID_PLAZA_IDS)]
            region_meta = _PLAZA_BY_ID[native_region]

            record: dict[str, Any] = {
                "species": sp_id,
                "tier": "standard",
                "trait_primary": primary["key"],
                "trait_secondary": secondary["key"],
                "trait_tertiary": tertiary["key"],
                "collar_color": collar["key"],
                "combo_id": serial,
                "catalog_serial": serial,
                "native_region": native_region,
                "native_region_name": region_meta["name"],
                "native_region_landmark": region_meta["landmark"],
                "native_sanctuary_name": region_meta["sanctuary_name"],
                "native_region_flag": region_meta["icon"],
                "appearance_code": appearance_code,
                "labels": {
                    "species": sp["name"],
                    "tier": "1-of-1",
                    "trait_primary": primary["label"],
                    "trait_secondary": secondary["label"],
                    "trait_tertiary": tertiary["label"],
                    "collar_color": collar["label"],
                    "native_region": f"{region_meta['icon']} {region_meta['name']} ({region_meta['sanctuary_name']})",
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
            _COMBOS_BY_ID[serial] = record
            _COMBOS_BY_TUPLE[key_tuple] = record
            species_ids.append(serial)
            _COMBO_IDS_BY_REGION[native_region].append(serial)
            _COMBO_IDS_BY_REGION_SPECIES.setdefault((native_region, sp_id), []).append(serial)
            serial += 1

        end_id = serial - 1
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

    for rid in VALID_PLAZA_IDS:
        _REGION_QUOTAS[rid] = len(_COMBO_IDS_BY_REGION[rid])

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
    if sum(_REGION_QUOTAS.values()) != TOTAL_COMBINATIONS:
        raise RuntimeError("13-region quotas do not sum to 8,888.")
    counts = sorted(_REGION_QUOTAS.values())
    if counts != ([683] * 4 + [684] * 9):
        raise RuntimeError(f"Expected 9x684 + 4x683 region split, got {counts}.")


_build_catalog()


def get_region_serials(region_id: str, species: Optional[str] = None) -> list[int]:
    """Return all deterministic catalog_serial numbers native to `region_id` (optionally filtered by species)."""
    reg = get_plaza_info(region_id)["id"]
    if species is None:
        return list(_COMBO_IDS_BY_REGION[reg])
    sp_key = _normalize_key(species, "species")
    if sp_key not in _SPECIES_BY_KEY:
        raise ValueError(f"Unknown species '{species}'.")
    return list(_COMBO_IDS_BY_REGION_SPECIES.get((reg, sp_key), []))


def get_region_quota(region_id: str) -> int:
    """Return total unique companions native to `region_id` (684 or 683)."""
    reg = get_plaza_info(region_id)["id"]
    return _REGION_QUOTAS[reg]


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


def roll_wishing_bowl_adoption_in_region(
    region_id: str,
    owned_serials: set[int],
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
    """Run a location-locked Wishing Bowl roll strictly among UNOWNED 1-of-1 serials in `region_id`.

    - Species is 100% guaranteed (as long as unowned serials of that species remain in `region_id`).
    - Rolls wish targets using coin-boosted probabilities, then picks the best-matching
      unowned serial in `(region_id, species)` so 1-of-1 global uniqueness is ALWAYS preserved.
    """
    roller = rng or random.Random()
    offering = max(MIN_WISHING_BOWL_COINS, int(coin_offering))
    plaza = get_plaza_info(region_id)

    # Validate all 5 appearance inputs first
    validate_and_resolve_appearance(
        species=species,
        trait_primary=wished_primary,
        trait_secondary=wished_secondary,
        trait_tertiary=wished_tertiary,
        collar_color=wished_collar,
    )

    sp_key = _normalize_key(species, "species")
    sp_name = _SPECIES_BY_KEY[sp_key]["name"]
    region_all_serials = _COMBO_IDS_BY_REGION.get(plaza["id"], [])
    region_remaining_total = sum(1 for sid in region_all_serials if sid not in owned_serials)
    if region_remaining_total == 0:
        raise LookupError(
            f"All companions at {plaza['sanctuary_name']} have found homes! "
            f"Travel to a nearby landmark or check back for the next +{BONUS_DROP_BATCH_SIZE} Bonus Drop."
        )

    region_species_serials = _COMBO_IDS_BY_REGION_SPECIES.get((plaza["id"], sp_key), [])
    available_serials = [sid for sid in region_species_serials if sid not in owned_serials]
    if not available_serials:
        raise LookupError(
            f"All {sp_name} companions at {plaza['sanctuary_name']} have found homes! "
            f"Pick another species here, travel to a nearby landmark, or check back for the next +{BONUS_DROP_BATCH_SIZE} Bonus Drop."
        )

    wished_p = wished_primary.strip().lower()
    wished_s = wished_secondary.strip().lower()
    wished_t = wished_tertiary.strip().lower()
    wished_c = wished_collar.strip().lower()
    norm_gender = "male" if str(wished_gender).strip().lower() == "male" else "female"
    norm_trait = normalize_trait_name(wished_primary_trait)

    # Roll desired outcome for each appearance slot + gender + primary trait
    target_match: dict[str, bool] = {}
    for field in ("trait_primary", "trait_secondary", "trait_tertiary", "collar_color", "gender", "primary_trait"):
        prob = _wish_fulfillment_probability(_WISHING_BOWL_WEIGHTS[field], offering)
        target_match[field] = roller.random() < prob

    rolled_gender = (
        norm_gender
        if target_match["gender"]
        else ("female" if norm_gender == "male" else "male")
    )
    if target_match["primary_trait"]:
        rolled_trait = norm_trait
    else:
        alt_traits = [t for t in LUCKY_TRAIT_NAMES if t != norm_trait]
        rolled_trait = roller.choice(alt_traits)

    # Score every available unowned serial in this region against the rolled appearance targets
    # Weight order matches wish priority: coat (4), pattern (3), charm (2), collar (2)
    field_weights = (
        ("trait_primary", wished_p, 4),
        ("trait_secondary", wished_s, 3),
        ("trait_tertiary", wished_t, 2),
        ("collar_color", wished_c, 2),
    )
    scored: list[tuple[int, int]] = []
    best_score = -999
    for sid in available_serials:
        rec = _COMBOS_BY_ID[sid]
        score = 0
        for field_name, wished_val, weight_pts in field_weights:
            matches_wish = rec[field_name] == wished_val
            if target_match[field_name]:
                score += weight_pts if matches_wish else 0
            else:
                # Encourage natural variety when a wish didn't trigger
                score += 1 if not matches_wish else 0
        if score > best_score:
            best_score = score
        scored.append((score, sid))

    top_candidates = [sid for sc, sid in scored if sc == best_score]
    chosen_serial = roller.choice(top_candidates)
    resolved = deepcopy(_COMBOS_BY_ID[chosen_serial])

    label_maps: dict[str, dict[str, str]] = {
        "trait_primary": {k: v["label"] for k, v in _COLOR_BY_KEY.items()},
        "trait_secondary": {k: v["label"] for k, v in _PATTERN_BY_KEY.items()},
        "trait_tertiary": {k: v["label"] for k, v in _ACCESSORY_BY_KEY.items()},
        "collar_color": {k: v["label"] for k, v in _COLLAR_BY_KEY.items()},
        "gender": {"female": "Female ♀", "male": "Male ♂"},
        "primary_trait": {name: name for name in LUCKY_TRAIT_NAMES},
    }

    comparisons = (
        ("trait_primary", "Coat", wished_p, resolved["trait_primary"]),
        ("trait_secondary", "Pattern", wished_s, resolved["trait_secondary"]),
        ("trait_tertiary", "Charm", wished_t, resolved["trait_tertiary"]),
        ("collar_color", "Collar", wished_c, resolved["collar_color"]),
        ("gender", "Gender", norm_gender, rolled_gender),
        ("primary_trait", "Trait", norm_trait, rolled_trait),
    )

    outcomes: list[dict[str, Any]] = []
    granted_count = 0
    for field_name, label, wished_val, rolled_val in comparisons:
        fulfilled = wished_val == rolled_val
        if fulfilled:
            granted_count += 1
        lmap = label_maps[field_name]
        outcomes.append(
            {
                "field": field_name,
                "label": label,
                "wished": wished_val,
                "wished_label": lmap.get(wished_val, wished_val),
                "rolled": rolled_val,
                "rolled_label": lmap.get(rolled_val, rolled_val),
                "fulfilled": fulfilled,
            }
        )

    return {
        "appearance": resolved,
        "catalog_serial": chosen_serial,
        "native_region": resolved["native_region"],
        "gender": rolled_gender,
        "primary_trait": rolled_trait,
        "coin_offering": offering,
        "wishes_granted_count": granted_count,
        "total_wishes": len(comparisons),
        "outcomes": outcomes,
    }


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
    """Backward-compatible wrapper rolling in the default region with an empty owned set."""
    return roll_wishing_bowl_adoption_in_region(
        region_id=DEFAULT_REGION_ID,
        owned_serials=set(),
        species=species,
        wished_primary=wished_primary,
        wished_secondary=wished_secondary,
        wished_tertiary=wished_tertiary,
        wished_collar=wished_collar,
        wished_gender=wished_gender,
        wished_primary_trait=wished_primary_trait,
        coin_offering=coin_offering,
        rng=rng,
    )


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
    """Validate a 5-axis pet selection and return its deterministic 8,888-catalog record.

    If a valid 5-axis wish falls in the small unsampled gap between 8,888 and 9,600,
    deterministically resolves to the closest indexed serial of that species.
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

    exact = _COMBOS_BY_TUPLE.get((sp_key, p_key, s_key, t_key, c_key))
    if exact is not None:
        return deepcopy(exact)

    # Deterministically snap to the highest-overlap indexed serial for this species
    best_rec: dict[str, Any] | None = None
    best_score = -1
    for sid in _COMBO_IDS_BY_SPECIES[sp_key]:
        rec = _COMBOS_BY_ID[sid]
        score = (
            (8 if rec["trait_primary"] == p_key else 0)
            + (4 if rec["trait_secondary"] == s_key else 0)
            + (2 if rec["trait_tertiary"] == t_key else 0)
            + (1 if rec["collar_color"] == c_key else 0)
        )
        if score > best_score:
            best_score = score
            best_rec = rec
    assert best_rec is not None
    return deepcopy(best_rec)


def resolve_by_combo_id(combo_id: int) -> dict[str, Any]:
    """Look up a full deterministic 1-of-1 companion record by serial/combo_id (1..8888)."""
    if isinstance(combo_id, bool) or not isinstance(combo_id, int):
        raise ValueError(f"combo_id must be an integer between 1 and {TOTAL_COMBINATIONS}.")
    if combo_id < 1 or combo_id > TOTAL_COMBINATIONS:
        raise ValueError(
            f"combo_id {combo_id} is out of range (must be between 1 and {TOTAL_COMBINATIONS})."
        )
    return deepcopy(_COMBOS_BY_ID[combo_id])


resolve_by_serial = resolve_by_combo_id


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
        "max_owned_pets": MAX_OWNED_PETS,
        "adoption_cooldown_days": ADOPTION_COOLDOWN_DAYS,
        "max_love_score": MAX_LOVE_SCORE,
        "love_xp_bonus_per_heart": LOVE_XP_BONUS_PER_HEART,
        "gift_expiry_hours": GIFT_EXPIRY_HOURS,
        "bonus_drop_batch_size": BONUS_DROP_BATCH_SIZE,
        "min_wishing_bowl_coins": MIN_WISHING_BOWL_COINS,
        "release_gratis_base_coins": RELEASE_GRATIS_BASE_COINS,
        "formula": "8,888 unique 1-of-1 companions across 12 species & 13 Landmark Sanctuaries (9x684 + 4x683)",
        "breakdown_by_species": deepcopy(_SPECIES_RANGES),
        "region_quotas": dict(_REGION_QUOTAS),
        "species": species_list,
        "colors": colors_list,
        "patterns": patterns_list,
        "accessories": accessories_list,
        "collar_colors": collars_list,
        "lucky_traits": [dict(item) for item in LUCKY_TRAITS],
        "age_stages": [dict(item) for item in AGE_STAGES],
        "avatar_options": deepcopy(AVATAR_OPTIONS),
        "networking_goals": list(NETWORKING_GOALS),
        "fortune_world_countries": [
            {**dict(item), "total_companions": _REGION_QUOTAS[item["id"]]}
            for item in FORTUNE_WORLD_COUNTRIES
        ],
        "wishing_board_categories": list(WISHING_BOARD_CATEGORIES),
        "fortune_board_categories": list(FORTUNE_BOARD_CATEGORIES),
        "traits": {
            "slot_labels": {
                "trait_primary": "Coat",
                "trait_secondary": "Pattern",
                "trait_tertiary": "Charm",
                "collar_color": "Collar",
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

    assert len(all_combos) == 8888, f"Expected 8888 combos, got {len(all_combos)}"
    assert all_combo_ids == set(range(1, 8889)), "catalog_serial set does not match 1..8888"
    assert len(all_codes) == 8888, f"Expected 8888 unique codes, got {len(all_codes)}"
    assert len(SPECIES_CATALOG) == 12, "Expected 12 species"
    assert len(LUCKY_TRAITS) == 8, "Expected 8 Lucky Traits"
    assert len(AGE_STAGES) == 5, "Expected 5 aging stages"
    assert len(FORTUNE_WORLD_COUNTRIES) == 13, "Expected 13 Fortune Places"

    region_counts = {rid: len(get_region_serials(rid)) for rid in VALID_PLAZA_IDS}
    assert sum(region_counts.values()) == 8888
    assert sorted(region_counts.values()) == [683] * 4 + [684] * 9

    summary = get_catalog_summary()
    assert summary["total_combinations"] == 8888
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

    print("CATALOG OK: 8,888 unique 1-of-1 companions across 13 Fortune Places (9x684 + 4x683) verified.")
