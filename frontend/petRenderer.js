/**
 * Tama-Neko 2.1 — Smooth Kawaii Vector Pet Renderer (3,600 Realistic Combos)
 *
 * Matches the clean rounded kawaii vector style of `assets/logo.jpg`:
 * - Uniform dark-slate ink outlines (#2D3748) with soft rounded caps/joins
 * - Soft pastel gradients & warm cel-shaded belly crescents
 * - Glossy logo-matched kawaii eyes with teal/gold lower iris & twin highlights
 * - All 8 realistic lucky species: cat, rabbit, shiba, dove, goldfish,
 *   tortoise, hamster, hedgehog
 * - All 6 coat colors, 3 realistic patterns, 5 accessories, and 5 collar colors
 *
 * Signature:
 *   renderPetSVG(species, primary, secondary, tertiary, collarColor = "crimson_red", size = 180)
 *   (Also tolerates 5-arg calls where the 5th argument is a numeric `size`.)
 */

(function attachPetRenderer(global) {
  "use strict";

  const INK = "#2D3748";
  const CHEEK_PINK = "#F6A8A6";
  const EAR_PINK = "#F7C5C8";
  let svgInstanceCounter = 0;

  function escapeAttr(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function getPalette(primaryKey) {
    if (global.TamaCatalog && typeof global.TamaCatalog.getPalette === "function") {
      return global.TamaCatalog.getPalette(primaryKey);
    }
    return {
      key: "ivory_cream",
      hex: "#F6F0E4",
      shadow_hex: "#DDD2BC",
      highlight_hex: "#FFFDF9",
      stroke_hex: "#6B5D4D",
    };
  }

  function getAccessory(accessoryKey) {
    if (global.TamaCatalog && typeof global.TamaCatalog.getAccessoryInfo === "function") {
      return global.TamaCatalog.getAccessoryInfo(accessoryKey);
    }
    return { key: "gold_bell", hex: "#F4C430", accent_hex: "#B8860B" };
  }

  function getCollar(collarKey) {
    if (global.TamaCatalog && typeof global.TamaCatalog.getCollarInfo === "function") {
      return global.TamaCatalog.getCollarInfo(collarKey);
    }
    return { key: "crimson_red", hex: "#D9383A", accent_hex: "#991B1B" };
  }

  /**
   * Contrasting patch color for `bicolor` and `dappled` markings so every coat
   * color looks distinctly realistic and charming.
   */
  function getPatternPalette(primaryKey) {
    switch (primaryKey) {
      case "ivory_cream":
        return { patch: "#E8A464", dapple: "#C89566" }; // classic calico ginger/cream
      case "warm_ginger":
        return { patch: "#FFF8EC", dapple: "#B45E1E" };
      case "chestnut_brown":
        return { patch: "#F8EEDC", dapple: "#5A351F" };
      case "slate_black":
        return { patch: "#F5F1E8", dapple: "#64748B" };
      case "silver_grey":
        return { patch: "#FFFDF8", dapple: "#6B7280" };
      case "golden_honey":
        return { patch: "#FFFDF6", dapple: "#B87E16" };
      default:
        return { patch: "#E8A464", dapple: "#B4865B" };
    }
  }

  /**
   * Logo-matched glossy kawaii eye:
   * Dark-slate outer orb, soft teal (or amber on black coats) lower iris arc,
   * tiny cute outer lash flick, and twin crisp white round catchlights.
   */
  function renderKawaiiEye(cx, cy, r, irisHex, side) {
    const flickX = side === "L" ? cx - r - 2.6 : cx + r + 2.6;
    const flickStart = side === "L" ? cx - r * 0.72 : cx + r * 0.72;
    return `
      <g>
        <line x1="${flickStart}" y1="${cy - r * 0.62}" x2="${flickX}" y2="${cy - r * 0.92}"
              stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${INK}"/>
        <path d="M${cx - r * 0.62} ${cy + r * 0.12} A${r * 0.66} ${r * 0.66} 0 0 0 ${cx + r * 0.62} ${cy + r * 0.12} Q${cx} ${cy + r * 0.45} ${cx - r * 0.62} ${cy + r * 0.12} Z"
              fill="${escapeAttr(irisHex)}"/>
        <circle cx="${cx}" cy="${cy - r * 0.04}" r="${r * 0.42}" fill="#1A202C"/>
        <circle cx="${cx - r * 0.3}" cy="${cy - r * 0.32}" r="${Math.max(2.1, r * 0.31)}" fill="#FFFFFF"/>
        <circle cx="${cx + r * 0.28}" cy="${cy + r * 0.32}" r="${Math.max(1.1, r * 0.15)}" fill="#FFFFFF"/>
      </g>
    `;
  }

  // ==========================================================================
  // 3 Realistic Coat Patterns: solid, bicolor, dappled
  // ==========================================================================
  function renderPatternLayer(patternKey, primaryKey, species) {
    const pCol = getPatternPalette(primaryKey);
    const headY = species === "dove" ? 66 : species === "goldfish" ? 96 : species === "tortoise" ? 94 : 84;
    const bodyY = species === "dove" ? 136 : species === "goldfish" ? 114 : species === "tortoise" ? 124 : 146;

    if (patternKey === "bicolor") {
      if (species === "goldfish") {
        return `
          <g class="pet-pattern" opacity="0.92">
            <path d="M88 76 C104 68 126 70 138 86 C126 98 104 98 92 88 Z" fill="${pCol.patch}"/>
            <ellipse cx="128" cy="134" rx="18" ry="12" fill="${pCol.patch}" opacity="0.88"/>
          </g>
        `;
      }
      if (species === "tortoise") {
        return `
          <g class="pet-pattern" opacity="0.9">
            <path d="M80 96 C96 76 128 74 146 92 C132 104 102 106 80 96 Z" fill="${pCol.patch}" opacity="0.62"/>
            <circle cx="132" cy="126" r="12" fill="${pCol.patch}" opacity="0.6"/>
          </g>
        `;
      }
      return `
        <g class="pet-pattern" opacity="0.9">
          <!-- Asymmetric charming bicolor forehead/cheek patch -->
          <path d="M74 ${headY - 12} C82 ${headY - 29} 102 ${headY - 30} 108 ${headY - 14} C98 ${headY - 6} 84 ${headY - 5} 74 ${headY - 12} Z"
                fill="${pCol.patch}"/>
          <!-- Soft bicolor shoulder/flank patch -->
          <ellipse cx="132" cy="${bodyY + 4}" rx="17" ry="13" transform="rotate(-14 132 ${bodyY + 4})"
                   fill="${pCol.patch}" opacity="0.88"/>
        </g>
      `;
    }

    if (patternKey === "dappled") {
      if (species === "goldfish") {
        return `
          <g class="pet-pattern" opacity="0.72">
            <circle cx="102" cy="92" r="5.5" fill="${pCol.dapple}"/>
            <circle cx="118" cy="86" r="6.5" fill="${pCol.dapple}"/>
            <circle cx="132" cy="100" r="5" fill="${pCol.dapple}"/>
            <circle cx="114" cy="128" r="6" fill="${pCol.dapple}"/>
            <circle cx="130" cy="124" r="4.5" fill="${pCol.dapple}"/>
          </g>
        `;
      }
      if (species === "tortoise") {
        return `
          <g class="pet-pattern" opacity="0.76">
            <circle cx="94" cy="104" r="5.5" fill="${pCol.dapple}"/>
            <circle cx="116" cy="96" r="6.5" fill="${pCol.dapple}"/>
            <circle cx="136" cy="108" r="5.5" fill="${pCol.dapple}"/>
            <circle cx="106" cy="122" r="5" fill="${pCol.dapple}"/>
            <circle cx="128" cy="124" r="5" fill="${pCol.dapple}"/>
          </g>
        `;
      }
      return `
        <g class="pet-pattern" opacity="0.74">
          <!-- Soft tabby forehead bars + rounded flank dapples -->
          <path d="M101 ${headY - 22} Q110 ${headY - 17} 119 ${headY - 22}" stroke="${pCol.dapple}" stroke-width="3.6" stroke-linecap="round" fill="none"/>
          <path d="M104 ${headY - 14} Q110 ${headY - 10} 116 ${headY - 14}" stroke="${pCol.dapple}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
          <circle cx="84" cy="${bodyY + 2}" r="5.4" fill="${pCol.dapple}"/>
          <circle cx="92" cy="${bodyY + 14}" r="4.2" fill="${pCol.dapple}"/>
          <circle cx="136" cy="${bodyY + 2}" r="5.4" fill="${pCol.dapple}"/>
          <circle cx="128" cy="${bodyY + 14}" r="4.2" fill="${pCol.dapple}"/>
        </g>
      `;
    }

    // Default `solid`: clean signature logo forehead dot & subtle pastel belly glow
    if (species === "goldfish" || species === "tortoise") {
      return "";
    }
    return `
      <g class="pet-pattern" opacity="0.42">
        <circle cx="110" cy="${headY - 18}" r="4.2" fill="${pCol.dapple}"/>
      </g>
    `;
  }

  // ==========================================================================
  // Smooth Collar Band (5 Collar Colors) + 5 Lucky Accessories
  // ==========================================================================
  function renderCollarAndCharm(species, collarObj, accObj) {
    const colHex = escapeAttr(collarObj.hex || "#D9383A");
    const accMain = escapeAttr(accObj.hex || "#F4C430");
    const accSub = escapeAttr(accObj.accent_hex || "#B8860B");

    // Position the collar/band neatly for each species' silhouette
    let bandMarkup = "";
    let charmX = 110;
    let charmY = 136;

    if (species === "goldfish") {
      // Silky decorative lucky band ribbon curving softly near the fish's neck/pectoral curve
      bandMarkup = `
        <path d="M98 84 Q88 112 99 138" stroke="${INK}" stroke-width="11" fill="none" stroke-linecap="round"/>
        <path d="M98 84 Q88 112 99 138" stroke="${colHex}" stroke-width="5.6" fill="none" stroke-linecap="round"/>
      `;
      charmX = 94;
      charmY = 142;
    } else if (species === "tortoise") {
      // Cozy collar band around the baby tortoise's neck
      bandMarkup = `
        <path d="M74 118 Q62 128 76 140" stroke="${INK}" stroke-width="10.5" fill="none" stroke-linecap="round"/>
        <path d="M74 118 Q62 128 76 140" stroke="${colHex}" stroke-width="5.2" fill="none" stroke-linecap="round"/>
      `;
      charmX = 68;
      charmY = 144;
    } else if (species === "dove") {
      bandMarkup = `
        <path d="M92 106 Q110 116 128 106" stroke="${INK}" stroke-width="11" fill="none" stroke-linecap="round"/>
        <path d="M92 106 Q110 116 128 106" stroke="${colHex}" stroke-width="5.6" fill="none" stroke-linecap="round"/>
      `;
      charmX = 110;
      charmY = 122;
    } else {
      // Pill-shaped kawaii collar directly inspired by assets/logo.jpg
      bandMarkup = `
        <path d="M76 121 Q110 133 144 121" stroke="${INK}" stroke-width="12.5" fill="none" stroke-linecap="round"/>
        <path d="M76 121 Q110 133 144 121" stroke="${colHex}" stroke-width="6.8" fill="none" stroke-linecap="round"/>
      `;
      charmX = 110;
      charmY = 138;
    }

    let charmSvg = "";
    switch (accObj.key) {
      case "lucky_coin":
        // Signature oval brass coin tag matching assets/logo.jpg's iconic oval pendant!
        charmSvg = `
          <g transform="translate(${charmX} ${charmY})">
            <ellipse cx="0" cy="0" rx="12" ry="15.5" fill="${accMain}" stroke="${INK}" stroke-width="2.8"/>
            <ellipse cx="-3" cy="-4.5" rx="2.8" ry="4.5" fill="#FFFBEB" opacity="0.6"/>
            <line x1="-6.5" y1="-5" x2="6.5" y2="-5" stroke="${accSub}" stroke-width="1.8" stroke-linecap="round"/>
            <line x1="-7.5" y1="0" x2="7.5" y2="0" stroke="${accSub}" stroke-width="1.8" stroke-linecap="round"/>
            <line x1="-6.5" y1="5" x2="6.5" y2="5" stroke="${accSub}" stroke-width="1.8" stroke-linecap="round"/>
            <circle cx="0" cy="0" r="2.6" fill="${accSub}" opacity="0.65"/>
          </g>
        `;
        break;
      case "red_ribbon":
        charmSvg = `
          <g transform="translate(${charmX} ${charmY - 4})">
            <path d="M-2 0 L-15 -8 C-19 -2 -19 6 -14 10 L-2 3 Z" fill="${accMain}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M2 0 L15 -8 C19 -2 19 6 14 10 L2 3 Z" fill="${accMain}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M-3 4 L-9 17 L-2 13 Z" fill="${accMain}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
            <path d="M3 4 L9 17 L2 13 Z" fill="${accMain}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
            <circle cx="0" cy="1.5" r="4.5" fill="${accSub}" stroke="${INK}" stroke-width="2.2"/>
          </g>
        `;
        break;
      case "lucky_knot":
        charmSvg = `
          <g transform="translate(${charmX} ${charmY})">
            <rect x="-8" y="-8" width="16" height="16" rx="4" transform="rotate(45)" fill="${accMain}" stroke="${INK}" stroke-width="2.4"/>
            <circle cx="-8.5" cy="0" r="3.4" fill="${accMain}" stroke="${INK}" stroke-width="2"/>
            <circle cx="8.5" cy="0" r="3.4" fill="${accMain}" stroke="${INK}" stroke-width="2"/>
            <circle cx="0" cy="0" r="3.2" fill="${accSub}" stroke="${INK}" stroke-width="1.6"/>
            <line x1="0" y1="11" x2="0" y2="21" stroke="${accMain}" stroke-width="3.2" stroke-linecap="round"/>
            <line x1="-2.8" y1="15" x2="-4" y2="20" stroke="${accSub}" stroke-width="1.8" stroke-linecap="round"/>
            <line x1="2.8" y1="15" x2="4" y2="20" stroke="${accSub}" stroke-width="1.8" stroke-linecap="round"/>
          </g>
        `;
        break;
      case "clover_tag":
        charmSvg = `
          <g transform="translate(${charmX} ${charmY})">
            <circle cx="0" cy="0" r="12" fill="#FFFDF7" stroke="${INK}" stroke-width="2.6"/>
            <g fill="${accMain}" stroke="${INK}" stroke-width="1.3">
              <circle cx="-3.6" cy="-3.4" r="3.4"/>
              <circle cx="3.6" cy="-3.4" r="3.4"/>
              <circle cx="-3.6" cy="3" r="3.4"/>
              <circle cx="3.6" cy="3" r="3.4"/>
            </g>
            <circle cx="0" cy="0" r="1.8" fill="${accSub}"/>
            <path d="M0 4 Q1 9 4 10" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
          </g>
        `;
        break;
      case "gold_bell":
      default:
        charmSvg = `
          <g transform="translate(${charmX} ${charmY - 2})">
            <circle cx="0" cy="2" r="11" fill="${accMain}" stroke="${INK}" stroke-width="2.8"/>
            <circle cx="-3.6" cy="-2" r="2.8" fill="#FFFBEB" opacity="0.72"/>
            <line x1="-8.5" y1="3.5" x2="8.5" y2="3.5" stroke="${accSub}" stroke-width="2.4" stroke-linecap="round"/>
            <circle cx="0" cy="7.5" r="2.6" fill="${INK}"/>
            <line x1="0" y1="7.5" x2="0" y2="12.5" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
          </g>
        `;
        break;
    }

    return `<g class="pet-collar-charm">${bandMarkup}${charmSvg}</g>`;
  }

  // ==========================================================================
  // 8 Smooth, Rounded Kawaii Lucky Species (Matching assets/logo.jpg)
  // ==========================================================================
  function renderCat(uid, pal, irisHex, patternSvg, collarSvg) {
    return `
      <g class="pet-svg-float">
        <!-- Fluffy curving tail -->
        <g class="pet-tail-wag">
          <path d="M148 166 C178 164 190 136 174 120 C164 111 151 120 157 132 C161 140 158 152 145 154"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <!-- Chubby seated torso (logo-matched proportions) -->
        <ellipse cx="110" cy="150" rx="45" ry="37" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="158" rx="28" ry="22" fill="${pal.shadow_hex}" opacity="0.34"/>
        <!-- Raised friendly waving paw -->
        <g class="pet-paw-wave">
          <path d="M68 136 C49 124 47 98 62 90 C73 84 82 95 79 111 L78 126"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
          <ellipse cx="63" cy="102" rx="4.6" ry="3.8" fill="${EAR_PINK}"/>
        </g>
        <!-- Symmetrical rounded paws -->
        <ellipse cx="87" cy="182" rx="14.5" ry="9" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="133" cy="182" rx="14.5" ry="9" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <!-- Pointed kawaii ears -->
        <g class="pet-ears">
          <path d="M68 78 L63 36 L96 56 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M72 71 L70 46 L90 59 Z" fill="${EAR_PINK}"/>
          <path d="M152 78 L157 36 L124 56 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M148 71 L150 46 L130 59 Z" fill="${EAR_PINK}"/>
        </g>
        <!-- Smooth rounded kawaii head -->
        <ellipse cx="110" cy="89" rx="46" ry="37" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        ${patternSvg}
        <!-- Glossy logo-style eyes -->
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(91, 90, 9.6, irisHex, "L")}
          ${renderKawaiiEye(129, 90, 9.6, irisHex, "R")}
        </g>
        <!-- Rosy cheeks, pink nose, :3 smile & clean whiskers -->
        <ellipse cx="75" cy="101" rx="7.2" ry="4" fill="${CHEEK_PINK}" opacity="0.85"/>
        <ellipse cx="145" cy="101" rx="7.2" ry="4" fill="${CHEEK_PINK}" opacity="0.85"/>
        <polygon points="106.5,98 113.5,98 110,102.2" fill="${CHEEK_PINK}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M101 105 Q105.5 110 110 105 Q114.5 110 119 105" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        <g stroke="${INK}" stroke-width="2.2" stroke-linecap="round">
          <line x1="69" y1="92" x2="51" y2="88"/>
          <line x1="69" y1="99" x2="50" y2="100"/>
          <line x1="151" y1="92" x2="169" y2="88"/>
          <line x1="151" y1="99" x2="170" y2="100"/>
        </g>
        ${collarSvg}
      </g>
    `;
  }

  function renderRabbit(uid, pal, irisHex, patternSvg, collarSvg) {
    return `
      <g class="pet-svg-float">
        <!-- Fluffy cotton-ball tail -->
        <g class="pet-tail-wag">
          <circle cx="156" cy="160" r="17" fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.2"/>
        </g>
        <!-- Soft drooping kawaii Lop Rabbit ears -->
        <g class="pet-ears">
          <path d="M72 72 C52 78 44 108 52 132 C57 146 72 142 75 124 C78 108 77 90 78 78 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M67 88 C58 96 55 116 60 128 C64 134 70 128 71 116 Z" fill="${EAR_PINK}" opacity="0.85"/>
          <path d="M148 72 C168 78 176 108 168 132 C163 146 148 142 145 124 C142 108 143 90 142 78 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M153 88 C162 96 165 116 160 128 C156 134 150 128 149 116 Z" fill="${EAR_PINK}" opacity="0.85"/>
        </g>
        <!-- Plump bunny body -->
        <ellipse cx="110" cy="152" rx="42" ry="35" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="158" rx="26" ry="21" fill="${pal.highlight_hex}" opacity="0.55"/>
        <ellipse cx="87" cy="182" rx="14.5" ry="9" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="133" cy="182" rx="14.5" ry="9" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <!-- Round soft lop-bunny head -->
        <ellipse cx="110" cy="90" rx="44" ry="37" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(92, 91, 9.6, irisHex, "L")}
          ${renderKawaiiEye(128, 91, 9.6, irisHex, "R")}
        </g>
        <ellipse cx="77" cy="102" rx="7.2" ry="4" fill="${CHEEK_PINK}" opacity="0.85"/>
        <ellipse cx="143" cy="102" rx="7.2" ry="4" fill="${CHEEK_PINK}" opacity="0.85"/>
        <ellipse cx="110" cy="100" rx="4" ry="3" fill="${CHEEK_PINK}" stroke="${INK}" stroke-width="1.5"/>
        <path d="M102 107 Q106 111.5 110 106.5 Q114 111.5 118 107" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderShiba(uid, pal, irisHex, patternSvg, collarSvg) {
    const mask = pal.key === "slate_black" ? "#E8DFD1" : "#FFFDF8";
    return `
      <g class="pet-svg-float">
        <!-- Plump cinnamon-roll curled Shiba tail -->
        <g class="pet-tail-wag">
          <path d="M148 158 C176 156 186 128 171 113 C160 102 144 113 151 126 C156 135 166 130 164 122"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <!-- Chubby Shiba torso -->
        <ellipse cx="110" cy="151" rx="44" ry="36" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="157" rx="27" ry="23" fill="${mask}" opacity="0.92"/>
        <ellipse cx="87" cy="182" rx="13.5" ry="8.8" fill="${mask}" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="133" cy="182" rx="13.5" ry="8.8" fill="${mask}" stroke="${INK}" stroke-width="3.2"/>
        <!-- Perky triangular Shiba ears -->
        <g class="pet-ears">
          <path d="M68 78 L63 38 L95 56 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M72 72 L70 49 L89 60 Z" fill="${mask}"/>
          <path d="M152 78 L157 38 L125 56 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M148 72 L150 49 L131 60 Z" fill="${mask}"/>
        </g>
        <!-- Round head with creamy urajiro face mask & dot eyebrows -->
        <ellipse cx="110" cy="90" rx="46" ry="38" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <path d="M70 97 C74 82 91 85 101 91 C106 94 114 94 119 91 C129 85 146 82 150 97 C146 118 129 127 110 127 C91 127 74 118 70 97 Z"
              fill="${mask}"/>
        <ellipse cx="91" cy="75" rx="5.6" ry="3.2" fill="${mask}"/>
        <ellipse cx="129" cy="75" rx="5.6" ry="3.2" fill="${mask}"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(91, 90, 8.8, irisHex, "L")}
          ${renderKawaiiEye(129, 90, 8.8, irisHex, "R")}
        </g>
        <ellipse cx="75" cy="102" rx="6.8" ry="3.8" fill="${CHEEK_PINK}" opacity="0.72"/>
        <ellipse cx="145" cy="102" rx="6.8" ry="3.8" fill="${CHEEK_PINK}" opacity="0.72"/>
        <ellipse cx="110" cy="99" rx="5.6" ry="4" fill="${INK}"/>
        <ellipse cx="108.5" cy="97.8" rx="1.8" ry="1" fill="#FFFFFF" opacity="0.7"/>
        <path d="M101 107 Q105.5 112 110 107 Q114.5 112 119 107" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderDove(uid, pal, irisHex, patternSvg, collarSvg) {
    return `
      <g class="pet-svg-float">
        <!-- Soft fanned dove tail feathers -->
        <g class="pet-tail-wag">
          <path d="M138 150 C170 150 188 134 192 114 C174 122 162 126 148 126 Z"
                fill="${pal.shadow_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M140 158 C172 164 190 152 196 134 C178 140 164 142 148 140 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        </g>
        <!-- Dainty perched coral-gold dove feet -->
        <g stroke="${INK}" stroke-width="5.6" stroke-linecap="round">
          <line x1="97" y1="170" x2="95" y2="185"/>
          <line x1="123" y1="170" x2="125" y2="185"/>
        </g>
        <g stroke="#F59E0B" stroke-width="3" stroke-linecap="round">
          <line x1="97" y1="170" x2="95" y2="185"/>
          <line x1="95" y1="185" x2="85" y2="187"/>
          <line x1="95" y1="185" x2="103" y2="187"/>
          <line x1="123" y1="170" x2="125" y2="185"/>
          <line x1="125" y1="185" x2="117" y2="187"/>
          <line x1="125" y1="185" x2="135" y2="187"/>
        </g>
        <!-- Smooth plump kawaii dove torso -->
        <ellipse cx="110" cy="142" rx="45" ry="34" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="148" rx="28" ry="22" fill="${pal.highlight_hex}" opacity="0.65"/>
        <!-- Sleek folded rounded wings -->
        <g class="pet-wings">
          <path d="M68 134 C54 114 68 98 88 114 C94 128 89 150 74 154 Z"
                fill="${pal.shadow_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M152 134 C166 114 152 98 132 114 C126 128 131 150 146 154 Z"
                fill="${pal.shadow_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        </g>
        <!-- Graceful neck & round kawaii dove head -->
        <path d="M92 112 C92 90 95 72 110 68 C125 72 128 90 128 112 Z" fill="url(#${uid}_body)"/>
        <circle cx="110" cy="74" r="32" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <!-- Tiny gentle top feather tuft -->
        <path d="M106 43 C109 34 116 35 114 43" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(95, 75, 7.8, irisHex, "L")}
          ${renderKawaiiEye(125, 75, 7.8, irisHex, "R")}
        </g>
        <ellipse cx="83" cy="84" rx="5.8" ry="3.4" fill="${CHEEK_PINK}" opacity="0.82"/>
        <ellipse cx="137" cy="84" rx="5.8" ry="3.4" fill="${CHEEK_PINK}" opacity="0.82"/>
        <!-- Petite golden beak -->
        <path d="M104 82 Q110 79 116 82 L110 93 Z" fill="#FBBF24" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderGoldfish(uid, pal, irisHex, patternSvg, collarSvg) {
    return `
      <g class="pet-svg-float">
        <!-- Cute floating water bubbles -->
        <g class="pet-sparkle" fill="#E0F7FF" stroke="${INK}" stroke-width="1.8" opacity="0.85">
          <circle cx="52" cy="64" r="6.5"/>
          <circle cx="42" cy="48" r="4"/>
          <circle cx="164" cy="54" r="5"/>
        </g>
        <!-- Flowing double-lobe Ryukin tail fin -->
        <g class="pet-tail-wag">
          <path d="M146 112 C168 82 198 76 196 102 C194 116 176 120 162 120 C178 124 196 134 192 152 C188 172 162 158 144 134 Z"
                fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M154 114 C172 96 184 96 186 104 M154 126 C172 134 182 142 182 148"
                stroke="${pal.hex}" stroke-width="2.6" stroke-linecap="round" fill="none" opacity="0.75"/>
        </g>
        <!-- Rounded dorsal crest fin -->
        <path d="M88 76 C96 46 134 44 144 74 C128 70 106 70 88 76 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <!-- Bottom pelvic fin -->
        <path d="M108 156 C104 174 124 176 132 156 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <!-- Plump adorable Ryukin body -->
        <ellipse cx="106" cy="116" rx="52" ry="44" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="102" cy="132" rx="34" ry="20" fill="${pal.highlight_hex}" opacity="0.58"/>
        ${patternSvg}
        <!-- Cute fluttering side pectoral fin -->
        <g class="pet-wings">
          <path d="M114 126 C132 122 142 136 132 146 C122 152 110 142 114 126 Z"
                fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        </g>
        <!-- Glossy kawaii eyes, rosy cheeks & sweet little fish smile -->
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(74, 110, 9.4, irisHex, "L")}
          ${renderKawaiiEye(104, 110, 9.4, irisHex, "R")}
        </g>
        <ellipse cx="62" cy="122" rx="6.6" ry="3.8" fill="${CHEEK_PINK}" opacity="0.85"/>
        <ellipse cx="114" cy="122" rx="6.6" ry="3.8" fill="${CHEEK_PINK}" opacity="0.85"/>
        <path d="M82 123 Q89 129 96 123" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderTortoise(uid, pal, irisHex, patternSvg, collarSvg) {
    const shellRim = pal.shadow_hex;
    const starColor = pal.key === "ivory_cream" ? "#D99B4E" : "#FCE6A8";
    return `
      <g class="pet-svg-float">
        <!-- Cute little stubby tortoise tail -->
        <path d="M170 150 C184 150 186 160 172 162 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <!-- Four rounded kawaii paws -->
        <ellipse cx="86" cy="174" rx="14" ry="11" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="118" cy="176" rx="14" ry="11" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="152" cy="174" rx="14" ry="11" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <!-- Smooth domed Star Tortoise shell -->
        <path d="M68 152 C68 90 100 72 126 72 C156 72 180 96 180 152 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <!-- Star-scute geometric markings on dome -->
        <g stroke="${starColor}" stroke-width="3" stroke-linecap="round" opacity="0.86">
          <path d="M124 88 L124 114 M111 101 L137 101 M115 92 L133 110 M133 92 L115 110"/>
          <path d="M92 118 L104 134 M106 118 L90 134"/>
          <path d="M156 118 L144 134 M142 118 L158 134"/>
        </g>
        ${patternSvg}
        <!-- Smooth lower shell rim (plastron) -->
        <path d="M63 152 Q124 166 185 152 Q185 166 124 170 Q63 166 63 152 Z"
              fill="${shellRim}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        <!-- Chubby friendly tortoise head peeking forward -->
        <path d="M78 138 C64 136 52 122 50 104 C48 80 66 72 82 76 C98 80 106 96 100 116 C96 128 88 138 78 138 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(66, 98, 8.2, irisHex, "L")}
          ${renderKawaiiEye(89, 98, 8.2, irisHex, "R")}
        </g>
        <ellipse cx="57" cy="109" rx="5.5" ry="3.2" fill="${CHEEK_PINK}" opacity="0.82"/>
        <ellipse cx="97" cy="109" rx="5.5" ry="3.2" fill="${CHEEK_PINK}" opacity="0.82"/>
        <path d="M72 111 Q78 117 84 111" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderHamster(uid, pal, irisHex, patternSvg, collarSvg) {
    return `
      <g class="pet-svg-float">
        <!-- Tiny fluffy hamster tail nub -->
        <circle cx="158" cy="166" r="10.5" fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3"/>
        <!-- Cute round teddy hamster ears -->
        <g class="pet-ears">
          <circle cx="72" cy="62" r="16" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
          <circle cx="72" cy="62" r="8.5" fill="${EAR_PINK}"/>
          <circle cx="148" cy="62" r="16" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
          <circle cx="148" cy="62" r="8.5" fill="${EAR_PINK}"/>
        </g>
        <!-- Ultra-round plush loaf body -->
        <ellipse cx="110" cy="144" rx="52" ry="44" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="154" rx="33" ry="27" fill="${pal.highlight_hex}" opacity="0.72"/>
        <!-- Chubby hamster head with extra-puffy cheeks -->
        <path d="M62 96 C62 64 84 52 110 52 C136 52 158 64 158 96 C164 112 152 128 132 128 L88 128 C68 128 56 112 62 96 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        ${patternSvg}
        <!-- Glossy kawaii eyes -->
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(90, 91, 9.4, irisHex, "L")}
          ${renderKawaiiEye(130, 91, 9.4, irisHex, "R")}
        </g>
        <!-- Extra-rosy chubby cheek pouches -->
        <ellipse cx="73" cy="105" rx="9" ry="5.5" fill="${CHEEK_PINK}" opacity="0.88"/>
        <ellipse cx="147" cy="105" rx="9" ry="5.5" fill="${CHEEK_PINK}" opacity="0.88"/>
        <ellipse cx="110" cy="99" rx="4.2" ry="3.2" fill="${CHEEK_PINK}" stroke="${INK}" stroke-width="1.5"/>
        <path d="M102 106 Q106 111 110 106 Q114 111 118 106" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <!-- Tiny tucked paws & round feet -->
        <ellipse cx="94" cy="154" rx="8.5" ry="6.5" fill="${EAR_PINK}" stroke="${INK}" stroke-width="2.6"/>
        <ellipse cx="126" cy="154" rx="8.5" ry="6.5" fill="${EAR_PINK}" stroke="${INK}" stroke-width="2.6"/>
        <ellipse cx="86" cy="183" rx="13" ry="8" fill="${EAR_PINK}" stroke="${INK}" stroke-width="3"/>
        <ellipse cx="134" cy="183" rx="13" ry="8" fill="${EAR_PINK}" stroke="${INK}" stroke-width="3"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderHedgehog(uid, pal, irisHex, patternSvg, collarSvg) {
    const faceCream = pal.key === "slate_black" ? "#EDE6DA" : "#FFFBF2";
    return `
      <g class="pet-svg-float">
        <!-- Smooth scalloped kawaii spine hood -->
        <path d="M52 140 C42 114 48 80 68 62 C78 46 96 42 110 46 C124 42 142 46 152 62 C172 80 178 114 168 140 C172 162 154 182 110 182 C66 182 48 162 52 140 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <!-- Soft rounded spine scallop accents along hood -->
        <g stroke="${pal.stroke_hex}" stroke-width="2.6" stroke-linecap="round" fill="none" opacity="0.55">
          <path d="M62 84 Q68 74 78 78"/>
          <path d="M158 84 Q152 74 142 78"/>
          <path d="M56 112 Q64 104 72 110"/>
          <path d="M164 112 Q156 104 148 110"/>
        </g>
        <!-- Soft cream chubby hedgehog body & face -->
        <ellipse cx="110" cy="150" rx="40" ry="32" fill="${faceCream}" stroke="${INK}" stroke-width="3.2"/>
        <!-- Cute rounded ears peeking from hood -->
        <g class="pet-ears">
          <circle cx="72" cy="76" r="11" fill="${faceCream}" stroke="${INK}" stroke-width="3"/>
          <circle cx="72" cy="76" r="5.5" fill="${EAR_PINK}"/>
          <circle cx="148" cy="76" r="11" fill="${faceCream}" stroke="${INK}" stroke-width="3"/>
          <circle cx="148" cy="76" r="5.5" fill="${EAR_PINK}"/>
        </g>
        <!-- Rounded forehead & muzzle -->
        <ellipse cx="110" cy="96" rx="42" ry="34" fill="${faceCream}" stroke="${INK}" stroke-width="3.2"/>
        <!-- Cute pointed spine fringe across top forehead -->
        <path d="M72 78 Q91 60 110 74 Q129 60 148 78 Q138 56 110 56 Q82 56 72 78 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
        ${patternSvg}
        <!-- Glossy kawaii eyes, button nose & happy smile -->
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(92, 95, 9, irisHex, "L")}
          ${renderKawaiiEye(128, 95, 9, irisHex, "R")}
        </g>
        <ellipse cx="77" cy="106" rx="6.8" ry="3.8" fill="${CHEEK_PINK}" opacity="0.85"/>
        <ellipse cx="143" cy="106" rx="6.8" ry="3.8" fill="${CHEEK_PINK}" opacity="0.85"/>
        <ellipse cx="110" cy="103" rx="5.2" ry="4" fill="${INK}"/>
        <circle cx="108.5" cy="101.6" r="1.4" fill="#FFFFFF"/>
        <path d="M102 110 Q110 116 118 110" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <!-- Tiny stubby paws -->
        <ellipse cx="86" cy="182" rx="12" ry="8" fill="${faceCream}" stroke="${INK}" stroke-width="3"/>
        <ellipse cx="134" cy="182" rx="12" ry="8" fill="${faceCream}" stroke="${INK}" stroke-width="3"/>
        ${collarSvg}
      </g>
    `;
  }

  /**
   * Main public procedural kawaii SVG renderer.
   */
  function renderPetSVG(
    species,
    primary,
    secondary,
    tertiary,
    collarColor = "crimson_red",
    size = 180
  ) {
    // Graceful compatibility if called with 5 args (species, p, s, t, size)
    if (typeof collarColor === "number") {
      size = collarColor;
      collarColor = "crimson_red";
    }

    const sp = String(species || "cat").trim().toLowerCase();
    const pKey = String(primary || "ivory_cream").trim().toLowerCase();
    const sKey = String(secondary || "solid").trim().toLowerCase();
    const tKey = String(tertiary || "gold_bell").trim().toLowerCase();
    const cKey = String(collarColor || "crimson_red").trim().toLowerCase();

    const safeSize = Number.isFinite(Number(size)) && Number(size) > 0 ? Math.round(Number(size)) : 180;
    const pal = getPalette(pKey);
    const acc = getAccessory(tKey);
    const collar = getCollar(cKey);

    // Logo-matched glossy eye iris: soft teal (#5CB3B8) on most coats, warm gold on charcoal black
    const irisHex = pKey === "slate_black" ? "#F6C85F" : "#5CB3B8";

    svgInstanceCounter += 1;
    const uid = `tn${svgInstanceCounter}`;

    const patternSvg = renderPatternLayer(sKey, pal.key, sp);
    const collarSvg = renderCollarAndCharm(sp, collar, acc);

    let bodySvg = "";
    switch (sp) {
      case "rabbit":
        bodySvg = renderRabbit(uid, pal, irisHex, patternSvg, collarSvg);
        break;
      case "shiba":
        bodySvg = renderShiba(uid, pal, irisHex, patternSvg, collarSvg);
        break;
      case "dove":
        bodySvg = renderDove(uid, pal, irisHex, patternSvg, collarSvg);
        break;
      case "goldfish":
        bodySvg = renderGoldfish(uid, pal, irisHex, patternSvg, collarSvg);
        break;
      case "tortoise":
        bodySvg = renderTortoise(uid, pal, irisHex, patternSvg, collarSvg);
        break;
      case "hamster":
        bodySvg = renderHamster(uid, pal, irisHex, patternSvg, collarSvg);
        break;
      case "hedgehog":
        bodySvg = renderHedgehog(uid, pal, irisHex, patternSvg, collarSvg);
        break;
      case "cat":
      default:
        bodySvg = renderCat(uid, pal, irisHex, patternSvg, collarSvg);
        break;
    }

    const groundShadow =
      sp === "goldfish"
        ? `<ellipse class="pet-ground-shadow" cx="110" cy="192" rx="54" ry="10" fill="#5CB3B8" opacity="0.32"/>`
        : `<ellipse class="pet-ground-shadow" cx="110" cy="196" rx="50" ry="10" fill="#2D5A42" opacity="0.24"/>`;

    const ariaLabel = escapeAttr(`${pKey} ${sKey} ${sp} with ${tKey} and ${cKey} collar`);

    return `
      <svg
        class="pet-svg-root"
        width="${safeSize}"
        height="${safeSize}"
        viewBox="0 0 220 220"
        role="img"
        aria-label="${ariaLabel}"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="${uid}_body" x1="18%" y1="10%" x2="82%" y2="95%">
            <stop offset="0%" stop-color="${escapeAttr(pal.highlight_hex || pal.hex)}"/>
            <stop offset="56%" stop-color="${escapeAttr(pal.hex)}"/>
            <stop offset="100%" stop-color="${escapeAttr(pal.shadow_hex || pal.hex)}"/>
          </linearGradient>
        </defs>
        ${groundShadow}
        ${bodySvg}
      </svg>
    `.trim();
  }

  global.renderPetSVG = renderPetSVG;
})(window);
