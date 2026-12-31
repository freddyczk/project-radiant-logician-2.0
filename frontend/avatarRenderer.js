/**
 * Tama-Neko 2: Kounkaie — Hand-Inked Kawaii Cartoon SVG Avatar Renderer (V2 Polish)
 *
 * Matches the charming, polished cartoon style of `frontend/petRenderer.js`:
 * - Clean dark-slate ink linework (#2D3748, smooth round caps & joins)
 * - Harmonized hair-tinted eyebrows, warm jewel-like female eyes, sleek confident male eyes
 * - Truly distinct handsome Male (clean tapered sides, broad shoulders, calm expressive eyes,
 *   sculpted soft-jaw, trendy layered K-pop/cartoon haircuts with ZERO girly bobs) vs
 *   pretty Female (heart-oval face, sparkling lash-framed eyes, delicate rosy blush,
 *   graceful shoulders, and lush seamless layered hairstyles with forehead bang shadows)
 * - Seamless unified front-hair silhouettes (no messy temple border seams!) + angel-ring gloss
 * - Generous top headroom (viewBox 0 0 240 240) so Cat Ears, Caps, Berets & Beanies never clip
 * - Strict 11-layer back-to-front SVG stacking order + automatic legacy migration
 */

(function attachAvatarRenderer(global) {
  "use strict";

  const INK = "#2D3748";
  const EAR_PINK = "#F8C2C6";
  let avatarCounter = 0;

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // ==========================================================================
  // Curated Palettes & Gender-Specific Validation Tables
  // ==========================================================================
  const SKIN_PALETTES = {
    porcelain: { fill: "#FDECE0", shadow: "#E7C1A6", blush: "#F7A6AA", lip: "#E8939A" },
    warm_peach: { fill: "#F7D3B5", shadow: "#DDA37B", blush: "#F29998", lip: "#DC8787" },
    golden_tan: { fill: "#E1AF7E", shadow: "#BE834E", blush: "#DC827B", lip: "#C4706B" },
    caramel: { fill: "#B87C4F", shadow: "#8F572F", blush: "#B8665E", lip: "#9C554F" },
    espresso: { fill: "#7C4D33", shadow: "#57321E", blush: "#8E4A47", lip: "#753B38" },
  };

  const HAIR_COLOR_PALETTES = {
    male: {
      espresso_black: { fill: "#2E2A30", shadow: "#1B181D", highlight: "#6E6575", deep: "#151218", brow: "#28242A" },
      warm_chestnut: { fill: "#6F432D", shadow: "#4B2A1A", highlight: "#B27A5D", deep: "#381D11", brow: "#4C2C1D" },
      ash_mocha: { fill: "#6C5D55", shadow: "#4A3E38", highlight: "#A8968D", deep: "#362C27", brow: "#493E38" },
      silver_slate: { fill: "#8C98A8", shadow: "#5E6B7D", highlight: "#D2DBE6", deep: "#465161", brow: "#525F70" },
      honey_brown: { fill: "#A87240", shadow: "#7A4D24", highlight: "#E0AE7B", deep: "#5E3918", brow: "#6D4422" },
      midnight_navy: { fill: "#28385A", shadow: "#17223B", highlight: "#607AB2", deep: "#10182B", brow: "#1F2C47" },
    },
    female: {
      cocoa_black: { fill: "#362E34", shadow: "#201A1F", highlight: "#7A6B77", deep: "#161215", brow: "#342B32" },
      caramel_milk_tea: { fill: "#BA8659", shadow: "#8C5D35", highlight: "#F0C8A0", deep: "#6C4424", brow: "#785030" },
      rose_brown: { fill: "#94565E", shadow: "#68363D", highlight: "#D4959D", deep: "#4E252B", brow: "#693840" },
      honey_gold: { fill: "#D9A656", shadow: "#A6772E", highlight: "#FDE3A8", deep: "#825A1E", brow: "#8E6428" },
      lavender_ash: { fill: "#8E84AA", shadow: "#62587D", highlight: "#D1C9EC", deep: "#4A4161", brow: "#5D5378" },
      berry_plum: { fill: "#703859", shadow: "#4A2039", highlight: "#B57199", deep: "#361529", brow: "#572844" },
    },
  };

  const ATTIRE_COLOR_PALETTES = {
    male: {
      royal_navy: { main: "#264375", shadow: "#192E54", accent: "#F6C85F" },
      forest_sage: { main: "#3A7A5D", shadow: "#265640", accent: "#FDE68A" },
      imperial_gold: { main: "#D99B26", shadow: "#A67213", accent: "#FFF8E7" },
      charcoal_slate: { main: "#475569", shadow: "#2D3748", accent: "#E2E8F0" },
      terracotta_brick: { main: "#C45B3F", shadow: "#943D26", accent: "#FDE8D0" },
      crisp_cream: { main: "#EFE6D4", shadow: "#D4C6AC", accent: "#2D4A6E" },
    },
    female: {
      blossom_pink: { main: "#F28FB0", shadow: "#D3658B", accent: "#FFFDF7" },
      buttercream_gold: { main: "#F2C96B", shadow: "#D1A13D", accent: "#FFFBEB" },
      sage_mint: { main: "#7BC4A4", shadow: "#4F9B7B", accent: "#FFFDF7" },
      sky_lavender: { main: "#A59CE3", shadow: "#7B71C2", accent: "#FEF3C7" },
      crimson_berry: { main: "#C94563", shadow: "#992A44", accent: "#FDE68A" },
      ivory_pearl: { main: "#F5EFE3", shadow: "#DCD0BC", accent: "#E07A96" },
    },
  };

  const VALID_BY_GENDER = {
    male: {
      hairstyle: ["comma_hair", "wolf_cut", "curtain_bangs", "side_swept_crop", "messy_shaggy", "quiff_undercut"],
      hairColor: Object.keys(HAIR_COLOR_PALETTES.male),
      attire: ["varsity_jacket", "smart_blazer", "knit_overshirt", "zip_hoodie", "batik_shirt", "cardigan_vest"],
      attireColor: Object.keys(ATTIRE_COLOR_PALETTES.male),
      headgear: ["none", "neko_ears", "sanctuary_cap", "lucky_scarf", "sporty_bandana", "fisherman_beanie"],
    },
    female: {
      hairstyle: ["airy_long", "wavy_bob", "half_up_ribbon", "high_twin_tails", "korean_lob", "braided_ponytail"],
      hairColor: Object.keys(HAIR_COLOR_PALETTES.female),
      attire: ["academy_cardigan", "cropped_hoodie", "puff_blouse", "tailored_blazer", "kebaya_batik", "sweater_vest"],
      attireColor: Object.keys(ATTIRE_COLOR_PALETTES.female),
      headgear: ["none", "neko_ears", "sanctuary_beret", "blossom_clip", "lucky_scarf", "pastel_beanie"],
    },
  };

  const VALID_EYEWEAR = ["none", "retro_round", "clear_frames", "wire_rim", "half_rim", "tinted_shades"];

  const LEGACY_HAIR_MAP = {
    female: {
      classic_bob: "wavy_bob",
      flowing_long: "airy_long",
      spiky_short: "wavy_bob",
      cozy_bun: "half_up_ribbon",
      wavy_part: "korean_lob",
      twin_puffs: "high_twin_tails",
    },
    male: {
      classic_bob: "curtain_bangs",
      flowing_long: "wolf_cut",
      spiky_short: "messy_shaggy",
      cozy_bun: "quiff_undercut",
      wavy_part: "comma_hair",
      twin_puffs: "side_swept_crop",
    },
  };

  const LEGACY_ATTIRE_MAP = {
    female: {
      hoodie: "cropped_hoodie",
      haori: "academy_cardigan",
      blazer: "tailored_blazer",
      sweater: "sweater_vest",
      batik: "kebaya_batik",
    },
    male: {
      hoodie: "zip_hoodie",
      haori: "varsity_jacket",
      blazer: "smart_blazer",
      sweater: "knit_overshirt",
      batik: "batik_shirt",
    },
  };

  function normalizeAvatarConfig(rawConfig) {
    const src = rawConfig && typeof rawConfig === "object" ? rawConfig : {};
    const gender = String(src.gender || "female").trim().toLowerCase() === "male" ? "male" : "female";
    const valid = VALID_BY_GENDER[gender];

    let skinTone = String(src.skinTone || src.skin_tone || "warm_peach").trim().toLowerCase();
    if (skinTone === "golden_honey") skinTone = "golden_tan";
    if (!SKIN_PALETTES[skinTone]) skinTone = "warm_peach";

    let hairstyle = String(src.hairstyle || "").trim().toLowerCase();
    if (LEGACY_HAIR_MAP[gender][hairstyle]) hairstyle = LEGACY_HAIR_MAP[gender][hairstyle];
    if (!valid.hairstyle.includes(hairstyle)) hairstyle = valid.hairstyle[0];

    let hairColor = String(src.hairColor || src.hair_color || "").trim().toLowerCase();
    if (!valid.hairColor.includes(hairColor)) hairColor = valid.hairColor[0];

    let attire = String(src.attire || "").trim().toLowerCase();
    if (LEGACY_ATTIRE_MAP[gender][attire]) attire = LEGACY_ATTIRE_MAP[gender][attire];
    if (!valid.attire.includes(attire)) attire = valid.attire[0];

    let attireColor = String(src.attireColor || src.attire_color || "").trim().toLowerCase();
    if (!valid.attireColor.includes(attireColor)) attireColor = valid.attireColor[0];

    let eyewear = String(src.eyewear || "").trim().toLowerCase();
    let headgear = String(src.headgear || "").trim().toLowerCase();
    const legacyAcc = String(src.accessory || "").trim().toLowerCase();

    if (!eyewear && (legacyAcc === "glasses" || legacyAcc === "round_glasses" || legacyAcc === "retro_round")) {
      eyewear = "retro_round";
    }
    if (!headgear && legacyAcc) {
      if (legacyAcc === "cap" || legacyAcc === "sanctuary_cap") {
        headgear = gender === "male" ? "sanctuary_cap" : "sanctuary_beret";
      } else if (legacyAcc === "scarf" || legacyAcc === "lucky_scarf") {
        headgear = "lucky_scarf";
      } else if (legacyAcc === "neko_ears") {
        headgear = "neko_ears";
      }
    }

    if (!VALID_EYEWEAR.includes(eyewear)) eyewear = "none";
    if (!valid.headgear.includes(headgear)) headgear = "none";

    return {
      gender,
      skinTone,
      hairstyle,
      hairColor,
      attire,
      attireColor,
      eyewear,
      headgear,
    };
  }

  // ==========================================================================
  // Layer 2: Back Hair
  // - Male: Clean, masculine, tapered above the ears (zero puffy bobs!).
  // - Female: Lush, flowing, multi-dimensional silhouettes with inner depth.
  // ==========================================================================
  function renderBackHairLayer(hairstyle, uid, hairPal, accentHex) {
    const fill = `url(#${uid}_hair)`;
    const deep = hairPal.deep;
    const shadow = hairPal.shadow;

    switch (hairstyle) {
      // --- MALE BACK HAIRSTYLES ---
      case "wolf_cut":
        return `
          <g class="avatar-hair-back">
            <!-- Airy layered crown silhouette with subtle side loft -->
            <path d="M62 114 C58 72 82 46 120 46 C158 46 182 72 178 114 L168 136 L72 136 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Cool short tapered wolf-cut nape feathers hugging collar cleanly -->
            <path d="M84 148 C82 162 79 173 76 180 C86 179 93 173 98 168 L102 183 C108 179 112 173 114 168 L126 168 C128 173 132 179 138 183 L142 168 C147 173 154 179 164 180 C161 173 158 162 156 148 Z"
                  fill="${shadow}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
          </g>
        `;
      case "comma_hair":
        return `
          <g class="avatar-hair-back">
            <!-- Full airy K-pop crown volume tapering crisply above ears -->
            <path d="M64 116 C60 70 84 46 120 46 C156 46 180 70 176 116 L168 132 L72 132 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
          </g>
        `;
      case "curtain_bangs":
        return `
          <g class="avatar-hair-back">
            <!-- Stylish voluminous parted crown tapering neatly above/behind ears -->
            <path d="M62 116 C58 70 82 46 120 48 C158 46 182 70 178 116 L168 136 L72 136 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
          </g>
        `;
      case "messy_shaggy":
        return `
          <g class="avatar-hair-back">
            <!-- Dynamic tousled boyish crown with soft windswept tufts breaking the silhouette -->
            <path d="M64 116 C59 88 64 68 78 56 C74 48 82 44 92 48 C100 38 118 36 130 44 C144 38 160 44 164 56 C176 62 180 80 176 102 C176 108 175 112 174 116 L166 132 L74 132 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
          </g>
        `;
      case "side_swept_crop":
        return `
          <g class="avatar-hair-back">
            <!-- Clean high-fade undercut silhouette with lifted diagonal top -->
            <path d="M67 112 C64 72 86 48 122 48 C156 48 175 72 173 112 L166 126 L74 126 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
          </g>
        `;
      case "quiff_undercut":
        return `
          <g class="avatar-hair-back">
            <!-- Sleek tapered fade sides + tall swept pompadour-quiff profile -->
            <path d="M68 112 C66 76 80 54 98 48 C114 38 148 40 162 58 C172 72 174 92 171 112 L165 124 L75 124 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
          </g>
        `;

      // --- FEMALE BACK HAIRSTYLES ---
      case "airy_long":
        return `
          <g class="avatar-hair-back">
            <!-- Flowing voluminous long layered waves -->
            <path d="M56 112 C42 154 36 202 46 244 C64 244 92 242 120 242 C148 242 176 244 194 244 C204 202 198 154 184 112 C176 68 154 48 120 48 C86 48 64 68 56 112 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M70 160 C66 192 66 220 72 242 L168 242 C174 220 174 192 170 160 Z"
                  fill="${deep}" opacity="0.46"/>
            <path d="M54 172 C62 190 52 212 58 234 M186 172 C178 190 188 212 182 234"
                  stroke="${shadow}" stroke-width="2.6" stroke-linecap="round" fill="none" opacity="0.72"/>
          </g>
        `;
      case "wavy_bob":
        return `
          <g class="avatar-hair-back">
            <!-- Fluffy layered chin-length C-curl bob with soft scalloped wave tips -->
            <path d="M56 112 C44 140 44 170 56 184 C62 190 70 190 74 186 C78 194 94 198 120 198 C146 198 162 194 166 186 C170 190 178 190 184 184 C196 170 196 140 184 112 C176 68 154 48 120 48 C86 48 64 68 56 112 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M72 160 L74 194 L166 194 L168 160 Z" fill="${deep}" opacity="0.42"/>
            <path d="M58 156 C58 172 66 180 76 182 M182 156 C182 172 174 180 164 182"
                  stroke="${shadow}" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.68"/>
          </g>
        `;
      case "half_up_ribbon":
        return `
          <g class="avatar-hair-back">
            <!-- Soft romantic long waves -->
            <path d="M56 114 C44 156 40 202 50 244 L190 244 C200 202 196 156 184 114 C176 70 154 50 120 50 C86 50 64 70 56 114 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M70 162 L70 242 L170 242 L170 162 Z" fill="${deep}" opacity="0.45"/>
            <!-- Pretty lifted half-up bun peeking cleanly above crown -->
            <ellipse cx="120" cy="48" rx="22" ry="15" fill="${fill}" stroke="${INK}" stroke-width="3"/>
            <path d="M108 42 Q120 36 132 42" stroke="${hairPal.highlight}" stroke-width="2.8" stroke-linecap="round" fill="none" opacity="0.65"/>
            <!-- Flowing ribbon tails cascading slightly behind crown sides -->
            <path d="M102 54 L80 74 L92 78 L108 60 Z M138 54 L160 74 L148 78 L132 60 Z"
                  fill="${accentHex}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
          </g>
        `;
      case "high_twin_tails":
        return `
          <g class="avatar-hair-back">
            <!-- Lush, bouncy S-curved twin tails with cute tapered curl tips -->
            <path d="M66 82 C40 58 18 82 20 132 C22 168 34 198 54 204 C47 186 51 162 60 144 C56 164 62 182 68 186 C74 166 72 134 74 104 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M174 82 C200 58 222 82 220 132 C218 168 206 198 186 204 C193 186 189 162 180 144 C184 164 178 182 172 186 C166 166 168 134 166 104 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M38 108 C30 138 32 166 42 186 M202 108 C210 138 208 166 198 186"
                  stroke="${shadow}" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.65"/>
            <!-- Pretty ribbon bows tying each pigtail -->
            <path d="M62 79 L50 70 C47 76 48 83 54 86 Z M178 79 L190 70 C193 76 192 83 186 86 Z"
                  fill="${accentHex}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
            <circle cx="65" cy="81" r="6.8" fill="${accentHex}" stroke="${INK}" stroke-width="2.4"/>
            <circle cx="175" cy="81" r="6.8" fill="${accentHex}" stroke="${INK}" stroke-width="2.4"/>
            <path d="M62 116 C60 72 84 48 120 48 C156 48 180 72 178 116 L170 156 L70 156 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
          </g>
        `;
      case "korean_lob":
        return `
          <g class="avatar-hair-back">
            <!-- Youthful trendy collarbone lob with soft airy feathered tips -->
            <path d="M58 110 C48 150 50 184 58 206 C64 212 78 212 96 210 L144 210 C162 212 176 212 182 206 C190 184 192 150 182 110 C176 68 154 48 120 48 C86 48 64 68 58 110 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M72 160 L72 208 L168 208 L168 160 Z" fill="${deep}" opacity="0.44"/>
            <path d="M54 190 C50 199 46 203 44 205 C53 208 62 206 66 198 M186 190 C190 199 194 203 196 205 C187 208 178 206 174 198"
                  fill="${fill}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
        `;
      case "braided_ponytail":
      default:
        return `
          <g class="avatar-hair-back">
            <!-- Lush soft crown & tucked back silhouette -->
            <path d="M60 116 C58 72 84 48 120 48 C156 48 182 72 180 116 C178 144 170 160 156 168 L84 168 C68 160 62 144 60 116 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Continuous lush woven braid cascading naturally from behind left ear over shoulder -->
            <g fill="${fill}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round">
              <path d="M74 138 C60 144 58 158 70 164 C80 160 84 148 74 138 Z"/>
              <path d="M68 156 C80 158 84 172 72 178 C60 175 58 164 68 156 Z"/>
              <path d="M72 172 C58 176 55 190 66 196 C78 193 82 181 72 172 Z"/>
              <path d="M64 190 C76 193 78 206 66 212 C56 208 55 197 64 190 Z"/>
              <path d="M61 212 C54 224 57 237 66 240 C74 236 77 224 70 212 Z"/>
            </g>
            <!-- Cute silk ribbon bow tying the braid -->
            <path d="M65 212 L54 207 C52 212 53 217 58 218 Z M65 212 L76 207 C78 212 77 217 72 218 Z"
                  fill="${accentHex}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
            <circle cx="65" cy="212" r="3.8" fill="${accentHex}" stroke="${INK}" stroke-width="2"/>
          </g>
        `;
    }
  }

  // ==========================================================================
  // Layer 4: Attire (12 Illustrated Outfits Tailored to Male vs Female Proportions)
  // ==========================================================================
  function renderAttireLayer(attire, uid, col) {
    const main = `url(#${uid}_attire)`;
    const shadow = col.shadow;
    const accent = col.accent;
    const cream = "#FFFDF8";

    switch (attire) {
      // --- MALE OUTFITS ---
      case "varsity_jacket":
        return `
          <g class="avatar-attire">
            <path d="M36 244 C38 198 64 184 120 184 C176 184 202 198 204 244 Z"
                  fill="${cream}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M66 188 C84 184 156 184 174 188 L180 244 L60 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M92 184 Q120 205 148 184" fill="none" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
            <path d="M92 184 Q120 205 148 184" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
            <line x1="120" y1="200" x2="120" y2="244" stroke="${INK}" stroke-width="2.8"/>
            <circle cx="120" cy="212" r="3" fill="${accent}" stroke="${INK}" stroke-width="1.6"/>
            <circle cx="120" cy="228" r="3" fill="${accent}" stroke="${INK}" stroke-width="1.6"/>
            <circle cx="148" cy="216" r="10.5" fill="${accent}" stroke="${INK}" stroke-width="2.2"/>
            <path d="M148 210 L149.8 214.2 L154 215.6 L149.8 217.2 L148 221.5 L146.2 217.2 L142 215.6 L146.2 214.2 Z" fill="${INK}"/>
          </g>
        `;
      case "smart_blazer":
        return `
          <g class="avatar-attire">
            <path d="M36 244 C38 198 64 184 120 184 C176 184 202 198 204 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M94 184 L120 228 L146 184 Z" fill="${cream}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M92 184 L80 212 L98 220 L118 234" fill="${shadow}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M148 184 L160 212 L142 220 L122 234" fill="${shadow}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M148 224 L164 224 L160 216 L152 218 Z" fill="${accent}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
          </g>
        `;
      case "knit_overshirt":
        return `
          <g class="avatar-attire">
            <path d="M36 244 C38 198 64 184 120 184 C176 184 202 198 204 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M98 184 L103 244 L137 244 L142 184 Z" fill="${cream}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M92 184 L100 204 L110 190 Z M148 184 L140 204 L130 190 Z" fill="${accent}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
            <rect x="146" y="210" width="22" height="20" rx="5" fill="${shadow}" stroke="${INK}" stroke-width="2.4"/>
            <line x1="146" y1="216" x2="168" y2="216" stroke="${accent}" stroke-width="2.2"/>
          </g>
        `;
      case "zip_hoodie":
        return `
          <g class="avatar-attire">
            <path d="M36 244 C38 198 64 184 120 184 C176 184 202 198 204 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M84 186 Q120 208 156 186" fill="none" stroke="${shadow}" stroke-width="11" stroke-linecap="round"/>
            <path d="M84 186 Q120 208 156 186" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
            <line x1="120" y1="200" x2="120" y2="244" stroke="${accent}" stroke-width="3.6" stroke-dasharray="5 3"/>
            <line x1="106" y1="198" x2="104" y2="226" stroke="${cream}" stroke-width="3.2" stroke-linecap="round"/>
            <line x1="134" y1="198" x2="136" y2="226" stroke="${cream}" stroke-width="3.2" stroke-linecap="round"/>
            <circle cx="104" cy="228" r="3" fill="${accent}" stroke="${INK}" stroke-width="1.6"/>
            <circle cx="136" cy="228" r="3" fill="${accent}" stroke="${INK}" stroke-width="1.6"/>
          </g>
        `;
      case "batik_shirt":
        return `
          <g class="avatar-attire">
            <path d="M36 244 C38 198 64 184 120 184 C176 184 202 198 204 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M94 182 L102 196 L120 200 L138 196 L146 182 Q120 190 94 182 Z"
                  fill="${shadow}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <line x1="120" y1="200" x2="120" y2="244" stroke="${INK}" stroke-width="2.4"/>
            <g fill="${accent}" opacity="0.88">
              <polygon points="84,214 91,206 98,214 91,222"/>
              <polygon points="142,214 149,206 156,214 149,222"/>
              <polygon points="74,234 81,226 88,234 81,242"/>
              <polygon points="152,234 159,226 166,234 159,242"/>
              <circle cx="120" cy="214" r="3"/>
              <circle cx="120" cy="230" r="3"/>
            </g>
          </g>
        `;
      case "cardigan_vest":
        return `
          <g class="avatar-attire">
            <path d="M36 244 C38 198 64 184 120 184 C176 184 202 198 204 244 Z"
                  fill="${cream}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M70 189 L94 185 L120 218 L146 185 L170 189 L174 244 L66 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M94 184 L110 202 L120 192 L130 202 L146 184" fill="${cream}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M92 190 L120 224 L148 190" fill="none" stroke="${accent}" stroke-width="3.6" stroke-linecap="round"/>
            <polygon points="90,228 98,218 106,228 98,238" fill="${accent}" opacity="0.72"/>
            <polygon points="134,228 142,218 150,228 142,238" fill="${accent}" opacity="0.72"/>
          </g>
        `;

      // --- FEMALE OUTFITS ---
      case "academy_cardigan":
        return `
          <g class="avatar-attire">
            <path d="M46 244 C48 200 72 184 120 184 C168 184 192 200 194 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M96 184 L120 222 L144 184 Z" fill="${cream}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M88 188 L106 208 L114 200 M152 188 L134 208 L126 200" fill="none" stroke="${accent}" stroke-width="3.4" stroke-linecap="round"/>
            <path d="M120 204 L108 197 C106 203 107 209 111 212 L120 207 Z" fill="${shadow}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
            <path d="M120 204 L132 197 C134 203 133 209 129 212 L120 207 Z" fill="${shadow}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
            <circle cx="120" cy="205" r="3.6" fill="${accent}" stroke="${INK}" stroke-width="2"/>
            <circle cx="120" cy="228" r="3" fill="${accent}" stroke="${INK}" stroke-width="1.8"/>
          </g>
        `;
      case "cropped_hoodie":
        return `
          <g class="avatar-attire">
            <path d="M46 244 C48 200 72 184 120 184 C168 184 192 200 194 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M86 188 Q120 210 154 188" fill="none" stroke="${shadow}" stroke-width="9.5" stroke-linecap="round"/>
            <path d="M86 188 Q120 210 154 188" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
            <line x1="108" y1="200" x2="106" y2="224" stroke="${accent}" stroke-width="3.4" stroke-linecap="round"/>
            <line x1="132" y1="200" x2="134" y2="224" stroke="${accent}" stroke-width="3.4" stroke-linecap="round"/>
            <circle cx="106" cy="226" r="4" fill="${accent}" stroke="${INK}" stroke-width="1.8"/>
            <circle cx="134" cy="226" r="4" fill="${accent}" stroke="${INK}" stroke-width="1.8"/>
            <path d="M64 234 Q120 240 176 234" fill="none" stroke="${shadow}" stroke-width="3" stroke-linecap="round"/>
          </g>
        `;
      case "puff_blouse":
        return `
          <g class="avatar-attire">
            <ellipse cx="62" cy="212" rx="22" ry="20" fill="${main}" stroke="${INK}" stroke-width="3.2"/>
            <ellipse cx="178" cy="212" rx="22" ry="20" fill="${main}" stroke="${INK}" stroke-width="3.2"/>
            <path d="M58 244 C60 202 82 186 120 186 C158 186 180 202 182 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M92 188 Q102 210 120 200 Q138 210 148 188 Q134 182 120 188 Q106 182 92 188 Z"
                  fill="${accent}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <circle cx="120" cy="212" r="3.4" fill="${accent}" stroke="${INK}" stroke-width="1.8"/>
            <circle cx="120" cy="228" r="3.4" fill="${accent}" stroke="${INK}" stroke-width="1.8"/>
          </g>
        `;
      case "tailored_blazer":
        return `
          <g class="avatar-attire">
            <path d="M46 244 C48 200 72 184 120 184 C168 184 192 200 194 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M98 184 L120 226 L142 184 Z" fill="${cream}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M96 184 C88 200 92 218 116 232" fill="${shadow}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
            <path d="M144 184 C152 200 148 218 124 232" fill="${shadow}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="146" cy="210" r="5" fill="#FBBF24" stroke="${INK}" stroke-width="1.8"/>
          </g>
        `;
      case "kebaya_batik":
        return `
          <g class="avatar-attire">
            <path d="M46 244 C48 200 72 184 120 184 C168 184 192 200 194 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M96 184 L120 224 L144 184" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M96 184 L120 224 L144 184" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="120" cy="212" r="4.5" fill="#FBBF24" stroke="${INK}" stroke-width="1.8"/>
            <circle cx="120" cy="226" r="3.8" fill="#FBBF24" stroke="${INK}" stroke-width="1.8"/>
            <g fill="${accent}" opacity="0.88">
              <circle cx="86" cy="218" r="3.4"/><circle cx="92" cy="214" r="2.6"/><circle cx="92" cy="222" r="2.6"/>
              <circle cx="154" cy="218" r="3.4"/><circle cx="148" cy="214" r="2.6"/><circle cx="148" cy="222" r="2.6"/>
            </g>
          </g>
        `;
      case "sweater_vest":
      default:
        return `
          <g class="avatar-attire">
            <ellipse cx="62" cy="214" rx="20" ry="18" fill="${cream}" stroke="${INK}" stroke-width="3.2"/>
            <ellipse cx="178" cy="214" rx="20" ry="18" fill="${cream}" stroke="${INK}" stroke-width="3.2"/>
            <path d="M60 244 C62 202 82 186 120 186 C158 186 178 202 180 244 Z"
                  fill="${cream}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M78 190 L98 186 L120 214 L142 186 L162 190 L168 244 L72 244 Z"
                  fill="${main}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M96 190 L120 220 L144 190" fill="none" stroke="${accent}" stroke-width="3.4" stroke-linecap="round"/>
            <polygon points="92,228 100,218 108,228 100,238" fill="${accent}" opacity="0.78"/>
            <polygon points="132,228 140,218 148,228 140,238" fill="${accent}" opacity="0.78"/>
          </g>
        `;
    }
  }

  // ==========================================================================
  // Layer 5: Neckwear (Lucky Scarf sits cleanly below chin y=170..173)
  // ==========================================================================
  function renderNeckwearLayer(headgear, gender) {
    if (headgear !== "lucky_scarf") return "";
    const scarfMain = gender === "female" ? "#E24E6C" : "#D63A3C";
    const scarfTrim = "#FDE68A";
    return `
      <g class="avatar-neckwear">
        <path d="M134 188 L152 236 L128 238 L118 192 Z"
              fill="${scarfMain}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <line x1="128" y1="227" x2="148" y2="224" stroke="${scarfTrim}" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M80 175 Q120 190 160 175 C167 186 159 200 144 204 Q120 211 96 204 C81 200 73 186 80 175 Z"
              fill="${scarfMain}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M90 190 Q120 198 150 190" fill="none" stroke="${scarfTrim}" stroke-width="3.2" stroke-linecap="round"/>
      </g>
    `;
  }

  // ==========================================================================
  // Layer 8: Expressive Eyes — Handsome Calm Male vs Sparkling Pretty Female
  // Hair-harmonized eyebrows; anchored tightly at (97, 126) & (143, 126)
  // ==========================================================================
  function renderCartoonEye(cx, cy, side, gender, uid, hairPal) {
    const isFemale = gender === "female";
    const dir = side === "L" ? -1 : 1;
    const browCol = esc(hairPal.brow || INK);

    if (!isFemale) {
      // HANDSOME MALE KAWAII EYES:
      // Relaxed, confident, warm gaze (iris fills vertical eye nicely — never bug-eyed!),
      // crisp bold upper lid, clean masculine hair-tinted eyebrow, ZERO girly lashes.
      const browOuterX = cx + dir * 13.5;
      const browInnerX = cx - dir * 11.5;
      const browY = cy - 13.8;
      return `
        <g class="avatar-eye">
          <!-- Confident masculine eyebrow matched subtly to hair tone -->
          <path d="M${browInnerX.toFixed(1)} ${(browY + 1.0).toFixed(1)} Q${cx} ${(browY - 1.5).toFixed(1)} ${browOuterX.toFixed(1)} ${(browY - 0.2).toFixed(1)}"
                stroke="${browCol}" stroke-width="3.6" stroke-linecap="round" fill="none"/>
          <!-- Sleek warm sclera with calm lower lid curve -->
          <path d="M${(cx - 10.6).toFixed(1)} ${(cy + 0.6).toFixed(1)} C${(cx - 9.8).toFixed(1)} ${(cy - 7.6).toFixed(1)} ${(cx + 9.8).toFixed(1)} ${(cy - 7.6).toFixed(1)} ${(cx + 10.6).toFixed(1)} ${(cy + 0.6).toFixed(1)} C${(cx + 8.6).toFixed(1)} ${(cy + 6.4).toFixed(1)} ${(cx - 8.6).toFixed(1)} ${(cy + 6.4).toFixed(1)} ${(cx - 10.6).toFixed(1)} ${(cy + 0.6).toFixed(1)} Z"
                fill="#FFFFFF"/>
          <!-- Full expressive iris clipped cleanly by upper lid -->
          <ellipse cx="${cx}" cy="${(cy - 0.2).toFixed(1)}" rx="7.6" ry="6.8" fill="${INK}"/>
          <ellipse cx="${cx}" cy="${(cy + 0.4).toFixed(1)}" rx="6.6" ry="5.9" fill="url(#${uid}_iris)"/>
          <ellipse cx="${cx}" cy="${(cy - 0.3).toFixed(1)}" rx="3.8" ry="3.7" fill="#161E2B"/>
          <!-- Soft lower iris glow -->
          <path d="M${(cx - 4.2).toFixed(1)} ${(cy + 2.8).toFixed(1)} Q${cx} ${(cy + 5.6).toFixed(1)} ${(cx + 4.2).toFixed(1)} ${(cy + 2.8).toFixed(1)}"
                fill="none" stroke="#CBD5E1" stroke-width="1.6" stroke-linecap="round" opacity="0.58"/>
          <!-- Crisp bold masculine upper lid -->
          <path d="M${(cx - 11.4).toFixed(1)} ${(cy - 0.8).toFixed(1)} C${(cx - 8.0).toFixed(1)} ${(cy - 8.4).toFixed(1)} ${(cx + 8.0).toFixed(1)} ${(cy - 8.4).toFixed(1)} ${(cx + 11.4).toFixed(1)} ${(cy - 0.8).toFixed(1)}"
                stroke="${INK}" stroke-width="3.7" stroke-linecap="round" fill="none"/>
          <!-- Subtle lower lid hint -->
          <path d="M${(cx - 6.8).toFixed(1)} ${(cy + 5.9).toFixed(1)} Q${cx} ${(cy + 7.2).toFixed(1)} ${(cx + 6.8).toFixed(1)} ${(cy + 5.9).toFixed(1)}"
                stroke="${INK}" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.35"/>
          <!-- Clean catchlights -->
          <circle cx="${(cx - 2.7).toFixed(1)}" cy="${(cy - 2.2).toFixed(1)}" r="2.2" fill="#FFFFFF"/>
          <circle cx="${(cx + 2.6).toFixed(1)}" cy="${(cy + 2.1).toFixed(1)}" r="1.0" fill="#FFFFFF" opacity="0.9"/>
        </g>
      `;
    }

    // PRETTY FEMALE KAWAII EYES:
    // Luminous sparkling rounded-oval eyes, lush curved upper lashline with delicate wing flicks,
    // warm jewel-tone iris + golden lower crescent + twin catchlights + hair-matched delicate brows.
    const browOuterX = cx + dir * 11.5;
    const browInnerX = cx - dir * 10;
    const browY = cy - 17.2;
    return `
      <g class="avatar-eye">
        <path d="M${browInnerX.toFixed(1)} ${(browY + 1.0).toFixed(1)} Q${cx} ${(browY - 3.2).toFixed(1)} ${browOuterX.toFixed(1)} ${(browY + 1.4).toFixed(1)}"
              stroke="${browCol}" stroke-width="2.2" stroke-linecap="round" fill="none"/>
        <ellipse cx="${cx}" cy="${(cy + 0.5).toFixed(1)}" rx="10.8" ry="10.0" fill="#FFFFFF"/>
        <ellipse cx="${cx}" cy="${(cy + 0.7).toFixed(1)}" rx="8.6" ry="9.0" fill="${INK}"/>
        <ellipse cx="${cx}" cy="${(cy + 1.3).toFixed(1)}" rx="7.4" ry="7.7" fill="url(#${uid}_iris)"/>
        <path d="M${(cx - 5.4).toFixed(1)} ${(cy + 3.8).toFixed(1)} Q${cx} ${(cy + 8.6).toFixed(1)} ${(cx + 5.4).toFixed(1)} ${(cy + 3.8).toFixed(1)} Q${cx} ${(cy + 6.0).toFixed(1)} ${(cx - 5.4).toFixed(1)} ${(cy + 3.8).toFixed(1)} Z"
              fill="#FDE68A" opacity="0.68"/>
        <ellipse cx="${cx}" cy="${(cy + 0.1).toFixed(1)}" rx="4.2" ry="4.6" fill="#1A1826"/>
        <path d="M${(cx - 11.3).toFixed(1)} ${(cy - 1.0).toFixed(1)} C${(cx - 8.4).toFixed(1)} ${(cy - 11.4).toFixed(1)} ${(cx + 8.4).toFixed(1)} ${(cy - 11.4).toFixed(1)} ${(cx + 11.3).toFixed(1)} ${(cy - 1.0).toFixed(1)}"
              stroke="${INK}" stroke-width="3.7" stroke-linecap="round" fill="none"/>
        <path d="M${(cx + dir * 9.2).toFixed(1)} ${(cy - 5.4).toFixed(1)} Q${(cx + dir * 12.6).toFixed(1)} ${(cy - 8.4).toFixed(1)} ${(cx + dir * 14.5).toFixed(1)} ${(cy - 8.1).toFixed(1)}"
              stroke="${INK}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <path d="M${(cx + dir * 10.2).toFixed(1)} ${(cy - 2.0).toFixed(1)} Q${(cx + dir * 13.0).toFixed(1)} ${(cy - 3.4).toFixed(1)} ${(cx + dir * 14.2).toFixed(1)} ${(cy - 2.8).toFixed(1)}"
              stroke="${INK}" stroke-width="1.9" stroke-linecap="round" fill="none"/>
        <circle cx="${(cx - 3.2).toFixed(1)}" cy="${(cy - 3.0).toFixed(1)}" r="3.1" fill="#FFFFFF"/>
        <circle cx="${(cx + 3.0).toFixed(1)}" cy="${(cy + 3.1).toFixed(1)}" r="1.5" fill="#FFFFFF"/>
      </g>
    `;
  }

  // ==========================================================================
  // Layer 9: Seamless Sculpted Front Hair / Bangs + Forehead Shadow + Gloss
  // Single cohesive silhouettes (zero temple border seams!) with airy loft & soft strands
  // ==========================================================================
  function renderFrontHairLayer(hairstyle, uid, hairPal, skinShadow, accentHex) {
    const fill = `url(#${uid}_hair)`;
    const gloss = hairPal.highlight;
    const lineCol = hairPal.deep;

    switch (hairstyle) {
      // ======================== MALE HAIRSTYLES ========================
      case "comma_hair":
        return `
          <g class="avatar-hair-front">
            <!-- Soft cast shadow under bangs on forehead -->
            <path d="M74 106 C86 98 100 100 108 112 C118 98 134 102 146 116 C154 106 162 102 166 108 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.44"/>
            <!-- Seamless K-Pop Comma Hair: airy full crown + clean tapered sideburns + iconic inward comma curve -->
            <path d="M68 128 C66 112 65 92 70 76 C78 56 98 46 122 46 C148 46 166 58 172 80 C176 96 175 114 172 128 C168 120 165 110 164 100 C161 90 155 84 148 84 C156 98 153 114 139 116 C143 106 142 94 132 88 C123 84 113 92 105 104 C98 112 90 112 85 106 C90 96 92 86 88 82 C80 86 76 96 76 104 C75 112 72 120 68 128 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Soft inner parting & strand lines (no harsh closed-shape overlaps!) -->
            <path d="M104 64 C114 70 124 76 132 86 M142 70 C148 76 152 84 152 94"
                  stroke="${lineCol}" stroke-width="1.9" stroke-linecap="round" fill="none" opacity="0.52"/>
            <!-- Clean cartoon hair gloss -->
            <path d="M88 64 Q108 54 128 58 M138 61 Q150 65 158 74"
                  stroke="${gloss}" stroke-width="3.6" stroke-linecap="round" fill="none" opacity="0.68"/>
          </g>
        `;

      case "wolf_cut":
        return `
          <g class="avatar-hair-front">
            <path d="M74 110 C88 100 108 104 120 114 C134 104 152 100 166 110 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.44"/>
            <!-- Seamless cool layered wolf-cut crown, cheek-grazing tapered sideburns & airy feathered bangs -->
            <path d="M74 138 C68 124 64 104 66 84 C70 60 92 48 120 48 C148 48 170 60 174 84 C176 104 172 124 166 138 C165 124 165 108 162 96 C156 90 150 92 146 96 C149 106 146 115 138 116 C140 105 135 94 128 88 C126 102 121 114 114 116 C115 102 110 92 104 88 C99 98 94 110 86 114 C88 102 85 94 78 96 C75 108 75 124 74 138 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M98 68 C94 82 90 94 86 104 M120 64 C122 80 122 94 119 106 M142 68 C146 82 148 94 145 104"
                  stroke="${lineCol}" stroke-width="1.8" stroke-linecap="round" fill="none" opacity="0.48"/>
            <path d="M88 64 Q108 54 128 58 M138 61 Q150 65 158 74"
                  stroke="${gloss}" stroke-width="3.6" stroke-linecap="round" fill="none" opacity="0.65"/>
          </g>
        `;

      case "curtain_bangs":
        return `
          <g class="avatar-hair-front">
            <!-- Soft forehead shadow under voluminous parted curtains -->
            <path d="M74 116 C86 104 100 98 112 90 L128 90 C140 98 154 104 166 116 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.42"/>
            <!-- Handsome modern Korean Curtain Bangs: TWO lush lifted floating arches sweeping down past brows! -->
            <path d="M68 128 C64 112 62 90 68 72 C76 50 100 44 120 56 C106 58 94 70 86 86 C82 96 79 108 78 120 C74 116 71 122 68 128 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M172 128 C176 112 178 90 172 72 C164 50 140 44 120 56 C134 58 146 70 154 86 C158 96 161 108 162 120 C166 116 169 122 172 128 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Airy swooping inner curtain tips framing outer eyebrows handsomely -->
            <path d="M119 56 C106 60 94 76 86 98 C82 108 82 116 86 119 C92 108 102 96 112 84 C118 76 121 66 119 56 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
            <path d="M121 56 C134 60 146 76 154 98 C158 108 158 116 154 119 C148 108 138 96 128 84 C122 76 119 66 121 56 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
            <!-- Glossy lifted root arch highlights -->
            <path d="M78 70 Q94 54 110 60 M130 60 Q146 54 162 70"
                  stroke="${gloss}" stroke-width="3.6" stroke-linecap="round" fill="none" opacity="0.68"/>
          </g>
        `;

      case "side_swept_crop":
        return `
          <g class="avatar-hair-front">
            <path d="M74 106 C94 98 122 98 152 104 L166 106 L166 92 L74 92 Z"
                  fill="${skinShadow}" opacity="0.42"/>
            <!-- Crisp handsome diagonal side-swept crop with sharp clean temple fade & layered front sweep -->
            <path d="M71 124 C68 110 67 92 71 76 C78 56 98 48 124 48 C152 48 170 62 172 86 C174 100 172 114 169 124 C166 114 164 102 162 94 C152 86 140 86 128 90 C134 97 128 106 118 107 C122 98 114 92 104 96 C96 100 88 108 80 108 C82 98 79 94 76 96 C75 106 74 116 71 124 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Dynamic diagonal sweep contour & shine -->
            <path d="M88 64 Q120 53 154 68" stroke="${gloss}" stroke-width="3.8" stroke-linecap="round" fill="none" opacity="0.72"/>
            <path d="M94 80 Q120 72 146 80" stroke="${lineCol}" stroke-width="1.9" stroke-linecap="round" fill="none" opacity="0.48"/>
          </g>
        `;

      case "messy_shaggy":
        return `
          <g class="avatar-hair-front">
            <path d="M74 110 C92 100 148 100 166 110 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.44"/>
            <!-- Cool boyish tousled short hair: dynamic windswept curved tufts on crown + airy layered bangs -->
            <path d="M70 128 C66 112 63 92 67 74 C70 64 75 58 80 55 C76 47 84 44 94 49 C104 38 122 37 132 46 C144 40 158 46 162 58 C172 64 176 80 174 98 C174 110 173 120 170 128 C166 116 164 104 162 96 C156 92 149 94 144 101 C146 110 139 116 131 114 C133 104 127 94 120 91 C116 104 109 114 100 114 C103 103 98 94 91 94 C85 103 80 110 75 112 C75 106 74 116 70 128 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Tousled directional sweep lines -->
            <path d="M96 58 C108 54 120 56 128 64 M134 58 C146 60 156 68 160 78 M102 74 C96 86 91 96 86 104"
                  stroke="${lineCol}" stroke-width="1.8" stroke-linecap="round" fill="none" opacity="0.5"/>
            <path d="M88 66 Q112 55 134 60 M142 64 Q152 69 158 78"
                  stroke="${gloss}" stroke-width="3.6" stroke-linecap="round" fill="none" opacity="0.66"/>
          </g>
        `;

      case "quiff_undercut":
        return `
          <g class="avatar-hair-front">
            <path d="M76 102 C96 90 144 90 164 102 L164 90 L76 90 Z"
                  fill="${skinShadow}" opacity="0.34"/>
            <!-- Handsome modern asymmetrical swept-up pompadour quiff + crisp faded temples -->
            <path d="M72 122 C69 108 68 90 73 74 C78 60 88 52 98 48 C114 36 148 38 164 56 C172 68 174 86 171 106 C170 114 169 118 168 122 C164 110 163 96 160 88 C148 80 132 78 114 84 C100 88 88 94 78 100 C76 107 75 114 72 122 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Sculpted pompadour wave sweep lines & glossy ridge -->
            <path d="M92 64 C112 48 140 48 158 64"
                  stroke="${gloss}" stroke-width="4.2" stroke-linecap="round" fill="none" opacity="0.72"/>
            <path d="M84 82 C106 68 134 66 156 78"
                  stroke="${lineCol}" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.52"/>
            <path d="M88 64 C84 72 82 82 81 92"
                  stroke="${lineCol}" stroke-width="2.2" stroke-linecap="round" fill="none" opacity="0.6"/>
          </g>
        `;

      // ======================== FEMALE HAIRSTYLES ========================
      case "wavy_bob":
        return `
          <g class="avatar-hair-front">
            <path d="M74 110 C92 102 148 102 166 110 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.4"/>
            <!-- Seamless cute fluffy bob crown + curved cheek-framing strands + airy Korean bangs -->
            <path d="M76 166 C62 150 58 118 62 88 C68 62 90 48 120 48 C150 48 172 62 178 88 C182 118 178 150 164 166 C168 146 168 120 163 100 C156 94 148 94 142 100 C138 110 132 109 130 98 C124 109 116 110 112 98 C108 109 102 110 98 100 C92 94 84 94 77 100 C72 120 72 146 76 166 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Cute bouncy ahoge hair curl on top -->
            <path d="M118 49 C120 38 131 38 134 45"
                  fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
            <path d="M84 70 Q102 59 116 62 M128 62 Q142 59 156 70"
                  stroke="${gloss}" stroke-width="3.8" stroke-linecap="round" fill="none" opacity="0.72"/>
          </g>
        `;

      case "half_up_ribbon":
        return `
          <g class="avatar-hair-front">
            <path d="M74 110 C92 102 148 102 166 110 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.4"/>
            <!-- Seamless romantic swept bangs + graceful face-framing locks -->
            <path d="M76 172 C62 152 58 118 62 88 C68 62 90 50 120 50 C150 50 172 62 178 88 C182 118 178 152 164 172 C168 150 168 122 163 100 C152 92 138 92 126 98 C122 108 116 108 112 98 C100 92 86 92 77 100 C72 122 72 150 76 172 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Pretty silk half-up ribbon bow perched cleanly at top of crown so it shines visibly! -->
            <path d="M120 52 C106 38 88 41 90 52 C92 61 107 60 120 54 Z"
                  fill="${accentHex}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M120 52 C134 38 152 41 150 52 C148 61 133 60 120 54 Z"
                  fill="${accentHex}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
            <circle cx="120" cy="53" r="5.2" fill="${accentHex}" stroke="${INK}" stroke-width="2.2"/>
            <path d="M84 72 Q102 62 116 64 M128 64 Q142 62 156 72"
                  stroke="${gloss}" stroke-width="3.6" stroke-linecap="round" fill="none" opacity="0.72"/>
          </g>
        `;

      case "high_twin_tails":
        return `
          <g class="avatar-hair-front">
            <path d="M74 110 C94 102 146 102 166 110 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.42"/>
            <!-- Seamless adorable doll bangs + delicate cheek tendrils -->
            <path d="M76 162 C64 146 60 116 64 88 C70 62 90 48 120 48 C150 48 170 62 176 88 C180 116 176 146 164 162 C167 144 167 120 162 100 C154 94 146 95 140 102 C136 110 130 108 126 98 C122 109 116 109 112 98 C108 108 102 110 98 102 C92 95 84 94 78 100 C73 120 73 144 76 162 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M84 70 Q102 59 116 62 M128 62 Q142 59 156 70"
                  stroke="${gloss}" stroke-width="3.6" stroke-linecap="round" fill="none" opacity="0.72"/>
          </g>
        `;

      case "korean_lob":
        return `
          <g class="avatar-hair-front">
            <path d="M74 114 C90 102 106 96 120 92 C134 96 150 102 166 114 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.4"/>
            <!-- Youthful pretty Korean Lob with voluminous lifted curtain swoops framing cheekbones cleanly! -->
            <path d="M74 182 C58 160 56 120 62 88 C68 58 92 46 120 56 C106 60 94 74 86 92 C78 110 74 146 74 182 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M166 182 C182 160 184 120 178 88 C172 58 148 46 120 56 C134 60 146 74 154 92 C162 110 166 146 166 182 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <!-- Soft sheer airy fringe swoops arching down toward outer eyebrows -->
            <path d="M119 56 C108 62 96 78 88 98 C84 108 86 116 92 118 C98 106 108 94 116 82 C120 74 121 64 119 56 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M121 56 C132 62 144 78 152 98 C156 108 154 116 148 118 C142 106 132 94 124 82 C120 74 119 64 121 56 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M80 70 Q96 55 112 61 M128 61 Q144 55 160 70"
                  stroke="${gloss}" stroke-width="3.6" stroke-linecap="round" fill="none" opacity="0.72"/>
          </g>
        `;

      case "braided_ponytail":
        return `
          <g class="avatar-hair-front">
            <path d="M74 112 C92 102 148 102 166 112 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.4"/>
            <!-- Seamless pretty diagonal side-swept bangs draping softly & evenly across forehead -->
            <path d="M74 166 C61 146 58 116 62 86 C68 60 90 48 120 48 C150 48 172 60 178 86 C182 114 178 144 166 160 C168 140 168 118 163 102 C154 96 146 92 138 92 C132 102 124 108 116 108 C118 99 114 94 108 96 C100 102 90 108 78 112 C73 128 73 148 74 166 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M144 68 C130 78 112 88 90 96"
                  stroke="${lineCol}" stroke-width="1.8" stroke-linecap="round" fill="none" opacity="0.46"/>
            <path d="M84 68 Q112 56 148 68"
                  stroke="${gloss}" stroke-width="3.8" stroke-linecap="round" fill="none" opacity="0.72"/>
          </g>
        `;

      case "airy_long":
      default:
        return `
          <g class="avatar-hair-front">
            <path d="M74 110 C92 102 148 102 166 110 L166 94 L74 94 Z"
                  fill="${skinShadow}" opacity="0.4"/>
            <!-- Seamless glossy airy layered bangs + long graceful face-framing locks -->
            <path d="M74 184 C60 160 56 120 62 88 C68 60 90 48 120 48 C150 48 172 60 178 88 C184 120 180 160 166 184 C169 158 168 124 163 100 C154 92 146 92 140 98 C138 110 132 110 128 98 C122 110 116 110 112 98 C108 110 102 110 100 98 C94 92 86 92 77 100 C72 124 71 158 74 184 Z"
                  fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M84 70 Q102 59 116 62 M128 62 Q142 59 156 70"
                  stroke="${gloss}" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.74"/>
          </g>
        `;
    }
  }

  // ==========================================================================
  // Layer 10: Eyewear (6 Shared Options — Anchored tightly to (97,126) & (143,126))
  // ==========================================================================
  function renderEyewearLayer(eyewear) {
    switch (eyewear) {
      case "retro_round":
        return `
          <g class="avatar-eyewear">
            <circle cx="97" cy="126" r="15.5" fill="rgba(255,255,255,0.2)" stroke="#5C3A21" stroke-width="3.4"/>
            <circle cx="143" cy="126" r="15.5" fill="rgba(255,255,255,0.2)" stroke="#5C3A21" stroke-width="3.4"/>
            <path d="M112.5 125 Q120 120.5 127.5 125" fill="none" stroke="#5C3A21" stroke-width="3.2" stroke-linecap="round"/>
            <line x1="81.5" y1="124" x2="71" y2="122" stroke="#5C3A21" stroke-width="3" stroke-linecap="round"/>
            <line x1="158.5" y1="124" x2="169" y2="122" stroke="#5C3A21" stroke-width="3" stroke-linecap="round"/>
            <path d="M88 118 Q92 114.5 96 115.5" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.82"/>
            <path d="M134 118 Q138 114.5 142 115.5" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.82"/>
          </g>
        `;
      case "clear_frames":
        return `
          <g class="avatar-eyewear">
            <rect x="80.5" y="112.5" width="33" height="26.5" rx="9.5" fill="rgba(224, 242, 254, 0.25)" stroke="#94A3B8" stroke-width="3.2"/>
            <rect x="126.5" y="112.5" width="33" height="26.5" rx="9.5" fill="rgba(224, 242, 254, 0.25)" stroke="#94A3B8" stroke-width="3.2"/>
            <path d="M113.5 124 Q120 120.5 126.5 124" fill="none" stroke="#94A3B8" stroke-width="3" stroke-linecap="round"/>
            <line x1="80.5" y1="123" x2="71" y2="121.5" stroke="#94A3B8" stroke-width="2.8" stroke-linecap="round"/>
            <line x1="159.5" y1="123" x2="169" y2="121.5" stroke="#94A3B8" stroke-width="2.8" stroke-linecap="round"/>
            <line x1="86" y1="118" x2="93" y2="118" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>
            <line x1="132" y1="118" x2="139" y2="118" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>
          </g>
        `;
      case "wire_rim":
        return `
          <g class="avatar-eyewear">
            <ellipse cx="97" cy="126" rx="15.5" ry="13.5" fill="rgba(255,255,255,0.14)" stroke="#D99B26" stroke-width="2.4"/>
            <ellipse cx="143" cy="126" rx="15.5" ry="13.5" fill="rgba(255,255,255,0.14)" stroke="#D99B26" stroke-width="2.4"/>
            <path d="M112.5 125 Q120 122 127.5 125" fill="none" stroke="#D99B26" stroke-width="2.2" stroke-linecap="round"/>
            <line x1="81.5" y1="124" x2="71" y2="122" stroke="#D99B26" stroke-width="2.2" stroke-linecap="round"/>
            <line x1="158.5" y1="124" x2="169" y2="122" stroke="#D99B26" stroke-width="2.2" stroke-linecap="round"/>
          </g>
        `;
      case "half_rim":
        return `
          <g class="avatar-eyewear">
            <path d="M82 124 C82 136 89 140 97 140 C105 140 112 136 112 124" fill="rgba(255,255,255,0.15)" stroke="#64748B" stroke-width="1.8"/>
            <path d="M128 124 C128 136 135 140 143 140 C151 140 158 136 158 124" fill="rgba(255,255,255,0.15)" stroke="#64748B" stroke-width="1.8"/>
            <path d="M80.5 120 C82 111.5 89 110.5 97 110.5 C105 110.5 112 112.5 113 120" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>
            <path d="M127 120 C128 112.5 135 110.5 143 110.5 C151 110.5 158 111.5 159.5 120" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>
            <line x1="112.5" y1="121" x2="127.5" y2="121" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
            <line x1="81" y1="121" x2="71" y2="120" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
            <line x1="159" y1="121" x2="169" y2="120" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
          </g>
        `;
      case "tinted_shades":
        return `
          <g class="avatar-eyewear">
            <!-- Stylish semi-transparent shades letting cute eyes softly peek through -->
            <rect x="79.5" y="113" width="34" height="24.5" rx="9" fill="rgba(30, 41, 59, 0.64)" stroke="${INK}" stroke-width="3.2"/>
            <rect x="126.5" y="113" width="34" height="24.5" rx="9" fill="rgba(30, 41, 59, 0.64)" stroke="${INK}" stroke-width="3.2"/>
            <line x1="113.5" y1="122" x2="126.5" y2="122" stroke="${INK}" stroke-width="3.2"/>
            <line x1="79.5" y1="122" x2="71" y2="120" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
            <line x1="160.5" y1="122" x2="169" y2="120" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
            <line x1="86" y1="118" x2="94" y2="130" stroke="#FEF3C7" stroke-width="2.4" stroke-linecap="round" opacity="0.58"/>
            <line x1="133" y1="118" x2="141" y2="130" stroke="#FEF3C7" stroke-width="2.4" stroke-linecap="round" opacity="0.58"/>
          </g>
        `;
      case "none":
      default:
        return "";
    }
  }

  // ==========================================================================
  // Layer 11: Headgear (Snug, Stylish Cartoon Proportions — Safe Top Headroom!)
  // ==========================================================================
  function renderHeadgearLayer(headgear, gender, hairPal, attireCol) {
    switch (headgear) {
      case "neko_ears": {
        const innerEar = gender === "female" ? EAR_PINK : "#F5E4D3";
        const femCharm =
          gender === "female"
            ? `
              <path d="M148 58 L139 52 C137 56 138 61 143 62 Z" fill="${attireCol.main}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
              <circle cx="154" cy="63" r="6" fill="#FBBF24" stroke="${INK}" stroke-width="2.2"/>
              <line x1="150" y1="64" x2="158" y2="64" stroke="#B45309" stroke-width="1.6"/>
            `
            : "";
        return `
          <g class="avatar-headgear">
            <path d="M72 72 C65 54 68 32 76 28 C84 26 100 40 108 55 C96 59 83 65 72 72 Z"
                  fill="${hairPal.fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M77 65 C73 53 75 41 79 38 C85 37 94 46 100 56 C92 59 83 62 77 65 Z"
                  fill="${innerEar}"/>
            <path d="M168 72 C175 54 172 32 164 28 C156 26 140 40 132 55 C144 59 157 65 168 72 Z"
                  fill="${hairPal.fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M163 65 C167 53 165 41 161 38 C155 37 146 46 140 56 C148 59 157 62 163 65 Z"
                  fill="${innerEar}"/>
            ${femCharm}
          </g>
        `;
      }
      case "sanctuary_cap":
        return `
          <g class="avatar-headgear">
            <!-- Snug modern baseball cap resting naturally on crown so bangs frame eyes below -->
            <circle cx="120" cy="40" r="4.2" fill="${attireCol.accent}" stroke="${INK}" stroke-width="2.2"/>
            <path d="M66 86 C68 50 92 42 120 42 C148 42 172 50 174 86 Q120 73 66 86 Z"
                  fill="${attireCol.main}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M100 45 C95 57 94 69 94 77 M140 45 C145 57 146 69 146 77"
                  stroke="${attireCol.shadow}" stroke-width="2" fill="none" opacity="0.72"/>
            <path d="M64 84 Q122 69 186 86 C189 89 185 95 175 94 Q124 80 68 90 C63 90 62 86 64 84 Z"
                  fill="${attireCol.shadow}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <circle cx="120" cy="61" r="7.2" fill="#FEF08A" stroke="${INK}" stroke-width="2.2"/>
            <rect x="118" y="59" width="4" height="4" rx="0.8" fill="#D97706"/>
          </g>
        `;
      case "sporty_bandana":
        return `
          <g class="avatar-headgear">
            <path d="M66 86 Q120 68 174 86 L172 98 Q120 80 68 98 Z"
                  fill="${attireCol.main}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M80 88 Q120 75 160 88" fill="none" stroke="${attireCol.accent}" stroke-width="2.6" stroke-linecap="round"/>
            <path d="M172 88 L192 82 L187 96 Z" fill="${attireCol.main}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
          </g>
        `;
      case "fisherman_beanie":
        return `
          <g class="avatar-headgear">
            <path d="M68 83 C68 47 91 37 120 37 C149 37 172 47 172 83 Z"
                  fill="${attireCol.main}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M96 41 Q94 59 94 75 M120 38 L120 75 M144 41 Q146 59 146 75"
                  stroke="${attireCol.shadow}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
            <path d="M64 81 Q120 69 176 81 C178 91 174 97 164 97 Q120 87 76 97 C66 97 62 91 64 81 Z"
                  fill="${attireCol.shadow}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <rect x="139" y="79" width="15" height="10" rx="3" fill="${attireCol.accent}" stroke="${INK}" stroke-width="1.8"/>
          </g>
        `;
      case "sanctuary_beret":
        return `
          <g class="avatar-headgear">
            <g transform="translate(122 57) rotate(-10)">
              <path d="M2 -22 L5 -30" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
              <path d="M-56 16 C-60 -12 -32 -24 6 -22 C40 -20 60 -4 52 18 C36 26 8 18 -20 20 C-38 22 -52 24 -56 16 Z"
                    fill="${attireCol.main}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
              <path d="M-38 -2 Q0 -14 34 -2" stroke="${attireCol.accent}" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.65"/>
              <circle cx="30" cy="6" r="4.8" fill="#FDE047" stroke="${INK}" stroke-width="2"/>
            </g>
          </g>
        `;
      case "blossom_clip":
        return `
          <g class="avatar-headgear">
            <g transform="translate(154 83) rotate(12)">
              <circle cx="0" cy="-9" r="6.5" fill="${attireCol.main}" stroke="${INK}" stroke-width="2.2"/>
              <circle cx="8.5" cy="-2.8" r="6.5" fill="${attireCol.main}" stroke="${INK}" stroke-width="2.2"/>
              <circle cx="5.2" cy="7.2" r="6.5" fill="${attireCol.main}" stroke="${INK}" stroke-width="2.2"/>
              <circle cx="-5.2" cy="7.2" r="6.5" fill="${attireCol.main}" stroke="${INK}" stroke-width="2.2"/>
              <circle cx="-8.5" cy="-2.8" r="6.5" fill="${attireCol.main}" stroke="${INK}" stroke-width="2.2"/>
              <circle cx="0" cy="0" r="5" fill="#FEF08A" stroke="${INK}" stroke-width="2"/>
            </g>
          </g>
        `;
      case "pastel_beanie":
        return `
          <g class="avatar-headgear">
            <circle cx="120" cy="29" r="10.5" fill="${attireCol.accent}" stroke="${INK}" stroke-width="3"/>
            <path d="M68 84 C68 48 91 38 120 38 C149 38 172 48 172 84 Z"
                  fill="${attireCol.main}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <path d="M96 42 Q94 60 94 76 M120 39 L120 76 M144 42 Q146 60 146 76"
                  stroke="${attireCol.shadow}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
            <path d="M64 81 Q120 71 176 81 C178 91 174 98 164 98 Q120 89 76 98 C66 98 62 91 64 81 Z"
                  fill="${attireCol.accent}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
          </g>
        `;
      case "lucky_scarf":
      case "none":
      default:
        return "";
    }
  }

  // ==========================================================================
  // Main Public Renderer — Strict 11-Layer Back-to-Front Composition
  // ==========================================================================
  function renderAvatarSVG(rawConfig, size = 160) {
    const cfg = normalizeAvatarConfig(rawConfig);
    const skin = SKIN_PALETTES[cfg.skinTone] || SKIN_PALETTES.warm_peach;
    const hairPal =
      (HAIR_COLOR_PALETTES[cfg.gender] && HAIR_COLOR_PALETTES[cfg.gender][cfg.hairColor]) ||
      HAIR_COLOR_PALETTES[cfg.gender][VALID_BY_GENDER[cfg.gender].hairColor[0]];
    const attireCol =
      (ATTIRE_COLOR_PALETTES[cfg.gender] && ATTIRE_COLOR_PALETTES[cfg.gender][cfg.attireColor]) ||
      ATTIRE_COLOR_PALETTES[cfg.gender][VALID_BY_GENDER[cfg.gender].attireColor[0]];

    const safeSize = Number.isFinite(Number(size)) && Number(size) > 0 ? Math.round(Number(size)) : 160;
    const isFemale = cfg.gender === "female";

    avatarCounter += 1;
    const uid = `av${avatarCounter}`;

    const irisTop = isFemale ? "#3B273C" : "#222E40";
    const irisBot = isFemale ? "#AD6D70" : "#557188";

    const torsoPath = isFemale
      ? "M46 244 C48 200 72 184 120 184 C168 184 192 200 194 244 Z"
      : "M36 244 C38 198 64 184 120 184 C176 184 202 198 204 244 Z";
    const neckX = isFemale ? 109 : 105;
    const neckW = isFemale ? 22 : 30;

    const headPath = isFemale
      ? "M72 116 C72 80 92 72 120 72 C148 72 168 80 168 116 C168 148 146 170 120 170 C94 170 72 148 72 116 Z"
      : "M71 114 C71 78 92 70 120 70 C148 70 169 78 169 114 C169 138 163 152 152 161 C141 169 131 173 120 173 C109 173 99 169 88 161 C77 152 71 138 71 114 Z";

    const jawShadowPath = isFemale
      ? "M80 146 C90 162 104 168 120 168 C136 168 150 162 160 146 C146 157 134 161 120 161 C106 161 94 157 80 146 Z"
      : "M82 152 C94 165 106 171 120 171 C134 171 146 165 158 152 C146 161 134 165 120 165 C106 165 94 161 82 152 Z";

    const faceDetails = isFemale
      ? `
        <ellipse cx="86" cy="141" rx="8.4" ry="4.5" fill="${esc(skin.blush)}" opacity="0.62"/>
        <ellipse cx="154" cy="141" rx="8.4" ry="4.5" fill="${esc(skin.blush)}" opacity="0.62"/>
        <circle cx="83" cy="139.6" r="1.5" fill="#FFFFFF" opacity="0.45"/>
        <circle cx="157" cy="139.6" r="1.5" fill="#FFFFFF" opacity="0.45"/>
        <path d="M119 139 Q120 141.3 121.2 139.9" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
        <path d="M113.5 151.5 Q120 156.6 126.5 151.5" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
        <ellipse cx="120" cy="156.0" rx="3.2" ry="1.3" fill="${esc(skin.lip)}" opacity="0.6"/>
      `
      : `
        <ellipse cx="86" cy="141" rx="6.6" ry="3.2" fill="${esc(skin.blush)}" opacity="0.2"/>
        <ellipse cx="154" cy="141" rx="6.6" ry="3.2" fill="${esc(skin.blush)}" opacity="0.2"/>
        <path d="M119.5 137.5 Q121 140.4 119.2 142.0" fill="none" stroke="${esc(skin.shadow)}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M112.5 153 Q120.5 157.2 129 151.4" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
      `;

    return `
      <svg
        class="avatar-svg-root"
        width="${safeSize}"
        height="${safeSize}"
        viewBox="0 0 240 240"
        role="img"
        aria-label="${esc(`${cfg.gender} sanctuary keeper avatar`)}"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="${uid}_sky" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#CBEFFC"/>
            <stop offset="56%" stop-color="#FFFDF4"/>
            <stop offset="100%" stop-color="#CEFCE6"/>
          </linearGradient>
          <linearGradient id="${uid}_hair" x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stop-color="${esc(hairPal.highlight)}"/>
            <stop offset="44%" stop-color="${esc(hairPal.fill)}"/>
            <stop offset="100%" stop-color="${esc(hairPal.shadow)}"/>
          </linearGradient>
          <linearGradient id="${uid}_attire" x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stop-color="${esc(attireCol.main)}"/>
            <stop offset="100%" stop-color="${esc(attireCol.shadow)}"/>
          </linearGradient>
          <linearGradient id="${uid}_iris" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${irisTop}"/>
            <stop offset="100%" stop-color="${irisBot}"/>
          </linearGradient>
          <clipPath id="${uid}_frameClip">
            <rect x="4" y="4" width="232" height="232" rx="34"/>
          </clipPath>
        </defs>

        <!-- Layer 1: Soft Sunlit Pastoral Backdrop -->
        <g clip-path="url(#${uid}_frameClip)">
          <rect x="4" y="4" width="232" height="232" fill="url(#${uid}_sky)"/>
          <circle cx="198" cy="42" r="32" fill="#FEF08A" opacity="0.58"/>
          <g fill="#FFFFFF" opacity="0.65">
            <ellipse cx="44" cy="48" rx="22" ry="10"/>
            <ellipse cx="60" cy="44" rx="15" ry="9"/>
            <ellipse cx="192" cy="84" rx="18" ry="8"/>
          </g>
          <path d="M0 202 Q62 184 128 198 Q186 210 240 192 L240 240 L0 240 Z" fill="#A7F3D0" opacity="0.62"/>

          <!-- Layer 2: Back Hair Layer -->
          ${renderBackHairLayer(cfg.hairstyle, uid, hairPal, attireCol.main)}

          <!-- Layer 3: Neck, Shoulders & Torso Base -->
          <path d="${torsoPath}" fill="${esc(skin.fill)}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <rect x="${neckX}" y="162" width="${neckW}" height="30" rx="10"
                fill="${esc(skin.fill)}" stroke="${INK}" stroke-width="3"/>
          <path d="M${neckX + 1} 168 Q120 181 ${neckX + neckW - 1} 168 L${neckX + neckW - 1} 179 Q120 186 ${neckX + 1} 179 Z"
                fill="${esc(skin.shadow)}" opacity="0.88"/>

          <!-- Layer 4: Attire Base + Collar / Trim / Motif Accents -->
          ${renderAttireLayer(cfg.attire, uid, attireCol)}

          <!-- Layer 5: Neckwear (Lucky Scarf wraps cleanly below chin) -->
          ${renderNeckwearLayer(cfg.headgear, cfg.gender)}

          <!-- Layer 6: Head Shape, Ears & Soft Rounded Cel-Shading -->
          <g class="avatar-head">
            <ellipse cx="68" cy="129" rx="7.6" ry="11.2" fill="${esc(skin.fill)}" stroke="${INK}" stroke-width="3"/>
            <path d="M67.5 124.5 Q64.5 129 67.5 133.5" fill="none" stroke="${esc(skin.shadow)}" stroke-width="2.1" stroke-linecap="round"/>
            <ellipse cx="172" cy="129" rx="7.6" ry="11.2" fill="${esc(skin.fill)}" stroke="${INK}" stroke-width="3"/>
            <path d="M172.5 124.5 Q175.5 129 172.5 133.5" fill="none" stroke="${esc(skin.shadow)}" stroke-width="2.1" stroke-linecap="round"/>

            <path d="${headPath}" fill="${esc(skin.fill)}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="${jawShadowPath}" fill="${esc(skin.shadow)}" opacity="0.4"/>
          </g>

          <!-- Layer 7: Subtle Cheek Blush, Nose & Expressive Smile -->
          <g class="avatar-face-details">
            ${faceDetails}
          </g>

          <!-- Layer 8: Expressive Cartoon Eyes & Hair-Matched Eyebrows / Lashes -->
          ${renderCartoonEye(97, 126, "L", cfg.gender, uid, hairPal)}
          ${renderCartoonEye(143, 126, "R", cfg.gender, uid, hairPal)}

          <!-- Layer 9: Seamless Front Hair / Bangs + Forehead Shadow + Gloss -->
          ${renderFrontHairLayer(cfg.hairstyle, uid, hairPal, skin.shadow, attireCol.main)}

          <!-- Layer 10: Eyewear (Strictly Anchored to Eye Centers) -->
          ${renderEyewearLayer(cfg.eyewear)}

          <!-- Layer 11: Headgear (Anchored Naturally to Crown) -->
          ${renderHeadgearLayer(cfg.headgear, cfg.gender, hairPal, attireCol)}
        </g>

        <!-- Clean Sanctuary Ink Frame Border -->
        <rect x="4" y="4" width="232" height="232" rx="34" fill="none" stroke="${INK}" stroke-width="4.5"/>
      </svg>
    `.trim();
  }

  global.normalizeAvatarConfig = normalizeAvatarConfig;
  global.renderAvatarSVG = renderAvatarSVG;
})(window);
