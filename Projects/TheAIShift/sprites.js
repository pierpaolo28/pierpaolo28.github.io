// Procedural pixel-art rendering for The AI Shift: Wrapper or Moat?
// Everything draws onto a crisp 480x270 integer pixel grid with dark outlines.

export function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawText(ctx, text, x, y, color = "#ffffff", size = 6, align = "left", shadow = true) {
  ctx.save();
  if (size <= 6) {
    const pxSize = size <= 4 ? 7 : size === 5 ? 8 : 9;
    ctx.font = `700 ${pxSize}px "IBM Plex Mono", ui-monospace, monospace`;
  } else {
    ctx.font = `${size}px "Press Start 2P", monospace`;
  }
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  if (shadow) {
    ctx.fillStyle = "rgba(10, 14, 20, 0.92)";
    ctx.fillText(text, Math.round(x) + 1, Math.round(y) + 1);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.restore();
}

export function drawCloud(ctx, x, y, scale = 1, tint = "#ffffff", shade = "#cbeeff") {
  const s = scale;
  px(ctx, x + 6 * s, y + 6 * s, 26 * s, 8 * s, shade);
  px(ctx, x + 2 * s, y + 8 * s, 34 * s, 6 * s, shade);
  px(ctx, x + 10 * s, y + 0 * s, 14 * s, 8 * s, tint);
  px(ctx, x + 4 * s, y + 4 * s, 26 * s, 7 * s, tint);
  px(ctx, x + 0 * s, y + 7 * s, 36 * s, 5 * s, tint);
}

export function drawOffice(ctx, camX, groundY) {
  const ox = Math.round(8 - camX);
  const ow = 196;
  const oh = 122;
  const oy = groundY - oh;
  if (ox + ow < -20 || ox > 500) return;

  // Roof vents (Firebolt nod)
  px(ctx, ox + 26, oy - 9, 14, 9, "#7d8896");
  px(ctx, ox + 28, oy - 7, 10, 2, "#4c5561");
  px(ctx, ox + 28, oy - 4, 10, 2, "#4c5561");
  px(ctx, ox + 104, oy - 9, 14, 9, "#7d8896");
  px(ctx, ox + 106, oy - 7, 10, 2, "#4c5561");
  px(ctx, ox + 106, oy - 4, 10, 2, "#4c5561");

  // Main building shell
  px(ctx, ox, oy, ow, oh, "#2e3138");
  px(ctx, ox - 3, oy, ow + 6, 7, "#202329");
  px(ctx, ox + 4, oy + 7, ow - 8, oh - 7, "#5a4d46");

  // Back window with skyline & blinds
  const wx = ox + 10;
  const wy = oy + 32;
  const ww = 112;
  const wh = 62;
  px(ctx, wx - 2, wy - 2, ww + 4, wh + 4, "#263345");
  px(ctx, wx, wy, ww, wh, "#69c2ff");
  // Mini skyline inside window
  px(ctx, wx + 8, wy + 22, 16, 40, "#3a89c9");
  px(ctx, wx + 30, wy + 12, 20, 50, "#2f74b0");
  px(ctx, wx + 56, wy + 26, 18, 36, "#3a89c9");
  px(ctx, wx + 80, wy + 16, 22, 46, "#2c689e");
  // Blinds slats
  for (let by = wy + 3; by < wy + 28; by += 4) {
    px(ctx, wx, by, ww, 1, "rgba(26,38,54,0.45)");
  }
  // Window mullions
  px(ctx, wx + 36, wy, 2, wh, "#263345");
  px(ctx, wx + 74, wy, 2, wh, "#263345");

  // Framed quirky pixel portrait on wall
  px(ctx, ox + 130, oy + 36, 18, 22, "#24272d");
  px(ctx, ox + 132, oy + 38, 14, 18, "#8fb374");
  px(ctx, ox + 136, oy + 42, 6, 7, "#e8d2be");
  px(ctx, ox + 135, oy + 40, 8, 3, "#1f1d1b");
  px(ctx, ox + 137, oy + 45, 1, 1, "#1f1d1b");
  px(ctx, ox + 140, oy + 45, 1, 1, "#1f1d1b");
  px(ctx, ox + 135, oy + 49, 8, 7, "#2d343e");

  // Hanging pendant lamps
  for (const lx of [ox + 32, ox + 78, ox + 122]) {
    px(ctx, lx, oy + 7, 1, 16, "#1c1f24");
    px(ctx, lx - 5, oy + 23, 11, 4, "#23272e");
    px(ctx, lx - 3, oy + 27, 7, 2, "#ffd97d");
  }

  // Potted office plant
  px(ctx, ox + 154, groundY - 12, 10, 12, "#a85c36");
  px(ctx, ox + 153, groundY - 14, 12, 3, "#c47145");
  px(ctx, ox + 158, groundY - 34, 2, 20, "#4ea843");
  px(ctx, ox + 154, groundY - 29, 3, 15, "#63bd57");
  px(ctx, ox + 161, groundY - 31, 3, 17, "#3f8c35");
  px(ctx, ox + 152, groundY - 22, 4, 8, "#63bd57");

  // Long white desk + 3 coworkers with laptops
  px(ctx, ox + 8, groundY - 24, 138, 4, "#d8d5ce");
  px(ctx, ox + 14, groundY - 20, 3, 20, "#8f96a1");
  px(ctx, ox + 74, groundY - 20, 3, 20, "#8f96a1");
  px(ctx, ox + 136, groundY - 20, 3, 20, "#8f96a1");

  const workers = [
    { x: ox + 22, hair: "#1f1b18", skin: "#9c6848", suit: "#43536b", laptop: "#5cb3e8" },
    { x: ox + 64, hair: "#3d2619", skin: "#d9a37c", suit: "#566173", laptop: "#c9d4e0" },
    { x: ox + 102, hair: "#e8bf54", skin: "#f0c29e", suit: "#73546b", laptop: "#5cb3e8" },
  ];
  for (const w of workers) {
    // Chair back
    px(ctx, w.x - 2, groundY - 22, 14, 10, "#2b3038");
    px(ctx, w.x + 4, groundY - 12, 2, 12, "#2b3038");
    // Head
    px(ctx, w.x + 1, groundY - 40, 8, 8, w.skin);
    px(ctx, w.x + 1, groundY - 42, 8, 3, w.hair);
    px(ctx, w.x + 6, groundY - 37, 1, 1, "#181615");
    // Torso
    px(ctx, w.x, groundY - 32, 10, 10, w.suit);
    // Laptop on desk
    px(ctx, w.x + 12, groundY - 31, 10, 7, w.laptop);
    px(ctx, w.x + 11, groundY - 25, 13, 2, "#8792a1");
  }

  // Vestibule exit doorway on right
  px(ctx, ox + ow - 26, groundY - 56, 30, 56, "#3a3e47");
  px(ctx, ox + ow - 28, groundY - 58, 34, 4, "#202329");
  px(ctx, ox + ow - 20, groundY - 48, 18, 36, "#4da6e8");
  px(ctx, ox + ow - 20, groundY - 48, 18, 2, "#202329");
  px(ctx, ox + ow - 20, groundY - 30, 18, 2, "#202329");
  // Tiny sign on office wall
  px(ctx, ox + 12, oy + 11, 56, 10, "#1c222b");
  drawText(ctx, "HQ · 2022", ox + 15, oy + 14, "#f4c542", 5, "left", false);
}

export function drawCityscape(ctx, camX, world, time) {
  const { palette, billboards, groundY } = world;

  // Sky gradient (banded pixel sky for crisp retro feel)
  const bands = 6;
  const skyH = groundY;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    px(ctx, 0, Math.floor((skyH / bands) * i), 480, Math.ceil(skyH / bands) + 1, lerpColor(palette.skyTop, palette.skyBot, t));
  }

  // Optional stars / dusk sparkle in W3
  if (palette.stars) {
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 73 + 19) % 480);
      const sy = ((i * 37 + 11) % 95);
      const tw = Math.sin(time * 2.5 + i) > 0.3 ? 1 : 0;
      px(ctx, sx, sy, 1 + tw, 1, "#fff6d6");
    }
  }

  // Sun or Moon
  if (palette.sun) {
    px(ctx, 412, 26, 22, 22, palette.sun);
    px(ctx, 415, 29, 16, 16, "#fff5cc");
  }

  // Clouds (slow parallax)
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 130 + 40 - camX * 0.12 + time * 4) % 720 + 720) % 720 - 80;
    const cy = 22 + (i % 3) * 20;
    drawCloud(ctx, cx, cy, i % 2 === 0 ? 1 : 0.8, palette.cloud, palette.cloudShade);
  }

  // Far skyline silhouette (0.22x parallax)
  const farScroll = Math.floor(camX * 0.22);
  for (let i = 0; i < 28; i++) {
    const bx = i * 44 - (farScroll % 44) - 44;
    const seed = (i + Math.floor(farScroll / 44)) * 17;
    const bh = 46 + (Math.abs(seed * 31) % 78);
    const bw = 28 + (Math.abs(seed * 13) % 16);
    px(ctx, bx, groundY - bh, bw, bh, palette.cityFar);
  }

  // Near skyline silhouette (0.42x parallax)
  const nearScroll = Math.floor(camX * 0.42);
  for (let i = 0; i < 22; i++) {
    const idx = i + Math.floor(nearScroll / 62);
    const bx = i * 62 - (nearScroll % 62) - 62;
    const bh = 58 + (Math.abs(idx * 53 + 11) % 88);
    const bw = 42 + (Math.abs(idx * 23) % 14);
    px(ctx, bx, groundY - bh, bw, bh, palette.cityNear);
    // Tiny lit windows
    for (let wy = groundY - bh + 8; wy < groundY - 10; wy += 9) {
      for (let wx = bx + 5; wx < bx + bw - 7; wx += 7) {
        if ((wx + wy + idx) % 3 !== 0) {
          px(ctx, wx, wy, 3, 5, palette.window);
        }
      }
    }
  }

  // Parody Ecosystem Billboards on skyline roofs (world-space anchored at 0.55x parallax)
  for (const b of billboards) {
    const sx = Math.round(b.x - camX * 0.55);
    if (sx < -120 || sx > 540) continue;
    const by = groundY - b.h;
    // Tower underneath billboard
    px(ctx, sx, by, b.w, b.h, b.towerColor || palette.cityNear);
    px(ctx, sx + 2, by + 2, b.w - 4, 2, palette.window);
    for (let wy = by + 10; wy < groundY - 8; wy += 9) {
      for (let wx = sx + 6; wx < sx + b.w - 8; wx += 8) {
        px(ctx, wx, wy, 4, 5, palette.window);
      }
    }
    // Billboard signposts + crisp white frame (Firebolt style!)
    const signW = Math.max(b.w + 6, b.label.length * 6 + 14);
    const signX = Math.round(sx + b.w / 2 - signW / 2);
    const signY = by - 19;
    px(ctx, sx + 8, by - 6, 2, 6, "#1c222b");
    px(ctx, sx + b.w - 10, by - 6, 2, 6, "#1c222b");
    px(ctx, signX - 1, signY - 1, signW + 2, 16, "#1a1f28");
    px(ctx, signX, signY, signW, 14, b.bg || "#ffffff");
    // Tiny pixel accent square on left of sign
    if (b.dot) {
      px(ctx, signX + 4, signY + 4, 6, 6, b.dot);
      drawText(ctx, b.label, signX + 13, signY + 4, b.fg || "#1d2733", 5, "left", false);
    } else {
      drawText(ctx, b.label, signX + signW / 2, signY + 4, b.fg || "#1d2733", 5, "center", false);
    }

    // Keynote spotlight sweep on Frontier Lab towers in World 2
    if (b.spotlight) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 224, 120, 0.09)";
      const sway = Math.sin(time * 1.4 + b.x) * 32;
      ctx.beginPath();
      ctx.moveTo(signX + signW / 2, signY);
      ctx.lineTo(signX + signW / 2 - 28 + sway, 0);
      ctx.lineTo(signX + signW / 2 + 28 + sway, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

export function drawGroundSegment(ctx, seg, camX, groundY, worldIndex, time) {
  const sx = Math.round(seg.x - camX);
  const sw = Math.round(seg.w);
  if (sx + sw < -16 || sx > 496) return;

  // Sidewalk top cap
  const topCol = worldIndex === 2 ? "#7a8596" : worldIndex === 3 ? "#b5bec9" : "#9ba7b5";
  const topHi = worldIndex === 2 ? "#9aa6b8" : "#cfd7e0";
  px(ctx, sx, groundY, sw, 6, topCol);
  px(ctx, sx, groundY, sw, 2, topHi);
  // Sidewalk joints
  for (let tx = sx + 16; tx < sx + sw; tx += 16) {
    px(ctx, tx, groundY, 1, 6, "#5b6573");
  }

  // Earthy topsoil strip + deep dirt (Firebolt signature!)
  const soilTop = worldIndex === 2 ? "#4a2c24" : "#704225";
  const dirt = worldIndex === 2 ? "#321e1a" : "#59331d";
  px(ctx, sx, groundY + 6, sw, 7, soilTop);
  px(ctx, sx, groundY + 13, sw, 270 - (groundY + 13), dirt);

  // Textured soil pebbles
  for (let pxX = sx + 4; pxX < sx + sw - 4; pxX += 10) {
    px(ctx, pxX, groundY + 8, 3, 2, "#8a5634");
    px(ctx, pxX + 5, groundY + 10, 2, 2, "#3f2213");
  }

  // Optional embedded pipeline conveyor (Firebolt nod)
  if (seg.pipe) {
    const py = groundY + 10;
    px(ctx, sx + 12, py, sw - 24, 6, "#8d99a8");
    px(ctx, sx + 12, py + 1, sw - 24, 2, "#d0dae6");
    px(ctx, sx + 12, py + 5, sw - 24, 1, "#48525e");
    // Animated flow pulse along pipe
    const flowOffset = Math.floor(time * 40) % 24;
    for (let fx = sx + 14 + flowOffset; fx < sx + sw - 18; fx += 24) {
      px(ctx, fx, py + 2, 6, 2, worldIndex === 2 ? "#45e69e" : "#4cc3ff");
    }
  }
}

export function drawPlatform(ctx, p, camX, time, state) {
  const x = Math.round(p.x - camX);
  const y = Math.round(p.y + (p.bumpOffset || 0));
  const w = Math.round(p.w);
  const h = Math.round(p.h);
  if (x + w < -20 || x > 500) return;

  if (p.kind === "wrapper_cloud") {
    if (p.dissolved) return;
    // Glittering golden cloud trap
    const glow = Math.sin(time * 5 + p.x) > 0 ? "#ffd95e" : "#f5c238";
    px(ctx, x, y, w, h, "#7a4e00");
    px(ctx, x + 1, y + 1, w - 2, h - 2, glow);
    px(ctx, x + 2, y + 1, w - 4, 2, "#fff5bd");
    if (p.label) {
      drawText(ctx, p.label, x + w / 2, y + 4, "#2b1600", 5, "center", false);
    }
    return;
  }

  if (p.kind === "workflow_stone") {
    const lit = state.tailwindActive ? "#38b36c" : "#516173";
    const hi = state.tailwindActive ? "#72e8a4" : "#7e90a6";
    px(ctx, x, y, w, h, "#1c232b");
    px(ctx, x + 1, y + 1, w - 2, h - 2, lit);
    px(ctx, x + 2, y + 2, w - 4, 2, hi);
    for (let bx = x + 16; bx < x + w; bx += 16) {
      px(ctx, bx, y + 1, 1, h - 2, "#1c232b");
    }
    if (p.label) {
      drawText(ctx, p.label, x + w / 2, y + 4, "#f4f0e8", 5, "center", false);
    }
    return;
  }

  if (p.kind === "ghost65") {
    if (state.modelUpgraded) {
      // Snapped to solid gleaming gold bridge!
      px(ctx, x, y, w, h, "#6b4708");
      px(ctx, x + 1, y + 1, w - 2, h - 2, "#f4c542");
      px(ctx, x + 2, y + 2, w - 4, 2, "#fff5b8");
      drawText(ctx, "SOLID!", x + w / 2, y + 4, "#3b2300", 5, "center", false);
      return;
    }
    const solid = p.isSolid;
    ctx.save();
    ctx.globalAlpha = solid ? 0.94 : 0.22;
    px(ctx, x, y, w, h, "#173c4f");
    px(ctx, x + 1, y + 1, w - 2, h - 2, solid ? "#3cc7e8" : "#24576e");
    if (solid) {
      px(ctx, x + 2, y + 2, w - 4, 2, "#b5f2ff");
    }
    // Phase progress bar along bottom edge
    const pct = Math.max(0, Math.min(1, p.phaseFrac || 0));
    px(ctx, x + 2, y + h - 3, Math.round((w - 4) * pct), 2, solid ? "#ffffff" : "#ff6b6b");
    drawText(ctx, solid ? "ON" : "OFF", x + w / 2, y + 3, "#09212e", 5, "center", false);
    ctx.restore();
    return;
  }

  if (p.kind === "question") {
    const used = Boolean(p.used);
    px(ctx, x, y, w, h, "#1a1410");
    px(ctx, x + 1, y + 1, w - 2, h - 2, used ? "#6e5c4c" : "#f2a922");
    if (!used) {
      px(ctx, x + 2, y + 2, w - 4, 2, "#ffe28a");
      px(ctx, x + 2, y + h - 3, w - 4, 2, "#b86b0e");
      const symbol = p.icon || "?";
      drawText(ctx, symbol, x + w / 2, y + 4, "#241400", 7, "center", false);
    } else {
      px(ctx, x + 3, y + 3, 2, 2, "#4a3d31");
      px(ctx, x + w - 5, y + 3, 2, 2, "#4a3d31");
    }
    if (p.tag && !used) {
      drawText(ctx, p.tag, x + w / 2, y - 9, "#ffe57f", 5, "center", true);
    }
    return;
  }

  if (p.kind === "launchpad") {
    px(ctx, x, y + 4, w, h - 4, "#162936");
    px(ctx, x + 1, y + 5, w - 2, h - 6, "#2cb886");
    const lift = Math.sin(time * 8) > 0 ? 0 : 1;
    px(ctx, x + 3, y + 1 + lift, w - 6, 4, "#8ff5ce");
    drawText(ctx, p.label || "SHARE", x + w / 2, y - 8, "#8ff5ce", 5, "center", true);
    return;
  }

  if (p.kind === "vendor_wall") {
    if (state.routerUnlocked) return;
    px(ctx, x, y, w, h, "#2b0d12");
    px(ctx, x + 2, y + 2, w - 4, h - 4, "#d93644");
    for (let sy = y + 4; sy < y + h - 4; sy += 8) {
      px(ctx, x + 3, sy, w - 6, 2, "#ff969e");
    }
    drawText(ctx, "VENDOR", x + w / 2, y - 18, "#ff8791", 5, "center", true);
    drawText(ctx, "LOCKED", x + w / 2, y - 10, "#ff8791", 5, "center", true);
    return;
  }

  if (p.kind === "castle_gate") {
    if (state.outcomesDelivered >= 3) return;
    px(ctx, x, y, w, h, "#1d222b");
    px(ctx, x + 2, y + 2, w - 4, h - 4, "#59483b");
    for (let gy = y + 6; gy < y + h - 4; gy += 10) {
      px(ctx, x + 3, gy, w - 6, 2, "#f4c542");
    }
    drawText(ctx, `${state.outcomesDelivered}/3`, x + w / 2, y - 18, "#f4c542", 6, "center", true);
    drawText(ctx, "JOBS", x + w / 2, y - 9, "#f4c542", 5, "center", true);
    return;
  }

  if (p.kind === "pipe") {
    // Classic green/teal Mario pipe
    const lipH = 8;
    px(ctx, x - 2, y, w + 4, lipH, "#14291c");
    px(ctx, x - 1, y + 1, w + 2, lipH - 2, "#35a853");
    px(ctx, x + 2, y + 1, 5, lipH - 2, "#7ae394");
    px(ctx, x, y + lipH, w, h - lipH, "#14291c");
    px(ctx, x + 1, y + lipH, w - 2, h - lipH, "#298a42");
    px(ctx, x + 4, y + lipH, 5, h - lipH, "#68d483");
    if (p.label) {
      drawText(ctx, p.label, x + w / 2, y - 9, "#ffffff", 5, "center", true);
    }
    return;
  }

  // Default brick / platform block
  const col = p.color || "#b86137";
  const hi = p.hiColor || "#db8256";
  px(ctx, x, y, w, h, "#211610");
  px(ctx, x + 1, y + 1, w - 2, h - 2, col);
  px(ctx, x + 2, y + 2, w - 4, 2, hi);
  for (let bx = x + 16; bx < x + w; bx += 16) {
    px(ctx, bx, y + 1, 1, h - 2, "#211610");
  }
  if (p.label) {
    drawText(ctx, p.label, x + w / 2, y + 4, "#fff6e6", 5, "center", false);
  }
}

export function drawFounder(ctx, player, camX, time, state) {
  const x = Math.round(player.x - camX) - 1;
  const y = Math.round(player.y) - 2;
  const dir = player.facing;

  // Spinning Eval Flywheel behind player in W3/W4
  if (state.evalStacks > 0) {
    const fx = x + (dir > 0 ? -10 : 18);
    const fy = y + 9 + Math.sin(time * 6) * 2;
    const rot = Math.floor(time * 10) % 2;
    px(ctx, fx - 4, fy - 4, 9, 9, "#152b22");
    px(ctx, fx - 3, fy - 3, 7, 7, "#45e69e");
    px(ctx, fx - 1, fy - 1, 3, 3, "#152b22");
    if (rot === 0) {
      px(ctx, fx - 5, fy - 1, 11, 2, "#9effd0");
    } else {
      px(ctx, fx - 1, fy - 5, 2, 11, "#9effd0");
    }
  }

  // Verify Shield aura
  if (state.verifyShield) {
    ctx.save();
    ctx.strokeStyle = Math.sin(time * 8) > 0 ? "#66e8ff" : "#b8f7ff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 3, y - 2, 22, 26);
    ctx.restore();
  }

  // Brief blink when invulnerable
  if (player.invuln > 0 && Math.floor(time * 20) % 2 === 0) return;

  // Ghost animation during respawn freeze
  if (player.deadTimer > 0) {
    const gy = y - Math.round((0.9 - player.deadTimer) * 26);
    px(ctx, x + 2, gy, 12, 14, "#edf4ff");
    px(ctx, x + 4, gy + 4, 2, 2, "#1c2430");
    px(ctx, x + 10, gy + 4, 2, 2, "#1c2430");
    px(ctx, x + 2, gy + 14, 3, 3, "#edf4ff");
    px(ctx, x + 7, gy + 14, 3, 3, "#edf4ff");
    px(ctx, x + 11, gy + 14, 3, 3, "#edf4ff");
    return;
  }

  const running = Math.abs(player.vx) > 12 && player.onGround;
  const step = running ? Math.floor(time * 12) % 4 : 0;

  // Outline silhouette helper
  // Hair + head
  px(ctx, x + 3, y, 10, 8, "#1b1614"); // hair + head outline
  px(ctx, x + 4, y + 2, 8, 6, "#f4c29f"); // face
  // Tousled hair top (Firebolt red-shirt hero nod)
  px(ctx, x + 3, y, 10, 3, "#1f1916");
  px(ctx, dir > 0 ? x + 2 : x + 11, y + 1, 3, 2, "#1f1916");
  // Eye
  px(ctx, dir > 0 ? x + 10 : x + 5, y + 4, 1, 2, "#1b1614");

  // Red hoodie torso
  px(ctx, x + 2, y + 8, 12, 8, "#1b1614");
  px(ctx, x + 3, y + 9, 10, 6, "#df3b2d");
  px(ctx, x + 4, y + 9, 8, 2, "#f76354");
  // Arm swing
  const armY = !player.onGround ? y + 7 : y + 10 + (step === 1 ? -1 : step === 3 ? 1 : 0);
  px(ctx, dir > 0 ? x + 1 : x + 13, armY, 2, 4, "#df3b2d");

  // Dark jeans / animated legs
  if (!player.onGround) {
    px(ctx, x + 3, y + 16, 4, 5, "#232a3d");
    px(ctx, x + 9, y + 15, 4, 5, "#232a3d");
  } else if (step === 1) {
    px(ctx, x + 2, y + 16, 4, 6, "#232a3d");
    px(ctx, x + 10, y + 16, 4, 5, "#232a3d");
  } else if (step === 3) {
    px(ctx, x + 3, y + 16, 4, 5, "#232a3d");
    px(ctx, x + 9, y + 16, 4, 6, "#232a3d");
  } else {
    px(ctx, x + 4, y + 16, 3, 6, "#232a3d");
    px(ctx, x + 9, y + 16, 3, 6, "#232a3d");
  }
}

export function drawEnemy(ctx, e, camX, time) {
  if (!e.alive) return;
  const x = Math.round(e.x - camX);
  const y = Math.round(e.y);
  if (x < -30 || x > 510) return;

  const bob = Math.floor(time * 8 + e.x) % 2;

  if (e.kind === "bug") {
    // Classic stomp-able red bug
    px(ctx, x + 1, y + 2, 14, 10, "#1c1212");
    px(ctx, x + 2, y + 3, 12, 8, "#d93b3b");
    px(ctx, x + 4, y + 4, 8, 2, "#ff7878");
    // Angry eyes
    px(ctx, x + 4, y + 6, 2, 2, "#fff");
    px(ctx, x + 10, y + 6, 2, 2, "#fff");
    px(ctx, x + 5, y + 7, 1, 1, "#111");
    px(ctx, x + 10, y + 7, 1, 1, "#111");
    // Feet
    px(ctx, x + 2 + bob, y + 12, 4, 2, "#1c1212");
    px(ctx, x + 10 - bob, y + 12, 4, 2, "#1c1212");
    return;
  }

  if (e.kind === "loop_bot") {
    // Purple infinite-loop token drainer
    px(ctx, x, y, 16, 15, "#1b1126");
    px(ctx, x + 1, y + 1, 14, 13, "#7a38c9");
    px(ctx, x + 3, y + 3, 10, 5, "#1b1126");
    px(ctx, x + 4, y + 4, 3, 3, "#ffd447");
    px(ctx, x + 9, y + 4, 3, 3, "#ffd447");
    px(ctx, x + 6, y + 5, 4, 1, "#ffd447");
    px(ctx, x + 2 + bob, y + 14, 4, 2, "#ffd447");
    px(ctx, x + 10 - bob, y + 14, 4, 2, "#ffd447");
    drawText(ctx, "AI BILL", x + 8, y - 9, "#ff99f0", 4, "center", true);
    return;
  }

  if (e.kind === "clone") {
    // Grey copycat of the founder
    px(ctx, x + 2, y, 10, 7, "#293038");
    px(ctx, x + 3, y + 2, 8, 5, "#b3bec9");
    px(ctx, x + 4, y + 4, 2, 1, "#192028");
    px(ctx, x + 8, y + 4, 2, 1, "#192028");
    px(ctx, x + 1, y + 7, 12, 7, "#293038");
    px(ctx, x + 2, y + 8, 10, 5, "#7c8896");
    px(ctx, x + 3 + bob, y + 14, 3, 4, "#3b444f");
    px(ctx, x + 8 - bob, y + 14, 3, 4, "#3b444f");
    drawText(ctx, "COPYCAT", x + 7, y - 9, "#cfd7e0", 4, "center", true);
  }
}

export function drawCollectible(ctx, c, camX, time) {
  if (c.collected) return;
  const x = Math.round(c.x - camX);
  const y = Math.round(c.y + Math.sin(time * 5 + c.x * 0.1) * 2);
  if (x < -20 || x > 500) return;

  if (c.kind === "seat") {
    px(ctx, x + 1, y, 8, 10, "#5c3900");
    px(ctx, x + 2, y + 1, 6, 8, "#f7c93b");
    px(ctx, x + 4, y + 2, 2, 6, "#fff5ba");
    return;
  }

  if (c.kind === "penny") {
    // Tiny shrunken per-user penny in World 4
    px(ctx, x + 2, y + 2, 5, 5, "#59331d");
    px(ctx, x + 3, y + 3, 3, 3, "#b87a52");
    return;
  }

  if (c.kind === "star") {
    // Next AI Model Upgrade Star
    const flash = Math.floor(time * 10) % 2 === 0 ? "#ffe552" : "#fff9c4";
    px(ctx, x + 4, y - 2, 6, 16, "#5c3900");
    px(ctx, x - 1, y + 3, 16, 6, "#5c3900");
    px(ctx, x + 5, y - 1, 4, 14, flash);
    px(ctx, x, y + 4, 14, 4, flash);
    px(ctx, x + 3, y + 2, 8, 8, flash);
    px(ctx, x + 5, y + 4, 1, 3, "#2b1b00");
    px(ctx, x + 8, y + 4, 1, 3, "#2b1b00");
    drawText(ctx, "UPGRADE", x + 7, y - 12, "#ffe552", 5, "center", true);
    return;
  }

  if (c.kind === "eval") {
    px(ctx, x, y, 12, 12, "#123023");
    px(ctx, x + 1, y + 1, 10, 10, "#45e69e");
    px(ctx, x + 3, y + 5, 2, 3, "#123023");
    px(ctx, x + 5, y + 6, 2, 2, "#123023");
    px(ctx, x + 7, y + 3, 2, 4, "#123023");
    drawText(ctx, "FIX", x + 6, y - 9, "#8ff5ce", 4, "center", true);
    return;
  }

  if (c.kind === "shield") {
    px(ctx, x, y, 13, 13, "#0d2b38");
    px(ctx, x + 1, y + 1, 11, 11, "#3cc7e8");
    px(ctx, x + 3, y + 6, 2, 3, "#fff");
    px(ctx, x + 5, y + 7, 2, 2, "#fff");
    px(ctx, x + 7, y + 4, 2, 4, "#fff");
    drawText(ctx, "CHECK", x + 6, y - 10, "#9ceeff", 5, "center", true);
    return;
  }

  if (c.kind === "crate") {
    // Heavy Finished Job Crate in World 4
    px(ctx, x, y, 18, 16, "#3b2300");
    px(ctx, x + 1, y + 1, 16, 14, "#f4b936");
    px(ctx, x + 2, y + 2, 14, 2, "#fff2a8");
    px(ctx, x + 1, y + 7, 16, 2, "#9c6709");
    px(ctx, x + 8, y + 1, 2, 14, "#9c6709");
    drawText(ctx, c.label || "JOB", x + 9, y - 10, "#ffe57f", 5, "center", true);
  }
}

export function drawAgentDrone(ctx, a, camX, time) {
  const x = Math.round(a.x - camX);
  const y = Math.round(a.y + Math.sin(time * 7 + a.phase) * 2);
  px(ctx, x, y, 12, 9, "#111820");
  px(ctx, x + 1, y + 1, 10, 7, a.color);
  px(ctx, x + 3, y + 3, 2, 2, "#ffffff");
  px(ctx, x + 7, y + 3, 2, 2, "#ffffff");
  // Tiny propeller
  const propW = Math.floor(time * 24) % 2 === 0 ? 10 : 4;
  px(ctx, x + 6 - propW / 2, y - 2, propW, 1, "#dce8f2");
  drawText(ctx, a.role, x + 6, y - 10, a.color, 4, "center", true);
  if (a.carrying) {
    px(ctx, x + 2, y + 10, 8, 7, "#f4b936");
    px(ctx, x + 3, y + 11, 6, 5, "#fff2a8");
  }
}

export function drawFlagpoleAndCastle(ctx, goalX, groundY, camX, isFinal, time) {
  const x = Math.round(goalX - camX);
  if (x < -80 || x > 540) return;

  // Flagpole
  px(ctx, x, groundY - 92, 3, 92, "#dce3ea");
  px(ctx, x - 2, groundY - 96, 7, 5, "#f4c542");
  // Waving flag
  const wave = Math.sin(time * 6) > 0 ? 0 : 1;
  px(ctx, x + 3, groundY - 90, 22, 13, "#e85d35");
  px(ctx, x + 25, groundY - 90 + wave, 5, 11, "#e85d35");
  drawText(ctx, isFinal ? "MOAT" : "NEXT", x + 14, groundY - 87, "#fff", 4, "center", false);

  if (isFinal) {
    // Built to Last Castle
    const cx = x + 38;
    const cy = groundY - 76;
    px(ctx, cx, cy + 16, 68, 60, "#232a35");
    px(ctx, cx + 2, cy + 18, 64, 58, "#8c99a8");
    // Battlements
    for (let bx = cx; bx < cx + 68; bx += 14) {
      px(ctx, bx, cy + 8, 10, 10, "#8c99a8");
      px(ctx, bx, cy + 8, 10, 2, "#cfd7e0");
    }
    // Center tower
    px(ctx, cx + 18, cy - 10, 32, 26, "#758394");
    for (let bx = cx + 18; bx < cx + 50; bx += 11) {
      px(ctx, bx, cy - 16, 8, 7, "#758394");
    }
    // Castle doorway
    px(ctx, cx + 24, groundY - 30, 20, 30, "#1a1f28");
    px(ctx, cx + 26, groundY - 28, 16, 28, "#38261a");
    drawText(ctx, "BUILT TO LAST", cx + 34, cy - 2, "#ffe57f", 5, "center", true);
  }
}

export function drawSignpost(ctx, sign, camX, groundY) {
  const x = Math.round(sign.x - camX);
  const y = Math.round((sign.y || groundY) - 24);
  if (x < -120 || x > 540) return;

  px(ctx, x + 6, y + 10, 3, 14, "#4a2e19");
  px(ctx, x, y, 15, 12, "#3b2310");
  px(ctx, x + 1, y + 1, 13, 10, "#d9a362");
  px(ctx, x + 3, y + 3, 9, 2, "#593518");
  px(ctx, x + 3, y + 7, 7, 2, "#593518");
}

export function drawNpc(ctx, npc, camX, groundY, time, isTalking) {
  const x = Math.round(npc.x - camX);
  const baseY = Math.round((npc.y || groundY) - 22);
  if (x < -30 || x > 510) return;

  const bob = Math.sin(time * 3.5 + npc.x) > 0.65 ? -1 : 0;
  const y = baseY + bob;
  const skin = npc.skin || "#f4c29f";
  const hair = npc.hair || "#2a1f18";
  const shirt = npc.shirt || "#2f85d8";
  const pants = npc.pants || "#253042";

  // Subtle shadow on ground
  px(ctx, x + 2, (npc.y || groundY) - 1, 12, 2, "rgba(0,0,0,0.28)");

  // Head + hair
  px(ctx, x + 3, y, 10, 8, "#1b1614");
  px(ctx, x + 4, y + 2, 8, 6, skin);
  px(ctx, x + 3, y, 10, 3, hair);
  if (npc.longHair) {
    px(ctx, x + 2, y + 2, 2, 6, hair);
    px(ctx, x + 12, y + 2, 2, 6, hair);
  }
  // Friendly eyes (face toward player if talking)
  const lookLeft = npc.faceLeft;
  px(ctx, lookLeft ? x + 5 : x + 9, y + 4, 1, 2, "#1b1614");
  px(ctx, lookLeft ? x + 8 : x + 6, y + 4, 1, 2, "#1b1614");

  // Torso
  px(ctx, x + 2, y + 8, 12, 8, "#1b1614");
  px(ctx, x + 3, y + 9, 10, 6, shirt);
  px(ctx, x + 4, y + 9, 8, 2, "rgba(255,255,255,0.2)");

  // Friendly waving arm when player is nearby
  const waveUp = isTalking && Math.floor(time * 7) % 2 === 0;
  px(ctx, x + 1, waveUp ? y + 6 : y + 10, 2, 4, shirt);
  px(ctx, x + 13, y + 10, 2, 4, shirt);

  // Legs
  px(ctx, x + 4, y + 16, 3, 6, pants);
  px(ctx, x + 9, y + 16, 3, 6, pants);

  // Tiny floating "..." bubble hint when player hasn't walked up yet
  if (!isTalking) {
    const floatY = y - 13 + Math.round(Math.sin(time * 4 + npc.x) * 1.5);
    px(ctx, x + 2, floatY, 13, 9, "#1a1f28");
    px(ctx, x + 3, floatY + 1, 11, 7, "#fffaf0");
    px(ctx, x + 5, floatY + 4, 1, 1, "#2a3544");
    px(ctx, x + 8, floatY + 4, 1, 1, "#2a3544");
    px(ctx, x + 11, floatY + 4, 1, 1, "#2a3544");
    px(ctx, x + 7, floatY + 9, 2, 2, "#fffaf0");
  }
}

function drawAttachedComicBubble(ctx, opts) {
  const {
    anchorX,
    headY,
    shiftDir = 0, // -1 shifts bubble left (behind right-facing player), +1 shifts right, 0 centers
    headerText,
    bodyText,
    accent,
    bg,
    topHi,
    border,
    textCol,
    alpha = 0.94,
  } = opts;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.font = '600 7.5px system-ui, -apple-system, "Segoe UI", sans-serif';
  const maxTextW = 152;
  const words = bodyText.split(" ");
  const lines = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxTextW && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  ctx.font = '700 6.5px "IBM Plex Mono", ui-monospace, monospace';
  const headW = ctx.measureText(headerText).width + 9;

  ctx.font = '600 7.5px system-ui, -apple-system, "Segoe UI", sans-serif';
  let widest = headW;
  for (const line of lines) {
    widest = Math.max(widest, ctx.measureText(line).width);
  }

  const bw = Math.min(168, Math.max(92, Math.ceil(widest) + 14));
  const lineH = 9;
  const bh = Math.ceil(13 + lines.length * lineH + 3);

  // Position naturally right above speaker's head; shift behind facing direction so forward jumps stay clear
  let idealX = anchorX - bw / 2;
  if (shiftDir < 0) idealX = anchorX - bw + 26;
  else if (shiftDir > 0) idealX = anchorX - 26;

  const bx = Math.round(Math.max(10, Math.min(470 - bw, idealX)));
  const by = Math.round(Math.max(29, headY - bh - 7));

  // Soft shadow + classic crisp comic bubble
  px(ctx, bx + 2, by + 2, bw, bh, "rgba(10, 14, 20, 0.34)");
  px(ctx, bx, by, bw, bh, border);
  px(ctx, bx + 1, by + 1, bw - 2, bh - 2, bg);
  px(ctx, bx + 2, by + 2, bw - 4, 1, topHi);

  // Natural comic pointer tail connected right above speaker's head
  const tailX = Math.max(bx + 8, Math.min(bx + bw - 12, Math.round(anchorX) - 2));
  px(ctx, tailX - 1, by + bh - 1, 6, 4, border);
  px(ctx, tailX, by + bh - 2, 4, 4, bg);
  px(ctx, tailX + 1, by + bh + 2, 2, 2, border);

  // Colored speaker dot + compact header
  px(ctx, bx + 6, by + 4, 3, 3, accent);
  ctx.font = '700 6.5px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillStyle = accent;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(headerText, bx + 12, by + 3);

  // Snappy 1-2 line comic dialogue
  ctx.font = '600 7.5px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = textCol;
  lines.forEach((line, idx) => {
    ctx.fillText(line, bx + 7, by + 12.5 + idx * lineH);
  });

  ctx.restore();
}

export function drawSpeechBubble(ctx, npc, camX, groundY, player = null) {
  const anchorX = Math.round(npc.x - camX + 8);
  const headY = Math.round((npc.y || groundY) - 24);
  if (anchorX < -80 || anchorX > 560) return;

  const nameLabel = npc.role ? `${npc.name} · ${npc.role}` : npc.name;
  // Slightly soften while player is mid-jump so nothing ever feels blocked
  const alpha = player && !player.onGround ? 0.78 : 0.94;
  drawAttachedComicBubble(ctx, {
    anchorX,
    headY,
    shiftDir: -1,
    headerText: nameLabel,
    bodyText: npc.text,
    accent: npc.accent || "#c45120",
    bg: "#fffdf8",
    topHi: "#f2e8d5",
    border: "#1a222c",
    textCol: "#18202a",
    alpha,
  });
}

export function drawFounderBubble(ctx, player, thought, camX) {
  if (!thought || thought.timer <= 0 || !thought.text) return;
  const anchorX = Math.round(player.x - camX + 7);
  const headY = Math.round(player.y - 3);
  const fade = thought.timer < 0.35 ? Math.max(0, thought.timer / 0.35) : 1;
  const baseAlpha = !player.onGround ? 0.84 : 0.94;

  // Shift behind facing direction: facing right -> bubble trails slightly left, keeping forward view 100% open!
  const shiftDir = player.facing >= 0 ? -1 : 1;

  drawAttachedComicBubble(ctx, {
    anchorX,
    headY,
    shiftDir,
    headerText: thought.mood ? `ME · ${thought.mood}` : "ME",
    bodyText: thought.text,
    accent: thought.accent || "#d94f2b",
    bg: "#eef8ff",
    topHi: "#d3ecff",
    border: "#162a40",
    textCol: "#142230",
    alpha: baseAlpha * fade,
  });
}

export function drawFloatingKeyHint(ctx, player, camX, alpha) {
  if (alpha <= 0.02) return;
  const cx = Math.round(player.x - camX + 7);
  const cy = Math.round(player.y - 34);
  ctx.save();
  ctx.globalAlpha = alpha * 0.85;
  const drawKey = (kx, ky, label) => {
    px(ctx, kx, ky, 15, 14, "#1f2936");
    px(ctx, kx + 1, ky + 1, 13, 12, "#eef5fc");
    drawText(ctx, label, kx + 7.5, ky + 4, "#1f2936", 5, "center", false);
  };
  drawKey(cx - 7, cy - 15, "^");
  drawKey(cx - 23, cy, "<");
  drawKey(cx + 9, cy, ">");
  ctx.restore();
}

function lerpColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r1 = (pa >> 16) & 255, g1 = (pa >> 8) & 255, b1 = pa & 255;
  const r2 = (pb >> 16) & 255, g2 = (pb >> 8) & 255, b2 = pb & 255;
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${bl})`;
}
