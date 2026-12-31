/**
 * Tama-Neko 2: Kounkaie — Original Illustrated 13-Landmark Fortune World Overworld Map
 *
 * Renders a vibrant, hand-inked scenic RPG map (viewBox 0 0 1000 620) featuring:
 * - Stylized emerald valleys, misty mountain chains, volcanic archipelagos & jade bays
 * - Custom miniature landmark art for all 13 Fortune Places (zero country names!)
 * - Crisp dotted travel routes connecting all 13 Landmark Sanctuaries
 * - Automatic Day / Night atmospheric tint matching `body.theme-night`
 */

(function attachWorldMapRenderer(global) {
  "use strict";

  const ROUTE_CONNECTIONS = [
    ["li_river_karsts", "hallasan_mountain"],
    ["hallasan_mountain", "mount_fuji"],
    ["mount_fuji", "sun_moon_lake"],
    ["li_river_karsts", "victoria_harbour"],
    ["victoria_harbour", "sun_moon_lake"],
    ["victoria_harbour", "ha_long_bay"],
    ["sun_moon_lake", "mayon_volcano"],
    ["ha_long_bay", "kuang_si_falls"],
    ["kuang_si_falls", "doi_inthanon"],
    ["ha_long_bay", "tonle_sap_lake"],
    ["doi_inthanon", "tonle_sap_lake"],
    ["doi_inthanon", "titiwangsa_range"],
    ["tonle_sap_lake", "titiwangsa_range"],
    ["titiwangsa_range", "marina_bay"],
    ["marina_bay", "mount_bromo"],
    ["mayon_volcano", "mount_bromo"],
  ];

  function renderScenicLandmarkArt(id, x, y, ink, isNight) {
    const glow = isNight ? "#FDE047" : "#FFFBEB";
    switch (id) {
      case "titiwangsa_range":
        // Misty forest mountain spine
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="2" stroke-linejoin="round">
            <polygon points="-24,10 -10,-14 4,10" fill="#15803D"/>
            <polygon points="-6,10 10,-18 26,10" fill="#16A34A"/>
            <ellipse cx="2" cy="2" rx="22" ry="5" fill="#F0FDF4" stroke="none" opacity="0.72"/>
          </g>
        `;
      case "marina_bay":
        // Calm waterfront & glowing skyline
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round">
            <rect x="-15" y="-12" width="6" height="18" rx="1" fill="#BAE6FD"/>
            <rect x="-6" y="-16" width="7" height="22" rx="1" fill="#E0F2FE"/>
            <rect x="4" y="-10" width="6" height="16" rx="1" fill="#BAE6FD"/>
            <path d="M-18 -14 Q0 -21 16 -13" fill="none" stroke="${glow}" stroke-width="3" stroke-linecap="round"/>
            <path d="M-18 8 Q0 13 18 8" fill="none" stroke="#38BDF8" stroke-width="2.4" stroke-linecap="round"/>
          </g>
        `;
      case "mount_fuji":
        // Symmetrical snow-capped peak
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
            <polygon points="-24,12 0,-22 24,12" fill="#475569"/>
            <polygon points="-10,-7 0,-22 10,-7 5,-3 0,-7 -5,-3" fill="#FFFFFF"/>
          </g>
        `;
      case "doi_inthanon":
        // Cloud-forest summit & waterfalls
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="1.9" stroke-linejoin="round">
            <polygon points="-20,10 0,-18 20,10" fill="#16A34A"/>
            <path d="M2,-6 C6,0 5,5 8,10" fill="none" stroke="#7DD3FC" stroke-width="3.2" stroke-linecap="round"/>
            <ellipse cx="-8" cy="-8" rx="10" ry="4" fill="#FFFFFF" stroke="none" opacity="0.78"/>
          </g>
        `;
      case "mount_bromo":
        // Golden sunrise over volcanic caldera
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="2" stroke-linejoin="round">
            <circle cx="0" cy="-14" r="9" fill="#FBBF24" stroke="none" opacity="0.88"/>
            <path d="M-24,10 L-10,-8 L-4,-3 L4,-3 L10,-8 L24,10 Z" fill="#B45309"/>
            <ellipse cx="0" cy="4" rx="18" ry="4" fill="#FEF3C7" stroke="none" opacity="0.65"/>
          </g>
        `;
      case "ha_long_bay":
        // Emerald waters & limestone karsts
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="2" stroke-linejoin="round">
            <path d="M-18,10 C-18,-6 -12,-14 -7,-12 C-3,-10 -4,2 -3,10 Z" fill="#0F766E"/>
            <path d="M0,10 C2,-10 9,-18 14,-14 C18,-10 17,4 18,10 Z" fill="#14B8A6"/>
            <path d="M-22,11 Q0,16 22,11" fill="none" stroke="#99F6E4" stroke-width="2.6" stroke-linecap="round"/>
          </g>
        `;
      case "mayon_volcano":
        // Perfect volcanic cone above green plains
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
            <path d="M-24,12 Q-6,-4 0,-22 Q6,-4 24,12 Z" fill="#64748B"/>
            <path d="M-6,-11 Q0,-15 6,-11" fill="none" stroke="#FB923C" stroke-width="2.6" stroke-linecap="round"/>
          </g>
        `;
      case "tonle_sap_lake":
        // Mirror-still inland lake with lotus
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="1.8">
            <ellipse cx="0" cy="4" rx="22" ry="10" fill="#7DD3FC"/>
            <ellipse cx="0" cy="2" rx="14" ry="4" fill="#E0F2FE" stroke="none" opacity="0.7"/>
            <circle cx="0" cy="2" r="4.5" fill="#F472B6"/>
          </g>
        `;
      case "kuang_si_falls":
        // Tiered milky-turquoise jungle pools
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="1.8">
            <ellipse cx="0" cy="-6" rx="12" ry="5" fill="#67E8F9"/>
            <ellipse cx="0" cy="2" rx="16" ry="5.5" fill="#22D3EE"/>
            <ellipse cx="0" cy="10" rx="20" ry="6" fill="#06B6D4"/>
          </g>
        `;
      case "li_river_karsts":
        // Jade river & painterly limestone peaks
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="2" stroke-linejoin="round">
            <path d="M-22,10 Q-14,-18 -6,10 Z" fill="#15803D"/>
            <path d="M-8,10 Q2,-22 12,10 Z" fill="#16A34A"/>
            <path d="M6,10 Q15,-14 22,10 Z" fill="#22C55E"/>
            <path d="M-20,12 Q0,8 20,13" fill="none" stroke="#6EE7B7" stroke-width="3" stroke-linecap="round"/>
          </g>
        `;
      case "hallasan_mountain":
        // Volcanic island peak & wildflowers
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="2" stroke-linejoin="round">
            <path d="M-22,10 Q0,-20 22,10 Z" fill="#4ADE80"/>
            <circle cx="-8" cy="4" r="2.8" fill="#FDE047" stroke="none"/>
            <circle cx="6" cy="2" r="2.8" fill="#F472B6" stroke="none"/>
            <circle cx="0" cy="-4" r="2.6" fill="#FFFFFF" stroke="none"/>
          </g>
        `;
      case "sun_moon_lake":
        // Alpine sun-and-crescent basin
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="1.8">
            <circle cx="-7" cy="2" r="9" fill="#38BDF8"/>
            <path d="M4,-6 A10,10 0 1,1 4,10 A6,6 0 1,0 4,-6 Z" fill="#FDE047"/>
          </g>
        `;
      case "victoria_harbour":
        // Mountain-and-water glowing harbor
        return `
          <g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round">
            <polygon points="-22,6 -6,-14 14,6" fill="#334155"/>
            <circle cx="-4" cy="4" r="3" fill="${glow}" stroke="none"/>
            <circle cx="6" cy="3" r="3.4" fill="#FB7185" stroke="none"/>
            <circle cx="15" cy="4" r="2.8" fill="${glow}" stroke="none"/>
            <path d="M-22,10 Q0,15 22,10" fill="none" stroke="#60A5FA" stroke-width="2.6" stroke-linecap="round"/>
          </g>
        `;
      default:
        return "";
    }
  }

  function renderFortuneWorldMapSVG(landmarks, isNight = false) {
    const byId = {};
    (landmarks || []).forEach((item) => {
      byId[item.id] = item;
    });

    const seaTop = isNight ? "#0F172A" : "#67D5F7";
    const seaMid = isNight ? "#1E294B" : "#38BDF8";
    const seaBot = isNight ? "#172554" : "#0EA5E9";
    const shoalFill = isNight ? "#1E3A5F" : "#A5F3FC";
    const landTop = isNight ? "#1E5C48" : "#6EE7B7";
    const landBot = isNight ? "#144536" : "#22C55E";
    const hillFill = isNight ? "#256D56" : "#4ADE80";
    const routeStroke = isNight ? "#FDE047" : "#FFFBEB";
    const ink = "#2D3748";
    const waveColor = isNight ? "rgba(186, 230, 253, 0.24)" : "rgba(255, 255, 255, 0.55)";

    const routePaths = ROUTE_CONNECTIONS.map(([aId, bId]) => {
      const a = byId[aId];
      const b = byId[bId];
      if (!a || !b) return "";
      const x1 = (a.x / 100) * 1000;
      const y1 = (a.y / 100) * 620;
      const x2 = (b.x / 100) * 1000;
      const y2 = (b.y / 100) * 620;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 - 14;
      return `
        <path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"
              fill="none" stroke="${ink}" stroke-width="6.2" stroke-dasharray="10 10" stroke-linecap="round" opacity="0.4"/>
        <path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"
              fill="none" stroke="${routeStroke}" stroke-width="3.4" stroke-dasharray="10 10" stroke-linecap="round"/>
      `;
    }).join("");

    const scenicArt = (landmarks || [])
      .map((item) => {
        const cx = ((item.x / 100) * 1000).toFixed(1);
        const cy = (((item.y / 100) * 620) - 24).toFixed(1);
        return renderScenicLandmarkArt(item.id, cx, cy, ink, isNight);
      })
      .join("");

    const nightStars = isNight
      ? `
        <g fill="#FEF08A" opacity="0.72">
          <circle cx="95" cy="64" r="2.2"/><circle cx="210" cy="48" r="1.8"/>
          <circle cx="420" cy="52" r="2.4"/><circle cx="790" cy="70" r="2.1"/>
          <circle cx="920" cy="115" r="2.5"/><circle cx="885" cy="390" r="1.9"/>
          <circle cx="140" cy="460" r="2.1"/><circle cx="765" cy="545" r="2.3"/>
        </g>
      `
      : "";

    const lanternGlows = isNight
      ? (landmarks || [])
          .map((item) => {
            const cx = (item.x / 100) * 1000;
            const cy = (item.y / 100) * 620;
            return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="36" fill="#FDE047" opacity="0.18"/>`;
          })
          .join("")
      : "";

    return `
      <svg
        class="overworld-map-svg"
        viewBox="0 0 1000 620"
        preserveAspectRatio="none"
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="fw_sea" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${seaTop}"/>
            <stop offset="55%" stop-color="${seaMid}"/>
            <stop offset="100%" stop-color="${seaBot}"/>
          </linearGradient>
          <linearGradient id="fw_land" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${landTop}"/>
            <stop offset="100%" stop-color="${landBot}"/>
          </linearGradient>
        </defs>

        <!-- Ocean Backdrop -->
        <rect x="0" y="0" width="1000" height="620" fill="url(#fw_sea)"/>

        <!-- Subtle Cartographic Grid Lines -->
        <g stroke="${waveColor}" stroke-width="1" stroke-dasharray="4 8" opacity="0.35">
          <line x1="0" y1="155" x2="1000" y2="155"/>
          <line x1="0" y1="310" x2="1000" y2="310"/>
          <line x1="0" y1="465" x2="1000" y2="465"/>
          <line x1="250" y1="0" x2="250" y2="620"/>
          <line x1="500" y1="0" x2="500" y2="620"/>
          <line x1="750" y1="0" x2="750" y2="620"/>
        </g>

        <!-- Sparkling Ocean Waves -->
        <g fill="none" stroke="${waveColor}" stroke-width="2.6" stroke-linecap="round">
          <path d="M90 190 Q105 182 120 190 Q135 198 150 190"/>
          <path d="M770 430 Q785 422 800 430 Q815 438 830 430"/>
          <path d="M840 520 Q855 512 870 520 Q885 528 900 520"/>
          <path d="M115 520 Q130 512 145 520 Q160 528 175 520"/>
          <path d="M760 275 Q775 268 790 275"/>
          <path d="M510 385 Q525 378 540 385"/>
        </g>

        ${nightStars}

        <!-- Coastal Shoal Halos -->
        <g fill="${shoalFill}" opacity="0.55">
          <path d="M165 110 C285 65 565 60 658 135 C696 170 660 255 595 295 C550 325 492 355 462 395 C425 435 372 448 345 480 C318 510 270 500 250 452 C230 398 188 360 178 292 C164 218 140 148 165 110 Z"/>
          <ellipse cx="732" cy="186" rx="44" ry="50"/>
          <path d="M812 228 C826 162 872 118 914 132 C938 150 924 212 878 244 C844 264 808 252 812 228 Z"/>
          <ellipse cx="662" cy="274" rx="34" ry="44"/>
          <ellipse cx="688" cy="396" rx="58" ry="74"/>
          <path d="M265 516 C330 554 460 592 610 572 C650 564 655 534 596 528 C478 532 365 514 295 478 C258 468 238 496 265 516 Z"/>
        </g>

        <!-- Hand-Inked Emerald Landmasses -->
        <g fill="url(#fw_land)" stroke="${ink}" stroke-width="3.6" stroke-linejoin="round">
          <!-- Western Highlands, River Karsts & Harbor Peninsula -->
          <path d="M185 118 C298 78 552 74 636 142 C672 172 640 246 582 282 C542 308 480 326 456 372 C430 412 372 418 342 436 C320 450 326 488 344 504 C312 518 282 486 268 446 C252 400 218 370 202 318 C184 258 158 160 185 118 Z"/>
          <!-- Southern Harbor Isle -->
          <ellipse cx="362" cy="508" rx="18" ry="12"/>
          <!-- Northern Wildflower Peak Isle -->
          <path d="M706 148 C724 138 750 146 754 176 C758 204 742 222 722 220 C706 216 698 176 706 148 Z"/>
          <!-- Snowpeak Volcanic Archipelago -->
          <path d="M880 132 C902 124 916 144 904 162 C890 174 870 154 880 132 Z"/>
          <path d="M828 220 C848 176 882 158 902 176 C908 196 878 228 840 240 C824 242 822 230 828 220 Z"/>
          <!-- Crescent Lake Isle -->
          <path d="M652 246 C670 242 678 268 670 296 C658 308 644 288 646 264 C646 254 648 248 652 246 Z"/>
          <!-- Twin-Peak Volcanic Isles -->
          <path d="M666 350 C688 342 710 360 708 392 C706 418 688 436 672 428 C660 414 654 368 666 350 Z"/>
          <path d="M678 438 C698 434 716 448 708 466 C694 476 672 460 678 438 Z"/>
          <!-- Sunrise Caldera Southern Arc -->
          <path d="M276 496 C304 480 348 510 374 542 C360 560 316 548 284 520 C272 508 268 502 276 496 Z"/>
          <path d="M396 548 C456 544 526 544 592 548 C608 564 588 580 542 580 C472 580 414 574 392 560 Z"/>
        </g>

        <!-- Soft Rolling Hill Highlights -->
        <g fill="${hillFill}" opacity="0.55">
          <ellipse cx="445" cy="168" rx="74" ry="26"/>
          <ellipse cx="325" cy="252" rx="58" ry="22"/>
          <ellipse cx="305" cy="368" rx="44" ry="18"/>
          <ellipse cx="496" cy="560" rx="52" ry="10"/>
        </g>

        <!-- Dotted Travel Routes Connecting All 13 Landmarks -->
        <g class="overworld-routes">${routePaths}</g>

        <!-- Nighttime Warm Lantern Halos -->
        ${lanternGlows}

        <!-- Custom Scenic Vector Art for Each of the 13 Landmarks -->
        <g class="overworld-landmark-art">${scenicArt}</g>

        <!-- Drifting Soft Clouds -->
        <g fill="${isNight ? "rgba(148, 163, 184, 0.22)" : "rgba(255, 255, 255, 0.72)"}">
          <ellipse cx="145" cy="110" rx="36" ry="14"/>
          <ellipse cx="168" cy="104" rx="24" ry="12"/>
          <ellipse cx="890" cy="465" rx="42" ry="15"/>
          <ellipse cx="912" cy="458" rx="26" ry="12"/>
        </g>

        <!-- Decorative Compass Rose -->
        <g transform="translate(918 552)" opacity="0.88">
          <circle cx="0" cy="0" r="32" fill="${isNight ? "#1E293B" : "#FFFDF4"}" stroke="${ink}" stroke-width="2.8"/>
          <polygon points="0,-24 6,-4 0,0 -6,-4" fill="#EF4444" stroke="${ink}" stroke-width="1.5"/>
          <polygon points="0,24 6,4 0,0 -6,4" fill="#FDE68A" stroke="${ink}" stroke-width="1.5"/>
          <polygon points="24,0 4,6 0,0 4,-6" fill="#FDE68A" stroke="${ink}" stroke-width="1.5"/>
          <polygon points="-24,0 -4,6 0,0 -4,-6" fill="#FDE68A" stroke="${ink}" stroke-width="1.5"/>
          <text x="0" y="-36" text-anchor="middle" font-size="11" font-weight="800" fill="${isNight ? "#FEF08A" : ink}">N</text>
        </g>
      </svg>
    `.trim();
  }

  global.FortuneWorldMap = {
    renderFortuneWorldMapSVG,
  };
})(window);
