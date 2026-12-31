/**
 * Tama-Neko 2: Kounkaie — Original Illustrated 13-Country SEA & East Asia Overworld Map
 *
 * Renders a vibrant, hand-inked RPG route map (viewBox 0 0 1000 620) featuring:
 * - Stylized emerald islands, warm golden coastal shoals & sparkling wave ripples
 * - Crisp dotted travel routes connecting all 13 SEA & East Asia sanctuary plazas
 * - Automatic Day / Night atmospheric tint matching `body.theme-night`
 * - Zero third-party assets — 100% original inline SVG artwork
 */

(function attachWorldMapRenderer(global) {
  "use strict";

  const ROUTE_CONNECTIONS = [
    ["china", "south_korea"],
    ["south_korea", "japan"],
    ["japan", "taiwan"],
    ["china", "hong_kong"],
    ["hong_kong", "taiwan"],
    ["hong_kong", "vietnam"],
    ["taiwan", "philippines"],
    ["vietnam", "cambodia"],
    ["vietnam", "thailand"],
    ["thailand", "cambodia"],
    ["thailand", "malaysia"],
    ["malaysia", "singapore"],
    ["singapore", "indonesia"],
    ["singapore", "brunei"],
    ["brunei", "philippines"],
    ["brunei", "indonesia"],
  ];

  function renderFortuneWorldMapSVG(countries, isNight = false) {
    const byId = {};
    (countries || []).forEach((c) => {
      byId[c.id] = c;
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
              fill="none" stroke="${ink}" stroke-width="6.5" stroke-dasharray="10 10" stroke-linecap="round" opacity="0.42"/>
        <path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"
              fill="none" stroke="${routeStroke}" stroke-width="3.6" stroke-dasharray="10 10" stroke-linecap="round"/>
      `;
    }).join("");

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
      ? (countries || [])
          .map((c) => {
            const cx = (c.x / 100) * 1000;
            const cy = (c.y / 100) * 620;
            return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="34" fill="#FDE047" opacity="0.16"/>`;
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
          <!-- Mainland East & Southeast Asia Shoal -->
          <path d="M175 88 C295 45 565 40 658 115 C696 150 660 235 595 280 C550 310 492 340 462 390 C425 432 372 444 345 480 C318 510 270 500 250 452 C230 398 188 360 178 292 C164 218 145 128 175 88 Z"/>
          <!-- Korea Shoal -->
          <ellipse cx="722" cy="172" rx="44" ry="54"/>
          <!-- Japan Archipelago Shoal -->
          <path d="M808 228 C822 162 868 114 912 128 C936 146 922 212 876 244 C842 264 804 252 808 228 Z"/>
          <!-- Taiwan Shoal -->
          <ellipse cx="652" cy="274" rx="34" ry="44"/>
          <!-- Philippines Shoal -->
          <ellipse cx="634" cy="396" rx="56" ry="74"/>
          <!-- Borneo / Brunei Shoal -->
          <ellipse cx="508" cy="482" rx="76" ry="62"/>
          <!-- Nusantara / Indonesia Arc Shoal -->
          <path d="M240 506 C305 550 435 592 595 574 C638 566 648 534 590 526 C468 532 345 510 272 468 C236 458 214 486 240 506 Z"/>
        </g>

        <!-- Hand-Inked Emerald Landmasses -->
        <g fill="url(#fw_land)" stroke="${ink}" stroke-width="3.6" stroke-linejoin="round">
          <!-- China + Indochina + Malay Peninsula -->
          <path d="M192 98 C302 58 552 54 636 122 C672 152 640 226 582 268 C542 296 480 318 456 368 C430 412 372 418 342 436 C320 450 326 488 342 504 C312 518 282 486 268 446 C252 400 218 370 202 318 C184 258 162 140 192 98 Z"/>
          <!-- Singapore Emerald Isle -->
          <ellipse cx="344" cy="508" rx="16" ry="11"/>
          <!-- Korean Peninsula -->
          <path d="M698 134 C716 124 742 132 746 164 C750 194 734 214 714 212 C698 208 690 164 698 134 Z"/>
          <!-- Japan Archipelago (Honshu / Kyushu / Hokkaido stylized) -->
          <path d="M876 132 C898 124 912 144 900 162 C886 174 866 154 876 132 Z"/>
          <path d="M824 220 C844 176 878 158 898 176 C904 196 874 228 836 240 C820 242 818 230 824 220 Z"/>
          <!-- Taiwan -->
          <path d="M642 246 C660 242 668 268 660 296 C648 308 634 288 636 264 C636 254 638 248 642 246 Z"/>
          <!-- Philippines -->
          <path d="M612 346 C634 338 656 356 654 388 C652 414 634 432 618 424 C606 410 600 364 612 346 Z"/>
          <path d="M624 434 C644 430 662 444 654 462 C640 472 618 456 624 434 Z"/>
          <!-- Borneo (Brunei & Sabah/Sarawak) -->
          <path d="M454 476 C470 434 526 426 558 454 C578 480 564 522 522 528 C478 532 442 508 454 476 Z"/>
          <!-- Indonesia (Sumatra + Java + Bali Stylized Arc) -->
          <path d="M236 488 C264 472 308 504 334 538 C320 556 276 544 244 514 C232 502 228 494 236 488 Z"/>
          <path d="M356 548 C416 544 486 544 552 548 C568 564 548 580 502 580 C432 580 374 574 352 560 Z"/>
        </g>

        <!-- Soft Rolling Hill Highlights on Terrain -->
        <g fill="${hillFill}" opacity="0.55">
          <ellipse cx="445" cy="148" rx="74" ry="26"/>
          <ellipse cx="325" cy="242" rx="58" ry="22"/>
          <ellipse cx="315" cy="348" rx="44" ry="18"/>
          <ellipse cx="510" cy="482" rx="34" ry="16"/>
          <ellipse cx="458" cy="560" rx="48" ry="10"/>
        </g>

        <!-- Cute Micro-Landmark Silhouettes (Mountains & Pagoda Roofs) -->
        <g stroke="${ink}" stroke-width="2.2" stroke-linejoin="round" opacity="0.65">
          <polygon points="392,164 410,136 428,164" fill="#E2E8F0"/>
          <polygon points="418,164 434,142 450,164" fill="#CBD5E1"/>
          <polygon points="852,192 864,172 876,192" fill="#FFFDF8"/>
        </g>

        <!-- Dotted RPG Travel Routes Connecting All 13 Plazas -->
        <g class="overworld-routes">${routePaths}</g>

        <!-- Nighttime Warm Lantern Halos -->
        ${lanternGlows}

        <!-- Cute Drifting Map Clouds -->
        <g fill="${isNight ? "rgba(148, 163, 184, 0.22)" : "rgba(255, 255, 255, 0.72)"}">
          <ellipse cx="145" cy="110" rx="36" ry="14"/>
          <ellipse cx="168" cy="104" rx="24" ry="12"/>
          <ellipse cx="890" cy="465" rx="42" ry="15"/>
          <ellipse cx="912" cy="458" rx="26" ry="12"/>
        </g>

        <!-- Decorative Compass Rose (Bottom-Right) -->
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
