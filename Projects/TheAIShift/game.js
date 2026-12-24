// The AI Shift: Wrapper or Moat?
// 4-world 8-bit Mario-style platformer about how AI changed software economics (2022 -> 2028).

import { audio } from "./audio.js";
import { SHIFTS, createWorlds, GROUND_Y } from "./worlds.js";
import {
  px,
  drawText,
  drawOffice,
  drawCityscape,
  drawGroundSegment,
  drawPlatform,
  drawFounder,
  drawEnemy,
  drawCollectible,
  drawAgentDrone,
  drawFlagpoleAndCastle,
  drawSignpost,
  drawNpc,
  drawSpeechBubble,
  drawFounderBubble,
  drawFloatingKeyHint,
} from "./sprites.js";

const W = 480;
const H = 270;
const GRAVITY = 980;
const JUMP_VEL = -348;
const MAX_SPEED = 136;
const ACCEL = 940;
const FRICTION = 1080;

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const shareCanvas = document.getElementById("share-canvas");
const shareCtx = shareCanvas.getContext("2d");
shareCtx.imageSmoothingEnabled = false;

// DOM refs
const overlayTitle = document.getElementById("overlay-title");
const overlayWorld = document.getElementById("overlay-world");
const overlayVictory = document.getElementById("overlay-victory");
const overlayNotes = document.getElementById("overlay-notes");
const statusTicker = document.getElementById("status-ticker");
const notesCount = document.getElementById("notes-count");
const worldBtns = Array.from(document.querySelectorAll(".world-btn"));

const btnStart = document.getElementById("btn-start");
const btnWorldGo = document.getElementById("btn-world-go");
const btnRestart = document.getElementById("btn-restart");
const btnNotes = document.getElementById("btn-notes");
const btnCloseNotes = document.getElementById("btn-close-notes");
const btnSound = document.getElementById("btn-sound");
const iconSoundOn = document.getElementById("icon-sound-on");
const iconSoundOff = document.getElementById("icon-sound-off");
const btnDownloadCard = document.getElementById("btn-download-card");
const btnCopySummary = document.getElementById("btn-copy-summary");
const btnPlayAgain = document.getElementById("btn-play-again");
const btnViewLessons = document.getElementById("btn-view-lessons");

// Input state
const keys = { left: false, right: false, jump: false, action: false };
let jumpBuffer = 0;
let actionPressed = false;

// Run-wide stats
let worlds = createWorlds();
let currentWorldIdx = 0;
let world = worlds[0];
let mode = "title"; // title | world_intro | playing | notes | victory
let notesReturnMode = "playing";
let runStartTime = 0;
let elapsedRunSec = 0;
let totalTime = 0;

const runStats = {
  mrr: 0,
  seats: 0,
  margin: 85,
  trust: 3,
  keynoteDeaths: 0,
  cogsDeaths: 0,
  otherDeaths: 0,
  clearedWorlds: new Set(),
  unlockedShifts: new Set(),
};

// Per-world dynamic state
let worldState = {};
let player = {};
let camX = 0;
let shakeTimer = 0;
let flashAlpha = 0;
let flashColor = "#ffffff";
let keyHintAlpha = 1;
let toast = { text: "", timer: 0, color: "#f4c542" };
let banner = { text: "", timer: 0, color: "#66e8ff" };
let founderThought = { mood: "", text: "", timer: 0, accent: "#d94f2b" };
let pendingRespawnThought = null;
let particles = [];
let popups = [];
let agents = [];
let keynoteEvent = null;
let worldClearTimer = 0;
let fireworks = [];

function resetPlayer(x, y) {
  player = {
    x,
    y,
    w: 14,
    h: 20,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    coyote: 0,
    invuln: 0,
    deadTimer: 0,
    respawnX: x,
    respawnY: y,
  };
}

function loadWorld(idx, showIntro = true) {
  worlds = createWorlds();
  currentWorldIdx = idx;
  world = worlds[idx];
  worldClearTimer = 0;
  particles = [];
  popups = [];
  agents = [];
  fireworks = [];
  keynoteEvent = null;
  shakeTimer = 0;
  flashAlpha = 0;
  toast = { text: "", timer: 0, color: "#f4c542" };
  banner = { text: "", timer: 0, color: "#66e8ff" };
  founderThought = { mood: "", text: "", timer: 0, accent: "#d94f2b" };
  pendingRespawnThought = null;

  worldState = {
    cacheUnlocked: idx >= 2,
    routerUnlocked: idx >= 2,
    tailwindActive: false,
    verifyShield: idx >= 3,
    modelUpgraded: idx >= 3,
    evalStacks: idx >= 3 ? 2 : 0,
    squadDeployed: false,
    outcomesDelivered: 0,
    activeNpc: null,
    greetedNpcs: new Set(),
    seenThoughts: new Set(),
    firedTriggers: new Set(),
    firedKeynotes: new Set(),
    seenSigns: new Set(),
  };

  if (idx === 0) {
    runStats.margin = 85;
    keyHintAlpha = 1;
  } else if (idx === 1) {
    runStats.margin = 76;
    keyHintAlpha = 0;
  } else if (idx === 2) {
    runStats.margin = 78;
    runStats.trust = 3;
    keyHintAlpha = 0;
  } else if (idx === 3) {
    runStats.margin = 80;
    runStats.trust = 3;
    keyHintAlpha = 0;
  }

  for (const e of world.enemies) {
    e.alive = true;
    e.w = e.kind === "clone" ? 14 : 16;
    e.h = e.kind === "clone" ? 18 : 14;
  }
  for (const c of world.collectibles) {
    c.collected = false;
    c.claimed = false;
  }

  resetPlayer(world.spawn.x, world.spawn.y);
  camX = Math.max(0, Math.min(world.width - W, player.x - 160));
  updateWorldNav();

  if (showIntro) {
    showWorldIntro();
  } else {
    hideOverlays();
    mode = "playing";
  }
  setTicker(world.signs[0]?.text || world.desc);
}

function showWorldIntro() {
  mode = "world_intro";
  hideOverlays();
  document.getElementById("wi-era").textContent = world.era;
  document.getElementById("wi-title").textContent = world.title;
  document.getElementById("wi-desc").textContent = world.desc;
  document.getElementById("wi-rule").textContent = world.rule;
  overlayWorld.hidden = false;
}

function hideOverlays() {
  overlayTitle.hidden = true;
  overlayWorld.hidden = true;
  overlayVictory.hidden = true;
  overlayNotes.hidden = true;
}

function updateWorldNav() {
  worldBtns.forEach((btn, i) => {
    btn.classList.toggle("is-active", i === currentWorldIdx);
    btn.classList.toggle("is-cleared", runStats.clearedWorlds.has(i));
  });
  notesCount.textContent = `${runStats.unlockedShifts.size}/10`;
}

function setTicker(text) {
  statusTicker.textContent = text;
}

function showToast(text, color = "#f4c542", duration = 3.2) {
  toast = { text, timer: duration, color };
  setTicker(text);
}

function sayFounder(mood, text, duration = 3.9, accent = "#d94f2b", onceKey = null) {
  if (onceKey && worldState.seenThoughts?.has(onceKey)) return;
  if (onceKey && worldState.seenThoughts) worldState.seenThoughts.add(onceKey);
  founderThought = { mood, text, timer: duration, accent };
  toast.timer = 0;
  setTicker(`${mood}: ${text}`);
}

function showBanner(text, color = "#66e8ff", duration = 1.8) {
  banner = { text, timer: duration, color };
}

function unlockShift(id) {
  if (!id || runStats.unlockedShifts.has(id)) return;
  runStats.unlockedShifts.add(id);
  updateWorldNav();
  const s = SHIFTS.find((x) => x.id === id);
  if (s) {
    spawnPopup(player.x + 8, player.y - 16, `LESSON: ${s.title.toUpperCase()}`, "#72f5a8");
  }
}

function spawnPopup(x, y, text, color = "#fff") {
  let py = y;
  for (const existing of popups) {
    if (Math.abs(existing.x - x) < 70 && Math.abs(existing.y - py) < 12) {
      py -= 13;
    }
  }
  popups.push({ x, y: Math.max(32, py), text, color, life: 1.4, vy: -20 });
}

function spawnParticles(x, y, color, count = 8, speed = 85) {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const sp = speed * (0.45 + Math.random() * 0.7);
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 35,
      color,
      size: 2 + Math.floor(Math.random() * 2),
      life: 0.35 + Math.random() * 0.35,
    });
  }
}

function killPlayer(reason, category = "other", respawnLesson = null) {
  if (player.deadTimer > 0) return;
  audio.hurt();
  shakeTimer = 0.25;
  player.deadTimer = 0.9;
  player.vx = 0;
  player.vy = 0;
  founderThought.timer = 0;
  if (category === "keynote") runStats.keynoteDeaths++;
  else if (category === "cogs") runStats.cogsDeaths++;
  else runStats.otherDeaths++;

  pendingRespawnThought = respawnLesson;
  spawnParticles(player.x + 7, player.y + 10, "#ff6b6b", 12, 100);
  showToast(reason, "#ff8787", 3.2);
}

function deploySquad() {
  if (worldState.squadDeployed) return;
  worldState.squadDeployed = true;
  unlockShift("outcomes");
  unlockShift("verification");
  audio.starUpgrade();
  flashColor = "#fff3b0";
  flashAlpha = 0.35;
  sayFounder(
    "GOT IT!",
    "Now I guide a checked AI team instead of jumping solo!",
    3.6,
    "#1c8a57",
    "w4_squad"
  );

  const specs = [
    { role: "FAST", color: "#45e69e", phase: 0, dx: -26, dy: -26 },
    { role: "SMART", color: "#a478ff", phase: 2.1, dx: 6, dy: -44 },
    { role: "CHECK", color: "#3cc7e8", phase: 4.2, dx: 38, dy: -28 },
  ];
  specs.forEach((sp) => {
    agents.push({
      x: player.x + sp.dx,
      y: player.y + sp.dy,
      role: sp.role,
      color: sp.color,
      phase: sp.phase,
      targetCrate: null,
      carrying: false,
      delivered: false,
    });
  });
}

function triggerBlockReward(p) {
  if (p.used) return;
  p.used = true;
  p.bumpOffset = -5;
  audio.powerup();
  spawnParticles(p.x + p.w / 2, p.y, "#ffe57f", 8, 70);

  if (p.shift) unlockShift(p.shift);

  if (p.reward === "seat_pack") {
    runStats.seats += 10;
    runStats.mrr += 290;
    spawnPopup(p.x + 10, p.y - 8, "+$290 REVENUE", "#ffe57f");
    sayFounder(
      "NICE!",
      "Build once, sign up 10 users, keep 85% profit. Easy!",
      3.5,
      "#1c8a57",
      "w1_first_feature"
    );
  } else if (p.reward === "cache") {
    worldState.cacheUnlocked = true;
    runStats.margin = Math.min(92, runStats.margin + 18);
    spawnPopup(p.x + 10, p.y - 8, "SAVINGS +18% PROFIT", "#72f5a8");
    sayFounder(
      "SMART!",
      "Smart caching cut my AI bills way down. Profits are back!",
      3.6,
      "#1c8a57",
      "w2_cache"
    );
  } else if (p.reward === "router") {
    worldState.routerUnlocked = true;
    runStats.margin = Math.max(runStats.margin, 82);
    shakeTimer = 0.18;
    spawnPopup(p.x + 10, p.y - 8, "SWITCH LIVE! GATE OPEN", "#72f5a8");
    sayFounder(
      "AHA!",
      "Now I can switch AI models anytime. No more lock-in!",
      3.6,
      "#1b74d1",
      "w2_router"
    );
  } else if (p.reward === "eval_boost") {
    worldState.evalStacks += 2;
    spawnPopup(p.x + 10, p.y - 8, "FEEDBACK LOOP ON", "#8ff5ce");
    sayFounder(
      "AHA!",
      "Saving customer fixes makes my app harder to copy!",
      3.6,
      "#1c8a57",
      "w3_feedback"
    );
  } else if (p.reward === "deploy_squad") {
    deploySquad();
  } else if (p.msg) {
    showToast(p.msg, "#72f5a8", 3.6);
  }
}

function isPlatformSolid(p) {
  if (p.kind === "wrapper_cloud" && p.dissolved) return false;
  if (p.kind === "vendor_wall" && worldState.routerUnlocked) return false;
  if (p.kind === "castle_gate" && worldState.outcomesDelivered >= 3) return false;
  if (p.kind === "ghost65") return worldState.modelUpgraded || Boolean(p.isSolid);
  return true;
}

function getSolidRects() {
  const rects = [];
  for (const g of world.ground) {
    rects.push({ x: g.x, y: world.groundY, w: g.w, h: 60, isGround: true });
  }
  for (const p of world.platforms) {
    if (isPlatformSolid(p)) {
      rects.push({ x: p.x, y: p.y, w: p.w, h: p.h, platform: p });
    }
  }
  return rects;
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function update(dt) {
  totalTime += dt;
  if (mode !== "playing") return;

  elapsedRunSec = (performance.now() - runStartTime) / 1000;

  if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
  if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.4);
  if (toast.timer > 0) toast.timer = Math.max(0, toast.timer - dt);
  if (banner.timer > 0) banner.timer = Math.max(0, banner.timer - dt);
  if (founderThought.timer > 0) founderThought.timer = Math.max(0, founderThought.timer - dt);
  if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);

  // Fade keycap hint once moving
  if (currentWorldIdx === 0 && (Math.abs(player.vx) > 20 || player.x > 240)) {
    keyHintAlpha = Math.max(0, keyHintAlpha - dt * 1.8);
  }

  // Update block bump recovery + ghost65 flicker cycle
  for (const p of world.platforms) {
    if (p.bumpOffset) {
      p.bumpOffset = Math.min(0, p.bumpOffset + dt * 36);
    }
    if (p.kind === "ghost65" && !worldState.modelUpgraded) {
      const cycle = ((totalTime + p.offset) % p.period) / p.period;
      p.isSolid = cycle < p.duty;
      p.phaseFrac = p.isSolid ? 1 - cycle / p.duty : (cycle - p.duty) / (1 - p.duty);
    }
  }

  // World clear celebration delay
  if (worldClearTimer > 0) {
    worldClearTimer -= dt;
    updateParticlesAndPopups(dt);
    updateFireworks(dt);
    if (worldClearTimer <= 0) {
      runStats.clearedWorlds.add(currentWorldIdx);
      updateWorldNav();
      if (currentWorldIdx < worlds.length - 1) {
        loadWorld(currentWorldIdx + 1, true);
      } else {
        openVictory();
      }
    }
    return;
  }

  // Death respawn freeze
  if (player.deadTimer > 0) {
    player.deadTimer -= dt;
    updateParticlesAndPopups(dt);
    if (player.deadTimer <= 0) {
      // Restore fair margin so player is never stuck
      if (world.hasCogs && runStats.margin < 55) runStats.margin = 65;
      // Restore wrapper clouds only if respawning before the keynote zone
      if (world.keynoteZones && player.respawnX < 460) {
        for (const p of world.platforms) {
          if (p.kind === "wrapper_cloud") p.dissolved = false;
        }
        worldState.firedKeynotes.clear();
        keynoteEvent = null;
      }
      resetPlayer(player.respawnX, player.respawnY);
      player.invuln = 1.0;
      if (pendingRespawnThought) {
        const t = pendingRespawnThought;
        pendingRespawnThought = null;
        sayFounder(t.mood, t.text, 4.2, t.accent || "#d94f2b");
      }
    }
    return;
  }

  // Action key (E) in World 4 deploys agent squad directly too
  if (actionPressed) {
    actionPressed = false;
    if (world.isOutcomesWorld && !worldState.squadDeployed) {
      deploySquad();
    }
  }

  // Horizontal movement
  let dir = 0;
  if (keys.left) dir -= 1;
  if (keys.right) dir += 1;

  if (dir !== 0) {
    player.vx += dir * ACCEL * dt;
    player.facing = dir;
  } else {
    const sign = Math.sign(player.vx);
    const mag = Math.max(0, Math.abs(player.vx) - FRICTION * dt);
    player.vx = sign * mag;
  }

  const speedCap = worldState.tailwindActive ? MAX_SPEED * 1.18 : MAX_SPEED;
  player.vx = Math.max(-speedCap, Math.min(speedCap, player.vx));

  // Coyote time + jump buffer
  if (player.onGround) player.coyote = 0.11;
  else player.coyote = Math.max(0, player.coyote - dt);

  if (jumpBuffer > 0) jumpBuffer = Math.max(0, jumpBuffer - dt);

  if (jumpBuffer > 0 && player.coyote > 0) {
    player.vy = JUMP_VEL;
    player.onGround = false;
    player.coyote = 0;
    jumpBuffer = 0;
    audio.jump();
    spawnParticles(player.x + 7, player.y + player.h, "#d8d5ce", 4, 42);

    // World 2+ per-click AI cost on jumps (mitigated by Smart Cache & Model Switch!)
    if (world.hasCogs && currentWorldIdx === 1) {
      if (!worldState.routerUnlocked) {
        const drain = worldState.cacheUnlocked ? 1.5 : 4.5;
        runStats.margin = Math.max(0, runStats.margin - drain);
        sayFounder(
          "WHOA!",
          "Jumping costs profit now! AI bills add up on every click.",
          3.6,
          "#d94f2b",
          "w2_first_cost"
        );
        if (runStats.margin <= 28 && !worldState.cacheUnlocked) {
          spawnPopup(player.x, player.y - 10, `-${drain.toFixed(0)}% AI COST`, "#ff8787");
        }
        if (runStats.margin <= 0) {
          killPlayer(
            "AI bills wiped out your profit.",
            "cogs",
            {
              mood: "NOTE TO SELF",
              text: "AI costs add up fast! Hit SMART CACHE and MODEL SWITCH.",
              accent: "#d94f2b"
            }
          );
          return;
        }
      }
    }
  }

  // Variable jump height (short tap = short hop)
  if (!keys.jump && player.vy < -150) {
    player.vy *= 0.84;
  }

  // Gravity
  player.vy = Math.min(540, player.vy + GRAVITY * dt);

  // Move & collide X
  const solids = getSolidRects();
  player.x += player.vx * dt;
  player.x = Math.max(4, Math.min(world.width - player.w - 4, player.x));

  for (const s of solids) {
    if (rectsOverlap(player, s)) {
      if (player.vx > 0) {
        player.x = s.x - player.w;
        player.vx = 0;
        if (s.platform?.kind === "vendor_wall") {
          sayFounder(
            "STUCK!",
            "Locked to one AI model! Hit MODEL SWITCH behind me.",
            3.4,
            "#d94f2b"
          );
        } else if (s.platform?.kind === "castle_gate") {
          sayFounder(
            "ALMOST!",
            "Need 3 finished jobs! Press E or hit HIRE AI TEAM.",
            3.4,
            "#b86b14"
          );
        }
      } else if (player.vx < 0) {
        player.x = s.x + s.w;
        player.vx = 0;
      }
    }
  }

  // Move & collide Y
  const prevOnGround = player.onGround;
  player.onGround = false;
  player.y += player.vy * dt;

  for (const s of solids) {
    if (rectsOverlap(player, s)) {
      if (player.vy > 0) {
        player.y = s.y - player.h;
        player.vy = 0;
        player.onGround = true;

        // Word-of-mouth Launch Pad bounce!
        if (s.platform?.kind === "launchpad") {
          player.vy = s.platform.boostVy || -410;
          player.vx = s.platform.boostVx || 200;
          player.onGround = false;
          audio.launchpad();
          spawnParticles(player.x + 7, player.y + player.h, "#8ff5ce", 12, 110);
          if (s.platform.shift) unlockShift(s.platform.shift);
          sayFounder(
            "YES!",
            "Anyone can copy features. Happy fans carry me right past!",
            3.6,
            "#1c8a57",
            "w3_word_of_mouth"
          );
        }
      } else if (player.vy < 0) {
        player.y = s.y + s.h;
        player.vy = 0;
        if (s.platform?.kind === "question") {
          triggerBlockReward(s.platform);
        } else if (s.platform) {
          s.platform.bumpOffset = -3;
          audio.bump();
        }
      }
    }
  }

  // World 3 Human Check Shield save: catches slips safely!
  if (player.y > H + 10) {
    if (currentWorldIdx === 2 && worldState.verifyShield && !worldState.modelUpgraded) {
      player.y = GROUND_Y - 40;
      player.vy = -310;
      player.x = Math.max(260, player.x - 18);
      audio.powerup();
      spawnParticles(player.x + 7, player.y + 18, "#66e8ff", 10, 90);
      sayFounder(
        "PHEW!",
        "Human review caught that slip before customers saw it!",
        3.4,
        "#1b74d1"
      );
    } else if (currentWorldIdx === 2 && !worldState.verifyShield) {
      runStats.trust = Math.max(0, runStats.trust - 1);
      killPlayer(
        "A blinking bridge faded out.",
        "other",
        {
          mood: "NOTE TO SELF",
          text: "Blue bridges blink! Grab the blue Check shield first.",
          accent: "#1b74d1"
        }
      );
    } else {
      killPlayer("Fell off the path. Back to the last checkpoint.", "other");
    }
    return;
  }

  // Update checkpoint
  if (world.checkpointX && player.x > world.checkpointX && player.onGround) {
    if (player.respawnX < world.checkpointX) {
      player.respawnX = world.checkpointX;
      player.respawnY = world.groundY - 22;
      spawnPopup(player.x, player.y - 12, "CHECKPOINT", "#ffe57f");
    }
  }
  // Safe pre-fork checkpoint in World 2
  if (currentWorldIdx === 1 && player.x > 290 && player.respawnX < 290 && player.onGround) {
    player.respawnX = 290;
    player.respawnY = world.groundY - 22;
  }

  // Friendly NPC proximity bubbles (tight 68px radius so bubbles vanish cleanly once you move on)
  let closestNpc = null;
  let closestDist = 68;
  for (const npc of world.npcs || []) {
    const npcY = (npc.y || world.groundY) - 20;
    const dx = Math.abs(player.x + player.w / 2 - (npc.x + 8));
    const dy = Math.abs(player.y - npcY);
    if (dx < closestDist && dy < 64) {
      closestDist = dx;
      closestNpc = npc;
    }
  }
  if (closestNpc) {
    closestNpc.faceLeft = player.x < closestNpc.x;
    if (!worldState.greetedNpcs.has(closestNpc.name)) {
      worldState.greetedNpcs.add(closestNpc.name);
      founderThought.timer = 0; // Yield cleanly so the new friend's greeting shines
      audio.talk();
    }
  }
  worldState.activeNpc = closestNpc;

  // Signposts
  for (const sign of world.signs) {
    if (!worldState.seenSigns.has(sign.x) && Math.abs(player.x - sign.x) < 28) {
      worldState.seenSigns.add(sign.x);
      if (founderThought.timer <= 0) {
        showToast(sign.text, "#f4c542", 3.4);
      }
    }
  }

  // Scripted story triggers
  for (const tr of world.triggers) {
    if (worldState.firedTriggers.has(tr.id)) continue;
    const okX = player.x >= tr.x;
    const okY = tr.minY ? player.y >= tr.minY - 22 : true;
    if (okX && okY) {
      worldState.firedTriggers.add(tr.id);
      if (tr.shift) unlockShift(tr.shift);
      if (tr.tailwind) {
        worldState.tailwindActive = true;
        audio.powerup();
      }
      if (tr.spawnCloneBurst) {
        audio.laserWarn();
        for (let i = 0; i < 3; i++) {
          world.enemies.push({
            x: player.x - 90 - i * 24,
            y: GROUND_Y - 18,
            minX: 1020,
            maxX: 1380,
            vx: 72,
            kind: "clone",
            alive: true,
            w: 14,
            h: 18,
          });
        }
        sayFounder(
          "WAIT...",
          "AI coding lets rivals copy apps fast. Time to adapt!",
          3.8,
          "#d94f2b",
          "w1_twist"
        );
      } else if (tr.id === "w2_workflow_safe") {
        sayFounder(
          "AHA!",
          "Messy daily work isn't flashy, but customers truly need it.",
          3.5,
          "#1c8a57",
          "w2_deep_work"
        );
      } else if (tr.id === "w2_tailwind") {
        sayFounder(
          "GOT IT!",
          "Real work pays off! Better AI boosted my speed!",
          3.6,
          "#1c8a57",
          "w2_tailwind_learn"
        );
      } else if (tr.msg && founderThought.timer <= 0) {
        showToast(tr.msg, "#72f5a8", 3.4);
      }
    }
  }

  // World 2 New AI Update Wave (dissolves thin shortcuts, boosts deep workflows!)
  if (world.keynoteZones) {
    for (const kz of world.keynoteZones) {
      if (!worldState.firedKeynotes.has(kz.triggerX) && player.x >= kz.triggerX) {
        worldState.firedKeynotes.add(kz.triggerX);
        keynoteEvent = { ...kz, phase: "warn", timer: 1.05 };
        audio.powerup();
        showBanner("NEW AI UPDATE ARRIVED! SHORTCUTS FADE, REAL WORK GETS A BOOST!", "#ffe57f", 2.1);
      }
    }
  }

  if (keynoteEvent) {
    keynoteEvent.timer -= dt;
    if (keynoteEvent.phase === "warn" && keynoteEvent.timer <= 0) {
      keynoteEvent.phase = "fire";
      keynoteEvent.timer = 0.85;
      audio.starUpgrade();
      shakeTimer = 0.2;
      flashColor = "#9ceeff";
      flashAlpha = 0.25;
      for (const p of world.platforms) {
        if (p.kind === "wrapper_cloud") {
          p.dissolved = true;
          spawnParticles(p.x + p.w / 2, p.y + 8, "#ffe57f", 12, 95);
        }
      }
      if (
        player.x + player.w > keynoteEvent.minX &&
        player.x < keynoteEvent.maxX &&
        player.y < keynoteEvent.beamY + keynoteEvent.beamH
      ) {
        killPlayer(
          "Quick shortcuts fade as AI improves.",
          "keynote",
          {
            mood: "NOTE TO SELF",
            text: "Shortcuts fade as AI improves. Build on real work below!",
            accent: "#d94f2b"
          }
        );
      } else {
        worldState.tailwindActive = true;
        unlockShift("tailwind");
        unlockShift("avoid_labs");
        sayFounder(
          "GOT IT!",
          "Real work pays off! The AI update boosted my speed!",
          3.6,
          "#1c8a57",
          "w2_wave_boost"
        );
      }
    } else if (keynoteEvent.phase === "fire" && keynoteEvent.timer <= 0) {
      keynoteEvent = null;
    }
  }

  // Collectibles
  for (const c of world.collectibles) {
    if (c.collected) continue;
    const box = { x: c.x, y: c.y, w: c.kind === "crate" ? 18 : 13, h: c.kind === "crate" ? 16 : 13 };
    if (rectsOverlap(player, box)) {
      if (c.kind === "seat") {
        c.collected = true;
        runStats.seats += 1;
        runStats.mrr += 29;
        audio.coin();
        spawnPopup(c.x, c.y - 6, "+$29", "#ffe57f");
      } else if (c.kind === "penny") {
        c.collected = true;
        audio.penny();
        spawnPopup(c.x, c.y - 6, "+1c USER", "#d9a074");
        sayFounder(
          "HM...",
          "Logins shrank to pennies! Press E to sell finished jobs.",
          3.6,
          "#b86b14",
          "w4_penny"
        );
      } else if (c.kind === "shield") {
        c.collected = true;
        worldState.verifyShield = true;
        audio.powerup();
        if (c.shift) unlockShift(c.shift);
        spawnPopup(c.x, c.y - 10, "CHECK SHIELD ON!", "#9ceeff");
        sayFounder(
          "SMART!",
          "With a human Check shield, mistakes stay cheap and safe!",
          3.6,
          "#1b74d1",
          "w3_shield"
        );
      } else if (c.kind === "eval") {
        c.collected = true;
        worldState.evalStacks += 1;
        audio.coin();
        unlockShift("eval_flywheel");
        spawnPopup(c.x, c.y - 8, "+1 SAVED FIX", "#8ff5ce");
        sayFounder(
          "AHA!",
          "Saving customer fixes makes my app harder to copy!",
          3.5,
          "#1c8a57",
          "w3_first_fix"
        );
      } else if (c.kind === "star") {
        c.collected = true;
        worldState.modelUpgraded = true;
        audio.starUpgrade();
        flashColor = "#ffe57f";
        flashAlpha = 0.45;
        shakeTimer = 0.2;
        if (c.shift) unlockShift(c.shift);
        spawnParticles(c.x + 6, c.y + 6, "#ffe552", 18, 120);
        spawnPopup(c.x - 16, c.y - 14, "BRIDGES SOLID!", "#ffe552");
        sayFounder(
          "WHOA!",
          "The AI upgrade locked every blinking bridge solid!",
          3.8,
          "#b86b14",
          "w3_star"
        );
      } else if (c.kind === "crate") {
        c.collected = true;
        deliverOutcome(c);
      }
    }
  }

  // Autonomous AI Team in World 4
  if (worldState.squadDeployed) {
    updateAgentSquad(dt);
  }

  // Enemies
  for (const e of world.enemies) {
    if (!e.alive) continue;
    e.x += e.vx * dt;
    if (e.x < e.minX) {
      e.x = e.minX;
      e.vx = Math.abs(e.vx);
    } else if (e.x > e.maxX) {
      e.x = e.maxX;
      e.vx = -Math.abs(e.vx);
    }

    if (player.invuln <= 0 && rectsOverlap(player, e)) {
      const stomping = player.vy > 20 && player.y + player.h - player.vy * dt <= e.y + 10;
      if (stomping) {
        e.alive = false;
        player.vy = -250;
        audio.stomp();
        spawnParticles(e.x + 8, e.y + 8, "#ffe57f", 10, 85);
        if (e.kind === "loop_bot") {
          runStats.margin = Math.min(90, runStats.margin + 8);
          spawnPopup(e.x, e.y - 8, "BILL CAPPED +8%", "#72f5a8");
        } else if (e.kind === "clone") {
          spawnPopup(e.x, e.y - 8, "BEAT COPYCAT!", "#8ff5ce");
        } else {
          spawnPopup(e.x, e.y - 8, "FIXED", "#fff");
        }
      } else if (e.kind === "loop_bot") {
        player.invuln = 1.1;
        player.vy = -180;
        player.vx = -player.facing * 120;
        audio.hurt();
        shakeTimer = 0.16;
        const hit = worldState.routerUnlocked ? 8 : 22;
        runStats.margin = Math.max(0, runStats.margin - hit);
        spawnPopup(player.x, player.y - 10, `-${hit}% PROFIT`, "#ff8787");
        if (runStats.margin <= 0) {
          killPlayer(
            "A heavy user ran AI all night and wiped out your profit.",
            "cogs",
            {
              mood: "NOTE TO SELF",
              text: "Heavy usage drains profit fast! Hit SMART CACHE ahead.",
              accent: "#d94f2b"
            }
          );
          return;
        }
      } else if (e.kind === "clone") {
        player.invuln = 1.0;
        player.vy = -170;
        player.vx = -110;
        audio.hurt();
        sayFounder(
          "OOF!",
          "Copycats are fast! Jump on them or hit WORD OF MOUTH.",
          3.0,
          "#d94f2b"
        );
      } else {
        killPlayer("Hit a bug. Jump on top of it.", "other");
        return;
      }
    }
  }

  // Flagpole goal check
  if (player.x + player.w >= world.goalX) {
    worldClearTimer = currentWorldIdx === worlds.length - 1 ? 2.1 : 1.3;
    player.vx = 0;
    founderThought.timer = 0;
    if (currentWorldIdx === worlds.length - 1) {
      audio.victory();
      for (let i = 0; i < 6; i++) {
        fireworks.push({
          x: world.goalX + 20 + i * 24,
          y: 70 + (i % 3) * 26,
          delay: i * 0.25,
          exploded: false,
        });
      }
    } else {
      audio.worldClear();
    }
    spawnParticles(world.goalX, world.groundY - 70, "#ffe57f", 18, 120);
    showToast(world.clearMsg, "#72f5a8", 2.4);
  }

  // Smooth camera with subtle look-ahead
  const targetCam = player.x - 165 + player.facing * 26;
  const clamped = Math.max(0, Math.min(world.width - W, targetCam));
  camX += (clamped - camX) * Math.min(1, dt * 7);

  updateParticlesAndPopups(dt);
}

function deliverOutcome(crate) {
  worldState.outcomesDelivered += 1;
  runStats.mrr += 500;
  audio.coin();
  spawnParticles(1290, 180, "#ffe57f", 12, 95);
  spawnPopup(1265, 130, `${crate.label} DONE +$500`, "#ffe57f");
  if (worldState.outcomesDelivered >= 3) {
    audio.starUpgrade();
    shakeTimer = 0.2;
    sayFounder(
      "READY!",
      "3 real jobs finished! Selling outcomes opened the gate.",
      3.5,
      "#1c8a57",
      "w4_gate_open"
    );
  }
}

function updateAgentSquad(dt) {
  const gateX = 1286;
  const gateY = 178;

  for (const a of agents) {
    if (a.delivered) {
      // Orbit near player proudly
      const tx = player.x - 16 + Math.cos(totalTime * 2 + a.phase) * 22;
      const ty = player.y - 26 + Math.sin(totalTime * 3 + a.phase) * 8;
      a.x += (tx - a.x) * Math.min(1, dt * 4);
      a.y += (ty - a.y) * Math.min(1, dt * 4);
      continue;
    }

    if (!a.carrying) {
      if (!a.targetCrate || a.targetCrate.collected) {
        a.targetCrate = world.collectibles.find((c) => c.kind === "crate" && !c.collected && !c.claimed) || null;
        if (a.targetCrate) a.targetCrate.claimed = true;
      }
      if (a.targetCrate) {
        const dx = a.targetCrate.x - a.x;
        const dy = a.targetCrate.y - 8 - a.y;
        const dist = Math.hypot(dx, dy);
        const spd = 165;
        if (dist < 10) {
          a.targetCrate.collected = true;
          a.carrying = true;
          audio.bump();
          spawnPopup(a.x, a.y - 8, `${a.role}: PICKED UP`, a.color);
        } else {
          a.x += (dx / dist) * spd * dt;
          a.y += (dy / dist) * spd * dt;
        }
      } else {
        a.delivered = true;
      }
    } else {
      const dx = gateX - a.x;
      const dy = gateY - a.y;
      const dist = Math.hypot(dx, dy);
      const spd = 185;
      if (dist < 12) {
        a.carrying = false;
        a.delivered = true;
        deliverOutcome(a.targetCrate || { label: "JOB" });
      } else {
        a.x += (dx / dist) * spd * dt;
        a.y += (dy / dist) * spd * dt;
      }
    }
  }
}

function updateParticlesAndPopups(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 320 * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) popups.splice(i, 1);
  }
}

function updateFireworks(dt) {
  for (const fw of fireworks) {
    if (fw.exploded) continue;
    fw.delay -= dt;
    if (fw.delay <= 0) {
      fw.exploded = true;
      audio.coin();
      const colors = ["#ffe57f", "#ff7c52", "#45e69e", "#66e8ff"];
      const c = colors[Math.floor(Math.random() * colors.length)];
      spawnParticles(fw.x, fw.y, c, 18, 110);
    }
  }
}

function render() {
  ctx.save();
  if (shakeTimer > 0) {
    const sx = (Math.random() - 0.5) * 4;
    const sy = (Math.random() - 0.5) * 4;
    ctx.translate(Math.round(sx), Math.round(sy));
  }

  // Sky + parallax pixel cityscape + parody billboards
  drawCityscape(ctx, camX, world, totalTime);

  // World 1 Startup Office
  if (world.hasOffice) {
    drawOffice(ctx, camX, world.groundY);
  }

  // Ground segments + embedded pipes
  for (const seg of world.ground) {
    drawGroundSegment(ctx, seg, camX, world.groundY, currentWorldIdx, totalTime);
  }

  // Signposts
  for (const sign of world.signs) {
    drawSignpost(ctx, sign, camX, world.groundY);
  }

  // Friendly NPCs along the path
  for (const npc of world.npcs || []) {
    drawNpc(ctx, npc, camX, world.groundY, totalTime, worldState.activeNpc === npc);
  }

  // Platforms & blocks
  for (const p of world.platforms) {
    drawPlatform(ctx, p, camX, totalTime, worldState);
  }

  // Flagpole & Castle
  drawFlagpoleAndCastle(ctx, world.goalX, world.groundY, camX, currentWorldIdx === 3, totalTime);

  // Collectibles
  for (const c of world.collectibles) {
    drawCollectible(ctx, c, camX, totalTime);
  }

  // Enemies
  for (const e of world.enemies) {
    drawEnemy(ctx, e, camX, totalTime);
  }

  // Autonomous Agent Squad
  for (const a of agents) {
    drawAgentDrone(ctx, a, camX, totalTime);
  }

  // World 2 New AI Update Wave (bright progress shimmer, not an evil laser!)
  if (keynoteEvent) {
    const bx = Math.round(keynoteEvent.minX - camX);
    const bw = Math.round(keynoteEvent.maxX - keynoteEvent.minX);
    if (keynoteEvent.phase === "warn") {
      if (Math.floor(totalTime * 14) % 2 === 0) {
        ctx.fillStyle = "rgba(102, 232, 255, 0.18)";
        ctx.fillRect(bx, keynoteEvent.beamY, bw, keynoteEvent.beamH);
        ctx.strokeStyle = "#ffe57f";
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(bx, keynoteEvent.beamY, bw, keynoteEvent.beamH);
        ctx.setLineDash([]);
      }
      drawText(ctx, "NEW AI UPDATE ARRIVING!", bx + bw / 2, keynoteEvent.beamY + 24, "#ffe57f", 6, "center", true);
    } else if (keynoteEvent.phase === "fire") {
      px(ctx, bx, keynoteEvent.beamY, bw, keynoteEvent.beamH, "rgba(71, 181, 255, 0.52)");
      px(ctx, bx, keynoteEvent.beamY + 14, bw, keynoteEvent.beamH - 28, "rgba(255, 243, 184, 0.85)");
      drawText(ctx, "AI UPGRADE! SHORTCUTS FADE", bx + bw / 2, keynoteEvent.beamY + 26, "#142638", 6, "center", false);
    }
  }

  // Player + floating Firebolt-style key hint at start
  drawFounder(ctx, player, camX, totalTime, worldState);
  if (currentWorldIdx === 0 && mode === "playing") {
    drawFloatingKeyHint(ctx, player, camX, keyHintAlpha);
  }

  // Natural attached comic bubbles (trailing behind facing direction so forward sightline stays clear)
  if (mode === "playing") {
    if (founderThought.timer > 0 && player.deadTimer <= 0) {
      drawFounderBubble(ctx, player, founderThought, camX);
    } else if (worldState.activeNpc) {
      drawSpeechBubble(ctx, worldState.activeNpc, camX, world.groundY, player);
    }
  }

  // Particles & floating text popups
  for (const p of particles) {
    px(ctx, p.x - camX, p.y, p.size, p.size, p.color);
  }
  for (const pop of popups) {
    const approxHalfW = Math.min(110, pop.text.length * 2.6 + 8);
    const sx = Math.max(approxHalfW, Math.min(W - approxHalfW, pop.x - camX));
    drawText(ctx, pop.text, sx, pop.y, pop.color, 5, "center", true);
  }

  // Flash overlay
  if (flashAlpha > 0) {
    ctx.fillStyle = flashColor;
    ctx.globalAlpha = flashAlpha;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  // Crisp evolving Arcade HUD (shifted right of top-left sound button)
  drawHud();
}

function drawHud() {
  px(ctx, 46, 7, 426, 17, "rgba(15, 21, 28, 0.82)");
  px(ctx, 46, 24, 426, 1, "rgba(244, 240, 232, 0.22)");

  drawText(ctx, world.era, 52, 11, "#f4c542", 5, "left", false);

  if (currentWorldIdx === 0) {
    drawText(ctx, `REVENUE $${runStats.mrr}`, 158, 11, "#72f5a8", 5, "left", false);
    drawText(ctx, `USERS ${runStats.seats}`, 286, 11, "#ffffff", 5, "left", false);
    drawText(ctx, "AI COST $0", 384, 11, "#9ceeff", 5, "left", false);
  } else if (currentWorldIdx === 1) {
    const mCol = runStats.margin < 30 ? "#ff6b6b" : runStats.margin < 60 ? "#ffe57f" : "#72f5a8";
    drawText(ctx, `PROFIT ${Math.round(runStats.margin)}%`, 158, 11, mCol, 5, "left", false);
    drawText(ctx, worldState.cacheUnlocked ? "CACHE ON" : "HIGH COST", 268, 11, worldState.cacheUnlocked ? "#72f5a8" : "#a6b2be", 5, "left", false);
    drawText(ctx, worldState.routerUnlocked ? "FLEXIBLE" : "LOCKED IN", 374, 11, worldState.routerUnlocked ? "#72f5a8" : "#ff8791", 5, "left", false);
  } else if (currentWorldIdx === 2) {
    const hearts = "*".repeat(Math.max(0, runStats.trust));
    drawText(ctx, `TRUST ${hearts || "0"}`, 152, 11, "#ff8787", 5, "left", false);
    drawText(ctx, worldState.modelUpgraded ? "BRIDGES SOLID" : "BRIDGES BLINK", 230, 11, worldState.modelUpgraded ? "#ffe57f" : "#66e8ff", 5, "left", false);
    drawText(ctx, `FIXES ${worldState.evalStacks}`, 340, 11, "#8ff5ce", 5, "left", false);
    drawText(ctx, worldState.verifyShield ? "CHECK ON" : "", 408, 11, "#9ceeff", 5, "left", false);
  } else {
    drawText(ctx, `REVENUE $${runStats.mrr}`, 156, 11, "#72f5a8", 5, "left", false);
    drawText(ctx, `JOBS ${worldState.outcomesDelivered}/3`, 284, 11, "#ffe57f", 5, "left", false);
    drawText(ctx, worldState.squadDeployed ? "AI TEAM ON" : "PRESS E", 382, 11, worldState.squadDeployed ? "#8ff5ce" : "#ff9e7d", 5, "left", false);
  }

  // Urgent top-center alert banner
  if (banner.timer > 0) {
    px(ctx, 32, 32, 416, 16, "rgba(15, 24, 36, 0.94)");
    px(ctx, 32, 32, 416, 1, banner.color);
    px(ctx, 32, 47, 416, 1, banner.color);
    drawText(ctx, banner.text, 240, 36, banner.color, 5, "center", false);
  }

  // Bottom in-game toast bar (only shown when no founder bubble is active)
  if (toast.timer > 0 && toast.text && founderThought.timer <= 0) {
    px(ctx, 12, 247, 456, 17, "rgba(15, 21, 28, 0.92)");
    px(ctx, 12, 247, 3, 17, toast.color);
    ctx.save();
    const fontSize = toast.text.length > 68 ? 7.5 : 8.5;
    ctx.font = `600 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.fillStyle = "#f4f0e8";
    ctx.textBaseline = "middle";
    ctx.fillText(toast.text, 20, 256, 444);
    ctx.restore();
  }
}

function getArchetype() {
  if (runStats.keynoteDeaths === 0 && runStats.cogsDeaths === 0) {
    return {
      title: "BUILT TO LAST",
      summary: "You skipped the thin shortcuts, kept your AI costs healthy, and built around real customer work from start to finish.",
    };
  }
  if (runStats.keynoteDeaths > 0 && runStats.cogsDeaths === 0) {
    return {
      title: "FAST LEARNER",
      summary: "You saw how fast thin shortcuts fade as AI improves, then moved into real daily work that grows stronger with every upgrade.",
    };
  }
  if (runStats.cogsDeaths > 0) {
    return {
      title: "COST-SMART BUILDER",
      summary: "You learned early that AI costs add up fast. Once you turned on caching and model switching, your business held up.",
    };
  }
  return {
    title: "FUTURE-READY FOUNDER",
    summary: "You went from simple 2022 software to guiding a reliable AI team that delivers finished work.",
  };
}

function formatRunTime() {
  const secs = Math.max(1, Math.round(elapsedRunSec));
  const mins = Math.floor(secs / 60);
  const rem = String(secs % 60).padStart(2, "0");
  return `${mins}:${rem}`;
}

function renderShareCard(arch) {
  const c = shareCtx;
  const sw = shareCanvas.width;
  const sh = shareCanvas.height;

  c.fillStyle = "#121922";
  c.fillRect(0, 0, sw, sh);
  c.strokeStyle = "#f4f0e8";
  c.lineWidth = 4;
  c.strokeRect(8, 8, sw - 16, sh - 16);

  c.fillStyle = "#1d2a38";
  c.fillRect(10, 10, sw - 20, 62);
  c.fillStyle = "#e85d35";
  c.fillRect(10, 70, sw - 20, 3);

  c.font = '14px "Press Start 2P", monospace';
  c.fillStyle = "#f4c542";
  c.fillText("THE AI SHIFT: WRAPPER OR MOAT?", 26, 38);
  c.font = '11px "IBM Plex Mono", monospace';
  c.fillStyle = "#b5c2cf";
  c.fillText("2022 -> 2028 SCORECARD  ·  PPICONSULTING.DEV", 26, 58);

  c.font = '20px "Press Start 2P", monospace';
  c.fillStyle = "#ffffff";
  c.fillText(arch.title, 26, 118);

  const stats = [
    { k: "TIME", v: formatRunTime(), col: "#9ceeff" },
    { k: "FINAL PROFIT", v: `${Math.round(runStats.margin)}%`, col: "#72f5a8" },
    { k: "LESSONS FOUND", v: `${runStats.unlockedShifts.size}/10`, col: "#f4c542" },
  ];
  stats.forEach((st, i) => {
    const bx = 26 + i * 186;
    const by = 148;
    c.fillStyle = "#1b2531";
    c.fillRect(bx, by, 172, 74);
    c.strokeStyle = "#334352";
    c.lineWidth = 2;
    c.strokeRect(bx, by, 172, 74);
    c.font = '10px "IBM Plex Mono", monospace';
    c.fillStyle = "#9aa8b8";
    c.fillText(st.k, bx + 14, by + 24);
    c.font = '17px "Press Start 2P", monospace';
    c.fillStyle = st.col;
    c.fillText(st.v, bx + 14, by + 56);
  });

  c.font = '13px system-ui, -apple-system, "Segoe UI", sans-serif';
  c.fillStyle = "#d4dde8";
  const words = arch.summary.split(" ");
  let line = "";
  let ly = 258;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (c.measureText(test).width > sw - 52 && line) {
      c.fillText(line, 26, ly);
      line = w;
      ly += 20;
    } else {
      line = test;
    }
  }
  if (line) c.fillText(line, 26, ly);
}

function renderShiftList(container) {
  container.innerHTML = SHIFTS.map((s) => {
    const unlocked = runStats.unlockedShifts.has(s.id);
    return `
      <div class="shift-item ${unlocked ? "is-unlocked" : ""}">
        <div class="shift-item__head">
          <span>${s.title}</span>
          <span class="shift-item__tag">W${s.world} &middot; ${unlocked ? "FOUND" : "HIDDEN"}</span>
        </div>
        <p class="shift-item__desc">${s.desc}</p>
      </div>
    `;
  }).join("");
}

function openVictory() {
  mode = "victory";
  hideOverlays();
  const arch = getArchetype();
  document.getElementById("vic-archetype").textContent = arch.title;
  document.getElementById("vic-summary").textContent = arch.summary;
  document.getElementById("vic-time").textContent = formatRunTime();
  document.getElementById("vic-profit").textContent = `${Math.round(runStats.margin)}%`;
  document.getElementById("vic-lessons").textContent = `${runStats.unlockedShifts.size} / 10`;
  renderShareCard(arch);
  overlayVictory.hidden = false;
}

function openNotesDrawer() {
  renderShiftList(document.getElementById("notes-shifts"));
  if (mode !== "notes") {
    notesReturnMode = mode;
    if (mode === "victory") overlayVictory.hidden = true;
    mode = "notes";
    overlayNotes.hidden = false;
  } else {
    closeNotesDrawer();
  }
}

function closeNotesDrawer() {
  overlayNotes.hidden = true;
  mode = notesReturnMode || "playing";
  if (mode === "victory") overlayVictory.hidden = false;
}

// Event bindings
btnStart.addEventListener("click", () => {
  audio.unlock();
  runStartTime = performance.now();
  loadWorld(0, true);
});

btnWorldGo.addEventListener("click", () => {
  audio.unlock();
  hideOverlays();
  mode = "playing";
  if (runStartTime === 0) runStartTime = performance.now();
  if (currentWorldIdx === 1) {
    sayFounder("2024", "AI is everywhere now. Let's see what actually lasts!", 3.2, "#1b74d1", "w2_intro_thought");
  } else if (currentWorldIdx === 2) {
    sayFounder("2026", "Early AI is bumpy. Let's hear Priya's tip ahead!", 3.2, "#1b74d1", "w3_intro_thought");
  } else if (currentWorldIdx === 3) {
    sayFounder("2028", "Let's ask Elena what customers want to pay for now.", 3.2, "#b86b14", "w4_intro_thought");
  }
});

btnRestart.addEventListener("click", () => {
  audio.unlock();
  loadWorld(currentWorldIdx, false);
});

btnNotes.addEventListener("click", () => {
  openNotesDrawer();
});

btnViewLessons.addEventListener("click", () => {
  openNotesDrawer();
});

btnCloseNotes.addEventListener("click", () => {
  closeNotesDrawer();
});

btnSound.addEventListener("click", () => {
  const next = !audio.enabled;
  audio.setEnabled(next);
  btnSound.setAttribute("aria-pressed", String(next));
  iconSoundOn.hidden = !next;
  iconSoundOff.hidden = next;
});

worldBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    audio.unlock();
    const idx = Number(btn.dataset.world);
    if (runStartTime === 0) runStartTime = performance.now();
    loadWorld(idx, true);
  });
});

btnDownloadCard.addEventListener("click", () => {
  const link = document.createElement("a");
  link.download = "the-ai-shift-scorecard.png";
  link.href = shareCanvas.toDataURL("image/png");
  link.click();
});

btnCopySummary.addEventListener("click", async () => {
  const arch = getArchetype();
  const text = `The AI Shift: Wrapper or Moat? (${arch.title}) | Time ${formatRunTime()} | Profit ${Math.round(runStats.margin)}% | Lessons ${runStats.unlockedShifts.size}/10 | https://ppiconsulting.dev/Projects/TheAIShift/`;
  try {
    await navigator.clipboard.writeText(text);
    btnCopySummary.textContent = "COPIED!";
    setTimeout(() => { btnCopySummary.textContent = "COPY SCORE"; }, 1800);
  } catch {
    showToast(text, "#f4c542", 4);
  }
});

btnPlayAgain.addEventListener("click", () => {
  runStats.mrr = 0;
  runStats.seats = 0;
  runStats.margin = 85;
  runStats.trust = 3;
  runStats.keynoteDeaths = 0;
  runStats.cogsDeaths = 0;
  runStats.otherDeaths = 0;
  runStats.clearedWorlds.clear();
  runStats.unlockedShifts.clear();
  runStartTime = performance.now();
  loadWorld(0, true);
});

// Keyboard controls
window.addEventListener("keydown", (e) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) {
    e.preventDefault();
  }
  if (mode === "title" && (e.code === "Enter" || e.code === "Space")) {
    btnStart.click();
    return;
  }
  if (mode === "world_intro" && (e.code === "Enter" || e.code === "Space")) {
    btnWorldGo.click();
    return;
  }
  if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
  if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
  if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
    if (!keys.jump) jumpBuffer = 0.12;
    keys.jump = true;
  }
  if (e.code === "KeyE") {
    keys.action = true;
    actionPressed = true;
  }
  if (e.code === "KeyR" && mode === "playing") loadWorld(currentWorldIdx, false);
  if (e.code === "KeyM") btnSound.click();
  if (e.code === "KeyP" || e.code === "Escape") {
    if (mode === "playing" || mode === "notes") btnNotes.click();
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
  if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
  if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") keys.jump = false;
  if (e.code === "KeyE") keys.action = false;
});

// Mobile touch controls
document.querySelectorAll(".touch-btn").forEach((btn) => {
  const k = btn.dataset.key;
  const down = (ev) => {
    ev.preventDefault();
    audio.unlock();
    if (k === "jump") {
      jumpBuffer = 0.12;
      keys.jump = true;
    } else if (k === "action") {
      keys.action = true;
      actionPressed = true;
    } else {
      keys[k] = true;
    }
  };
  const up = (ev) => {
    ev.preventDefault();
    keys[k] = false;
  };
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointercancel", up);
  btn.addEventListener("pointerleave", up);
});

// Main fixed-step loop
let lastTs = performance.now();
loadWorld(0, false);
mode = "title";
overlayTitle.hidden = false;

function loop(ts) {
  const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  update(rawDt);
  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
