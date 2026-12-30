"""Single source of truth for the Tama-Neko 2.0 realistic lucky pet catalog (3,600 combos).

Math breakdown (strictly enforced at import time):
    8 species x 6 coat colors x 3 patterns x 5 accessories x 5 collar colors
    = 8 x 450
    = 3,600 deterministic combinations (combo_id 1 .. 3600)

Species registry ranges:
    * cat      (Calico Cat)      : combo_id    1 ..  450
    * rabbit   (Lop Rabbit)      : combo_id  451 ..  900
    * shiba    (Shiba Inu)       : combo_id  901 .. 1350
    * dove     (White Dove)      : combo_id 1351 .. 1800
    * goldfish (Ryukin Goldfish) : combo_id 1801 .. 2250
    * tortoise (Star Tortoise)   : combo_id 2251 .. 2700
    * hamster  (Golden Hamster)  : combo_id 2701 .. 3150
    * hedgehog (Pygmy Hedgehog)  : combo_id 3151 .. 3600
"""

from __future__ import annotations

from copy import deepcopy
import random
from typing import Any, Optional

TOTAL_COMBINATIONS: int = 3600
MAX_PET_LEVEL: int = 88
DEFAULT_COLLAR_COLOR: str = "crimson_red"

# Ordered realistic species definitions so combo_id assignment is 100% deterministic.
SPECIES_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "id": "cat",
        "key": "cat",
        "name": "Calico Cat",
        "label": "Calico Cat",
        "code": "CAT",
        "tier": "standard",
        "active_period": "night",
        "accent_hex": "#E05A47",
        "origin": "Japanese Maneki-neko tradition (Edo-period shops and households)",
        "lucky_story": (
            "In Edo-period Japan, welcoming calico shop cats became beloved symbols of "
            "hospitality because warm, attentive hosts naturally attracted loyal visitors."
        ),
        "modern_meaning": (
            "Welcoming goodwill, attentive hospitality, and noticing everyday opportunities."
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
        "id": "rabbit",
        "key": "rabbit",
        "name": "Lop Rabbit",
        "label": "Lop Rabbit",
        "code": "RAB",
        "tier": "standard",
        "active_period": "night",
        "accent_hex": "#A87CE6",
        "origin": "East Asian & European household folklore celebrating nimble hares and rabbits",
        "lucky_story": (
            "Across both East Asia and Europe, rabbits earned a reputation for resourcefulness "
            "and renewal because they thrive by staying alert, gentle, and quick on their feet."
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
        "id": "shiba",
        "key": "shiba",
        "name": "Shiba Inu",
        "label": "Shiba Inu",
        "code": "SHB",
        "tier": "standard",
        "active_period": "day",
        "accent_hex": "#D98A3A",
        "origin": "Traditional Japanese companion and hearth-guardian breed",
        "lucky_story": (
            "Families across Japan treasured sturdy Shiba companions for their steady alertness, "
            "cleanliness, and steadfast loyalty through every season."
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
        "id": "dove",
        "key": "dove",
        "name": "White Dove",
        "label": "White Dove",
        "code": "DOV",
        "tier": "standard",
        "active_period": "day",
        "accent_hex": "#38BDF8",
        "origin": "Global cultural emblem of peace, homecoming, and trusted messages",
        "lucky_story": (
            "For centuries, doves symbolized safe return and welcome news because homing birds "
            "relied on calm bearings and clear skies to reach their destination."
        ),
        "modern_meaning": (
            "Peace of mind, welcome news, and clear, thoughtful communication."
        ),
        "sound_bank": [
            "*Coo~* (fluffs soft feathers and nods gently)",
            "*Coo-roo~* (tilts head curiously with a calm blink)",
            "*Flutter-flutter* (preens a neat wing feather)",
            "*Prr-coo~* (tucks feet warmly on its sunlit perch)",
            "*Soft flap* (hops lightly and settles comfortably nearby)",
            "*Hoo-coo~* (gazes out peacefully toward the open breeze)",
        ],
    },
    {
        "id": "goldfish",
        "key": "goldfish",
        "name": "Ryukin Goldfish",
        "label": "Ryukin Goldfish",
        "code": "GLD",
        "tier": "standard",
        "active_period": "day",
        "accent_hex": "#F97316",
        "origin": "Classic East Asian courtyard pond and household ornamental fish",
        "lucky_story": (
            "Goldfish became a cherished symbol of household surplus and calm stewardship "
            "because healthy ponds require clean water, patience, and balanced daily care."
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
        "id": "tortoise",
        "key": "tortoise",
        "name": "Star Tortoise",
        "label": "Star Tortoise",
        "code": "TRT",
        "tier": "standard",
        "active_period": "day",
        "accent_hex": "#16A34A",
        "origin": "Ancient Asian and Mediterranean symbol of endurance and long life",
        "lucky_story": (
            "Admired for outliving storms and rushing rivals alike, tortoises came to represent "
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
    {
        "id": "hamster",
        "key": "hamster",
        "name": "Golden Hamster",
        "label": "Golden Hamster",
        "code": "HAM",
        "tier": "standard",
        "active_period": "night",
        "accent_hex": "#EAB308",
        "origin": "Beloved household pocket companion known for clever gathering habits",
        "lucky_story": (
            "Golden hamsters naturally store seeds for tomorrow, making them an endearing modern "
            "emblem of smart saving, tidy preparation, and cozy resourcefulness."
        ),
        "modern_meaning": (
            "Resourcefulness, smart saving habits, and cozy everyday prosperity."
        ),
        "sound_bank": [
            "*Squeak!* (tucks cheeks neatly and wiggles tiny pink paws)",
            "*Chitter-chitter~* (grooms its whiskers briskly with both paws)",
            "*Scritch-scratch* (fluffs up a cozy corner of soft bedding)",
            "*Peep!* (pops head up alertly to say hello)",
            "*Nibble-nibble* (holds a sunflower seed carefully in both hands)",
            "*Squeak-sigh~* (flattens into a warm, content little loaf)",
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
        "accent_hex": "#8B5A3C",
        "origin": "European garden and cottage folklore honoring quiet garden guardians",
        "lucky_story": (
            "Gardeners across Europe welcomed hedgehogs as lucky homestead guests because they "
            "quietly protected crops from pests while keeping to gentle, peaceful routines."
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
)

# 6 realistic coat/scale/plumage color choices.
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
    {
        "key": "solid",
        "label": "Solid",
        "code": "SLD",
        "hex": "#C7B299",
    },
    {
        "key": "bicolor",
        "label": "Bicolor / Patches",
        "code": "BIC",
        "hex": "#FFFBF2",
    },
    {
        "key": "dappled",
        "label": "Tabby / Dappled",
        "code": "DPL",
        "hex": "#8C6849",
    },
)

# 5 realistic lucky accessory choices.
ACCESSORIES: tuple[dict[str, str], ...] = (
    {
        "key": "gold_bell",
        "label": "Gold Bell",
        "code": "GBL",
        "hex": "#F4C430",
        "accent_hex": "#B8860B",
    },
    {
        "key": "lucky_coin",
        "label": "Brass Coin Tag",
        "code": "BCN",
        "hex": "#D9A441",
        "accent_hex": "#8C6219",
    },
    {
        "key": "red_ribbon",
        "label": "Silk Ribbon Bow",
        "code": "RBN",
        "hex": "#D93B48",
        "accent_hex": "#FDE68A",
    },
    {
        "key": "lucky_knot",
        "label": "Woven Knot Charm",
        "code": "KNT",
        "hex": "#C83E3B",
        "accent_hex": "#F59E0B",
    },
    {
        "key": "clover_tag",
        "label": "Tiny Clover Tag",
        "code": "CLV",
        "hex": "#34A853",
        "accent_hex": "#B7E4C7",
    },
)

# 5 realistic collar / band color choices.
COLLAR_COLORS: tuple[dict[str, str], ...] = (
    {
        "key": "crimson_red",
        "label": "Crimson Red",
        "code": "RED",
        "hex": "#D9383A",
        "accent_hex": "#991B1B",
    },
    {
        "key": "imperial_gold",
        "label": "Imperial Gold",
        "code": "GLD",
        "hex": "#EAB308",
        "accent_hex": "#92400E",
    },
    {
        "key": "jade_green",
        "label": "Jade Green",
        "code": "JDE",
        "hex": "#16A34A",
        "accent_hex": "#14532D",
    },
    {
        "key": "royal_navy",
        "label": "Royal Navy",
        "code": "NVY",
        "hex": "#2563EB",
        "accent_hex": "#1E3A8A",
    },
    {
        "key": "blossom_pink",
        "label": "Blossom Pink",
        "code": "PNK",
        "hex": "#EC4899",
        "accent_hex": "#9D174D",
    },
)

# Grounded, friendly companion name suggestions exposed via GET /catalog/appearances.
SUGGESTED_NAMES: tuple[dict[str, str], ...] = (
    {"name": "Fuku", "meaning": "Good fortune and everyday blessings (Japanese)"},
    {"name": "Mochi", "meaning": "Sweet rice cake symbolizing warmth, coziness, and togetherness"},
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
_SPECIES_BY_KEY: dict[str, dict[str, Any]] = {
    entry["id"]: entry for entry in SPECIES_CATALOG
}
_VALID_PRIMARY_KEYS: tuple[str, ...] = tuple(item["key"] for item in COAT_COLORS)
_VALID_SECONDARY_KEYS: tuple[str, ...] = tuple(item["key"] for item in COAT_PATTERNS)
_VALID_TERTIARY_KEYS: tuple[str, ...] = tuple(item["key"] for item in ACCESSORIES)
_VALID_COLLAR_KEYS: tuple[str, ...] = tuple(item["key"] for item in COLLAR_COLORS)

_COMBOS_BY_ID: dict[int, dict[str, Any]] = {}
_COMBOS_BY_TUPLE: dict[tuple[str, str, str, str, str], dict[str, Any]] = {}
_COMBO_IDS_BY_SPECIES: dict[str, list[int]] = {}
_SPECIES_RANGES: dict[str, dict[str, Any]] = {}


def _build_catalog() -> None:
    """Build and strictly verify all 3,600 deterministic pet combinations."""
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
            "count": len(species_ids),
            "combo_id_start": start_id,
            "combo_id_end": end_id,
        }

    # Strict mathematical invariant checks at import time.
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
    """Return full species metadata (including sound_bank and cultural context)."""
    sp_key = _normalize_key(species, "species")
    if sp_key not in _SPECIES_BY_KEY:
        valid = ", ".join(_SPECIES_BY_KEY.keys())
        raise ValueError(f"Unknown species '{species}'. Valid options: {valid}.")
    return deepcopy(_SPECIES_BY_KEY[sp_key])


def validate_and_resolve_appearance(
    species: str,
    trait_primary: str,
    trait_secondary: str,
    trait_tertiary: str,
    collar_color: str = DEFAULT_COLLAR_COLOR,
) -> dict[str, Any]:
    """Validate a 5-axis pet selection and return its deterministic 3,600-combo record.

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
    """Look up a full deterministic appearance record by combo_id (1..3600)."""
    if isinstance(combo_id, bool) or not isinstance(combo_id, int):
        raise ValueError(f"combo_id must be an integer between 1 and {TOTAL_COMBINATIONS}.")
    if combo_id < 1 or combo_id > TOTAL_COMBINATIONS:
        raise ValueError(
            f"combo_id {combo_id} is out of range (must be between 1 and {TOTAL_COMBINATIONS})."
        )
    return deepcopy(_COMBOS_BY_ID[combo_id])


def random_appearance(species: Optional[str] = None) -> dict[str, Any]:
    """Pick a random valid appearance from all 3,600 combinations (or one species)."""
    if species is None:
        return resolve_by_combo_id(random.randint(1, TOTAL_COMBINATIONS))

    sp_key = _normalize_key(species, "species")
    if sp_key not in _COMBO_IDS_BY_SPECIES:
        raise ValueError(
            f"Unknown species '{species}'. Valid options: {', '.join(_SPECIES_BY_KEY.keys())}."
        )
    return resolve_by_combo_id(random.choice(_COMBO_IDS_BY_SPECIES[sp_key]))


def list_all_combinations() -> list[dict[str, Any]]:
    """Return a copy of all 3,600 appearance records ordered by combo_id."""
    return [deepcopy(_COMBOS_BY_ID[cid]) for cid in range(1, TOTAL_COMBINATIONS + 1)]


def get_catalog_summary() -> dict[str, Any]:
    """Return JSON-serializable catalog metadata, 8 species stories, swatches, and names."""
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
        "formula": "8 species x 6 coat colors x 3 patterns x 5 accessories x 5 collar colors = 3,600",
        "breakdown_by_species": deepcopy(_SPECIES_RANGES),
        "species": species_list,
        "colors": colors_list,
        "patterns": patterns_list,
        "accessories": accessories_list,
        "collar_colors": collars_list,
        # Nested structure mirroring trait slot names for convenient frontend form binding.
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

    assert len(all_combos) == 3600, f"Expected 3600 combos, got {len(all_combos)}"
    assert all_combo_ids == set(range(1, 3601)), "combo_id set does not match 1..3600"
    assert len(all_codes) == 3600, f"Expected 3600 unique codes, got {len(all_codes)}"
    assert len(SUGGESTED_NAMES) >= 12, "Expected at least 12 suggested names"

    expected_ranges = {
        "cat": (1, 450),
        "rabbit": (451, 900),
        "shiba": (901, 1350),
        "dove": (1351, 1800),
        "goldfish": (1801, 2250),
        "tortoise": (2251, 2700),
        "hamster": (2701, 3150),
        "hedgehog": (3151, 3600),
    }
    summary = get_catalog_summary()
    assert summary["total_combinations"] == 3600
    assert summary["max_level"] == 88
    for sp_id, (exp_start, exp_end) in expected_ranges.items():
        info = summary["breakdown_by_species"][sp_id]
        assert info["combo_id_start"] == exp_start, f"{sp_id} start mismatch"
        assert info["combo_id_end"] == exp_end, f"{sp_id} end mismatch"

    # Verify round-trip resolution across all 3,600 combinations.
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

    print("CATALOG OK: 3600 unique realistic pet combinations verified.")
