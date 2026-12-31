/**
 * Tama-Neko 2: Kounkaie — 8,888 Unique 1-of-1 Companion Catalog, 13 Regions & Travel Client
 *
 * Mirrors `backend/catalog.py` 1-to-1:
 *   - Exactly 8,888 unique numbered companions (#0001..#8888) across 12 species
 *     (8 species x 741 + 4 species x 740 = 8,888), uniformly sampled from
 *     8 coats x 4 patterns x 5 charms x 5 collars = 800 per species.
 *   - Proportionately split across all 13 Fortune Places via `(serial - 1) % 13`:
 *     9 regions x 684 + 4 regions x 683 = 8,888 exact!
 *   - Haversine distance travel fare & Homecoming discount + Release Gratis Golden Coins.
 */

(function attachCatalogClient(global) {
  "use strict";

  const TOTAL_COMBINATIONS = 8888;
  const MAX_PET_LEVEL = 88;
  const MAX_TRAIT_LEVEL = 30;
  const TRAIT_XP_PER_LEVEL = 30;
  const MAX_OWNED_PETS = 8;
  const ADOPTION_COOLDOWN_DAYS = 8;
  const MAX_LOVE_SCORE = 8.0;
  const DEFAULT_LOVE_SCORE = 1.0;
  const LOVE_XP_BONUS_PER_HEART = 0.05;
  const GIFT_EXPIRY_HOURS = 48;
  const BONUS_DROP_BATCH_SIZE = 88;
  const DEFAULT_COLLAR_COLOR = "crimson_red";
  const DEFAULT_REGION_ID = "titiwangsa_range";
  const MIN_WISHING_BOWL_COINS = 33;
  const RELEASE_GRATIS_BASE_COINS = 20;

  const FALLBACK_SPECIES = [
    {
      id: "cat",
      key: "cat",
      name: "Calico Maneki Cat",
      label: "Calico Maneki Cat",
      code: "CAT",
      tier: "standard",
      active_period: "balanced",
      region: "Mount Fuji",
      accent_hex: "#E05A47",
      origin: "Classic beckoning shrine shop cat of the Snowpeak foothills",
      lucky_story:
        "Beloved along cedar-lined mountain trails and cozy corner teahouses for welcoming good friends and happy surprises.",
      modern_meaning:
        "Warm, welcoming, and always waving good luck your way—day or night.",
      count: 741,
      combo_id_start: 1,
      combo_id_end: 741,
    },
    {
      id: "oyen",
      key: "oyen",
      name: 'Orange Tabby "Oyen"',
      label: 'Orange Tabby "Oyen"',
      code: "OYN",
      tier: "standard",
      active_period: "day",
      region: "Titiwangsa Range",
      accent_hex: "#F97316",
      origin: "Beloved sunny ginger tabby of misty highland cafés",
      lucky_story:
        "Famous for strolling into any room like it owns the place, Oyen brings fearless cheer wherever it naps.",
      modern_meaning:
        "Bold, cheeky, and always first to chase a good omen.",
      count: 741,
      combo_id_start: 742,
      combo_id_end: 1482,
    },
    {
      id: "scottish_fold",
      key: "scottish_fold",
      name: "Scottish Fold",
      label: "Scottish Fold",
      code: "SCF",
      tier: "standard",
      active_period: "night",
      region: "Hallasan Mountain",
      accent_hex: "#8B5CF6",
      origin: "Cozy owl-eared indoor cat of quiet wildflower-ridge cottages",
      lucky_story:
        "With its round owl face and softly folded ears, it turns quiet evenings into peaceful company.",
      modern_meaning:
        "Soft-spoken, round-eyed, and pure calm for quiet nights.",
      count: 741,
      combo_id_start: 1483,
      combo_id_end: 2223,
    },
    {
      id: "shiba",
      key: "shiba",
      name: "Shiba Inu",
      label: "Shiba Inu",
      code: "SHB",
      tier: "standard",
      active_period: "day",
      region: "Mount Fuji",
      accent_hex: "#D98A3A",
      origin: "Loyal highland-trail companion with a signature curled tail",
      lucky_story:
        "Treasured for tidy habits, bright alertness, and sticking by your side through every season.",
      modern_meaning:
        "Loyal, proud, and always cheering on your daily wins.",
      count: 741,
      combo_id_start: 2224,
      combo_id_end: 2964,
    },
    {
      id: "corgi",
      key: "corgi",
      name: "Pembroke Corgi",
      label: "Pembroke Corgi",
      code: "CRG",
      tier: "standard",
      active_period: "day",
      region: "Sun Moon Lake",
      accent_hex: "#EA580C",
      origin: "Big-hearted little loaf beloved along sunlit alpine lake paths",
      lucky_story:
        "Short legs, endless bounce—Corgis are tiny hype-captains who brighten every walk.",
      modern_meaning:
        "Upbeat, bouncy, and guaranteed to lift the mood of any room.",
      count: 741,
      combo_id_start: 2965,
      combo_id_end: 3705,
    },
    {
      id: "pomeranian",
      key: "pomeranian",
      name: "Pomeranian",
      label: "Pomeranian",
      code: "POM",
      tier: "standard",
      active_period: "day",
      region: "Victoria Harbour",
      accent_hex: "#F59E0B",
      origin: "Fluffy cloud-maned pocket pup of glowing waterfront promenades",
      lucky_story:
        "Tiny fluffball, massive personality—famous for sparkling charm and happy twirls.",
      modern_meaning:
        "Fluffy, chatty, and overflowing with sunny confidence.",
      count: 741,
      combo_id_start: 3706,
      combo_id_end: 4446,
    },
    {
      id: "arowana",
      key: "arowana",
      name: "Golden Arowana",
      label: "Golden Arowana",
      code: "ARW",
      tier: "standard",
      active_period: "day",
      region: "Titiwangsa Range",
      accent_hex: "#D97706",
      origin: "Golden river swimmer prized for shimmering scales and poise",
      lucky_story:
        "Gliding smoothly through crystal mountain waters, the Arowana is a classic emblem of steady fortune.",
      modern_meaning:
        "Graceful, sharp-eyed, and a shimmering sign of good timing.",
      count: 741,
      combo_id_start: 4447,
      combo_id_end: 5187,
    },
    {
      id: "goldfish",
      key: "goldfish",
      name: "Koi / Ryukin Goldfish",
      label: "Koi / Ryukin Goldfish",
      code: "GLD",
      tier: "standard",
      active_period: "day",
      region: "Li River Karsts",
      accent_hex: "#EF4444",
      origin: "Classic jade-pond Koi and flowing-tail Ryukin beneath limestone peaks",
      lucky_story:
        "Flourishing ponds reward gentle daily care—making Koi timeless symbols of calm abundance.",
      modern_meaning:
        "Serene, graceful, and bringing steady good flow to busy days.",
      count: 741,
      combo_id_start: 5188,
      combo_id_end: 5928,
    },
    {
      id: "sugar_glider",
      key: "sugar_glider",
      name: "Sugar Glider",
      label: "Sugar Glider",
      code: "SGL",
      tier: "standard",
      active_period: "night",
      region: "Mount Bromo",
      accent_hex: "#6366F1",
      origin: "Wide-eyed twilight pocket glider of warm caldera cloud forests",
      lucky_story:
        "Fearlessly gliding from branch to branch after sunset, it celebrates playful leaps and close bonds.",
      modern_meaning:
        "Curious, cuddly, and brave enough to take playful leaps.",
      count: 740,
      combo_id_start: 5929,
      combo_id_end: 6668,
    },
    {
      id: "hedgehog",
      key: "hedgehog",
      name: "Pygmy Hedgehog",
      label: "Pygmy Hedgehog",
      code: "HDG",
      tier: "standard",
      active_period: "night",
      region: "Doi Inthanon",
      accent_hex: "#8B5A3C",
      origin: "Gentle twilight pocket friend of misty summit cloud forests",
      lucky_story:
        "A tiny evening guardian that reminds you a soft heart can keep sturdy boundaries too.",
      modern_meaning:
        "Cozy, self-reliant, and quietly guarding your peace.",
      count: 740,
      combo_id_start: 6669,
      combo_id_end: 7408,
    },
    {
      id: "rabbit",
      key: "rabbit",
      name: "Lop Rabbit",
      label: "Lop Rabbit",
      code: "RAB",
      tier: "standard",
      active_period: "night",
      region: "Sun Moon Lake",
      accent_hex: "#A87CE6",
      origin: "Velvety Moon Rabbit companion of lantern-lit crescent waters",
      lucky_story:
        "Honored during lantern-lit moon festivals as a gentle symbol of renewal and sweet beginnings.",
      modern_meaning:
        "Gentle, nimble, and always ready for a fresh start.",
      count: 740,
      combo_id_start: 7409,
      combo_id_end: 8148,
    },
    {
      id: "tortoise",
      key: "tortoise",
      name: "Star Tortoise",
      label: "Star Tortoise",
      code: "TRT",
      tier: "standard",
      active_period: "day",
      region: "Tonle Sap Lake",
      accent_hex: "#16A34A",
      origin: "Star-shelled companion of calm mirror-still lotus waters",
      lucky_story:
        "Never rushed and never rattled—proof that slow, happy steps still go the farthest.",
      modern_meaning:
        "Unhurried, wise, and steady through every season.",
      count: 740,
      combo_id_start: 8149,
      combo_id_end: 8888,
    },
  ];

  const LEGACY_SPECIES_MAP = {
    dove: {
      id: "dove",
      key: "dove",
      name: "White Dove",
      label: "White Dove",
      code: "DOV",
      active_period: "day",
      region: "Marina Bay",
      origin: "Classic waterfront companion symbolizing peace and clear communication",
      lucky_story: "A cherished classic companion bringing calm skies.",
      modern_meaning: "Peaceful, clear-headed, and bearing welcome news.",
    },
    hamster: {
      id: "hamster",
      key: "hamster",
      name: "Golden Hamster",
      label: "Golden Hamster",
      code: "HAM",
      active_period: "night",
      region: "Ha Long Bay",
      origin: "Classic pocket companion symbolizing cozy thrift and preparation",
      lucky_story: "A cherished classic pocket friend with cozy, thrifty charm.",
      modern_meaning: "Clever, cozy, and always tucking away little wins.",
    },
  };

  const FALLBACK_COLORS = [
    { key: "ivory_cream", label: "Ivory Cream", code: "IVR", hex: "#F6F0E4", shadow_hex: "#DDD2BC", highlight_hex: "#FFFDF9", stroke_hex: "#6B5D4D" },
    { key: "warm_ginger", label: "Warm Ginger", code: "GNG", hex: "#DF8B42", shadow_hex: "#B66524", highlight_hex: "#F7B97E", stroke_hex: "#683812" },
    { key: "chestnut_brown", label: "Chestnut Brown", code: "CHS", hex: "#8B5A3C", shadow_hex: "#633C25", highlight_hex: "#B58262", stroke_hex: "#3F2415" },
    { key: "slate_black", label: "Charcoal Black", code: "BLK", hex: "#343844", shadow_hex: "#1F222B", highlight_hex: "#565C6E", stroke_hex: "#16181F" },
    { key: "silver_grey", label: "Soft Silver Grey", code: "SLV", hex: "#B7BFC9", shadow_hex: "#8E98A6", highlight_hex: "#DCE2E9", stroke_hex: "#4B5461" },
    { key: "golden_honey", label: "Golden Honey", code: "HNY", hex: "#E8B84B", shadow_hex: "#C49123", highlight_hex: "#FCE091", stroke_hex: "#6B4C0E" },
    { key: "cinnamon_fawn", label: "Cinnamon Fawn", code: "CNM", hex: "#C98E63", shadow_hex: "#9E6841", highlight_hex: "#E7BC9B", stroke_hex: "#5B3820" },
    { key: "pearl_mist", label: "Pearl Mist", code: "PRL", hex: "#E8EFF5", shadow_hex: "#C5D2DF", highlight_hex: "#FFFFFF", stroke_hex: "#5B6877" },
  ];

  const FALLBACK_PATTERNS = [
    { key: "solid", label: "Solid", code: "SLD", hex: "#C7B299" },
    { key: "bicolor", label: "Bicolor / Patches", code: "BIC", hex: "#FFFBF2" },
    { key: "dappled", label: "Tabby / Dappled", code: "DPL", hex: "#8C6849" },
    { key: "tuxedo", label: "Tuxedo / Frost", code: "TXD", hex: "#475569" },
  ];

  const FALLBACK_ACCESSORIES = [
    { key: "gold_bell", label: "Gold Bell", code: "GBL", hex: "#F4C430", accent_hex: "#B8860B" },
    { key: "lucky_coin", label: "Brass Coin Tag", code: "BCN", hex: "#D9A441", accent_hex: "#8C6219" },
    { key: "red_ribbon", label: "Silk Ribbon Bow", code: "RBN", hex: "#D93B48", accent_hex: "#FDE68A" },
    { key: "lucky_knot", label: "Woven Knot Charm", code: "KNT", hex: "#C83E3B", accent_hex: "#F59E0B" },
    { key: "clover_tag", label: "Tiny Clover Tag", code: "CLV", hex: "#34A853", accent_hex: "#B7E4C7" },
  ];

  const FALLBACK_COLLARS = [
    { key: "crimson_red", label: "Crimson Red", code: "RED", hex: "#D9383A", accent_hex: "#991B1B" },
    { key: "imperial_gold", label: "Imperial Gold", code: "GLD", hex: "#EAB308", accent_hex: "#92400E" },
    { key: "jade_green", label: "Jade Green", code: "JDE", hex: "#16A34A", accent_hex: "#14532D" },
    { key: "royal_navy", label: "Royal Navy", code: "NVY", hex: "#2563EB", accent_hex: "#1E3A8A" },
    { key: "blossom_pink", label: "Blossom Pink", code: "PNK", hex: "#EC4899", accent_hex: "#9D174D" },
  ];

  const FALLBACK_LUCKY_TRAITS = [
    { key: "Prosperous", label: "Prosperous", icon: "🪙", color: "#D97706", summary: "Steady abundance & resourceful habits" },
    { key: "Playful", label: "Playful", icon: "🎈", color: "#EA580C", summary: "Lighthearted energy & joyful sparks" },
    { key: "Loyal", label: "Loyal", icon: "🛡️", color: "#2563EB", summary: "Faithful presence & dependable trust" },
    { key: "Gentle", label: "Gentle", icon: "🌿", color: "#16A34A", summary: "Warm kindness & soothing patience" },
    { key: "Curious", label: "Curious", icon: "🔎", color: "#7C3AED", summary: "Alert observation & fresh discoveries" },
    { key: "Bold", label: "Bold", icon: "⚡", color: "#DC2626", summary: "Courageous first steps & upbeat grit" },
    { key: "Wise", label: "Wise", icon: "📖", color: "#0284C7", summary: "Clear perspective & calm judgment" },
    { key: "Charming", label: "Charming", icon: "✨", color: "#DB2777", summary: "Magnetic warmth & effortless rapport" },
  ];

  const FALLBACK_AGE_STAGES = [
    { key: "infant", label: "Infant", weeks_label: "Weeks 0–2", min_days: 0, max_days: 13, description: "Tiny newborn proportions with big sparkling eyes" },
    { key: "kid", label: "Kid", weeks_label: "Weeks 2–5", min_days: 14, max_days: 34, description: "Playful compact proportions and bright rosy cheeks" },
    { key: "teen", label: "Teen", weeks_label: "Weeks 5–8", min_days: 35, max_days: 55, description: "Taller, lively stance full of growing curiosity" },
    { key: "rookie", label: "Rookie", weeks_label: "Weeks 8–14", min_days: 56, max_days: 97, description: "Near full size with a subtle lucky aura" },
    { key: "mature", label: "Mature", weeks_label: "Week 14+", min_days: 98, max_days: null, description: "Full final proportions with radiant charm sheen" },
  ];

  const FALLBACK_AVATAR_OPTIONS = {
    gender: [
      { key: "female", label: "Female ♀" },
      { key: "male", label: "Male ♂" },
    ],
    skinTone: [
      { key: "porcelain", label: "Porcelain Ivory", hex: "#FDE8D7", shadow_hex: "#EAC4A9", highlight_hex: "#FFF5EC" },
      { key: "warm_peach", label: "Warm Peach", hex: "#F6CFAF", shadow_hex: "#DDA47D", highlight_hex: "#FFE4CE" },
      { key: "golden_tan", label: "Golden Tan", hex: "#DFAD7C", shadow_hex: "#BE8550", highlight_hex: "#F1C89E" },
      { key: "caramel", label: "Caramel Bronze", hex: "#B5794C", shadow_hex: "#8F562E", highlight_hex: "#CF956A" },
      { key: "espresso", label: "Deep Espresso", hex: "#7A4B31", shadow_hex: "#57311D", highlight_hex: "#966144" },
    ],
    eyewear: [
      { key: "none", label: "None" },
      { key: "retro_round", label: "Retro Round Glasses" },
      { key: "clear_frames", label: "Cute Clear Frames" },
      { key: "wire_rim", label: "Stylish Wire-Rim" },
      { key: "half_rim", label: "Half-Rim Browline" },
      { key: "tinted_shades", label: "Cool Tinted Shades" },
    ],
    byGender: {
      male: {
        hairstyle: [
          { key: "comma_hair", label: "Soft Comma Hair" },
          { key: "wolf_cut", label: "Fluffy Wolf Cut" },
          { key: "curtain_bangs", label: "Textured Curtain Bangs" },
          { key: "side_swept_crop", label: "Handsome Side-Swept Crop" },
          { key: "messy_shaggy", label: "Cute Messy Shaggy" },
          { key: "quiff_undercut", label: "Neat Quiff Undercut" },
        ],
        hairColor: [
          { key: "espresso_black", label: "Espresso Black", hex: "#2C2729", shadow_hex: "#1A1618", highlight_hex: "#554D52" },
          { key: "warm_chestnut", label: "Warm Chestnut", hex: "#6E422C", shadow_hex: "#4D2B1B", highlight_hex: "#9B674B" },
          { key: "ash_mocha", label: "Ash Mocha", hex: "#6A5A52", shadow_hex: "#4B3E38", highlight_hex: "#96847B" },
          { key: "silver_slate", label: "Soft Silver Slate", hex: "#8F9AA8", shadow_hex: "#647080", highlight_hex: "#C3CCD6" },
          { key: "honey_brown", label: "Honey Brown", hex: "#A5703E", shadow_hex: "#7B4E24", highlight_hex: "#D09D68" },
          { key: "midnight_navy", label: "Midnight Navy", hex: "#283655", shadow_hex: "#182238", highlight_hex: "#4B608C" },
        ],
        attire: [
          { key: "varsity_jacket", label: "Lucky Varsity Jacket" },
          { key: "smart_blazer", label: "Smart Casual Blazer" },
          { key: "knit_overshirt", label: "Cozy Knit Overshirt" },
          { key: "zip_hoodie", label: "Streetwear Zip Hoodie" },
          { key: "batik_shirt", label: "Modern Heritage Batik Shirt" },
          { key: "cardigan_vest", label: "Preppy Cardigan Vest" },
        ],
        attireColor: [
          { key: "royal_navy", label: "Royal Navy", hex: "#264273", shadow_hex: "#1A2F54", accent_hex: "#F6C85F" },
          { key: "forest_sage", label: "Forest Sage", hex: "#3B7A5D", shadow_hex: "#285741", accent_hex: "#FDE68A" },
          { key: "imperial_gold", label: "Imperial Gold", hex: "#D99B26", shadow_hex: "#AA7514", accent_hex: "#FFF8E7" },
          { key: "charcoal_slate", label: "Charcoal Slate", hex: "#475569", shadow_hex: "#2E3847", accent_hex: "#E2E8F0" },
          { key: "terracotta_brick", label: "Terracotta Brick", hex: "#C45B3F", shadow_hex: "#963E28", accent_hex: "#FDE8D0" },
          { key: "crisp_cream", label: "Crisp Cream", hex: "#EFE6D4", shadow_hex: "#D5C7AE", accent_hex: "#2D4A6E" },
        ],
        headgear: [
          { key: "none", label: "None" },
          { key: "neko_ears", label: "Neko Cat Ears" },
          { key: "sanctuary_cap", label: "Sanctuary Cap" },
          { key: "lucky_scarf", label: "Lucky Scarf" },
          { key: "sporty_bandana", label: "Sporty Bandana" },
          { key: "fisherman_beanie", label: "Cozy Fisherman Beanie" },
        ],
      },
      female: {
        hairstyle: [
          { key: "airy_long", label: "Airy Layered Long" },
          { key: "wavy_bob", label: "Fluffy Wavy Bob" },
          { key: "half_up_ribbon", label: "Half-Up Ribbon Waves" },
          { key: "high_twin_tails", label: "Cute High Twin Tails" },
          { key: "korean_lob", label: "Pretty Layered Lob" },
          { key: "braided_ponytail", label: "Side-Swept Braided Ponytail" },
        ],
        hairColor: [
          { key: "cocoa_black", label: "Soft Cocoa Black", hex: "#332B2E", shadow_hex: "#1F191C", highlight_hex: "#61555A" },
          { key: "caramel_milk_tea", label: "Caramel Milk Tea", hex: "#B68356", shadow_hex: "#8C5E36", highlight_hex: "#DFB388" },
          { key: "rose_brown", label: "Rose Brown", hex: "#8E545A", shadow_hex: "#65353B", highlight_hex: "#BE8288" },
          { key: "honey_gold", label: "Honey Gold", hex: "#D5A353", shadow_hex: "#A87A30", highlight_hex: "#F5CE86" },
          { key: "lavender_ash", label: "Lavender Ash", hex: "#8C82A6", shadow_hex: "#645B7D", highlight_hex: "#BDB4D4" },
          { key: "berry_plum", label: "Berry Plum", hex: "#6B3654", shadow_hex: "#482037", highlight_hex: "#9C5D82" },
        ],
        attire: [
          { key: "academy_cardigan", label: "Kawaii Academy Cardigan" },
          { key: "cropped_hoodie", label: "Pastel Cropped Hoodie" },
          { key: "puff_blouse", label: "Puff-Sleeve Sanctuary Blouse" },
          { key: "tailored_blazer", label: "Chic Tailored Blazer" },
          { key: "kebaya_batik", label: "Modern Heritage Kebaya/Batik" },
          { key: "sweater_vest", label: "Cute Knit Sweater Vest" },
        ],
        attireColor: [
          { key: "blossom_pink", label: "Blossom Pink", hex: "#F28FB0", shadow_hex: "#D6678D", accent_hex: "#FFFDF7" },
          { key: "buttercream_gold", label: "Buttercream Gold", hex: "#F2C96B", shadow_hex: "#D4A440", accent_hex: "#FFFBEB" },
          { key: "sage_mint", label: "Sage Mint", hex: "#7BC4A4", shadow_hex: "#529C7D", accent_hex: "#FFFDF7" },
          { key: "sky_lavender", label: "Sky Lavender", hex: "#A59CE3", shadow_hex: "#7D73C4", accent_hex: "#FEF3C7" },
          { key: "crimson_berry", label: "Crimson Berry", hex: "#C94563", shadow_hex: "#9B2B45", accent_hex: "#FDE68A" },
          { key: "ivory_pearl", label: "Ivory Pearl", hex: "#F5EFE3", shadow_hex: "#DDD2BF", accent_hex: "#E07A96" },
        ],
        headgear: [
          { key: "none", label: "None" },
          { key: "neko_ears", label: "Neko Cat Ears" },
          { key: "sanctuary_beret", label: "Sanctuary Beret" },
          { key: "blossom_clip", label: "Blossom Hair Clip / Bow" },
          { key: "lucky_scarf", label: "Lucky Scarf" },
          { key: "pastel_beanie", label: "Pastel Knit Beanie" },
        ],
      },
    },
  };

  const FALLBACK_NETWORKING_GOALS = [
    "Job Opportunities",
    "Business / Startup",
    "Friendship",
    "Mentorship",
    "Good Vibes Only",
  ];

  const FALLBACK_COUNTRIES = [
    { id: "titiwangsa_range", code: "TWR", name: "Titiwangsa Range", landmark: "Titiwangsa Range", sanctuary_name: "Highland Mist Sanctuary", hub: "Highland Mist Sanctuary", vibe: "Misty forest mountain spine", ambience: "Cool mossy ridgelines, drifting clouds, and cozy lantern-lit highland trails.", icon: "⛰️", flag: "⛰️", x: 28, y: 72, lat: 4.65, lng: 101.35, total_companions: 684, accent_hex: "#10B981" },
    { id: "marina_bay", code: "MBY", name: "Marina Bay", landmark: "Marina Bay", sanctuary_name: "Harbor Light Pavilion", hub: "Harbor Light Pavilion", vibe: "Calm waterfront & glowing skyline", ambience: "Breezy sunlit boardwalks, shimmering reflections, and sparkling evening lights.", icon: "🌊", flag: "🌊", x: 36, y: 81, lat: 1.2834, lng: 103.8607, total_companions: 684, accent_hex: "#0EA5E9" },
    { id: "mount_fuji", code: "MFJ", name: "Mount Fuji", landmark: "Mount Fuji", sanctuary_name: "Snowpeak Lucky Shrine", hub: "Snowpeak Lucky Shrine", vibe: "Symmetrical snow-capped peak", ambience: "Crisp mountain air, cedar shrines, and a serene snow-crowned horizon.", icon: "🗻", flag: "🗻", x: 87, y: 29, lat: 35.3606, lng: 138.7274, total_companions: 684, accent_hex: "#EC4899" },
    { id: "doi_inthanon", code: "DIN", name: "Doi Inthanon", landmark: "Doi Inthanon", sanctuary_name: "Cloudcrest Haven", hub: "Cloudcrest Haven", vibe: "Cloud-forest summit & waterfalls", ambience: "Fern-draped waterfalls, golden summit pagodas, and gentle mountain mist.", icon: "🌿", flag: "🌿", x: 22, y: 49, lat: 18.5880, lng: 98.4867, total_companions: 684, accent_hex: "#22C55E" },
    { id: "mount_bromo", code: "MBR", name: "Mount Bromo", landmark: "Mount Bromo", sanctuary_name: "Sunrise Caldera Lodge", hub: "Sunrise Caldera Lodge", vibe: "Golden sunrise over volcanic caldera", ambience: "Amber dawn skies above a vast sea of silver clouds and quiet highland ridges.", icon: "🌋", flag: "🌋", x: 49, y: 89, lat: -7.9425, lng: 112.9530, total_companions: 684, accent_hex: "#F97316" },
    { id: "ha_long_bay", code: "HLB", name: "Ha Long Bay", landmark: "Ha Long Bay", sanctuary_name: "Emerald Karst Refuge", hub: "Emerald Karst Refuge", vibe: "Emerald waters & limestone karsts", ambience: "Still jade waters weaving quietly around towering mossy limestone pillars.", icon: "🏝️", flag: "🏝️", x: 45, y: 47, lat: 20.9101, lng: 107.1839, total_companions: 684, accent_hex: "#14B8A6" },
    { id: "mayon_volcano", code: "MYV", name: "Mayon Volcano", landmark: "Mayon Volcano", sanctuary_name: "Twin-Peak Hearth", hub: "Twin-Peak Hearth", vibe: "Perfect volcanic cone above green plains", ambience: "Sweeping emerald meadows leading up to a graceful symmetrical peak.", icon: "🔥", flag: "🔥", x: 69, y: 64, lat: 13.2548, lng: 123.6861, total_companions: 684, accent_hex: "#EF4444" },
    { id: "tonle_sap_lake", code: "TSL", name: "Tonle Sap Lake", landmark: "Tonle Sap Lake", sanctuary_name: "Mirror-Water Haven", hub: "Mirror-Water Haven", vibe: "Mirror-still inland lake", ambience: "Warm lotus-dotted reflections, floating timber decks, and peaceful sunsets.", icon: "🪷", flag: "🪷", x: 35, y: 60, lat: 12.8833, lng: 104.0667, total_companions: 684, accent_hex: "#8B5CF6" },
    { id: "kuang_si_falls", code: "KSF", name: "Kuang Si Falls", landmark: "Kuang Si Falls", sanctuary_name: "Turquoise Falls Sanctuary", hub: "Turquoise Falls Sanctuary", vibe: "Tiered milky-turquoise jungle pools", ambience: "Sun-dappled limestone terraces cascading into cool turquoise forest pools.", icon: "💧", flag: "💧", x: 33, y: 45, lat: 19.7494, lng: 101.9918, total_companions: 684, accent_hex: "#06B6D4" },
    { id: "li_river_karsts", code: "LRK", name: "Li River Karsts", landmark: "Li River Karsts", sanctuary_name: "Jade River Pavilion", hub: "Jade River Pavilion", vibe: "Jade river & painterly limestone peaks", ambience: "Bamboo rafts drifting slowly past misty ink-wash peaks and willow banks.", icon: "🏞️", flag: "🏞️", x: 49, y: 34, lat: 25.2736, lng: 110.2900, total_companions: 683, accent_hex: "#16A34A" },
    { id: "hallasan_mountain", code: "HLM", name: "Hallasan Mountain", landmark: "Hallasan Mountain", sanctuary_name: "Meadow Breeze Shrine", hub: "Meadow Breeze Shrine", vibe: "Volcanic island peak & wildflowers", ambience: "Breezy hillside blooms, stone trail markers, and wide sunlit island skies.", icon: "🌼", flag: "🌼", x: 73, y: 30, lat: 33.3617, lng: 126.5292, total_companions: 683, accent_hex: "#6366F1" },
    { id: "sun_moon_lake", code: "SML", name: "Sun Moon Lake", landmark: "Sun Moon Lake", sanctuary_name: "Crescent Basin Lodge", hub: "Crescent Basin Lodge", vibe: "Alpine sun-and-crescent basin", ambience: "Misty morning reflections, tea-scented breezes, and glowing lakeside lanterns.", icon: "🌙", flag: "🌙", x: 66, y: 44, lat: 23.8517, lng: 120.9159, total_companions: 683, accent_hex: "#F59E0B" },
    { id: "victoria_harbour", code: "VHB", name: "Victoria Harbour", landmark: "Victoria Harbour", sanctuary_name: "Evening Glow Pavilion", hub: "Evening Glow Pavilion", vibe: "Mountain-and-water glowing harbor", ambience: "Lantern-lit harbor piers framed by lush peaks and gentle starry waves.", icon: "🏮", flag: "🏮", x: 56, y: 44, lat: 22.2908, lng: 114.1733, total_companions: 683, accent_hex: "#DC2626" },
  ];

  const VALID_REGION_IDS = FALLBACK_COUNTRIES.map((c) => c.id);

  const FALLBACK_WISHING_CATEGORIES = [
    "Career",
    "Studies",
    "Health & Calm",
    "Family",
    "Personal Growth",
    "Good Vibes",
  ];

  const FALLBACK_FORTUNE_CATEGORIES = [
    "Job Lead",
    "Collaboration",
    "Mentorship",
    "Startup / Side Project",
    "Good News",
    "Practical Tip",
  ];

  const FALLBACK_SUGGESTED_NAMES = [
    { name: "Fuku", meaning: "Good fortune and cozy everyday blessings" },
    { name: "Oyen", meaning: "Cheerful nickname for sunny, fearless ginger companions" },
    { name: "Mochi", meaning: "Sweet rice cake evoking warmth, softness, and togetherness" },
    { name: "Huat", meaning: "Joyful wish for thriving energy and bright beginnings" },
    { name: "Kibo", meaning: "Hope and steady optimism for what comes next" },
    { name: "Sora", meaning: "Open sky, clear perspective, and fresh possibilities" },
    { name: "Hana", meaning: "Blossom; patient daily growth and simple joy" },
    { name: "Yuki", meaning: "Snowlight and kindness; calm clarity and gentle poise" },
    { name: "Kuro", meaning: "Deep charcoal; classic endearing name for dark-coated pets" },
    { name: "Meko", meaning: "Playful, warm companion nickname with gentle charm" },
    { name: "Ren", meaning: "Lotus; calm resilience and focus on busy days" },
    { name: "Tora", meaning: "Tiger; upbeat courage, energy, and determination" },
    { name: "Pip", meaning: "Small seed; humble starts that grow into big wins" },
    { name: "Clover", meaning: "Meadow leaf treasured for attentive curiosity and good timing" },
    { name: "Haru", meaning: "Springtime; renewal, curiosity, and fresh beginnings" },
    { name: "Koko", meaning: "Warmhearted; affectionate name evoking comfort at home" },
  ];

  const FALLBACK_CATALOG = {
    total_combinations: TOTAL_COMBINATIONS,
    max_level: MAX_PET_LEVEL,
    max_trait_level: MAX_TRAIT_LEVEL,
    trait_xp_per_level: TRAIT_XP_PER_LEVEL,
    min_wishing_bowl_coins: MIN_WISHING_BOWL_COINS,
    species: FALLBACK_SPECIES,
    colors: FALLBACK_COLORS,
    patterns: FALLBACK_PATTERNS,
    accessories: FALLBACK_ACCESSORIES,
    collar_colors: FALLBACK_COLLARS,
    lucky_traits: FALLBACK_LUCKY_TRAITS,
    age_stages: FALLBACK_AGE_STAGES,
    avatar_options: FALLBACK_AVATAR_OPTIONS,
    networking_goals: FALLBACK_NETWORKING_GOALS,
    fortune_world_countries: FALLBACK_COUNTRIES,
    traits: {
      slot_labels: {
        trait_primary: "Coat Color",
        trait_secondary: "Coat Pattern",
        trait_tertiary: "Lucky Charm",
        collar_color: "Collar / Band Color",
      },
      trait_primary: FALLBACK_COLORS,
      trait_secondary: FALLBACK_PATTERNS,
      trait_tertiary: FALLBACK_ACCESSORIES,
      collar_color: FALLBACK_COLLARS,
    },
    suggested_names: FALLBACK_SUGGESTED_NAMES,
  };

  let cachedCatalog = FALLBACK_CATALOG;
  let loadedFromApi = false;

  async function loadCatalog(apiBaseUrl) {
    try {
      const response = await fetch(`${apiBaseUrl}/catalog/appearances`, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`Catalog HTTP ${response.status}`);
      }
      const data = await response.json();
      if (data && Number(data.total_combinations) === TOTAL_COMBINATIONS && Array.isArray(data.species)) {
        cachedCatalog = data;
        loadedFromApi = true;
      }
    } catch (_err) {
      // Keep local fallback catalog matching backend/catalog.py 1-to-1
    }
    return cachedCatalog;
  }

  function getCatalog() {
    return cachedCatalog;
  }

  function isLoadedFromApi() {
    return loadedFromApi;
  }

  function getSpeciesList() {
    return Array.isArray(cachedCatalog.species) && cachedCatalog.species.length
      ? cachedCatalog.species
      : FALLBACK_SPECIES;
  }

  function getSpeciesInfo(speciesKey) {
    const norm = String(speciesKey || "").trim().toLowerCase();
    const found = getSpeciesList().find((sp) => (sp.id || sp.key) === norm);
    if (found) return found;
    if (LEGACY_SPECIES_MAP[norm]) return LEGACY_SPECIES_MAP[norm];
    return null;
  }

  function getColorsList() {
    return Array.isArray(cachedCatalog.colors) && cachedCatalog.colors.length
      ? cachedCatalog.colors
      : FALLBACK_COLORS;
  }

  function getPatternsList() {
    return Array.isArray(cachedCatalog.patterns) && cachedCatalog.patterns.length
      ? cachedCatalog.patterns
      : FALLBACK_PATTERNS;
  }

  function getAccessoriesList() {
    return Array.isArray(cachedCatalog.accessories) && cachedCatalog.accessories.length
      ? cachedCatalog.accessories
      : FALLBACK_ACCESSORIES;
  }

  function getCollarColorsList() {
    return Array.isArray(cachedCatalog.collar_colors) && cachedCatalog.collar_colors.length
      ? cachedCatalog.collar_colors
      : FALLBACK_COLLARS;
  }

  function getLuckyTraitsList() {
    return Array.isArray(cachedCatalog.lucky_traits) && cachedCatalog.lucky_traits.length
      ? cachedCatalog.lucky_traits
      : FALLBACK_LUCKY_TRAITS;
  }

  function getAgeStagesList() {
    return Array.isArray(cachedCatalog.age_stages) && cachedCatalog.age_stages.length
      ? cachedCatalog.age_stages
      : FALLBACK_AGE_STAGES;
  }

  function getAvatarOptions() {
    const apiOpts = cachedCatalog && cachedCatalog.avatar_options;
    if (apiOpts && apiOpts.byGender && apiOpts.byGender.male && apiOpts.byGender.female) {
      return apiOpts;
    }
    return FALLBACK_AVATAR_OPTIONS;
  }

  function getDefaultAvatarConfig(gender = "female") {
    const g = String(gender || "female").toLowerCase() === "male" ? "male" : "female";
    if (g === "male") {
      return {
        gender: "male",
        skinTone: "warm_peach",
        hairstyle: "comma_hair",
        hairColor: "espresso_black",
        attire: "varsity_jacket",
        attireColor: "royal_navy",
        eyewear: "none",
        headgear: "none",
      };
    }
    return {
      gender: "female",
      skinTone: "warm_peach",
      hairstyle: "airy_long",
      hairColor: "cocoa_black",
      attire: "academy_cardigan",
      attireColor: "blossom_pink",
      eyewear: "none",
      headgear: "none",
    };
  }

  function getAvatarOptionsForGender(gender = "female") {
    const opts = getAvatarOptions();
    const g = String(gender || "female").toLowerCase() === "male" ? "male" : "female";
    const gOpts = (opts.byGender && opts.byGender[g]) || FALLBACK_AVATAR_OPTIONS.byGender[g];
    return {
      gender: opts.gender || FALLBACK_AVATAR_OPTIONS.gender,
      skinTone: opts.skinTone || FALLBACK_AVATAR_OPTIONS.skinTone,
      eyewear: opts.eyewear || FALLBACK_AVATAR_OPTIONS.eyewear,
      hairstyle: gOpts.hairstyle,
      hairColor: gOpts.hairColor,
      attire: gOpts.attire,
      attireColor: gOpts.attireColor,
      headgear: gOpts.headgear,
    };
  }

  function getNetworkingGoals() {
    return Array.isArray(cachedCatalog.networking_goals) && cachedCatalog.networking_goals.length
      ? cachedCatalog.networking_goals
      : FALLBACK_NETWORKING_GOALS;
  }

  function getFortuneWorldCountries() {
    return Array.isArray(cachedCatalog.fortune_world_countries) && cachedCatalog.fortune_world_countries.length
      ? cachedCatalog.fortune_world_countries
      : FALLBACK_COUNTRIES;
  }

  function getPlazaById(plazaId) {
    const key = String(plazaId || "").trim().toLowerCase();
    return (
      getFortuneWorldCountries().find((c) => c.id === key || String(c.code || "").toLowerCase() === key) ||
      getFortuneWorldCountries()[0]
    );
  }

  function getWishingBoardCategories() {
    return Array.isArray(cachedCatalog.wishing_board_categories) && cachedCatalog.wishing_board_categories.length
      ? cachedCatalog.wishing_board_categories
      : FALLBACK_WISHING_CATEGORIES;
  }

  function getFortuneBoardCategories() {
    return Array.isArray(cachedCatalog.fortune_board_categories) && cachedCatalog.fortune_board_categories.length
      ? cachedCatalog.fortune_board_categories
      : FALLBACK_FORTUNE_CATEGORIES;
  }

  function getSuggestedNames() {
    return Array.isArray(cachedCatalog.suggested_names) && cachedCatalog.suggested_names.length
      ? cachedCatalog.suggested_names
      : FALLBACK_SUGGESTED_NAMES;
  }

  function getDefaultTraitsForSpecies(speciesKey) {
    const sp = String(speciesKey || "cat").trim().toLowerCase();
    // Pick charming species-fitting default wish swatches (user can change freely!)
    const presetMap = {
      oyen: { trait_primary: "warm_ginger", trait_secondary: "dappled", trait_tertiary: "gold_bell", collar_color: "crimson_red", primary_trait: "Bold" },
      arowana: { trait_primary: "golden_honey", trait_secondary: "solid", trait_tertiary: "lucky_coin", collar_color: "imperial_gold", primary_trait: "Prosperous" },
      scottish_fold: { trait_primary: "silver_grey", trait_secondary: "solid", trait_tertiary: "red_ribbon", collar_color: "blossom_pink", primary_trait: "Gentle" },
      corgi: { trait_primary: "warm_ginger", trait_secondary: "bicolor", trait_tertiary: "clover_tag", collar_color: "jade_green", primary_trait: "Playful" },
      pomeranian: { trait_primary: "golden_honey", trait_secondary: "solid", trait_tertiary: "red_ribbon", collar_color: "blossom_pink", primary_trait: "Charming" },
      sugar_glider: { trait_primary: "silver_grey", trait_secondary: "bicolor", trait_tertiary: "lucky_knot", collar_color: "royal_navy", primary_trait: "Curious" },
      tortoise: { trait_primary: "chestnut_brown", trait_secondary: "dappled", trait_tertiary: "clover_tag", collar_color: "jade_green", primary_trait: "Wise" },
    };
    const preset = presetMap[sp] || {};
    return {
      trait_primary: preset.trait_primary || getColorsList()[0].key,
      trait_secondary: preset.trait_secondary || getPatternsList()[0].key,
      trait_tertiary: preset.trait_tertiary || getAccessoriesList()[0].key,
      collar_color: preset.collar_color || DEFAULT_COLLAR_COLOR,
      primary_trait: preset.primary_trait || "Prosperous",
    };
  }

  function formatComboId(comboId) {
    const n = Number(comboId);
    if (!Number.isFinite(n) || n < 1) return "#0000";
    return `#${String(Math.trunc(n)).padStart(4, "0")}`;
  }

  // Build deterministic 8,888 catalog index mirroring backend/catalog.py 1-to-1
  let _builtIndexKey = "";
  let _combosById = new Map();
  let _combosByTuple = new Map();
  let _comboIdsBySpecies = new Map();
  let _comboIdsByRegion = new Map();
  let _comboIdsByRegionSpecies = new Map();

  function _ensureCatalogIndex() {
    const speciesList = getSpeciesList();
    const colors = getColorsList();
    const patterns = getPatternsList();
    const accessories = getAccessoriesList();
    const collars = getCollarColorsList();
    const countries = getFortuneWorldCountries();
    const sig = `${speciesList.length}:${colors.length}:${patterns.length}:${accessories.length}:${collars.length}:${countries.length}`;
    if (_builtIndexKey === sig && _combosById.size === TOTAL_COMBINATIONS) {
      return;
    }

    const byId = new Map();
    const byTuple = new Map();
    const bySpecies = new Map();
    const byRegion = new Map();
    const byRegionSpecies = new Map();
    const countryById = new Map();
    const regionIds = countries.map((c) => {
      countryById.set(c.id, c);
      byRegion.set(c.id, []);
      return c.id;
    });

    const allRaw = [];
    for (let p = 0; p < colors.length; p++) {
      for (let s = 0; s < patterns.length; s++) {
        for (let t = 0; t < accessories.length; t++) {
          for (let c = 0; c < collars.length; c++) {
            allRaw.push([colors[p], patterns[s], accessories[t], collars[c]]);
          }
        }
      }
    }

    const rawPerSpecies = allRaw.length; // 800
    const numSpecies = speciesList.length; // 12
    const basePerSpecies = Math.floor(TOTAL_COMBINATIONS / numSpecies); // 740
    const extraSpecies = TOTAL_COMBINATIONS % numSpecies; // 8

    let serial = 1;
    for (let spIdx = 0; spIdx < numSpecies; spIdx++) {
      const sp = speciesList[spIdx];
      const spId = sp.id || sp.key;
      const spName = sp.name || sp.label;
      const quota = basePerSpecies + (spIdx < extraSpecies ? 1 : 0);
      const spIds = [];

      for (let k = 0; k < quota; k++) {
        const rawIdx = Math.floor((k * rawPerSpecies) / quota);
        const [primary, secondary, tertiary, collar] = allRaw[rawIdx];
        const appearanceCode = `${sp.code}-${primary.code}-${secondary.code}-${tertiary.code}-${collar.code}`;
        const nativeRegion = regionIds[(serial - 1) % regionIds.length];
        const regMeta = countryById.get(nativeRegion) || countries[0];

        const record = {
          species: spId,
          tier: "standard",
          trait_primary: primary.key,
          trait_secondary: secondary.key,
          trait_tertiary: tertiary.key,
          collar_color: collar.key,
          combo_id: serial,
          catalog_serial: serial,
          native_region: nativeRegion,
          native_region_name: regMeta.name,
          native_region_landmark: regMeta.landmark,
          native_sanctuary_name: regMeta.sanctuary_name,
          native_region_flag: regMeta.icon || regMeta.flag,
          appearance_code: appearanceCode,
          labels: {
            species: spName,
            tier: "1-of-1",
            trait_primary: primary.label,
            trait_secondary: secondary.label,
            trait_tertiary: tertiary.label,
            collar_color: collar.label,
            native_region: `${regMeta.icon || regMeta.flag} ${regMeta.name} (${regMeta.sanctuary_name})`,
            summary: `${primary.label} ${secondary.label} ${spName} with ${tertiary.label} (${collar.label} Band)`,
          },
          colors: {
            primary_hex: primary.hex,
            shadow_hex: primary.shadow_hex,
            highlight_hex: primary.highlight_hex,
            stroke_hex: primary.stroke_hex,
            secondary_hex: secondary.hex,
            tertiary_hex: tertiary.hex,
            tertiary_accent_hex: tertiary.accent_hex,
            collar_hex: collar.hex,
            collar_accent_hex: collar.accent_hex,
            species_accent_hex: sp.accent_hex,
          },
          species_info: {
            id: spId,
            name: spName,
            active_period: sp.active_period,
            region: sp.region,
            origin: sp.origin,
            lucky_story: sp.lucky_story,
            modern_meaning: sp.modern_meaning,
          },
        };

        byId.set(serial, record);
        byTuple.set(`${spId}|${primary.key}|${secondary.key}|${tertiary.key}|${collar.key}`, record);
        spIds.push(serial);
        byRegion.get(nativeRegion).push(serial);
        const rsKey = `${nativeRegion}|${spId}`;
        if (!byRegionSpecies.has(rsKey)) byRegionSpecies.set(rsKey, []);
        byRegionSpecies.get(rsKey).push(serial);
        serial += 1;
      }
      bySpecies.set(spId, spIds);
    }

    _builtIndexKey = sig;
    _combosById = byId;
    _combosByTuple = byTuple;
    _comboIdsBySpecies = bySpecies;
    _comboIdsByRegion = byRegion;
    _comboIdsByRegionSpecies = byRegionSpecies;
  }

  function getNativeRegionForSerial(serialNum) {
    const n = Number(serialNum);
    if (!Number.isInteger(n) || n < 1 || n > TOTAL_COMBINATIONS) {
      return DEFAULT_REGION_ID;
    }
    const countries = getFortuneWorldCountries();
    const regionIds = countries.length === 13 ? countries.map((c) => c.id) : VALID_REGION_IDS;
    return regionIds[(n - 1) % regionIds.length];
  }

  function getRegionQuota(regionId) {
    _ensureCatalogIndex();
    const key = String(regionId || DEFAULT_REGION_ID).trim().toLowerCase();
    const list = _comboIdsByRegion.get(key);
    return list ? list.length : 684;
  }

  function getRegionSerials(regionId, speciesKey = null) {
    _ensureCatalogIndex();
    const regKey = String(regionId || DEFAULT_REGION_ID).trim().toLowerCase();
    if (!speciesKey) {
      return (_comboIdsByRegion.get(regKey) || []).slice();
    }
    const spKey = String(speciesKey).trim().toLowerCase();
    return (_comboIdsByRegionSpecies.get(`${regKey}|${spKey}`) || []).slice();
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371.0;
    const dPhi = toRad(lat2 - lat1);
    const dLam = toRad(lng2 - lng1);
    const a =
      Math.sin(dPhi / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLam / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    return R * c;
  }

  function computeTravelQuote(
    fromRegionId,
    toRegionId,
    homeRegionId = null,
    returnOpts = {}
  ) {
    const src = getPlazaById(fromRegionId || DEFAULT_REGION_ID);
    const dst = getPlazaById(toRegionId || DEFAULT_REGION_ID);
    const normHome = homeRegionId ? String(homeRegionId).trim().toLowerCase() : "";

    const rawWindowStart = returnOpts.homeReturnWindowStart || null;
    const rawCount = Number(returnOpts.homeReturnCount || 0);
    let windowExpired = true;
    let resetsAt = null;
    if (rawWindowStart) {
      const startMs = Date.parse(rawWindowStart);
      if (Number.isFinite(startMs)) {
        const elapsedMs = Date.now() - startMs;
        if (elapsedMs < 24 * 3600 * 1000) {
          windowExpired = false;
          resetsAt = new Date(startMs + 24 * 3600 * 1000).toISOString();
        }
      }
    }
    const activeReturns = windowExpired ? 0 : Math.max(0, rawCount);

    if (src.id === dst.id) {
      return {
        from_region: src.id,
        to_region: dst.id,
        distance_km: 0,
        base_fare: 0,
        fare: 0,
        is_homecoming: false,
        already_here: true,
        return_home_multiplier: 0,
        return_home_tier_label: "",
        active_home_returns_24h: activeReturns,
        home_window_resets_at: resetsAt,
      };
    }

    const distKm = Math.round(haversineKm(src.lat, src.lng, dst.lat, dst.lng));
    const baseFare = Math.max(12, Math.min(88, Math.round(10 + distKm / 68)));
    const isHomecoming = Boolean(normHome && dst.id === normHome);

    let multiplier = 1.0;
    let tierLabel = "";
    let fare = baseFare;
    if (isHomecoming) {
      if (activeReturns === 0) {
        multiplier = 0.0;
        tierLabel = "FREE (1st return home in 24h)";
        fare = 0;
      } else if (activeReturns === 1) {
        multiplier = 0.5;
        tierLabel = "50% Fare (2nd return home in 24h)";
        fare = Math.max(1, Math.round(baseFare * 0.5));
      } else if (activeReturns === 2) {
        multiplier = 0.8;
        tierLabel = "80% Fare (3rd return home in 24h)";
        fare = Math.max(1, Math.round(baseFare * 0.8));
      } else {
        multiplier = 1.0;
        tierLabel = "Standard Fare (4th+ return home in 24h)";
        fare = baseFare;
      }
    }

    return {
      from_region: src.id,
      to_region: dst.id,
      distance_km: distKm,
      base_fare: baseFare,
      fare,
      is_homecoming: isHomecoming,
      already_here: false,
      return_home_multiplier: multiplier,
      return_home_tier_label: tierLabel,
      active_home_returns_24h: activeReturns,
      home_window_resets_at: resetsAt,
    };
  }

  function computeReleaseGratisCoins(level, affinity = 50) {
    const lvl = Math.max(1, Math.min(MAX_PET_LEVEL, Number(level || 1)));
    const bond = Math.max(0, Math.min(100, Number(affinity ?? 50)));
    const levelBonus = Math.min(40, (lvl - 1) * 2);
    const bondBonus = bond >= 80 ? 5 : 0;
    return RELEASE_GRATIS_BASE_COINS + levelBonus + bondBonus;
  }

  function computeEffectiveLoveScore(storedLove, lastInteractionIso) {
    const base = Math.max(0, Math.min(MAX_LOVE_SCORE, Number(storedLove ?? DEFAULT_LOVE_SCORE)));
    if (!lastInteractionIso) return Number(base.toFixed(2));
    const ms = Date.parse(lastInteractionIso);
    if (!Number.isFinite(ms)) return Number(base.toFixed(2));
    const elapsedHours = Math.max(0, (Date.now() - ms) / 3600000);
    if (elapsedHours <= 24) return Number(base.toFixed(2));
    const decayed = Math.max(0, base - ((elapsedHours - 24) / 24) * 0.25);
    return Number(decayed.toFixed(2));
  }

  function computeLoveXpMultiplier(loveScore) {
    const whole = Math.max(0, Math.min(Math.trunc(MAX_LOVE_SCORE), Math.floor(Number(loveScore || 0))));
    return Number((1 + whole * LOVE_XP_BONUS_PER_HEART).toFixed(2));
  }

  function suggestRegionFromBrowserLocale() {
    try {
      const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || "").toLowerCase();
      const cityRules = [
        ["kuala_lumpur", "titiwangsa_range"],
        ["kuching", "titiwangsa_range"],
        ["tokyo", "mount_fuji"],
        ["bangkok", "doi_inthanon"],
        ["jakarta", "mount_bromo"],
        ["makassar", "mount_bromo"],
        ["jayapura", "mount_bromo"],
        ["ho_chi_minh", "ha_long_bay"],
        ["saigon", "ha_long_bay"],
        ["hanoi", "ha_long_bay"],
        ["manila", "mayon_volcano"],
        ["phnom_penh", "tonle_sap_lake"],
        ["vientiane", "kuang_si_falls"],
        ["shanghai", "li_river_karsts"],
        ["chongqing", "li_river_karsts"],
        ["harbin", "li_river_karsts"],
        ["seoul", "hallasan_mountain"],
        ["taipei", "sun_moon_lake"],
        ["macau", "victoria_harbour"],
      ];
      for (const [cityNeedle, landmarkId] of cityRules) {
        if (tz.includes(cityNeedle)) return landmarkId;
      }
      const offsetMins = -new Date().getTimezoneOffset();
      if (offsetMins === 540) return "mount_fuji";
      if (offsetMins === 420) return "doi_inthanon";
      if (offsetMins === 480) return "marina_bay";
    } catch (_) {
      // Fall back cleanly below.
    }
    return DEFAULT_REGION_ID;
  }

  function resolveAppearance(
    speciesKey,
    primaryKey,
    secondaryKey,
    tertiaryKey,
    collarKey = DEFAULT_COLLAR_COLOR
  ) {
    _ensureCatalogIndex();
    const spKey = String(speciesKey || "").trim().toLowerCase();
    const pKey = String(primaryKey || "").trim().toLowerCase();
    const sKey = String(secondaryKey || "").trim().toLowerCase();
    const tKey = String(tertiaryKey || "").trim().toLowerCase();
    const cKey = String(collarKey || DEFAULT_COLLAR_COLOR).trim().toLowerCase();

    const exact = _combosByTuple.get(`${spKey}|${pKey}|${sKey}|${tKey}|${cKey}`);
    if (exact) return { ...exact };

    const spIds = _comboIdsBySpecies.get(spKey);
    if (!spIds || !spIds.length) return null;

    let bestRec = null;
    let bestScore = -1;
    for (let i = 0; i < spIds.length; i++) {
      const rec = _combosById.get(spIds[i]);
      const score =
        (rec.trait_primary === pKey ? 8 : 0) +
        (rec.trait_secondary === sKey ? 4 : 0) +
        (rec.trait_tertiary === tKey ? 2 : 0) +
        (rec.collar_color === cKey ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestRec = rec;
      }
    }
    return bestRec ? { ...bestRec } : null;
  }

  function resolveByComboId(comboId) {
    _ensureCatalogIndex();
    const id = Number(comboId);
    if (!Number.isInteger(id) || id < 1 || id > TOTAL_COMBINATIONS) {
      return null;
    }
    const found = _combosById.get(id);
    return found ? { ...found } : null;
  }

  function randomAppearance(options) {
    _ensureCatalogIndex();
    const opts = options || {};
    if (opts.regionId) {
      const pool = getRegionSerials(opts.regionId, opts.species || null);
      if (pool.length) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        return resolveByComboId(picked);
      }
    }
    if (opts.species) {
      const spIds = _comboIdsBySpecies.get(String(opts.species).trim().toLowerCase());
      if (spIds && spIds.length) {
        const picked = spIds[Math.floor(Math.random() * spIds.length)];
        return resolveByComboId(picked);
      }
      return resolveByComboId(1);
    }
    const randomId = 1 + Math.floor(Math.random() * TOTAL_COMBINATIONS);
    return resolveByComboId(randomId);
  }

  function getPalette(primaryKey) {
    const norm = String(primaryKey || "").trim().toLowerCase();
    return getColorsList().find((item) => item.key === norm) || getColorsList()[0];
  }

  function getPatternInfo(patternKey) {
    const norm = String(patternKey || "").trim().toLowerCase();
    return getPatternsList().find((item) => item.key === norm) || getPatternsList()[0];
  }

  function getAccessoryInfo(accessoryKey) {
    const norm = String(accessoryKey || "").trim().toLowerCase();
    return getAccessoriesList().find((item) => item.key === norm) || getAccessoriesList()[0];
  }

  function getCollarInfo(collarKey) {
    const norm = String(collarKey || DEFAULT_COLLAR_COLOR).trim().toLowerCase();
    return getCollarColorsList().find((item) => item.key === norm) || getCollarColorsList()[0];
  }

  function getGmt8PeriodNow() {
    const nowUtcMs = Date.now();
    const gmt8 = new Date(nowUtcMs + 8 * 60 * 60 * 1000);
    const mins = gmt8.getUTCHours() * 60 + gmt8.getUTCMinutes();
    return mins >= 390 && mins < 1140 ? "day" : "night";
  }

  function computePetAgeInfo(adoptedAtIso) {
    let ageDays = 0;
    if (adoptedAtIso) {
      const ms = Date.parse(adoptedAtIso);
      if (Number.isFinite(ms)) {
        ageDays = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
      }
    }
    const ageWeeks = Math.floor(ageDays / 7);
    const stages = getAgeStagesList();
    let stage = stages[stages.length - 1];
    for (const candidate of stages) {
      if (ageDays >= candidate.min_days && (candidate.max_days == null || ageDays <= candidate.max_days)) {
        stage = candidate;
        break;
      }
    }
    const ageShort =
      ageDays < 14
        ? `${ageDays} ${ageDays === 1 ? "day" : "days"}`
        : `${ageWeeks} ${ageWeeks === 1 ? "week" : "weeks"}`;
    return {
      age_days: ageDays,
      age_weeks: ageWeeks,
      stage_key: stage.key,
      stage_label: stage.label,
      stage_weeks_label: stage.weeks_label,
      stage_description: stage.description,
      display_label: `Age: ${ageShort} · ${stage.label}`,
    };
  }

  /**
   * Mirror backend/ai.py linear Lucky Insight probability (1/88 at Lv.1 -> 1/8 at Lv.88,
   * halved when bond < 35, +25% when Day/Night matches species, +12.5% all-day for balanced).
   */
  function computeInsightOdds(level, affinity, speciesKey = null, overridePeriod = null) {
    const lv = Math.max(1, Math.min(MAX_PET_LEVEL, Number(level || 1)));
    const aff = Math.max(0, Math.min(100, Number(affinity ?? 50)));
    const base = 1 / 88 + ((lv - 1) / 87) * (1 / 8 - 1 / 88);
    const penalty = aff < 35;
    let eff = penalty ? base * 0.5 : base;

    const currentPeriod = overridePeriod || getGmt8PeriodNow();
    let speciesPeriod = null;
    let dayNightBonus = false;
    if (speciesKey) {
      const sp = getSpeciesInfo(speciesKey);
      speciesPeriod = (sp && sp.active_period) || "day";
      if (speciesPeriod === "balanced") {
        dayNightBonus = true;
        eff = Math.min(0.5, eff * 1.125);
      } else if (speciesPeriod === currentPeriod) {
        dayNightBonus = true;
        eff = Math.min(0.5, eff * 1.25);
      }
    }

    const denom = Math.max(1, Math.round(1 / eff));
    return {
      label: `1/${denom}`,
      percent: Number((eff * 100).toFixed(2)),
      carePenaltyActive: penalty,
      currentPeriod,
      speciesPeriod,
      dayNightBonus,
    };
  }

  global.TamaCatalog = {
    TOTAL_COMBINATIONS,
    MAX_PET_LEVEL,
    MAX_TRAIT_LEVEL,
    TRAIT_XP_PER_LEVEL,
    MAX_OWNED_PETS,
    ADOPTION_COOLDOWN_DAYS,
    MAX_LOVE_SCORE,
    DEFAULT_LOVE_SCORE,
    LOVE_XP_BONUS_PER_HEART,
    GIFT_EXPIRY_HOURS,
    BONUS_DROP_BATCH_SIZE,
    DEFAULT_COLLAR_COLOR,
    DEFAULT_REGION_ID,
    MIN_WISHING_BOWL_COINS,
    RELEASE_GRATIS_BASE_COINS,
    loadCatalog,
    getCatalog,
    isLoadedFromApi,
    getSpeciesList,
    getSpeciesInfo,
    getColorsList,
    getPatternsList,
    getAccessoriesList,
    getCollarColorsList,
    getLuckyTraitsList,
    getAgeStagesList,
    getAvatarOptions,
    getAvatarOptionsForGender,
    getDefaultAvatarConfig,
    getNetworkingGoals,
    getFortuneWorldCountries,
    getPlazaById,
    getWishingBoardCategories,
    getFortuneBoardCategories,
    getSuggestedNames,
    getDefaultTraitsForSpecies,
    formatComboId,
    getNativeRegionForSerial,
    getRegionQuota,
    getRegionSerials,
    haversineKm,
    computeTravelQuote,
    computeReleaseGratisCoins,
    computeEffectiveLoveScore,
    computeLoveXpMultiplier,
    suggestRegionFromBrowserLocale,
    resolveAppearance,
    resolveByComboId,
    randomAppearance,
    getPalette,
    getPatternInfo,
    getAccessoryInfo,
    getCollarInfo,
    computePetAgeInfo,
    computeInsightOdds,
  };
})(window);
