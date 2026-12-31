/**
 * Tama-Neko 2: Kounkaie — Hand-Inked Kawaii Vector Pet Renderer
 *
 * Supports:
 * - All 12 Landmark Lucky Species:
 *   cat, oyen, scottish_fold, shiba, corgi, pomeranian, arowana,
 *   goldfish, sugar_glider, hedgehog, rabbit, tortoise
 *   (plus legacy v2.1 dove & hamster so existing pets render seamlessly)
 * - Pet Gender (`female` with subtle expressive eyelashes / `male` crisp clean eyes)
 * - 5-Stage Real-Time Aging visuals (`infant`, `kid`, `teen`, `rookie`, `mature`)
 * - All 8 coat colors, 4 realistic patterns, 5 lucky accessories, and 5 collar colors
 *
 * Signature (fully backwards-compatible):
 *   renderPetSVG(species, primary, secondary, tertiary, collarColor = "crimson_red", size = 180, options = {})
 *   where options = { gender?: "female"|"male", stage?: "infant"|"kid"|"teen"|"rookie"|"mature" }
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

  function getPatternPalette(primaryKey) {
    switch (primaryKey) {
      case "ivory_cream":
        return { patch: "#E8A464", dapple: "#C89566" };
      case "warm_ginger":
        return { patch: "#FFF8EC", dapple: "#B45E1E" };
      case "chestnut_brown":
        return { patch: "#F8EEDC", dapple: "#5A351F" };
      case "slate_black":
        return { patch: "#F5F1E8", dapple: "#64748B" };
      case "silver_grey":
        return { patch: "#FFFDF8", dapple: "#6B7280", frost: "#FFFFFF" };
      case "golden_honey":
        return { patch: "#FFFDF6", dapple: "#B87E16", frost: "#FFFBEB" };
      case "cinnamon_fawn":
        return { patch: "#FFF6EA", dapple: "#87512C", frost: "#FFFBF5" };
      case "pearl_mist":
        return { patch: "#B9C9DA", dapple: "#7B8DA1", frost: "#FFFFFF" };
      default:
        return { patch: "#E8A464", dapple: "#B4865B", frost: "#FFFDF8" };
    }
  }

  /**
   * Glossy hand-inked kawaii eye:
   * - Female pets receive subtle expressive curved eyelashes on the outer upper rim.
   * - Male pets have crisp clean lash-free anime/kawaii eyes.
   * - Infant stage scales eye radius gently larger for adorable baby proportions.
   */
  function renderKawaiiEye(cx, cy, baseR, irisHex, side, gender, stage) {
    const r = stage === "infant" ? baseR * 1.18 : stage === "kid" ? baseR * 1.07 : baseR;
    let lashes = "";
    if (gender === "female") {
      const dir = side === "L" ? -1 : 1;
      const x1 = cx + dir * r * 0.72;
      const y1 = cy - r * 0.62;
      const x2 = cx + dir * (r + 3.4);
      const y2 = cy - r * 0.98;
      const x3 = cx + dir * r * 0.92;
      const y3 = cy - r * 0.34;
      const x4 = cx + dir * (r + 3.8);
      const y4 = cy - r * 0.48;
      lashes = `
        <path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${(x1 + dir * 2).toFixed(1)} ${(y1 - 2.2).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"
              stroke="${INK}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <path d="M${x3.toFixed(1)} ${y3.toFixed(1)} Q${(x3 + dir * 1.8).toFixed(1)} ${(y3 - 1).toFixed(1)} ${x4.toFixed(1)} ${y4.toFixed(1)}"
              stroke="${INK}" stroke-width="2" stroke-linecap="round" fill="none"/>
      `;
    }
    return `
      <g>
        ${lashes}
        <circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}" fill="${INK}"/>
        <path d="M${(cx - r * 0.62).toFixed(1)} ${(cy + r * 0.12).toFixed(1)} A${(r * 0.66).toFixed(1)} ${(r * 0.66).toFixed(1)} 0 0 0 ${(cx + r * 0.62).toFixed(1)} ${(cy + r * 0.12).toFixed(1)} Q${cx} ${(cy + r * 0.45).toFixed(1)} ${(cx - r * 0.62).toFixed(1)} ${(cy + r * 0.12).toFixed(1)} Z"
              fill="${escapeAttr(irisHex)}"/>
        <circle cx="${cx}" cy="${(cy - r * 0.04).toFixed(1)}" r="${(r * 0.42).toFixed(2)}" fill="#1A202C"/>
        <circle cx="${(cx - r * 0.3).toFixed(1)}" cy="${(cy - r * 0.32).toFixed(1)}" r="${Math.max(2.1, r * 0.32).toFixed(2)}" fill="#FFFFFF"/>
        <circle cx="${(cx + r * 0.28).toFixed(1)}" cy="${(cy + r * 0.32).toFixed(1)}" r="${Math.max(1.1, r * 0.16).toFixed(2)}" fill="#FFFFFF"/>
      </g>
    `;
  }

  function renderCheeks(lx, rx, cy, stage) {
    const rxW = stage === "kid" ? 8.8 : stage === "infant" ? 8.2 : 7.0;
    const ryH = stage === "kid" ? 5.0 : stage === "infant" ? 4.6 : 3.9;
    const op = stage === "kid" ? "0.94" : "0.84";
    return `
      <ellipse cx="${lx}" cy="${cy}" rx="${rxW}" ry="${ryH}" fill="${CHEEK_PINK}" opacity="${op}"/>
      <ellipse cx="${rx}" cy="${cy}" rx="${rxW}" ry="${ryH}" fill="${CHEEK_PINK}" opacity="${op}"/>
    `;
  }

  // ==========================================================================
  // 4 Realistic Coat Patterns: solid, bicolor, dappled, tuxedo
  // ==========================================================================
  function renderPatternLayer(patternKey, primaryKey, species) {
    const pCol = getPatternPalette(primaryKey);
    const isFish = species === "goldfish" || species === "arowana";
    const headY =
      species === "dove"
        ? 66
        : isFish
          ? 96
          : species === "tortoise"
            ? 94
            : 84;
    const bodyY =
      species === "dove"
        ? 136
        : isFish
          ? 114
          : species === "tortoise"
            ? 124
            : 146;

    if (patternKey === "bicolor") {
      if (species === "arowana") {
        return `
          <g class="pet-pattern" opacity="0.88">
            <path d="M58 102 C82 90 126 92 152 106 C128 114 84 114 58 102 Z" fill="${pCol.patch}" opacity="0.72"/>
          </g>
        `;
      }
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
          <path d="M74 ${headY - 12} C82 ${headY - 29} 102 ${headY - 30} 108 ${headY - 14} C98 ${headY - 6} 84 ${headY - 5} 74 ${headY - 12} Z"
                fill="${pCol.patch}"/>
          <ellipse cx="132" cy="${bodyY + 4}" rx="17" ry="13" transform="rotate(-14 132 ${bodyY + 4})"
                   fill="${pCol.patch}" opacity="0.88"/>
        </g>
      `;
    }

    if (patternKey === "dappled") {
      if (species === "arowana") {
        return `
          <g class="pet-pattern" stroke="${pCol.dapple}" stroke-width="2.2" fill="none" opacity="0.72">
            <path d="M90 104 A8 8 0 0 1 90 120 M106 102 A8 8 0 0 1 106 118 M122 104 A8 8 0 0 1 122 120 M138 106 A7 7 0 0 1 138 120"/>
          </g>
        `;
      }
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
          <path d="M101 ${headY - 22} Q110 ${headY - 17} 119 ${headY - 22}" stroke="${pCol.dapple}" stroke-width="3.6" stroke-linecap="round" fill="none"/>
          <path d="M104 ${headY - 14} Q110 ${headY - 10} 116 ${headY - 14}" stroke="${pCol.dapple}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
          <circle cx="84" cy="${bodyY + 2}" r="5.4" fill="${pCol.dapple}"/>
          <circle cx="92" cy="${bodyY + 14}" r="4.2" fill="${pCol.dapple}"/>
          <circle cx="136" cy="${bodyY + 2}" r="5.4" fill="${pCol.dapple}"/>
          <circle cx="128" cy="${bodyY + 14}" r="4.2" fill="${pCol.dapple}"/>
        </g>
      `;
    }

    if (patternKey === "tuxedo") {
      const frost = pCol.frost || "#FFFDF8";
      if (species === "arowana") {
        return `
          <g class="pet-pattern" opacity="0.9">
            <path d="M72 118 C96 128 132 128 154 116 C132 135 94 135 72 118 Z" fill="${frost}"/>
            <ellipse cx="76" cy="108" rx="9" ry="5" fill="${frost}" opacity="0.8"/>
          </g>
        `;
      }
      if (species === "goldfish") {
        return `
          <g class="pet-pattern" opacity="0.92">
            <path d="M88 122 C102 136 124 138 138 126 C126 144 98 144 88 122 Z" fill="${frost}"/>
            <ellipse cx="94" cy="96" rx="10" ry="7" fill="${frost}" opacity="0.85"/>
          </g>
        `;
      }
      if (species === "tortoise") {
        return `
          <g class="pet-pattern" opacity="0.86">
            <path d="M78 126 Q114 140 150 126 Q114 146 78 126 Z" fill="${frost}"/>
            <ellipse cx="114" cy="98" rx="16" ry="7" fill="${frost}" opacity="0.65"/>
          </g>
        `;
      }
      return `
        <g class="pet-pattern" opacity="0.94">
          <path d="M98 ${headY + 3} Q110 ${headY - 5} 122 ${headY + 3} Q116 ${headY + 14} 110 ${headY + 14} Q104 ${headY + 14} 98 ${headY + 3} Z"
                fill="${frost}"/>
          <path d="M92 ${bodyY - 12} Q110 ${bodyY - 18} 128 ${bodyY - 12} Q124 ${bodyY + 16} 110 ${bodyY + 18} Q96 ${bodyY + 16} 92 ${bodyY - 12} Z"
                fill="${frost}"/>
          <ellipse cx="90" cy="${bodyY + 20}" rx="7.5" ry="4.5" fill="${frost}"/>
          <ellipse cx="130" cy="${bodyY + 20}" rx="7.5" ry="4.5" fill="${frost}"/>
        </g>
      `;
    }

    if (isFish || species === "tortoise") {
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

    let bandMarkup = "";
    let charmX = 110;
    let charmY = 136;

    if (species === "goldfish") {
      bandMarkup = `
        <path d="M98 84 Q88 112 99 138" stroke="${INK}" stroke-width="11" fill="none" stroke-linecap="round"/>
        <path d="M98 84 Q88 112 99 138" stroke="${colHex}" stroke-width="5.6" fill="none" stroke-linecap="round"/>
      `;
      charmX = 94;
      charmY = 142;
    } else if (species === "arowana") {
      bandMarkup = `
        <path d="M84 95 Q76 116 86 136" stroke="${INK}" stroke-width="10.5" fill="none" stroke-linecap="round"/>
        <path d="M84 95 Q76 116 86 136" stroke="${colHex}" stroke-width="5.2" fill="none" stroke-linecap="round"/>
      `;
      charmX = 81;
      charmY = 142;
    } else if (species === "tortoise") {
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
  // 5-Stage Real-Time Aging Overlays & Stage Proportion Wrappers
  // ==========================================================================
  function getStageTransform(stage) {
    switch (stage) {
      case "infant":
        // Smaller, adorable newborn baby proportions seated closer to ground
        return "translate(110 194) scale(0.76, 0.72) translate(-110 -194)";
      case "kid":
        // Playful smaller proportions
        return "translate(110 194) scale(0.86, 0.85) translate(-110 -194)";
      case "teen":
        // Taller, lively stance
        return "translate(110 194) scale(0.94, 1.03) translate(-110 -194)";
      case "rookie":
        // Near full size
        return "translate(110 194) scale(0.98, 0.99) translate(-110 -194)";
      case "mature":
      default:
        // Full final proportions
        return "translate(110 194) scale(1.03, 1.03) translate(-110 -194)";
    }
  }

  function renderStageBackAura(stage, uid) {
    if (stage === "rookie") {
      return `
        <g class="pet-stage-aura-rookie" opacity="0.65">
          <circle cx="110" cy="118" r="80" fill="none" stroke="#34D399" stroke-width="2.6" stroke-dasharray="10 8"/>
          <circle cx="110" cy="118" r="72" fill="url(#${uid}_rookieAura)" opacity="0.32"/>
        </g>
      `;
    }
    if (stage === "mature") {
      return `
        <g class="pet-stage-aura-mature">
          <circle cx="110" cy="116" r="88" fill="url(#${uid}_matureAura)" opacity="0.48"/>
          <circle cx="110" cy="116" r="82" fill="none" stroke="#FBBF24" stroke-width="2.6" stroke-dasharray="14 6" opacity="0.8"/>
        </g>
      `;
    }
    if (stage === "infant") {
      return `
        <g opacity="0.55">
          <circle cx="110" cy="134" r="56" fill="#FEF3C7" opacity="0.45"/>
        </g>
      `;
    }
    return "";
  }

  function renderStageFrontSparkles(stage) {
    if (stage === "infant") {
      return `
        <g class="pet-sparkle" fill="#FDE68A" stroke="${INK}" stroke-width="1.3">
          <path d="M56 84 L58 78 L60 84 L66 86 L60 88 L58 94 L56 88 L50 86 Z"/>
          <circle cx="164" cy="94" r="3.4" fill="#FBCFE8"/>
        </g>
      `;
    }
    if (stage === "rookie") {
      return `
        <g class="pet-sparkle" fill="#A7F3D0" stroke="${INK}" stroke-width="1.2">
          <path d="M40 72 L42 66 L44 72 L50 74 L44 76 L42 82 L40 76 L34 74 Z"/>
          <path d="M174 62 L175.5 57 L177 62 L182 63.5 L177 65 L175.5 70 L174 65 L169 63.5 Z"/>
        </g>
      `;
    }
    if (stage === "mature") {
      return `
        <g class="pet-sparkle" fill="#FDE047" stroke="${INK}" stroke-width="1.3">
          <path d="M36 62 L39 52 L42 62 L52 65 L42 68 L39 78 L36 68 L26 65 Z"/>
          <path d="M174 52 L176.5 44 L179 52 L187 54.5 L179 57 L176.5 65 L174 57 L166 54.5 Z"/>
          <path d="M180 144 L182 138 L184 144 L190 146 L184 148 L182 154 L180 148 L174 146 Z"/>
          <circle cx="44" cy="146" r="3.6" fill="#FEF08A"/>
        </g>
      `;
    }
    return "";
  }

  // ==========================================================================
  // 12 Landmark Lucky Species (+ Legacy Dove & Hamster)
  // ==========================================================================
  function renderCat(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    return `
      <g class="pet-svg-float">
        <g class="pet-tail-wag">
          <path d="M148 166 C178 164 190 136 174 120 C164 111 151 120 157 132 C161 140 158 152 145 154"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <ellipse cx="110" cy="150" rx="45" ry="37" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="158" rx="28" ry="22" fill="${pal.shadow_hex}" opacity="0.34"/>
        <g class="pet-paw-wave">
          <path d="M68 136 C49 124 47 98 62 90 C73 84 82 95 79 111 L78 126"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
          <ellipse cx="63" cy="102" rx="4.6" ry="3.8" fill="${EAR_PINK}"/>
        </g>
        <ellipse cx="87" cy="182" rx="14.5" ry="9" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="133" cy="182" rx="14.5" ry="9" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <g class="pet-ears">
          <path d="M68 78 L63 36 L96 56 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M72 71 L70 46 L90 59 Z" fill="${EAR_PINK}"/>
          <path d="M152 78 L157 36 L124 56 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M148 71 L150 46 L130 59 Z" fill="${EAR_PINK}"/>
        </g>
        <ellipse cx="110" cy="89" rx="46" ry="37" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(91, 90, 9.6, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(129, 90, 9.6, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(75, 145, 101, stage)}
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

  function renderOyen(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    const stripeHex = pal.key === "slate_black" ? "#64748B" : "#B45309";
    return `
      <g class="pet-svg-float">
        <!-- Bold swishing striped Oyen tail -->
        <g class="pet-tail-wag">
          <path d="M148 164 C180 158 192 126 176 106 C166 95 152 104 158 118 C164 130 160 148 144 152"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M167 118 L178 122 M164 134 L176 138" stroke="${stripeHex}" stroke-width="3.2" stroke-linecap="round"/>
        </g>
        <!-- Sturdy confident Oyen body with cream belly bib -->
        <ellipse cx="110" cy="152" rx="46" ry="36" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="156" rx="28" ry="23" fill="#FFF7ED" opacity="0.88"/>
        <!-- Side tabby tiger stripes -->
        <path d="M68 146 Q78 148 82 144 M69 158 Q79 160 84 156 M152 146 Q142 148 138 144 M151 158 Q141 160 136 156"
              stroke="${stripeHex}" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.72"/>
        <!-- Two sturdy front paws & cheerful white socks -->
        <ellipse cx="86" cy="182" rx="15" ry="9" fill="#FFF7ED" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="134" cy="182" rx="15" ry="9" fill="#FFF7ED" stroke="${INK}" stroke-width="3.2"/>
        <!-- Tall alert Oyen ears with ear tufts -->
        <g class="pet-ears">
          <path d="M67 77 L61 33 L97 54 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M72 70 L69 44 L90 57 Z" fill="${EAR_PINK}"/>
          <path d="M153 77 L159 33 L123 54 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M148 70 L151 44 L130 57 Z" fill="${EAR_PINK}"/>
        </g>
        <!-- Wide sunny Oyen head with iconic M-tabby forehead stripes -->
        <ellipse cx="110" cy="89" rx="48" ry="37" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <path d="M97 57 L101 69 M110 54 L110 68 M123 57 L119 69" stroke="${stripeHex}" stroke-width="3.4" stroke-linecap="round"/>
        <ellipse cx="110" cy="106" rx="22" ry="13" fill="#FFF7ED" opacity="0.9"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(90, 89, 9.6, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(130, 89, 9.6, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(73, 147, 100, stage)}
        <polygon points="106,97 114,97 110,101.8" fill="#F97316" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
        <!-- Big cheerful fearless Oyen grin -->
        <path d="M99 104 Q104.5 111 110 105 Q115.5 111 121 104" stroke="${INK}" stroke-width="2.7" fill="none" stroke-linecap="round"/>
        <g stroke="${INK}" stroke-width="2.2" stroke-linecap="round">
          <line x1="68" y1="92" x2="49" y2="87"/>
          <line x1="68" y1="100" x2="48" y2="101"/>
          <line x1="152" y1="92" x2="171" y2="87"/>
          <line x1="152" y1="100" x2="172" y2="101"/>
        </g>
        ${collarSvg}
      </g>
    `;
  }

  function renderScottishFold(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    return `
      <g class="pet-svg-float">
        <!-- Plush rounded tail curled neatly -->
        <g class="pet-tail-wag">
          <path d="M148 168 C174 166 184 148 172 138 C162 132 154 142 156 150"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <!-- Extra-plush chubby owl-cat loaf body -->
        <ellipse cx="110" cy="152" rx="48" ry="36" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="158" rx="30" ry="22" fill="${pal.highlight_hex}" opacity="0.56"/>
        <ellipse cx="88" cy="182" rx="14" ry="8.8" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="132" cy="182" rx="14" ry="8.8" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <!-- Extra-round owl-like Scottish Fold head -->
        <circle cx="110" cy="91" r="43" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <!-- Signature adorably folded-down triangular ears -->
        <g class="pet-ears">
          <path d="M68 78 C64 60 76 52 94 58 C82 65 76 74 72 82 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M152 78 C156 60 144 52 126 58 C138 65 144 74 148 82 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        </g>
        ${patternSvg}
        <!-- Extra-big soulful round owl-cat eyes -->
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(91, 92, 10.6, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(129, 92, 10.6, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(74, 146, 103, stage)}
        <ellipse cx="110" cy="100" rx="3.8" ry="2.8" fill="${CHEEK_PINK}" stroke="${INK}" stroke-width="1.5"/>
        <path d="M102 106 Q106 110.5 110 105.5 Q114 110.5 118 106" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <g stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity="0.85">
          <line x1="68" y1="95" x2="53" y2="93"/>
          <line x1="68" y1="102" x2="53" y2="104"/>
          <line x1="152" y1="95" x2="167" y2="93"/>
          <line x1="152" y1="102" x2="167" y2="104"/>
        </g>
        ${collarSvg}
      </g>
    `;
  }

  function renderShiba(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    const mask = pal.key === "slate_black" ? "#E8DFD1" : "#FFFDF8";
    return `
      <g class="pet-svg-float">
        <g class="pet-tail-wag">
          <path d="M148 158 C176 156 186 128 171 113 C160 102 144 113 151 126 C156 135 166 130 164 122"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <ellipse cx="110" cy="151" rx="44" ry="36" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="157" rx="27" ry="23" fill="${mask}" opacity="0.92"/>
        <ellipse cx="87" cy="182" rx="13.5" ry="8.8" fill="${mask}" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="133" cy="182" rx="13.5" ry="8.8" fill="${mask}" stroke="${INK}" stroke-width="3.2"/>
        <g class="pet-ears">
          <path d="M68 78 L63 38 L95 56 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M72 72 L70 49 L89 60 Z" fill="${mask}"/>
          <path d="M152 78 L157 38 L125 56 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M148 72 L150 49 L131 60 Z" fill="${mask}"/>
        </g>
        <ellipse cx="110" cy="90" rx="46" ry="38" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <path d="M70 97 C74 82 91 85 101 91 C106 94 114 94 119 91 C129 85 146 82 150 97 C146 118 129 127 110 127 C91 127 74 118 70 97 Z"
              fill="${mask}"/>
        <ellipse cx="91" cy="75" rx="5.6" ry="3.2" fill="${mask}"/>
        <ellipse cx="129" cy="75" rx="5.6" ry="3.2" fill="${mask}"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(91, 90, 8.8, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(129, 90, 8.8, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(75, 145, 102, stage)}
        <ellipse cx="110" cy="99" rx="5.6" ry="4" fill="${INK}"/>
        <ellipse cx="108.5" cy="97.8" rx="1.8" ry="1" fill="#FFFFFF" opacity="0.7"/>
        <path d="M101 107 Q105.5 112 110 107 Q114.5 112 119 107" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderCorgi(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    const white = "#FFFDF8";
    return `
      <g class="pet-svg-float">
        <!-- Fluffy Corgi loaf-puff tail nub -->
        <g class="pet-tail-wag">
          <ellipse cx="160" cy="158" rx="14" ry="11" fill="${white}" stroke="${INK}" stroke-width="3.2"/>
        </g>
        <!-- Plump Corgi loaf torso with snowy chest ruff -->
        <ellipse cx="110" cy="154" rx="48" ry="34" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <path d="M84 128 C78 148 86 176 110 178 C134 176 142 148 136 128 Z" fill="${white}"/>
        <!-- Cute short stubby white Corgi paws -->
        <ellipse cx="84" cy="183" rx="14" ry="8" fill="${white}" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="136" cy="183" rx="14" ry="8" fill="${white}" stroke="${INK}" stroke-width="3.2"/>
        <!-- Giant oversized rounded Corgi radar ears -->
        <g class="pet-ears">
          <path d="M74 74 C52 52 52 24 72 24 C86 24 94 46 95 64 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M74 66 C61 52 61 36 72 35 C81 35 86 50 87 62 Z" fill="${EAR_PINK}"/>
          <path d="M146 74 C168 52 168 24 148 24 C134 24 126 46 125 64 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M146 66 C159 52 159 36 148 35 C139 35 134 50 133 62 Z" fill="${EAR_PINK}"/>
        </g>
        <!-- Smiling Corgi head with classic white forehead blaze & muzzle -->
        <ellipse cx="110" cy="92" rx="45" ry="36" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <path d="M104 58 L116 58 L119 92 C134 94 144 102 142 114 C136 124 124 128 110 128 C96 128 84 124 78 114 C76 102 86 94 101 92 Z"
              fill="${white}"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(90, 91, 9.0, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(130, 91, 9.0, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(75, 145, 104, stage)}
        <ellipse cx="110" cy="100" rx="5.8" ry="4.2" fill="${INK}"/>
        <ellipse cx="108.5" cy="98.6" rx="1.8" ry="1" fill="#FFFFFF" opacity="0.7"/>
        <!-- Happy open Corgi smile with tiny pink tongue -->
        <path d="M101 107 Q110 115 119 107" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        <path d="M106 111 C106 118 114 118 114 111 Z" fill="${CHEEK_PINK}" stroke="${INK}" stroke-width="1.8"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderPomeranian(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    return `
      <g class="pet-svg-float">
        <!-- Fluffy curled cloud-plume Pomeranian tail -->
        <g class="pet-tail-wag">
          <path d="M148 156 C182 152 192 120 176 100 C166 90 150 96 150 112 C142 114 142 128 152 132"
                fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <!-- Round puffy Pomeranian body -->
        <ellipse cx="110" cy="152" rx="44" ry="34" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <!-- Scalloped cloud-like fluffy lion-mane ruff -->
        <path d="M62 128 C54 114 66 102 78 108 C86 96 102 98 110 104 C118 98 134 96 142 108 C154 102 166 114 158 128 C164 144 148 156 134 152 C126 164 114 164 110 156 C106 164 94 164 86 152 C72 156 56 144 62 128 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        <ellipse cx="89" cy="182" rx="12.5" ry="8" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3"/>
        <ellipse cx="131" cy="182" rx="12.5" ry="8" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3"/>
        <!-- Petite perky Pomeranian ears -->
        <g class="pet-ears">
          <path d="M74 68 L70 38 L94 54 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M77 63 L75 47 L89 56 Z" fill="${EAR_PINK}"/>
          <path d="M146 68 L150 38 L126 54 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M143 63 L145 47 L131 56 Z" fill="${EAR_PINK}"/>
        </g>
        <!-- Fluffy rounded fox-smile Pomeranian head -->
        <ellipse cx="110" cy="89" rx="44" ry="35" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(92, 89, 8.8, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(128, 89, 8.8, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(76, 144, 100, stage)}
        <ellipse cx="110" cy="98" rx="4.8" ry="3.6" fill="${INK}"/>
        <path d="M102 105 Q106 110 110 105 Q114 110 118 105" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderArowana(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    const scaleStroke = pal.key === "slate_black" ? "#94A3B8" : pal.stroke_hex;
    return `
      <g class="pet-svg-float">
        <!-- Shimmering water bubbles & golden droplets -->
        <g class="pet-sparkle" fill="#FEF3C7" stroke="${INK}" stroke-width="1.6" opacity="0.88">
          <circle cx="44" cy="70" r="5.5"/>
          <circle cx="56" cy="54" r="3.5"/>
          <circle cx="174" cy="64" r="4.5"/>
        </g>
        <!-- Sweeping Dragon-Fish tail fan -->
        <g class="pet-tail-wag">
          <path d="M158 106 C176 82 200 84 198 112 C196 140 176 144 158 124 Z"
                fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M164 112 L188 102 M164 116 L190 116 M164 120 L186 128"
                stroke="${pal.hex}" stroke-width="2.2" stroke-linecap="round"/>
        </g>
        <!-- Long sweeping dorsal & anal fins (signature Arowana silhouette) -->
        <path d="M112 86 C132 68 158 70 166 94 C150 92 130 90 112 86 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M108 140 C128 160 158 158 166 132 C148 136 128 138 108 140 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <!-- Sleek elongated Golden Arowana body -->
        <path d="M36 112 C42 86 78 82 118 86 C148 88 164 98 168 114 C164 132 144 142 114 142 C74 142 40 136 36 112 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <!-- Lustrous metallic belly highlight & scalloped Arowana scales -->
        <path d="M52 126 C78 136 124 136 150 124" stroke="${pal.highlight_hex}" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.65"/>
        <g stroke="${scaleStroke}" stroke-width="1.8" fill="none" opacity="0.45">
          <path d="M96 98 A7 7 0 0 1 96 112 M112 96 A7 7 0 0 1 112 110 M128 98 A7 7 0 0 1 128 112 M144 102 A6 6 0 0 1 144 114"/>
          <path d="M104 114 A7 7 0 0 1 104 128 M120 114 A7 7 0 0 1 120 128 M136 116 A6 6 0 0 1 136 128"/>
        </g>
        ${patternSvg}
        <!-- Sweeping pectoral wing-fin -->
        <g class="pet-wings">
          <path d="M74 128 C66 152 84 162 100 144 C92 134 84 130 74 128 Z"
                fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        </g>
        <!-- Iconic twin upturned Dragon-Fish barbels at chin -->
        <path d="M38 114 C24 104 20 92 26 84" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>
        <path d="M40 120 C24 116 18 108 22 98" stroke="${pal.highlight_hex}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <!-- Glossy kawaii eyes & gentle upturned Arowana smile -->
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(64, 106, 8.8, irisHex, "L", gender, stage)}
        </g>
        <ellipse cx="62" cy="119" rx="6" ry="3.4" fill="${CHEEK_PINK}" opacity="0.82"/>
        <path d="M40 118 Q48 112 56 118" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderGoldfish(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    return `
      <g class="pet-svg-float">
        <g class="pet-sparkle" fill="#E0F7FF" stroke="${INK}" stroke-width="1.8" opacity="0.85">
          <circle cx="52" cy="64" r="6.5"/>
          <circle cx="42" cy="48" r="4"/>
          <circle cx="164" cy="54" r="5"/>
        </g>
        <g class="pet-tail-wag">
          <path d="M146 112 C168 82 198 76 196 102 C194 116 176 120 162 120 C178 124 196 134 192 152 C188 172 162 158 144 134 Z"
                fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M154 114 C172 96 184 96 186 104 M154 126 C172 134 182 142 182 148"
                stroke="${pal.hex}" stroke-width="2.6" stroke-linecap="round" fill="none" opacity="0.75"/>
        </g>
        <path d="M88 76 C96 46 134 44 144 74 C128 70 106 70 88 76 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <path d="M108 156 C104 174 124 176 132 156 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <ellipse cx="106" cy="116" rx="52" ry="44" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="102" cy="132" rx="34" ry="20" fill="${pal.highlight_hex}" opacity="0.58"/>
        ${patternSvg}
        <g class="pet-wings">
          <path d="M114 126 C132 122 142 136 132 146 C122 152 110 142 114 126 Z"
                fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        </g>
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(74, 110, 9.4, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(104, 110, 9.4, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(62, 114, 122, stage)}
        <path d="M82 123 Q89 129 96 123" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderSugarGlider(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    const belly = "#FFFBF5";
    const stripe = pal.key === "slate_black" ? "#94A3B8" : "#2D3748";
    return `
      <g class="pet-svg-float">
        <!-- Long plush curling nocturnal glider tail -->
        <g class="pet-tail-wag">
          <path d="M144 166 C178 168 196 134 182 108 C174 94 158 102 164 118 C170 132 162 152 142 154"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M174 106 C182 112 184 122 178 130" stroke="${stripe}" stroke-width="4" stroke-linecap="round" fill="none"/>
        </g>
        <!-- Soft gliding patagium cape wings extending gently from arms to flanks -->
        <g class="pet-wings">
          <path d="M74 124 C44 116 40 144 58 162 C68 170 78 166 84 158 Z"
                fill="${pal.shadow_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M146 124 C176 116 180 144 162 162 C152 170 142 166 136 158 Z"
                fill="${pal.shadow_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        </g>
        <!-- Petite Sugar Glider torso with creamy white belly -->
        <ellipse cx="110" cy="150" rx="38" ry="34" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="154" rx="24" ry="23" fill="${belly}"/>
        <ellipse cx="89" cy="181" rx="11.5" ry="7.5" fill="${EAR_PINK}" stroke="${INK}" stroke-width="2.8"/>
        <ellipse cx="131" cy="181" rx="11.5" ry="7.5" fill="${EAR_PINK}" stroke="${INK}" stroke-width="2.8"/>
        <!-- Big translucent oval nocturnal glider ears -->
        <g class="pet-ears">
          <ellipse cx="70" cy="64" rx="15" ry="20" transform="rotate(-24 70 64)" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
          <ellipse cx="71" cy="65" rx="8.5" ry="12" transform="rotate(-24 71 65)" fill="${EAR_PINK}"/>
          <ellipse cx="150" cy="64" rx="15" ry="20" transform="rotate(24 150 64)" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
          <ellipse cx="149" cy="65" rx="8.5" ry="12" transform="rotate(24 149 65)" fill="${EAR_PINK}"/>
        </g>
        <!-- Cute rounded glider head with iconic dark forehead-to-nose racing stripe -->
        <ellipse cx="110" cy="90" rx="42" ry="35" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="100" rx="28" ry="21" fill="${belly}" opacity="0.92"/>
        <path d="M105 55 L115 55 L113 94 L107 94 Z" fill="${stripe}" opacity="0.88"/>
        ${patternSvg}
        <!-- Huge glossy nocturnal starry eyes -->
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(90, 91, 10.6, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(130, 91, 10.6, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(74, 146, 103, stage)}
        <ellipse cx="110" cy="99" rx="4" ry="3" fill="${CHEEK_PINK}" stroke="${INK}" stroke-width="1.5"/>
        <path d="M103 106 Q110 111 117 106" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderHedgehog(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    const faceCream = pal.key === "slate_black" ? "#EDE6DA" : "#FFFBF2";
    return `
      <g class="pet-svg-float">
        <path d="M52 140 C42 114 48 80 68 62 C78 46 96 42 110 46 C124 42 142 46 152 62 C172 80 178 114 168 140 C172 162 154 182 110 182 C66 182 48 162 52 140 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <g stroke="${pal.stroke_hex}" stroke-width="2.6" stroke-linecap="round" fill="none" opacity="0.55">
          <path d="M62 84 Q68 74 78 78"/>
          <path d="M158 84 Q152 74 142 78"/>
          <path d="M56 112 Q64 104 72 110"/>
          <path d="M164 112 Q156 104 148 110"/>
        </g>
        <ellipse cx="110" cy="150" rx="40" ry="32" fill="${faceCream}" stroke="${INK}" stroke-width="3.2"/>
        <g class="pet-ears">
          <circle cx="72" cy="76" r="11" fill="${faceCream}" stroke="${INK}" stroke-width="3"/>
          <circle cx="72" cy="76" r="5.5" fill="${EAR_PINK}"/>
          <circle cx="148" cy="76" r="11" fill="${faceCream}" stroke="${INK}" stroke-width="3"/>
          <circle cx="148" cy="76" r="5.5" fill="${EAR_PINK}"/>
        </g>
        <ellipse cx="110" cy="96" rx="42" ry="34" fill="${faceCream}" stroke="${INK}" stroke-width="3.2"/>
        <path d="M72 78 Q91 60 110 74 Q129 60 148 78 Q138 56 110 56 Q82 56 72 78 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(92, 95, 9, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(128, 95, 9, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(77, 143, 106, stage)}
        <ellipse cx="110" cy="103" rx="5.2" ry="4" fill="${INK}"/>
        <circle cx="108.5" cy="101.6" r="1.4" fill="#FFFFFF"/>
        <path d="M102 110 Q110 116 118 110" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <ellipse cx="86" cy="182" rx="12" ry="8" fill="${faceCream}" stroke="${INK}" stroke-width="3"/>
        <ellipse cx="134" cy="182" rx="12" ry="8" fill="${faceCream}" stroke="${INK}" stroke-width="3"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderRabbit(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    return `
      <g class="pet-svg-float">
        <g class="pet-tail-wag">
          <circle cx="156" cy="160" r="17" fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.2"/>
        </g>
        <g class="pet-ears">
          <path d="M72 72 C52 78 44 108 52 132 C57 146 72 142 75 124 C78 108 77 90 78 78 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M67 88 C58 96 55 116 60 128 C64 134 70 128 71 116 Z" fill="${EAR_PINK}" opacity="0.85"/>
          <path d="M148 72 C168 78 176 108 168 132 C163 146 148 142 145 124 C142 108 143 90 142 78 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M153 88 C162 96 165 116 160 128 C156 134 150 128 149 116 Z" fill="${EAR_PINK}" opacity="0.85"/>
        </g>
        <ellipse cx="110" cy="152" rx="42" ry="35" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="158" rx="26" ry="21" fill="${pal.highlight_hex}" opacity="0.55"/>
        <ellipse cx="87" cy="182" rx="14.5" ry="9" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="133" cy="182" rx="14.5" ry="9" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="110" cy="90" rx="44" ry="37" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(92, 91, 9.6, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(128, 91, 9.6, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(77, 143, 102, stage)}
        <ellipse cx="110" cy="100" rx="4" ry="3" fill="${CHEEK_PINK}" stroke="${INK}" stroke-width="1.5"/>
        <path d="M102 107 Q106 111.5 110 106.5 Q114 111.5 118 107" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderTortoise(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    const shellRim = pal.shadow_hex;
    const starColor = pal.key === "ivory_cream" ? "#D99B4E" : "#FCE6A8";
    return `
      <g class="pet-svg-float">
        <path d="M170 150 C184 150 186 160 172 162 Z" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <ellipse cx="86" cy="174" rx="14" ry="11" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="118" cy="176" rx="14" ry="11" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <ellipse cx="152" cy="174" rx="14" ry="11" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2"/>
        <path d="M68 152 C68 90 100 72 126 72 C156 72 180 96 180 152 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <g stroke="${starColor}" stroke-width="3" stroke-linecap="round" opacity="0.86">
          <path d="M124 88 L124 114 M111 101 L137 101 M115 92 L133 110 M133 92 L115 110"/>
          <path d="M92 118 L104 134 M106 118 L90 134"/>
          <path d="M156 118 L144 134 M142 118 L158 134"/>
        </g>
        ${patternSvg}
        <path d="M63 152 Q124 166 185 152 Q185 166 124 170 Q63 166 63 152 Z"
              fill="${shellRim}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M78 138 C64 136 52 122 50 104 C48 80 66 72 82 76 C98 80 106 96 100 116 C96 128 88 138 78 138 Z"
              fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(66, 98, 8.2, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(89, 98, 8.2, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(57, 97, 109, stage)}
        <path d="M72 111 Q78 117 84 111" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        ${collarSvg}
      </g>
    `;
  }

  // Legacy v2.1 species preserved cleanly for existing user pets
  function renderDove(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    return `
      <g class="pet-svg-float">
        <g class="pet-tail-wag">
          <path d="M138 150 C170 150 188 134 192 114 C174 122 162 126 148 126 Z"
                fill="${pal.shadow_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M140 158 C172 164 190 152 196 134 C178 140 164 142 148 140 Z"
                fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        </g>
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
        <ellipse cx="110" cy="142" rx="45" ry="34" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="148" rx="28" ry="22" fill="${pal.highlight_hex}" opacity="0.65"/>
        <g class="pet-wings">
          <path d="M68 134 C54 114 68 98 88 114 C94 128 89 150 74 154 Z"
                fill="${pal.shadow_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M152 134 C166 114 152 98 132 114 C126 128 131 150 146 154 Z"
                fill="${pal.shadow_hex}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        </g>
        <path d="M92 112 C92 90 95 72 110 68 C125 72 128 90 128 112 Z" fill="url(#${uid}_body)"/>
        <circle cx="110" cy="74" r="32" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(95, 75, 7.8, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(125, 75, 7.8, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(83, 137, 84, stage)}
        <path d="M104 82 Q110 79 116 82 L110 93 Z" fill="#FBBF24" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        ${collarSvg}
      </g>
    `;
  }

  function renderHamster(uid, pal, irisHex, patternSvg, collarSvg, gender, stage) {
    return `
      <g class="pet-svg-float">
        <circle cx="158" cy="166" r="10.5" fill="${pal.highlight_hex}" stroke="${INK}" stroke-width="3"/>
        <g class="pet-ears">
          <circle cx="72" cy="62" r="16" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
          <circle cx="72" cy="62" r="8.5" fill="${EAR_PINK}"/>
          <circle cx="148" cy="62" r="16" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
          <circle cx="148" cy="62" r="8.5" fill="${EAR_PINK}"/>
        </g>
        <ellipse cx="110" cy="144" rx="52" ry="44" fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="110" cy="154" rx="33" ry="27" fill="${pal.highlight_hex}" opacity="0.72"/>
        <path d="M62 96 C62 64 84 52 110 52 C136 52 158 64 158 96 C164 112 152 128 132 128 L88 128 C68 128 56 112 62 96 Z"
              fill="url(#${uid}_body)" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        ${patternSvg}
        <g class="pet-eyes-blink">
          ${renderKawaiiEye(90, 91, 9.4, irisHex, "L", gender, stage)}
          ${renderKawaiiEye(130, 91, 9.4, irisHex, "R", gender, stage)}
        </g>
        ${renderCheeks(73, 147, 105, stage)}
        <ellipse cx="110" cy="99" rx="4.2" ry="3.2" fill="${CHEEK_PINK}" stroke="${INK}" stroke-width="1.5"/>
        <path d="M102 106 Q106 111 110 106 Q114 111 118 106" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <ellipse cx="94" cy="154" rx="8.5" ry="6.5" fill="${EAR_PINK}" stroke="${INK}" stroke-width="2.6"/>
        <ellipse cx="126" cy="154" rx="8.5" ry="6.5" fill="${EAR_PINK}" stroke="${INK}" stroke-width="2.6"/>
        <ellipse cx="86" cy="183" rx="13" ry="8" fill="${EAR_PINK}" stroke="${INK}" stroke-width="3"/>
        <ellipse cx="134" cy="183" rx="13" ry="8" fill="${EAR_PINK}" stroke="${INK}" stroke-width="3"/>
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
    size = 180,
    options = null
  ) {
    if (typeof collarColor === "number") {
      options = size && typeof size === "object" ? size : null;
      size = collarColor;
      collarColor = "crimson_red";
    }

    const opts = options && typeof options === "object" ? options : {};
    const gender = String(opts.gender || "female").trim().toLowerCase() === "male" ? "male" : "female";
    const stageRaw = String(opts.stage || "mature").trim().toLowerCase();
    const stage = ["infant", "kid", "teen", "rookie", "mature"].includes(stageRaw) ? stageRaw : "mature";

    const sp = String(species || "cat").trim().toLowerCase();
    const pKey = String(primary || "ivory_cream").trim().toLowerCase();
    const sKey = String(secondary || "solid").trim().toLowerCase();
    const tKey = String(tertiary || "gold_bell").trim().toLowerCase();
    const cKey = String(collarColor || "crimson_red").trim().toLowerCase();

    const safeSize = Number.isFinite(Number(size)) && Number(size) > 0 ? Math.round(Number(size)) : 180;
    const pal = getPalette(pKey);
    const acc = getAccessory(tKey);
    const collar = getCollar(cKey);
    const irisHex = pKey === "slate_black" ? "#F6C85F" : "#5CB3B8";

    svgInstanceCounter += 1;
    const uid = `tn${svgInstanceCounter}`;

    const patternSvg = renderPatternLayer(sKey, pal.key, sp);
    const collarSvg = renderCollarAndCharm(sp, collar, acc);

    let bodySvg = "";
    switch (sp) {
      case "oyen":
        bodySvg = renderOyen(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "scottish_fold":
        bodySvg = renderScottishFold(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "shiba":
        bodySvg = renderShiba(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "corgi":
        bodySvg = renderCorgi(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "pomeranian":
        bodySvg = renderPomeranian(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "arowana":
        bodySvg = renderArowana(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "goldfish":
        bodySvg = renderGoldfish(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "sugar_glider":
        bodySvg = renderSugarGlider(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "hedgehog":
        bodySvg = renderHedgehog(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "rabbit":
        bodySvg = renderRabbit(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "tortoise":
        bodySvg = renderTortoise(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "dove":
        bodySvg = renderDove(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "hamster":
        bodySvg = renderHamster(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
      case "cat":
      default:
        bodySvg = renderCat(uid, pal, irisHex, patternSvg, collarSvg, gender, stage);
        break;
    }

    const isAquatic = sp === "goldfish" || sp === "arowana";
    const shadowRx = stage === "infant" ? 36 : stage === "kid" ? 42 : 52;
    const groundShadow = isAquatic
      ? `<ellipse class="pet-ground-shadow" cx="110" cy="192" rx="${shadowRx}" ry="10" fill="#5CB3B8" opacity="0.32"/>`
      : `<ellipse class="pet-ground-shadow" cx="110" cy="196" rx="${shadowRx}" ry="10" fill="#2D5A42" opacity="0.24"/>`;

    const stageTransform = getStageTransform(stage);
    const backAura = renderStageBackAura(stage, uid);
    const frontSparkles = renderStageFrontSparkles(stage);
    const ariaLabel = escapeAttr(`${stage} ${gender} ${pKey} ${sKey} ${sp} with ${tKey} and ${cKey} collar`);

    return `
      <svg
        class="pet-svg-root pet-stage-${escapeAttr(stage)}"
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
          <radialGradient id="${uid}_rookieAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#6EE7B7" stop-opacity="0.75"/>
            <stop offset="100%" stop-color="#6EE7B7" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="${uid}_matureAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FDE047" stop-opacity="0.8"/>
            <stop offset="65%" stop-color="#F59E0B" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
          </radialGradient>
        </defs>
        ${backAura}
        ${groundShadow}
        <g transform="${stageTransform}">
          ${bodySvg}
        </g>
        ${frontSparkles}
      </svg>
    `.trim();
  }

  global.renderPetSVG = renderPetSVG;
})(window);
