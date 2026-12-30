/**
 * Tama-Neko 2.1 — 3,600-Combination Realistic Lucky Pet Catalog Client
 *
 * Fetches and caches `GET /catalog/appearances` from the FastAPI backend and
 * provides deterministic 5-axis combo_id (1..3600), appearance_code
 * (`SPECIES3-P3-S3-T3-C3`), species lore, color swatches, suggested names,
 * and Lucky Roll lookups matching `backend/catalog.py` 1-to-1.
 */

(function attachTamaCatalog(global) {
  "use strict";

  const TOTAL_COMBINATIONS = 3600;
  const MAX_PET_LEVEL = 88;
  const DEFAULT_COLLAR_COLOR = "crimson_red";

  // Deterministic schema mirror matching backend/catalog.py exactly.
  // Replaced cleanly once GET /catalog/appearances succeeds.
  const DEFAULT_CATALOG = {
    total_combinations: 3600,
    max_level: 88,
    formula: "8 species x 6 coat colors x 3 patterns x 5 accessories x 5 collar colors = 3,600",
    breakdown_by_species: {
      cat: { id: "cat", name: "Calico Cat", label: "Calico Cat", tier: "standard", count: 450, combo_id_start: 1, combo_id_end: 450 },
      rabbit: { id: "rabbit", name: "Lop Rabbit", label: "Lop Rabbit", tier: "standard", count: 450, combo_id_start: 451, combo_id_end: 900 },
      shiba: { id: "shiba", name: "Shiba Inu", label: "Shiba Inu", tier: "standard", count: 450, combo_id_start: 901, combo_id_end: 1350 },
      dove: { id: "dove", name: "White Dove", label: "White Dove", tier: "standard", count: 450, combo_id_start: 1351, combo_id_end: 1800 },
      goldfish: { id: "goldfish", name: "Ryukin Goldfish", label: "Ryukin Goldfish", tier: "standard", count: 450, combo_id_start: 1801, combo_id_end: 2250 },
      tortoise: { id: "tortoise", name: "Star Tortoise", label: "Star Tortoise", tier: "standard", count: 450, combo_id_start: 2251, combo_id_end: 2700 },
      hamster: { id: "hamster", name: "Golden Hamster", label: "Golden Hamster", tier: "standard", count: 450, combo_id_start: 2701, combo_id_end: 3150 },
      hedgehog: { id: "hedgehog", name: "Pygmy Hedgehog", label: "Pygmy Hedgehog", tier: "standard", count: 450, combo_id_start: 3151, combo_id_end: 3600 },
    },
    species: [
      {
        id: "cat",
        key: "cat",
        name: "Calico Cat",
        label: "Calico Cat",
        code: "CAT",
        tier: "standard",
        active_period: "night",
        accent_hex: "#E05A47",
        origin: "Japanese Maneki-neko tradition (Edo-period shops and households)",
        lucky_story: "In Edo-period Japan, welcoming calico shop cats became beloved symbols of hospitality because warm, attentive hosts naturally attracted loyal visitors.",
        modern_meaning: "Welcoming goodwill, attentive hospitality, and noticing everyday opportunities.",
        count: 450,
        combo_id_start: 1,
        combo_id_end: 450,
      },
      {
        id: "rabbit",
        key: "rabbit",
        name: "Lop Rabbit",
        label: "Lop Rabbit",
        code: "RAB",
        tier: "standard",
        active_period: "night",
        accent_hex: "#A87CE6",
        origin: "East Asian & European household folklore celebrating nimble hares and rabbits",
        lucky_story: "Across both East Asia and Europe, rabbits earned a reputation for resourcefulness and renewal because they thrive by staying alert, gentle, and quick on their feet.",
        modern_meaning: "Agility, gentle abundance, and embracing fresh starts without panic.",
        count: 450,
        combo_id_start: 451,
        combo_id_end: 900,
      },
      {
        id: "shiba",
        key: "shiba",
        name: "Shiba Inu",
        label: "Shiba Inu",
        code: "SHB",
        tier: "standard",
        active_period: "day",
        accent_hex: "#D98A3A",
        origin: "Traditional Japanese companion and hearth-guardian breed",
        lucky_story: "Families across Japan treasured sturdy Shiba companions for their steady alertness, cleanliness, and steadfast loyalty through every season.",
        modern_meaning: "Loyalty, grounded confidence, and building steady fortune through consistency.",
        count: 450,
        combo_id_start: 901,
        combo_id_end: 1350,
      },
      {
        id: "dove",
        key: "dove",
        name: "White Dove",
        label: "White Dove",
        code: "DOV",
        tier: "standard",
        active_period: "day",
        accent_hex: "#38BDF8",
        origin: "Global cultural emblem of peace, homecoming, and trusted messages",
        lucky_story: "For centuries, doves symbolized safe return and welcome news because homing birds relied on calm bearings and clear skies to reach their destination.",
        modern_meaning: "Peace of mind, welcome news, and clear, thoughtful communication.",
        count: 450,
        combo_id_start: 1351,
        combo_id_end: 1800,
      },
      {
        id: "goldfish",
        key: "goldfish",
        name: "Ryukin Goldfish",
        label: "Ryukin Goldfish",
        code: "GLD",
        tier: "standard",
        active_period: "day",
        accent_hex: "#F97316",
        origin: "Classic East Asian courtyard pond and household ornamental fish",
        lucky_story: "Goldfish became a cherished symbol of household surplus and calm stewardship because healthy ponds require clean water, patience, and balanced daily care.",
        modern_meaning: "Flowing abundance, calm focus, and steady perseverance in daily craft.",
        count: 450,
        combo_id_start: 1801,
        combo_id_end: 2250,
      },
      {
        id: "tortoise",
        key: "tortoise",
        name: "Star Tortoise",
        label: "Star Tortoise",
        code: "TRT",
        tier: "standard",
        active_period: "day",
        accent_hex: "#16A34A",
        origin: "Ancient Asian and Mediterranean symbol of endurance and long life",
        lucky_story: "Admired for outliving storms and rushing rivals alike, tortoises came to represent durable wisdom: small, unhurried steps compound into remarkable distance.",
        modern_meaning: "Longevity, grounded patience, and steady, compounding progress.",
        count: 450,
        combo_id_start: 2251,
        combo_id_end: 2700,
      },
      {
        id: "hamster",
        key: "hamster",
        name: "Golden Hamster",
        label: "Golden Hamster",
        code: "HAM",
        tier: "standard",
        active_period: "night",
        accent_hex: "#EAB308",
        origin: "Beloved household pocket companion known for clever gathering habits",
        lucky_story: "Golden hamsters naturally store seeds for tomorrow, making them an endearing modern emblem of smart saving, tidy preparation, and cozy resourcefulness.",
        modern_meaning: "Resourcefulness, smart saving habits, and cozy everyday prosperity.",
        count: 450,
        combo_id_start: 2701,
        combo_id_end: 3150,
      },
      {
        id: "hedgehog",
        key: "hedgehog",
        name: "Pygmy Hedgehog",
        label: "Pygmy Hedgehog",
        code: "HDG",
        tier: "standard",
        active_period: "night",
        accent_hex: "#8B5A3C",
        origin: "European garden and cottage folklore honoring quiet garden guardians",
        lucky_story: "Gardeners across Europe welcomed hedgehogs as lucky homestead guests because they quietly protected crops from pests while keeping to gentle, peaceful routines.",
        modern_meaning: "Healthy boundaries, home protection, and quiet, self-reliant good fortune.",
        count: 450,
        combo_id_start: 3151,
        combo_id_end: 3600,
      },
    ],
    colors: [
      { key: "ivory_cream", label: "Ivory Cream", code: "IVR", hex: "#F6F0E4", shadow_hex: "#DDD2BC", highlight_hex: "#FFFDF9", stroke_hex: "#6B5D4D" },
      { key: "warm_ginger", label: "Warm Ginger", code: "GNG", hex: "#DF8B42", shadow_hex: "#B66524", highlight_hex: "#F7B97E", stroke_hex: "#683812" },
      { key: "chestnut_brown", label: "Chestnut Brown", code: "CHS", hex: "#8B5A3C", shadow_hex: "#633C25", highlight_hex: "#B58262", stroke_hex: "#3F2415" },
      { key: "slate_black", label: "Charcoal Black", code: "BLK", hex: "#343844", shadow_hex: "#1F222B", highlight_hex: "#565C6E", stroke_hex: "#16181F" },
      { key: "silver_grey", label: "Soft Silver Grey", code: "SLV", hex: "#B7BFC9", shadow_hex: "#8E98A6", highlight_hex: "#DCE2E9", stroke_hex: "#4B5461" },
      { key: "golden_honey", label: "Golden Honey", code: "HNY", hex: "#E8B84B", shadow_hex: "#C49123", highlight_hex: "#FCE091", stroke_hex: "#6B4C0E" },
    ],
    patterns: [
      { key: "solid", label: "Solid", code: "SLD", hex: "#C7B299" },
      { key: "bicolor", label: "Bicolor / Patches", code: "BIC", hex: "#FFFBF2" },
      { key: "dappled", label: "Tabby / Dappled", code: "DPL", hex: "#8C6849" },
    ],
    accessories: [
      { key: "gold_bell", label: "Gold Bell", code: "GBL", hex: "#F4C430", accent_hex: "#B8860B" },
      { key: "lucky_coin", label: "Brass Coin Tag", code: "BCN", hex: "#D9A441", accent_hex: "#8C6219" },
      { key: "red_ribbon", label: "Silk Ribbon Bow", code: "RBN", hex: "#D93B48", accent_hex: "#FDE68A" },
      { key: "lucky_knot", label: "Woven Knot Charm", code: "KNT", hex: "#C83E3B", accent_hex: "#F59E0B" },
      { key: "clover_tag", label: "Tiny Clover Tag", code: "CLV", hex: "#34A853", accent_hex: "#B7E4C7" },
    ],
    collar_colors: [
      { key: "crimson_red", label: "Crimson Red", code: "RED", hex: "#D9383A", accent_hex: "#991B1B" },
      { key: "imperial_gold", label: "Imperial Gold", code: "GLD", hex: "#EAB308", accent_hex: "#92400E" },
      { key: "jade_green", label: "Jade Green", code: "JDE", hex: "#16A34A", accent_hex: "#14532D" },
      { key: "royal_navy", label: "Royal Navy", code: "NVY", hex: "#2563EB", accent_hex: "#1E3A8A" },
      { key: "blossom_pink", label: "Blossom Pink", code: "PNK", hex: "#EC4899", accent_hex: "#9D174D" },
    ],
    suggested_names: [
      { name: "Fuku", meaning: "Good fortune and everyday blessings (Japanese)" },
      { name: "Mochi", meaning: "Sweet rice cake symbolizing warmth, coziness, and togetherness" },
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
    ],
  };

  let cachedCatalog = DEFAULT_CATALOG;
  let loadedFromApi = false;

  async function loadCatalog(apiBase) {
    try {
      const response = await fetch(`${apiBase}/catalog/appearances`, {
        method: "GET",
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        let message = `Failed to load companion catalog (HTTP ${response.status}).`;
        try {
          const errJson = await response.json();
          if (errJson && typeof errJson.detail === "string") {
            message = errJson.detail;
          }
        } catch (_) {
          // Keep default status message.
        }
        return { ok: false, data: cachedCatalog, error: message };
      }

      const data = await response.json();
      if (
        data &&
        data.total_combinations === TOTAL_COMBINATIONS &&
        Array.isArray(data.species) &&
        Array.isArray(data.colors) &&
        Array.isArray(data.collar_colors)
      ) {
        cachedCatalog = data;
        loadedFromApi = true;
        return { ok: true, data: cachedCatalog, error: null };
      }

      return { ok: false, data: cachedCatalog, error: "Catalog response had an unexpected format." };
    } catch (err) {
      return {
        ok: false,
        data: cachedCatalog,
        error: `Could not reach ${apiBase}/catalog/appearances (${err.message || "network error"}).`,
      };
    }
  }

  function getCatalog() {
    return cachedCatalog;
  }

  function isLoadedFromApi() {
    return loadedFromApi;
  }

  function getSpeciesList() {
    return cachedCatalog.species || DEFAULT_CATALOG.species;
  }

  function getSpeciesInfo(speciesId) {
    const norm = String(speciesId || "").trim().toLowerCase();
    return getSpeciesList().find((sp) => (sp.id || sp.key) === norm) || null;
  }

  function getColorsList() {
    return cachedCatalog.colors || DEFAULT_CATALOG.colors;
  }

  function getPatternsList() {
    return cachedCatalog.patterns || DEFAULT_CATALOG.patterns;
  }

  function getAccessoriesList() {
    return cachedCatalog.accessories || DEFAULT_CATALOG.accessories;
  }

  function getCollarColorsList() {
    return cachedCatalog.collar_colors || DEFAULT_CATALOG.collar_colors;
  }

  function getSuggestedNames() {
    return cachedCatalog.suggested_names || DEFAULT_CATALOG.suggested_names;
  }

  function getDefaultTraitsForSpecies(speciesId) {
    const sp = getSpeciesInfo(speciesId) || getSpeciesList()[0];
    return {
      species: sp.id || sp.key,
      tier: "standard",
      trait_primary: getColorsList()[0].key,
      trait_secondary: getPatternsList()[0].key,
      trait_tertiary: getAccessoriesList()[0].key,
      collar_color: getCollarColorsList()[0].key,
    };
  }

  function formatComboId(comboId) {
    const num = Number(comboId);
    if (!Number.isInteger(num) || num < 1 || num > TOTAL_COMBINATIONS) {
      return "#0000";
    }
    return `#${String(num).padStart(4, "0")}`;
  }

  /**
   * Deterministically resolve 5-axis selection into combo_id (1..3600) and
   * appearance_code (`SPECIES3-P3-S3-T3-C3`), matching backend/catalog.py 1-to-1.
   */
  function resolveAppearance(
    speciesKey,
    primaryKey,
    secondaryKey,
    tertiaryKey,
    collarKey = DEFAULT_COLLAR_COLOR
  ) {
    const sp = getSpeciesInfo(speciesKey);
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
        origin: sp.origin,
        lucky_story: sp.lucky_story,
        modern_meaning: sp.modern_meaning,
      },
    };
  }

  /**
   * Reverse-map any combo_id in 1..3600 into its exact 5-axis species & traits.
   */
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

  /**
   * Pick a random valid appearance across 1..3600 (avoiding owned combo_ids when possible).
   */
  function randomAppearance(options) {
    const opts = options || {};
    const excludeSet = opts.excludeComboIds instanceof Set ? opts.excludeComboIds : null;

    if (opts.species) {
      const sp = getSpeciesInfo(opts.species);
      if (!sp) return resolveByComboId(1);
      const span = sp.combo_id_end - sp.combo_id_start + 1;
      const picked = sp.combo_id_start + Math.floor(Math.random() * span);
      return resolveByComboId(picked);
    }

    if (excludeSet && excludeSet.size < TOTAL_COMBINATIONS) {
      for (let attempt = 0; attempt < 50; attempt += 1) {
        const candidate = 1 + Math.floor(Math.random() * TOTAL_COMBINATIONS);
        if (!excludeSet.has(candidate)) {
          return resolveByComboId(candidate);
        }
      }
      for (let id = 1; id <= TOTAL_COMBINATIONS; id += 1) {
        if (!excludeSet.has(id)) {
          return resolveByComboId(id);
        }
      }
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

  /**
   * Mirror backend/ai.py linear Lucky Insight probability (1/88 at Lv.1 -> 1/8 at Lv.88,
   * halved when bond < 35, +25% when species matches real-time GMT+8 Day/Night period).
   */
  function computeInsightOdds(level, affinity, speciesKey = null) {
    const lv = Math.max(1, Math.min(MAX_PET_LEVEL, Number(level || 1)));
    const aff = Math.max(0, Math.min(100, Number(affinity ?? 50)));
    const base = 1 / 88 + ((lv - 1) / 87) * (1 / 8 - 1 / 88);
    const penalty = aff < 35;
    let eff = penalty ? base * 0.5 : base;

    const currentPeriod = getGmt8PeriodNow();
    let speciesPeriod = null;
    let dayNightBonus = false;
    if (speciesKey) {
      const sp = getSpeciesInfo(speciesKey);
      speciesPeriod = (sp && sp.active_period) || "day";
      if (speciesPeriod === currentPeriod) {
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
    DEFAULT_COLLAR_COLOR,
    loadCatalog,
    getCatalog,
    isLoadedFromApi,
    getSpeciesList,
    getSpeciesInfo,
    getColorsList,
    getPatternsList,
    getAccessoriesList,
    getCollarColorsList,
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
    computeInsightOdds,
  };
})(window);
