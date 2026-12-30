/**
 * Tama-Neko v2.2 Phase 2 — 12-Species Regional Catalog, 8 Traits, 5-Stage Aging & Avatar Client
 *
 * Mirrors `backend/catalog.py` 1-to-1:
 *   12 SEA & East Asia species x 6 coat colors x 3 patterns x 5 accessories x 5 collars = 5,400 combos
 * Also preserves legacy v2.1 species metadata (`dove`, `hamster`) for existing pets.
 */

(function attachCatalogClient(global) {
  "use strict";

  const TOTAL_COMBINATIONS = 5400;
  const MAX_PET_LEVEL = 88;
  const MAX_TRAIT_LEVEL = 30;
  const TRAIT_XP_PER_LEVEL = 30;
  const DEFAULT_COLLAR_COLOR = "crimson_red";
  const MIN_WISHING_BOWL_COINS = 33;

  const FALLBACK_SPECIES = [
    {
      id: "cat",
      key: "cat",
      name: "Calico Maneki Cat",
      label: "Calico Maneki Cat",
      code: "CAT",
      tier: "standard",
      active_period: "balanced",
      region: "Japan & Southeast Asia",
      accent_hex: "#E05A47",
      origin: "Edo-period Japanese Maneki-neko & beloved kopitiam/shophouse cats across SEA",
      lucky_story:
        "Welcoming calico shop cats became iconic symbols of warm hospitality from Kyoto to Penang because attentive hosts naturally draw loyal friends and steady business.",
      modern_meaning:
        "Balanced goodwill, welcoming energy, and spotting everyday opportunities day or night.",
      count: 450,
      combo_id_start: 1,
      combo_id_end: 450,
    },
    {
      id: "oyen",
      key: "oyen",
      name: 'Orange Tabby "Oyen"',
      label: 'Orange Tabby "Oyen"',
      code: "OYN",
      tier: "standard",
      active_period: "day",
      region: "Malaysia & Nusantara",
      accent_hex: "#F97316",
      origin: "Malaysia's famously fearless, sunny neighborhood ginger tabby ('Si Oyen')",
      lucky_story:
        "Known across Malaysian mamak stalls and neighbourhoods for walking anywhere with total confidence, Oyen reminds people that cheerful boldness opens unexpected doors.",
      modern_meaning:
        "Fearless optimism, friendly charisma, and diving into new projects with heart.",
      count: 450,
      combo_id_start: 451,
      combo_id_end: 900,
    },
    {
      id: "scottish_fold",
      key: "scottish_fold",
      name: "Scottish Fold",
      label: "Scottish Fold",
      code: "SCF",
      tier: "standard",
      active_period: "night",
      region: "East Asia & SEA Homes",
      accent_hex: "#8B5CF6",
      origin: "Cherished indoor owl-eared cat popular in Tokyo, Seoul, KL & Singapore",
      lucky_story:
        "With its round owl-like face and softly folded ears, the Scottish Fold became a modern favorite for calm evening company during late-night study and creative work.",
      modern_meaning:
        "Calm evening focus, gentle serenity, and cozy emotional steadiness.",
      count: 450,
      combo_id_start: 901,
      combo_id_end: 1350,
    },
    {
      id: "shiba",
      key: "shiba",
      name: "Shiba Inu",
      label: "Shiba Inu",
      code: "SHB",
      tier: "standard",
      active_period: "day",
      region: "Japan",
      accent_hex: "#D98A3A",
      origin: "Traditional Japanese companion and hearth-guardian breed",
      lucky_story:
        "Families across Japan treasured sturdy Shiba companions for their steady alertness, tidy habits, and steadfast loyalty through every season.",
      modern_meaning:
        "Loyalty, grounded confidence, and building steady fortune through consistency.",
      count: 450,
      combo_id_start: 1351,
      combo_id_end: 1800,
    },
    {
      id: "corgi",
      key: "corgi",
      name: "Pembroke Corgi",
      label: "Pembroke Corgi",
      code: "CRG",
      tier: "standard",
      active_period: "day",
      region: "East Asia & SEA Cities",
      accent_hex: "#EA580C",
      origin: "Joyful herding companion adored in Taipei, Seoul, Bangkok & Kuala Lumpur",
      lucky_story:
        "Renowned for big-hearted energy packed into short, tireless legs, Corgis became beloved urban companions symbolizing upbeat teamwork and unstoppable momentum.",
      modern_meaning:
        "Cheerful teamwork, steady daily momentum, and lifting the mood of any room.",
      count: 450,
      combo_id_start: 1801,
      combo_id_end: 2250,
    },
    {
      id: "pomeranian",
      key: "pomeranian",
      name: "Pomeranian",
      label: "Pomeranian",
      code: "POM",
      tier: "standard",
      active_period: "day",
      region: "Taiwan, Korea & SEA",
      accent_hex: "#F59E0B",
      origin: "Fluffy cloud-maned companion treasured across East & Southeast Asian homes",
      lucky_story:
        "Its sunny lion-like ruff and bright fox grin earned the Pomeranian a reputation for radiating approachable confidence and sparkling social warmth.",
      modern_meaning:
        "Radiant charm, bright communication, and spirited confidence in small packages.",
      count: 450,
      combo_id_start: 2251,
      combo_id_end: 2700,
    },
    {
      id: "arowana",
      key: "arowana",
      name: "Golden Arowana",
      label: "Golden Arowana",
      code: "ARW",
      tier: "standard",
      active_period: "day",
      region: "Malaysia & Southeast Asia",
      accent_hex: "#D97706",
      origin: "Malaysian Bukit Merah & SEA 'Dragon Fish' emblem of household prosperity",
      lucky_story:
        "Native to Southeast Asian rivers and prized in Malaysian and Singaporean homes, the Golden Arowana symbolizes crisp foresight, dignity, and well-tended prosperity.",
      modern_meaning:
        "Strategic clarity, poised leadership, and nurturing long-term prosperity.",
      count: 450,
      combo_id_start: 2701,
      combo_id_end: 3150,
    },
    {
      id: "goldfish",
      key: "goldfish",
      name: "Koi / Ryukin Goldfish",
      label: "Koi / Ryukin Goldfish",
      code: "GLD",
      tier: "standard",
      active_period: "day",
      region: "East Asia & SEA Courtyards",
      accent_hex: "#EF4444",
      origin: "Classic East Asian courtyard pond Koi & household Ryukin ornamental fish",
      lucky_story:
        "Koi and Ryukin goldfish symbolize household surplus and calm stewardship because flourishing ponds reward clean habits, patience, and balanced daily care.",
      modern_meaning:
        "Flowing abundance, calm focus, and steady perseverance in daily craft.",
      count: 450,
      combo_id_start: 3151,
      combo_id_end: 3600,
    },
    {
      id: "sugar_glider",
      key: "sugar_glider",
      name: "Sugar Glider",
      label: "Sugar Glider",
      code: "SGL",
      tier: "standard",
      active_period: "night",
      region: "Malaysia, Indonesia & Nusantara",
      accent_hex: "#6366F1",
      origin: "Pocket nocturnal glider beloved by pet keepers across Malaysia & Indonesia",
      lucky_story:
        "Social, agile, and deeply bonded to its colony, the Sugar Glider glides gracefully between branches after dusk—celebrated for trusting leaps and close friendships.",
      modern_meaning:
        "Brave creative leaps, close community bonds, and wide-eyed nighttime curiosity.",
      count: 450,
      combo_id_start: 3601,
      combo_id_end: 4050,
    },
    {
      id: "hedgehog",
      key: "hedgehog",
      name: "Pygmy Hedgehog",
      label: "Pygmy Hedgehog",
      code: "HDG",
      tier: "standard",
      active_period: "night",
      region: "SEA & Global Homes",
      accent_hex: "#8B5A3C",
      origin: "Beloved twilight pocket companion and folklore symbol of home protection",
      lucky_story:
        "Welcomed as gentle evening guardians, hedgehogs remind us that strong, healthy boundaries let a kind heart stay calm, safe, and self-reliant.",
      modern_meaning:
        "Healthy boundaries, home protection, and quiet, self-reliant good fortune.",
      count: 450,
      combo_id_start: 4051,
      combo_id_end: 4500,
    },
    {
      id: "rabbit",
      key: "rabbit",
      name: "Lop Rabbit",
      label: "Lop Rabbit",
      code: "RAB",
      tier: "standard",
      active_period: "night",
      region: "East Asia & SEA",
      accent_hex: "#A87CE6",
      origin: "East Asian Mid-Autumn Moon Rabbit folklore & gentle household lop companions",
      lucky_story:
        "Celebrated across East and Southeast Asia during Mooncake festivals, the Moon Rabbit embodies diligent craft, gentle abundance, and graceful renewal.",
      modern_meaning:
        "Agility, gentle abundance, and embracing fresh starts without panic.",
      count: 450,
      combo_id_start: 4501,
      combo_id_end: 4950,
    },
    {
      id: "tortoise",
      key: "tortoise",
      name: "Star Tortoise",
      label: "Star Tortoise",
      code: "TRT",
      tier: "standard",
      active_period: "day",
      region: "South, Southeast & East Asia",
      accent_hex: "#16A34A",
      origin: "Asian household symbol of endurance, patterned star-shell beauty & longevity",
      lucky_story:
        "Admired for outliving storms and rushing rivals alike, tortoises represent durable wisdom: small, unhurried steps compound into remarkable distance.",
      modern_meaning:
        "Longevity, grounded patience, and steady, compounding progress.",
      count: 450,
      combo_id_start: 4951,
      combo_id_end: 5400,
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
      region: "Legacy Sanctuary Companion",
      origin: "Classic v2.1 companion symbolizing peace and clear communication",
      lucky_story: "Honored as a legacy Lucky Tails companion bringing calm bearings.",
      modern_meaning: "Peace of mind, welcome news, and clear communication.",
    },
    hamster: {
      id: "hamster",
      key: "hamster",
      name: "Golden Hamster",
      label: "Golden Hamster",
      code: "HAM",
      active_period: "night",
      region: "Legacy Sanctuary Companion",
      origin: "Classic v2.1 pocket companion symbolizing cozy thrift and preparation",
      lucky_story: "Honored as a legacy Lucky Tails companion with smart saving habits.",
      modern_meaning: "Resourcefulness, smart saving habits, and cozy prosperity.",
    },
  };

  const FALLBACK_COLORS = [
    { key: "ivory_cream", label: "Ivory Cream", code: "IVR", hex: "#F6F0E4", shadow_hex: "#DDD2BC", highlight_hex: "#FFFDF9", stroke_hex: "#6B5D4D" },
    { key: "warm_ginger", label: "Warm Ginger", code: "GNG", hex: "#DF8B42", shadow_hex: "#B66524", highlight_hex: "#F7B97E", stroke_hex: "#683812" },
    { key: "chestnut_brown", label: "Chestnut Brown", code: "CHS", hex: "#8B5A3C", shadow_hex: "#633C25", highlight_hex: "#B58262", stroke_hex: "#3F2415" },
    { key: "slate_black", label: "Charcoal Black", code: "BLK", hex: "#343844", shadow_hex: "#1F222B", highlight_hex: "#565C6E", stroke_hex: "#16181F" },
    { key: "silver_grey", label: "Soft Silver Grey", code: "SLV", hex: "#B7BFC9", shadow_hex: "#8E98A6", highlight_hex: "#DCE2E9", stroke_hex: "#4B5461" },
    { key: "golden_honey", label: "Golden Honey", code: "HNY", hex: "#E8B84B", shadow_hex: "#C49123", highlight_hex: "#FCE091", stroke_hex: "#6B4C0E" },
  ];

  const FALLBACK_PATTERNS = [
    { key: "solid", label: "Solid", code: "SLD", hex: "#C7B299" },
    { key: "bicolor", label: "Bicolor / Patches", code: "BIC", hex: "#FFFBF2" },
    { key: "dappled", label: "Tabby / Dappled", code: "DPL", hex: "#8C6849" },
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
    skin_tone: [
      { key: "porcelain", label: "Porcelain Ivory", hex: "#FDE8D7", shadow_hex: "#EBC8AE" },
      { key: "warm_peach", label: "Warm Peach", hex: "#F6CFAF", shadow_hex: "#DDA882" },
      { key: "golden_honey", label: "Golden Tan", hex: "#DFAD7C", shadow_hex: "#C18A56" },
      { key: "caramel", label: "Caramel Bronze", hex: "#B5794C", shadow_hex: "#925B34" },
      { key: "espresso", label: "Deep Espresso", hex: "#7A4B31", shadow_hex: "#593420" },
    ],
    hairstyle: [
      { key: "classic_bob", label: "Classic Bob", hex: "#2D2A32" },
      { key: "flowing_long", label: "Flowing Long", hex: "#4A3228" },
      { key: "spiky_short", label: "Spiky Short", hex: "#1F2937" },
      { key: "cozy_bun", label: "Cozy Top Bun", hex: "#5C3A21" },
      { key: "wavy_part", label: "Wavy Side Part", hex: "#6B4423" },
      { key: "twin_puffs", label: "Twin Puffs", hex: "#3B2847" },
    ],
    attire: [
      { key: "hoodie", label: "Sanctuary Hoodie", hex: "#10B981", accent_hex: "#F59E0B" },
      { key: "haori", label: "Lucky Haori", hex: "#1E3A8A", accent_hex: "#FBBF24" },
      { key: "blazer", label: "Smart Blazer", hex: "#334155", accent_hex: "#F8FAFC" },
      { key: "sweater", label: "Cozy Sweater", hex: "#F472B6", accent_hex: "#FFFBEB" },
      { key: "batik", label: "Nusantara Batik", hex: "#B45309", accent_hex: "#FDE68A" },
    ],
    accessory: [
      { key: "none", label: "None" },
      { key: "glasses", label: "Round Glasses" },
      { key: "cap", label: "Sanctuary Cap" },
      { key: "scarf", label: "Lucky Scarf" },
    ],
  };

  const FALLBACK_NETWORKING_GOALS = [
    "Job Opportunities",
    "Business / Startup",
    "Friendship",
    "Mentorship",
    "Good Vibes Only",
  ];

  const FALLBACK_COUNTRIES = [
    { code: "MY", name: "Malaysia", hub: "Kuala Lumpur & Penang", flag: "🇲🇾", x: 38, y: 76 },
    { code: "SG", name: "Singapore", hub: "Marina & Tiong Bahru", flag: "🇸🇬", x: 42, y: 82 },
    { code: "ID", name: "Indonesia", hub: "Jakarta & Bali", flag: "🇮🇩", x: 50, y: 88 },
    { code: "TH", name: "Thailand", hub: "Bangkok & Chiang Mai", flag: "🇹🇭", x: 35, y: 58 },
    { code: "VN", name: "Vietnam", hub: "Ho Chi Minh & Hanoi", flag: "🇻🇳", x: 46, y: 56 },
    { code: "PH", name: "Philippines", hub: "Manila & Cebu", flag: "🇵🇭", x: 63, y: 64 },
    { code: "BN", name: "Brunei", hub: "Bandar Seri Begawan", flag: "🇧🇳", x: 55, y: 76 },
    { code: "KH", name: "Cambodia", hub: "Phnom Penh", flag: "🇰🇭", x: 41, y: 63 },
    { code: "CN", name: "China", hub: "Shanghai & Chengdu", flag: "🇨🇳", x: 51, y: 32 },
    { code: "HK", name: "Hong Kong", hub: "Kowloon & Central", flag: "🇭🇰", x: 55, y: 46 },
    { code: "TW", name: "Taiwan", hub: "Taipei & Tainan", flag: "🇹🇼", x: 64, y: 45 },
    { code: "KR", name: "South Korea", hub: "Seoul & Busan", flag: "🇰🇷", x: 72, y: 29 },
    { code: "JP", name: "Japan", hub: "Tokyo & Kyoto", flag: "🇯🇵", x: 84, y: 31 },
  ];

  const FALLBACK_SUGGESTED_NAMES = [
    { name: "Fuku", meaning: "Good fortune and everyday blessings (Japanese)" },
    { name: "Oyen", meaning: "Beloved Malaysian nickname for sunny, fearless ginger companions" },
    { name: "Mochi", meaning: "Sweet rice cake symbolizing warmth, coziness, and togetherness" },
    { name: "Huat", meaning: "Hokkien & Malaysian cheerful wish for thriving prosperity" },
    { name: "Kibo", meaning: "Hope and steady optimism for what comes next (Japanese)" },
    { name: "Sora", meaning: "Open sky, clear perspective, and fresh possibilities" },
    { name: "Hana", meaning: "Blossom; patient daily growth and simple joy" },
    { name: "Yuki", meaning: "Snow or kindness; calm clarity and gentle poise" },
    { name: "Kuro", meaning: "Deep charcoal; classic endearing name for dark-coated pets" },
    { name: "Meko", meaning: "Playful, warm companion nickname with gentle charm" },
    { name: "Ren", meaning: "Lotus; calm resilience and focus on busy days" },
    { name: "Tora", meaning: "Tiger; upbeat courage, energy, and determination" },
    { name: "Pip", meaning: "Small seed; humble starts that compound into big wins" },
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
    return cachedCatalog.avatar_options || FALLBACK_AVATAR_OPTIONS;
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

  function resolveAppearance(
    speciesKey,
    primaryKey,
    secondaryKey,
    tertiaryKey,
    collarKey = DEFAULT_COLLAR_COLOR
  ) {
    const sp = getSpeciesList().find(
      (item) => (item.id || item.key) === String(speciesKey || "").trim().toLowerCase()
    );
    if (!sp) return null;

    const colors = getColorsList();
    const patterns = getPatternsList();
    const accessories = getAccessoriesList();
    const collars = getCollarColorsList();

    const pIdx = colors.findIndex((item) => item.key === String(primaryKey || "").trim().toLowerCase());
    const sIdx = patterns.findIndex((item) => item.key === String(secondaryKey || "").trim().toLowerCase());
    const tIdx = accessories.findIndex((item) => item.key === String(tertiaryKey || "").trim().toLowerCase());
    const cIdx = collars.findIndex((item) => item.key === String(collarKey || DEFAULT_COLLAR_COLOR).trim().toLowerCase());

    if (pIdx < 0 || sIdx < 0 || tIdx < 0 || cIdx < 0) return null;

    const primary = colors[pIdx];
    const secondary = patterns[sIdx];
    const tertiary = accessories[tIdx];
    const collar = collars[cIdx];

    const sLen = patterns.length;
    const tLen = accessories.length;
    const cLen = collars.length;

    const comboId =
      sp.combo_id_start +
      pIdx * (sLen * tLen * cLen) +
      sIdx * (tLen * cLen) +
      tIdx * cLen +
      cIdx;

    const spName = sp.name || sp.label;
    const appearanceCode = `${sp.code}-${primary.code}-${secondary.code}-${tertiary.code}-${collar.code}`;

    return {
      species: sp.id || sp.key,
      tier: "standard",
      trait_primary: primary.key,
      trait_secondary: secondary.key,
      trait_tertiary: tertiary.key,
      collar_color: collar.key,
      combo_id: comboId,
      appearance_code: appearanceCode,
      labels: {
        species: spName,
        tier: "Realistic",
        trait_primary: primary.label,
        trait_secondary: secondary.label,
        trait_tertiary: tertiary.label,
        collar_color: collar.label,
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
        id: sp.id || sp.key,
        name: spName,
        active_period: sp.active_period,
        region: sp.region,
        origin: sp.origin,
        lucky_story: sp.lucky_story,
        modern_meaning: sp.modern_meaning,
      },
    };
  }

  function resolveByComboId(comboId) {
    const id = Number(comboId);
    if (!Number.isInteger(id) || id < 1 || id > TOTAL_COMBINATIONS) {
      return null;
    }

    const sp = getSpeciesList().find((item) => id >= item.combo_id_start && id <= item.combo_id_end);
    if (!sp) return null;

    const colors = getColorsList();
    const patterns = getPatternsList();
    const accessories = getAccessoriesList();
    const collars = getCollarColorsList();

    const sLen = patterns.length;
    const tLen = accessories.length;
    const cLen = collars.length;

    const offset = id - sp.combo_id_start;
    const pIdx = Math.floor(offset / (sLen * tLen * cLen));
    const rem1 = offset % (sLen * tLen * cLen);
    const sIdx = Math.floor(rem1 / (tLen * cLen));
    const rem2 = rem1 % (tLen * cLen);
    const tIdx = Math.floor(rem2 / cLen);
    const cIdx = rem2 % cLen;

    return resolveAppearance(
      sp.id || sp.key,
      colors[pIdx].key,
      patterns[sIdx].key,
      accessories[tIdx].key,
      collars[cIdx].key
    );
  }

  function randomAppearance(options) {
    const opts = options || {};
    if (opts.species) {
      const sp = getSpeciesList().find(
        (item) => (item.id || item.key) === String(opts.species).trim().toLowerCase()
      );
      if (!sp) return resolveByComboId(1);
      const span = sp.combo_id_end - sp.combo_id_start + 1;
      const picked = sp.combo_id_start + Math.floor(Math.random() * span);
      return resolveByComboId(picked);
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
    DEFAULT_COLLAR_COLOR,
    MIN_WISHING_BOWL_COINS,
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
    getNetworkingGoals,
    getFortuneWorldCountries,
    getSuggestedNames,
    getDefaultTraitsForSpecies,
    formatComboId,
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
