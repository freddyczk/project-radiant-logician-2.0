/**
 * Tama-Neko v2.2 Phase 3 — HTML5 Canvas Golden Fortune Card PNG Exporter
 *
 * Draws a crisp 1080x1350 (4:5 portrait — ideal for WhatsApp & Instagram sharing)
 * Golden Fortune Milestone Card containing:
 * - Warm sunlit parchment backdrop + subtle golden sunburst rays + ornate ink/gold frame
 * - The companion's exact SVG rasterized crisply (matching real-time age stage, gender,
 *   coat, pattern, collar, and accessory)
 * - Pet name + blue ♂ / pink ♀ gender badge + new Level badge + real-time age stage
 * - Word-wrapped unique Golden Lucky Insight
 */

(function attachFortuneCardExporter(global) {
  "use strict";

  const CARD_WIDTH = 1080;
  const CARD_HEIGHT = 1350;
  const INK = "#2D3748";

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawSparkleStar(ctx, cx, cy, outerR, innerR, fillHex) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fillHex;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [""];

    const words = clean.split(" ");
    const lines = [];
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) lines.push(currentLine);
        if (ctx.measureText(word).width <= maxWidth) {
          currentLine = word;
        } else {
          // Break unusually long tokens cleanly
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  }

  function svgMarkupToImage(svgMarkup) {
    return new Promise((resolve, reject) => {
      try {
        const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          resolve(img);
        };
        img.onerror = (err) => {
          URL.revokeObjectURL(url);
          reject(err || new Error("Could not rasterize companion SVG."));
        };
        img.src = url;
      } catch (err) {
        reject(err);
      }
    });
  }

  function drawPill(ctx, cx, cy, text, bgHex, textHex, fontStr, padX = 28, height = 52) {
    ctx.save();
    ctx.font = fontStr;
    const textW = ctx.measureText(text).width;
    const w = textW + padX * 2;
    const x = cx - w / 2;
    const y = cy - height / 2;

    drawRoundedRect(ctx, x, y + 4, w, height, height / 2);
    ctx.fillStyle = INK;
    ctx.fill();

    drawRoundedRect(ctx, x, y, w, height, height / 2);
    ctx.fillStyle = bgHex;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.fillStyle = textHex;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, cy + 1);
    ctx.restore();
    return w;
  }

  async function renderFortuneCardToCanvas(canvas, payload) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");

    canvas.width = CARD_WIDTH;
    canvas.height = CARD_HEIGHT;

    const petName = String(payload.petName || "Mochi").trim();
    const level = Number(payload.level || 2);
    const maxLevel = Number(payload.maxLevel || 88);
    const speciesLabel = String(payload.speciesLabel || "Lucky Companion");
    const ageDisplay = String(payload.ageDisplay || "Age: 0 days · Infant");
    const genderKey = payload.genderKey === "male" ? "male" : "female";
    const genderSymbol = genderKey === "male" ? "♂" : "♀";
    const insight = String(payload.insight || "");
    const svgMarkup = String(payload.svgMarkup || "");

    // 1. Warm Golden Sunlit Gradient Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
    bgGrad.addColorStop(0, "#FFFDF4");
    bgGrad.addColorStop(0.45, "#FEF3C7");
    bgGrad.addColorStop(1, "#FDE68A");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    // 2. Subtle Golden Sunburst Rays centered behind the companion medallion
    const rayCx = CARD_WIDTH / 2;
    const rayCy = 465;
    ctx.save();
    ctx.translate(rayCx, rayCy);
    const numRays = 20;
    for (let i = 0; i < numRays; i += 1) {
      const a0 = (i * 2 * Math.PI) / numRays;
      const a1 = a0 + Math.PI / numRays;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 920, a0, a1);
      ctx.closePath();
      ctx.fillStyle = "rgba(255, 251, 235, 0.42)";
      ctx.fill();
    }
    ctx.restore();

    // 3. Ornate Outer Ink Frame + Inner Warm Gold Border
    drawRoundedRect(ctx, 34, 34, CARD_WIDTH - 68, CARD_HEIGHT - 68, 46);
    ctx.lineWidth = 9;
    ctx.strokeStyle = INK;
    ctx.stroke();

    drawRoundedRect(ctx, 52, 52, CARD_WIDTH - 104, CARD_HEIGHT - 104, 36);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#D97706";
    ctx.stroke();

    // Corner sparkles
    drawSparkleStar(ctx, 108, 112, 20, 7, "#FDE047");
    drawSparkleStar(ctx, CARD_WIDTH - 108, 112, 20, 7, "#FDE047");
    drawSparkleStar(ctx, 108, CARD_HEIGHT - 110, 16, 6, "#FDE047");
    drawSparkleStar(ctx, CARD_WIDTH - 108, CARD_HEIGHT - 110, 16, 6, "#FDE047");

    // 4. Header Brand + Milestone Ribbon
    ctx.fillStyle = "#78350F";
    ctx.font = '700 26px "Fredoka", "Nunito", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TAMA-NEKO · LUCKY TAILS SANCTUARY", CARD_WIDTH / 2, 112);

    drawPill(
      ctx,
      CARD_WIDTH / 2,
      176,
      "★ GOLDEN FORTUNE MILESTONE ★",
      "#FDE047",
      "#78350F",
      '700 24px "Fredoka", "Nunito", system-ui, sans-serif',
      34,
      54
    );

    // 5. Luminous Medallion Backdrop for Companion SVG
    const medGrad = ctx.createRadialGradient(rayCx, rayCy, 35, rayCx, rayCy, 245);
    medGrad.addColorStop(0, "#FFFFFF");
    medGrad.addColorStop(0.65, "#FEF9C3");
    medGrad.addColorStop(1, "rgba(251, 191, 36, 0.18)");
    ctx.beginPath();
    ctx.arc(rayCx, rayCy, 245, 0, Math.PI * 2);
    ctx.fillStyle = medGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(rayCx, rayCy, 212, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFDF8";
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#D97706";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rayCx, rayCy, 224, 0, Math.PI * 2);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Decorative sparkles flanking medallion
    drawSparkleStar(ctx, 250, 350, 18, 6, "#FDE047");
    drawSparkleStar(ctx, 830, 345, 22, 8, "#FDE047");
    drawSparkleStar(ctx, 278, 590, 14, 5, "#6EE7B7");
    drawSparkleStar(ctx, 804, 585, 14, 5, "#F9A8D4");

    // Rasterize and draw exact pet SVG centered inside medallion
    if (svgMarkup) {
      try {
        const petImg = await svgMarkupToImage(svgMarkup);
        const drawSize = 376;
        ctx.drawImage(petImg, rayCx - drawSize / 2, rayCy - drawSize / 2 + 4, drawSize, drawSize);
      } catch (_) {
        // Non-fatal fallback: medallion remains cleanly framed
      }
    }

    // 6. Pet Name + Pokémon-style Blue ♂ / Pink ♀ Badge
    ctx.save();
    ctx.font = '700 58px "Fredoka", "Nunito", system-ui, sans-serif';
    const nameW = ctx.measureText(petName).width;
    const badgeR = 26;
    const gap = 16;
    const totalW = nameW + gap + badgeR * 2;
    const startX = (CARD_WIDTH - totalW) / 2;
    const nameY = 744;

    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(petName, startX, nameY);

    const gCx = startX + nameW + gap + badgeR;
    ctx.beginPath();
    ctx.arc(gCx, nameY - 2, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = genderKey === "male" ? "#DBEAFE" : "#FCE7F3";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.fillStyle = genderKey === "male" ? "#1D4ED8" : "#DB2777";
    ctx.font = '800 34px "Nunito", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(genderSymbol, gCx, nameY);
    ctx.restore();

    // 7. Level Badge + Species + Real-Time Age Pills
    drawPill(
      ctx,
      CARD_WIDTH / 2 - 220,
      826,
      `LV. ${level} / ${maxLevel}`,
      "#FBBF24",
      INK,
      '700 25px "Fredoka", "Nunito", system-ui, sans-serif',
      28,
      50
    );
    drawPill(
      ctx,
      CARD_WIDTH / 2 + 125,
      826,
      `${speciesLabel} · ${ageDisplay.replace(/^Age:\s*/i, "")}`,
      "#D1FAE5",
      "#065F46",
      '700 22px "Nunito", system-ui, sans-serif',
      26,
      50
    );

    // 8. Golden Lucky Insight Parchment Scroll Box
    const boxX = 96;
    const boxY = 890;
    const boxW = CARD_WIDTH - 192;
    const boxH = 315;

    // Offset ink drop shadow
    drawRoundedRect(ctx, boxX + 8, boxY + 8, boxW, boxH, 28);
    ctx.fillStyle = "rgba(45, 55, 72, 0.18)";
    ctx.fill();

    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
    ctx.fillStyle = "#FFFDF8";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Header pill overlapping top of insight box
    drawPill(
      ctx,
      CARD_WIDTH / 2,
      boxY,
      "✨ Golden Lucky Insight ✨",
      "#FEF08A",
      "#78350F",
      '700 24px "Fredoka", "Nunito", system-ui, sans-serif',
      28,
      46
    );

    // Adaptive font size for crisp word-wrapped insight text
    const maxTextW = boxW - 84;
    let fontSize = 31;
    let lines = [];
    for (const candidateSize of [31, 27, 24, 21]) {
      ctx.font = `700 ${candidateSize}px "Nunito", system-ui, sans-serif`;
      const wrapped = wrapCanvasText(ctx, `“${insight}”`, maxTextW);
      fontSize = candidateSize;
      lines = wrapped;
      if (wrapped.length <= 5) break;
    }

    const lineHeight = Math.round(fontSize * 1.44);
    const maxVisibleLines = Math.min(lines.length, 6);
    const blockHeight = maxVisibleLines * lineHeight;
    const textStartY = boxY + 46 + (boxH - 66 - blockHeight) / 2 + lineHeight / 2;

    ctx.fillStyle = INK;
    ctx.font = `700 ${fontSize}px "Nunito", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < maxVisibleLines; i += 1) {
      let lineStr = lines[i];
      if (i === maxVisibleLines - 1 && lines.length > maxVisibleLines) {
        lineStr = `${lineStr.slice(0, -1)}…”`;
      }
      ctx.fillText(lineStr, CARD_WIDTH / 2, textStartY + i * lineHeight);
    }

    // 9. Footer Watermark + GMT+8 Date Stamp
    const gmt8Date = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const dateStr = `${gmt8Date.getUTCFullYear()}-${String(gmt8Date.getUTCMonth() + 1).padStart(2, "0")}-${String(gmt8Date.getUTCDate()).padStart(2, "0")} GMT+8`;
    ctx.fillStyle = "#78350F";
    ctx.font = '700 20px "Nunito", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(
      `Lucky Tails Sanctuary · ${dateStr} · Entertainment & Everyday Wisdom`,
      CARD_WIDTH / 2,
      CARD_HEIGHT - 84
    );

    return canvas;
  }

  async function downloadFortuneCardPNG(payload) {
    const canvas = document.createElement("canvas");
    await renderFortuneCardToCanvas(canvas, payload);

    const safeSlug = String(payload.petName || "companion")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "companion";
    const fileName = `tama-neko-fortune-${safeSlug}-lv${Number(payload.level || 2)}.png`;

    return new Promise((resolve, reject) => {
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error("Could not encode Fortune Card PNG."));
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          resolve(fileName);
        }, "image/png");
      } else {
        const dataUrl = canvas.toDataURL("image/png");
        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        resolve(fileName);
      }
    });
  }

  global.FortuneCardExporter = {
    CARD_WIDTH,
    CARD_HEIGHT,
    wrapCanvasText,
    renderFortuneCardToCanvas,
    downloadFortuneCardPNG,
  };
})(window);
