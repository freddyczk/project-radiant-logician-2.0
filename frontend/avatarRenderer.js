/**
 * Tama-Neko v2.2 Phase 2 — Hand-Inked Kawaii Layered SVG Avatar Renderer
 *
 * Matches the crisp dark-slate ink (#2D3748), pastel cel shading, glossy eyes,
 * and rosy cheeks of `petRenderer.js` & `assets/logo.jpg`.
 *
 * Supports:
 * - gender: "female" | "male"
 * - skin_tone: "porcelain" | "warm_peach" | "golden_honey" | "caramel" | "espresso"
 * - hairstyle: "classic_bob" | "flowing_long" | "spiky_short" | "cozy_bun" | "wavy_part" | "twin_puffs"
 * - attire: "hoodie" | "haori" | "blazer" | "sweater" | "batik"
 * - accessory: "none" | "glasses" | "cap" | "scarf"
 */

(function attachAvatarRenderer(global) {
  "use strict";

  const INK = "#2D3748";
  const CHEEK_PINK = "#F6A8A6";
  let avatarCounter = 0;

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  const SKIN_MAP = {
    porcelain: { fill: "#FDE8D7", shadow: "#EBC8AE" },
    warm_peach: { fill: "#F6CFAF", shadow: "#DDA882" },
    golden_honey: { fill: "#DFAD7C", shadow: "#C18A56" },
    caramel: { fill: "#B5794C", shadow: "#925B34" },
    espresso: { fill: "#7A4B31", shadow: "#593420" },
  };

  const HAIR_MAP = {
    classic_bob: { fill: "#2D2A32", shine: "#4C4757" },
    flowing_long: { fill: "#4A3228", shine: "#6D4B3D" },
    spiky_short: { fill: "#1F2937", shine: "#475569" },
    cozy_bun: { fill: "#5C3A21", shine: "#855836" },
    wavy_part: { fill: "#6B4423", shine: "#926137" },
    twin_puffs: { fill: "#3B2847", shine: "#644678" },
  };

  function renderBackHair(style, hair) {
    switch (style) {
      case "flowing_long":
        return `
          <path d="M52 94 C46 132 48 168 58 192 L162 192 C172 168 174 132 168 94 C164 56 140 38 110 38 C80 38 56 56 52 94 Z"
                fill="${hair.fill}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        `;
      case "cozy_bun":
        return `
          <circle cx="110" cy="34" r="24" fill="${hair.fill}" stroke="${INK}" stroke-width="3.4"/>
          <path d="M94 46 Q110 52 126 46" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" fill="none"/>
          <ellipse cx="110" cy="96" rx="56" ry="52" fill="${hair.fill}" stroke="${INK}" stroke-width="3.4"/>
        `;
      case "twin_puffs":
        return `
          <circle cx="56" cy="54" r="22" fill="${hair.fill}" stroke="${INK}" stroke-width="3.4"/>
          <circle cx="164" cy="54" r="22" fill="${hair.fill}" stroke="${INK}" stroke-width="3.4"/>
          <circle cx="64" cy="64" r="6" fill="#F472B6" stroke="${INK}" stroke-width="2"/>
          <circle cx="156" cy="64" r="6" fill="#F472B6" stroke="${INK}" stroke-width="2"/>
          <ellipse cx="110" cy="96" rx="54" ry="50" fill="${hair.fill}" stroke="${INK}" stroke-width="3.4"/>
        `;
      case "classic_bob":
        return `
          <path d="M54 96 C50 128 54 150 66 156 L154 156 C166 150 170 128 166 96 C162 56 140 40 110 40 C80 40 58 56 54 96 Z"
                fill="${hair.fill}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        `;
      case "wavy_part":
        return `
          <path d="M54 94 C48 122 54 146 66 154 L154 154 C166 146 172 122 166 94 C162 56 140 40 110 40 C80 40 58 56 54 94 Z"
                fill="${hair.fill}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        `;
      case "spiky_short":
      default:
        return `
          <path d="M58 96 C56 64 76 42 110 42 C144 42 164 64 162 96 L156 124 L64 124 Z"
                fill="${hair.fill}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        `;
    }
  }

  function renderFrontHair(style, hair) {
    switch (style) {
      case "spiky_short":
        return `
          <path d="M62 84 L54 66 L74 68 L74 46 L94 60 L110 40 L124 60 L144 48 L142 70 L164 66 L158 88 C144 74 126 70 110 76 C94 70 76 74 62 84 Z"
                fill="${hair.fill}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M84 62 Q110 54 136 62" stroke="${hair.shine}" stroke-width="3.2" stroke-linecap="round" fill="none" opacity="0.6"/>
        `;
      case "wavy_part":
        return `
          <path d="M60 94 C60 60 82 44 112 44 C142 44 162 62 160 94 C146 74 126 68 104 82 C92 72 74 78 60 94 Z"
                fill="${hair.fill}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M80 62 Q110 52 138 64" stroke="${hair.shine}" stroke-width="3.2" stroke-linecap="round" fill="none" opacity="0.58"/>
        `;
      case "flowing_long":
      case "cozy_bun":
      case "twin_puffs":
      case "classic_bob":
      default:
        return `
          <path d="M60 94 C60 58 82 44 110 44 C138 44 160 58 160 94 C148 80 136 74 124 80 C118 70 102 70 96 80 C84 74 72 80 60 94 Z"
                fill="${hair.fill}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M82 63 Q110 55 138 63" stroke="${hair.shine}" stroke-width="3.2" stroke-linecap="round" fill="none" opacity="0.55"/>
        `;
    }
  }

  function renderAttire(attire) {
    switch (attire) {
      case "haori":
        return `
          <path d="M46 208 C48 168 72 152 110 152 C148 152 172 168 174 208 Z"
                fill="#1E3A8A" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M92 152 L110 184 L128 152 Z" fill="#FFFDF8" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
          <path d="M88 154 L106 206 M132 154 L114 206" stroke="#FBBF24" stroke-width="5" stroke-linecap="round"/>
          <path d="M98 188 L122 188" stroke="#F59E0B" stroke-width="3.2" stroke-linecap="round"/>
        `;
      case "blazer":
        return `
          <path d="M46 208 C48 168 72 152 110 152 C148 152 172 168 174 208 Z"
                fill="#334155" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M92 152 L110 190 L128 152 Z" fill="#F8FAFC" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
          <path d="M107 166 L113 166 L114 192 L110 198 L106 192 Z" fill="#D9383A" stroke="${INK}" stroke-width="2"/>
          <path d="M90 154 L80 176 L96 184 M130 154 L140 176 L124 184" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
        `;
      case "sweater":
        return `
          <path d="M46 208 C48 168 72 152 110 152 C148 152 172 168 174 208 Z"
                fill="#F472B6" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M88 153 Q110 170 132 153" fill="none" stroke="#FFFBEB" stroke-width="6" stroke-linecap="round"/>
          <path d="M72 184 Q84 176 96 184 Q108 176 120 184 Q132 176 148 184" fill="none" stroke="#FFFBEB" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
        `;
      case "batik":
        return `
          <path d="M46 208 C48 168 72 152 110 152 C148 152 172 168 174 208 Z"
                fill="#B45309" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <g fill="#FDE68A" opacity="0.82">
            <polygon points="82,174 88,166 94,174 88,182"/>
            <polygon points="110,178 116,170 122,178 116,186"/>
            <polygon points="136,174 142,166 148,174 142,182"/>
            <circle cx="98" cy="194" r="3.5"/>
            <circle cx="126" cy="194" r="3.5"/>
          </g>
          <path d="M94 152 L110 168 L126 152" fill="#FFFBEB" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
        `;
      case "hoodie":
      default:
        return `
          <path d="M46 208 C48 168 72 152 110 152 C148 152 172 168 174 208 Z"
                fill="#10B981" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
          <path d="M84 154 Q110 172 136 154" fill="none" stroke="#047857" stroke-width="7" stroke-linecap="round"/>
          <line x1="98" y1="162" x2="98" y2="188" stroke="#FFFBEB" stroke-width="3.2" stroke-linecap="round"/>
          <line x1="122" y1="162" x2="122" y2="188" stroke="#FFFBEB" stroke-width="3.2" stroke-linecap="round"/>
          <circle cx="98" cy="190" r="3.2" fill="#F59E0B" stroke="${INK}" stroke-width="1.6"/>
          <circle cx="122" cy="190" r="3.2" fill="#F59E0B" stroke="${INK}" stroke-width="1.6"/>
        `;
    }
  }

  function renderAccessory(accessory) {
    switch (accessory) {
      case "glasses":
        return `
          <g fill="rgba(255,255,255,0.22)" stroke="${INK}" stroke-width="2.8">
            <circle cx="90" cy="108" r="14"/>
            <circle cx="130" cy="108" r="14"/>
            <line x1="104" y1="108" x2="116" y2="108"/>
            <line x1="76" y1="106" x2="66" y2="104"/>
            <line x1="144" y1="106" x2="154" y2="104"/>
          </g>
        `;
      case "cap":
        return `
          <g>
            <path d="M62 72 C64 42 86 30 110 30 C134 30 156 42 158 72 Z"
                  fill="#059669" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M56 72 Q110 62 172 78 Q166 86 146 82 Q110 74 56 72 Z"
                  fill="#F59E0B" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <circle cx="110" cy="52" r="7.5" fill="#FEF3C7" stroke="${INK}" stroke-width="2.2"/>
            <circle cx="110" cy="52" r="3" fill="#F59E0B"/>
          </g>
        `;
      case "scarf":
        return `
          <g>
            <path d="M74 148 Q110 166 146 148 Q152 162 140 168 Q110 180 80 168 Q68 162 74 148 Z"
                  fill="#DC2626" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
            <path d="M124 166 L138 198 L120 202 L112 170 Z"
                  fill="#DC2626" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
            <line x1="88" y1="158" x2="132" y2="158" stroke="#FBBF24" stroke-width="2.6" stroke-linecap="round"/>
          </g>
        `;
      case "none":
      default:
        return "";
    }
  }

  function renderAvatarEye(cx, cy, gender) {
    const r = 7.4;
    let lashes = "";
    if (gender === "female") {
      const dir = cx < 110 ? -1 : 1;
      lashes = `
        <path d="M${cx + dir * 5} ${cy - 4.6} Q${cx + dir * 8} ${cy - 7} ${cx + dir * 10} ${cy - 7.8}"
              stroke="${INK}" stroke-width="2.2" stroke-linecap="round" fill="none"/>
      `;
    }
    return `
      <g>
        ${lashes}
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${INK}"/>
        <circle cx="${cx - 2.3}" cy="${cy - 2.4}" r="2.5" fill="#FFFFFF"/>
        <circle cx="${cx + 2.2}" cy="${cy + 2.2}" r="1.2" fill="#FFFFFF"/>
      </g>
    `;
  }

  function renderAvatarSVG(config, size = 160) {
    const cfg = config && typeof config === "object" ? config : {};
    const gender = String(cfg.gender || "female").toLowerCase() === "male" ? "male" : "female";
    const skinKey = String(cfg.skin_tone || "warm_peach").toLowerCase();
    const hairKey = String(cfg.hairstyle || "classic_bob").toLowerCase();
    const attireKey = String(cfg.attire || "hoodie").toLowerCase();
    const accKey = String(cfg.accessory || "none").toLowerCase();

    const skin = SKIN_MAP[skinKey] || SKIN_MAP.warm_peach;
    const hair = HAIR_MAP[hairKey] || HAIR_MAP.classic_bob;
    const safeSize = Number.isFinite(Number(size)) && Number(size) > 0 ? Math.round(Number(size)) : 160;

    avatarCounter += 1;
    const uid = `av${avatarCounter}`;

    return `
      <svg
        class="avatar-svg-root"
        width="${safeSize}"
        height="${safeSize}"
        viewBox="0 0 220 220"
        role="img"
        aria-label="${esc(`${gender} sanctuary keeper avatar`)}"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="${uid}_bg" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stop-color="#FFFBEB"/>
            <stop offset="100%" stop-color="#D1FAE5"/>
          </radialGradient>
        </defs>
        <circle cx="110" cy="110" r="104" fill="url(#${uid}_bg)" stroke="${INK}" stroke-width="4"/>
        ${renderBackHair(hairKey, hair)}
        ${renderAttire(attireKey)}
        <!-- Neck -->
        <rect x="97" y="138" width="26" height="22" rx="10" fill="${skin.shadow}" stroke="${INK}" stroke-width="3"/>
        <!-- Ears -->
        <circle cx="62" cy="108" r="10" fill="${skin.fill}" stroke="${INK}" stroke-width="3"/>
        <circle cx="158" cy="108" r="10" fill="${skin.fill}" stroke="${INK}" stroke-width="3"/>
        <!-- Rounded kawaii head -->
        <ellipse cx="110" cy="106" rx="46" ry="44" fill="${skin.fill}" stroke="${INK}" stroke-width="3.4"/>
        <!-- Soft brows -->
        <path d="M82 94 Q90 90 98 94" stroke="${INK}" stroke-width="${gender === "male" ? "2.8" : "2.1"}" stroke-linecap="round" fill="none"/>
        <path d="M122 94 Q130 90 138 94" stroke="${INK}" stroke-width="${gender === "male" ? "2.8" : "2.1"}" stroke-linecap="round" fill="none"/>
        <!-- Glossy kawaii eyes -->
        ${renderAvatarEye(90, 108, gender)}
        ${renderAvatarEye(130, 108, gender)}
        <!-- Rosy cheeks & warm friendly smile -->
        <ellipse cx="76" cy="118" rx="6.8" ry="3.8" fill="${CHEEK_PINK}" opacity="0.72"/>
        <ellipse cx="144" cy="118" rx="6.8" ry="3.8" fill="${CHEEK_PINK}" opacity="0.72"/>
        <path d="M101 124 Q110 131 119 124" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" fill="none"/>
        ${renderFrontHair(hairKey, hair)}
        ${renderAccessory(accKey)}
      </svg>
    `.trim();
  }

  global.renderAvatarSVG = renderAvatarSVG;
})(window);
