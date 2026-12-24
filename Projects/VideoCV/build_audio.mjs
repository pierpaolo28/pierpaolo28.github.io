// Concept B v2 Audio Engine — 124 BPM Apple-commercial Rhodes + Plucky Bass + Synced macOS Foley (42.0s)
import fs from "node:fs";

const outPath = process.argv[2] || "soundtrack_raw.wav";
const SR = 44100;
const DUR = 42.0;
const N = Math.floor(SR * DUR);
const L = new Float32Array(N);
const R = new Float32Array(N);

const BPM = 124;
const BEAT = 60 / BPM; // 0.48387s
const STEP = BEAT / 4; // 16th note

function m2f(m) { return 440 * Math.pow(2, (m - 69) / 12); }

// Deterministic noise generator
let seed = 777123;
function nrand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 0xffffffff) * 2 - 1;
}

function addSample(i, vl, vr) {
  if (i >= 0 && i < N) { L[i] += vl; R[i] += vr; }
}

// Warm Rhodes electric piano chord (bell tine + warm fundamental)
function addRhodes(t0, notes, dur, amp = 0.085) {
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  for (let ni = 0; ni < notes.length; ni++) {
    const f = m2f(notes[ni]);
    const pan = -0.35 + (ni / Math.max(1, notes.length - 1)) * 0.7;
    const gl = Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = Math.sin(((pan + 1) * Math.PI) / 4);
    for (let i = 0; i < len && s0 + i < N; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.012) * Math.exp(-t * (2.2 / dur + 1.2));
      const tine = Math.sin(2 * Math.PI * f * 3.0 * t) * Math.exp(-t * 14) * 0.18;
      const body = Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 4);
      const v = (body + tine) * env * amp;
      addSample(s0 + i, v * gl, v * gr);
    }
  }
}

// Tight muted plucky bass (Apple-ad funk pocket)
function addBass(t0, midi, dur, amp = 0.24) {
  const f = m2f(midi);
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 6.5);
    const v = (Math.sin(2 * Math.PI * f * t) * 0.8 + Math.sin(2 * Math.PI * f * 2 * t) * 0.35 * Math.exp(-t * 12)) * env * amp;
    addSample(s0 + i, v, v);
  }
}

// Punchy tight kick
function addKick(t0, amp = 0.36) {
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(0.2 * SR);
  let ph = 0;
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    const f = 46 + 110 * Math.exp(-t * 36);
    ph += (2 * Math.PI * f) / SR;
    const env = Math.exp(-t * 16);
    const v = Math.sin(ph) * env * amp;
    addSample(s0 + i, v, v);
  }
}

// Crisp organic finger-snap / rimshot on beats 2 & 4
function addSnap(t0, amp = 0.16) {
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(0.09 * SR);
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 58);
    const body = Math.sin(2 * Math.PI * 1950 * t) * 0.45 + Math.sin(2 * Math.PI * 2680 * t) * 0.3;
    const v = (nrand() * 0.45 + body) * env * amp;
    addSample(s0 + i, v * 0.92, v * 1.05);
  }
}

// Light brushed hi-hat
function addHat(t0, amp = 0.055, open = false) {
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor((open ? 0.14 : 0.045) * SR);
  let prev = 0;
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    const x = nrand();
    const hp = x - prev; // high-pass sheen
    prev = x * 0.82;
    const env = Math.exp(-t * (open ? 24 : 95));
    const v = hp * env * amp;
    addSample(s0 + i, v * 1.08, v * 0.92);
  }
}

// === TACTILE MACOS FOLEY SFX ===
function addKeyClick(t0, amp = 0.09) {
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(0.022 * SR);
  const f = 2200 + (t0 * 997 % 500);
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 210);
    const v = (nrand() * 0.5 + Math.sin(2 * Math.PI * f * t) * 0.5) * env * amp;
    addSample(s0 + i, v, v);
  }
}

function addUiPop(t0, f1 = 420, f2 = 760, amp = 0.16) {
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(0.085 * SR);
  let ph = 0;
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    const u = t / 0.085;
    const f = f1 + (f2 - f1) * u;
    ph += (2 * Math.PI * f) / SR;
    const env = Math.sin(Math.PI * u) * Math.exp(-t * 14);
    const v = Math.sin(ph) * env * amp;
    addSample(s0 + i, v, v);
  }
}

function addPaperTrash(t0, amp = 0.24) {
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(0.32 * SR);
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    // Double crinkle bursts + low soft thud
    const crinkle = (Math.exp(-Math.pow((t - 0.04) * 34, 2)) + 0.85 * Math.exp(-Math.pow((t - 0.13) * 28, 2))) * nrand();
    const thud = Math.sin(2 * Math.PI * 115 * t) * Math.exp(-t * 26) * 0.55;
    const v = (crinkle * 0.65 + thud) * amp;
    addSample(s0 + i, v * 0.75, v * 1.15); // right-panned toward Trash corner!
  }
}

function addSpaceWhoosh(t0, amp = 0.2) {
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(0.58 * SR);
  let lp = 0;
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    const u = t / 0.58;
    const env = Math.sin(Math.PI * u) * Math.sin(Math.PI * u);
    const cut = 0.04 + 0.22 * env;
    lp += (nrand() - lp) * cut;
    const pan = -0.7 + u * 1.4; // sweeps L -> R cleanly!
    addSample(s0 + i, lp * env * amp * (1 - pan * 0.4), lp * env * amp * (1 + pan * 0.4));
  }
}

function addGlassChime(t0, midi, amp = 0.18) {
  const f = m2f(midi);
  const s0 = Math.floor(t0 * SR);
  const len = Math.floor(0.45 * SR);
  for (let i = 0; i < len && s0 + i < N; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 9.5);
    const v = (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 16)) * env * amp;
    addSample(s0 + i, v * 0.82, v * 1.12);
  }
}

function add8BitCoin(t0, amp = 0.16) {
  const notes = [[0, 83, 0.075], [0.075, 88, 0.22]]; // B5 -> E6
  for (const [dt, m, d] of notes) {
    const f = m2f(m);
    const s0 = Math.floor((t0 + dt) * SR);
    const len = Math.floor(d * SR);
    for (let i = 0; i < len && s0 + i < N; i++) {
      const t = i / SR;
      const sq = Math.sin(2 * Math.PI * f * t) >= 0 ? 1 : -1;
      const v = sq * Math.exp(-t * 10) * amp * 0.55;
      addSample(s0 + i, v, v);
    }
  }
}

// =========================================================================
// MUSICAL ARRANGEMENT — Warm Uplifting D-Major / B-Minor Neo-Soul Funk (124 BPM)
// =========================================================================
const PROG = [
  { root: 47, chord: [59, 62, 66, 69] }, // Bm7
  { root: 43, chord: [55, 59, 62, 66] }, // Gmaj7
  { root: 50, chord: [62, 66, 69, 73] }, // Dmaj7
  { root: 45, chord: [57, 61, 64, 67] }, // A7
];

const totalBars = Math.ceil(DUR / (BEAT * 4));
for (let bar = 0; bar < totalBars; bar++) {
  const barT = bar * BEAT * 4;
  if (barT >= 39.2) break; // Warm clean resolve tail for finale!
  const p = PROG[bar % PROG.length];

  // Intro (0 -> 4.8s): Sparse Rhodes + light hat anticipation before Trash drop!
  const isIntro = barT < 4.5;
  const isOutro = barT >= 34.0;

  // Rhodes chords (syncopated 1 & 2.5 groove)
  addRhodes(barT, p.chord, BEAT * 2.4, isOutro ? 0.095 : 0.082);
  if (!isIntro) {
    addRhodes(barT + BEAT * 2.5, p.chord, BEAT * 1.4, isOutro ? 0.07 : 0.068);
  }

  // Plucky bassline after Trash drop (4.5s -> 34.0s)
  if (!isIntro && !isOutro) {
    addBass(barT, p.root, BEAT * 0.85, 0.24);
    addBass(barT + BEAT * 1.5, p.root, BEAT * 0.45, 0.18);
    addBass(barT + BEAT * 2.0, p.root + 7, BEAT * 0.65, 0.21);
    addBass(barT + BEAT * 3.5, p.root + 5, BEAT * 0.45, 0.17);
  }

  // Crisp groove drums (4.8s -> 34.0s)
  if (!isIntro && !isOutro) {
    addKick(barT, 0.34);
    addKick(barT + BEAT * 2, 0.30);
    if (bar % 2 === 1) addKick(barT + BEAT * 2.75, 0.22);
    addSnap(barT + BEAT, 0.15);
    addSnap(barT + BEAT * 3, 0.16);
    for (let s = 0; s < 16; s++) {
      const st = barT + s * STEP;
      if (s % 2 === 0) addHat(st, s % 4 === 2 ? 0.062 : 0.036, s === 14);
    }
  } else if (isIntro) {
    for (let s = 0; s < 8; s++) addHat(barT + s * BEAT * 0.5, 0.028, false);
  }
}

// Final warm resolved Dmaj9 chord at 38.2s when user clicks ppiconsulting.dev
addRhodes(38.2, [50, 62, 66, 69, 73, 76], 3.7, 0.095);

// =========================================================================
// SYNCED MACOS FOLEY TIMELINE
// =========================================================================
// Spotlight typing (0.55s -> 2.65s)
for (let k = 0; k < 28; k++) addKeyClick(0.58 + k * 0.072, 0.075);

// PDF Grab + Paper Trash Drop!
addUiPop(3.18, 480, 720, 0.14);
addPaperTrash(4.14, 0.26);

// Dock clicks & Window spring pops
addUiPop(4.95, 420, 780, 0.15);  // FlightLog
addUiPop(6.75, 460, 840, 0.15);  // Terminal

// Terminal rapid typing (7.2 -> 10.1s)
for (let k = 0; k < 18; k++) addKeyClick(7.24 + k * 0.062, 0.06);
for (let k = 0; k < 18; k++) addKeyClick(8.88 + k * 0.056, 0.06);

// Stacked Viral GitHub Star Chimes (ascending D-F#-A triad!)
addGlassChime(10.8, 74, 0.16);
addGlassChime(11.5, 78, 0.17);
addGlassChime(12.2, 81, 0.21);
addGlassChime(12.32, 86, 0.15);

// Space Swipes (1->2, 2->3, 3->4)
addSpaceWhoosh(14.38, 0.21);
addUiPop(15.05, 430, 760, 0.13);
addUiPop(16.30, 480, 820, 0.14);

addSpaceWhoosh(23.98, 0.21);
addUiPop(24.55, 460, 820, 0.14);
addUiPop(26.20, 540, 880, 0.11); // Sticky note 2
addUiPop(27.60, 440, 780, 0.13); // OpenSource.app

// Playable Safari game 8-bit coin chimes (exact match to ?-blocks at 27.2s & 29.4s!)
add8BitCoin(27.2, 0.15);
add8BitCoin(29.4, 0.15);
add8BitCoin(31.8, 0.13);

addSpaceWhoosh(33.38, 0.22);
addUiPop(33.95, 390, 680, 0.15); // Contacts card reveal

// Final button click on ppiconsulting.dev + final wink notification chime!
addKeyClick(38.2, 0.16);
addGlassChime(38.22, 86, 0.16);
addGlassChime(38.58, 81, 0.15);

// Gentle fade-out on final 1.2s
for (let i = Math.floor(40.8 * SR); i < N; i++) {
  const g = 1 - (i - 40.8 * SR) / (1.2 * SR);
  L[i] *= g; R[i] *= g;
}

// Write 16-bit Stereo WAV
const buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4);
buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);

for (let i = 0; i < N; i++) {
  const l = Math.max(-0.98, Math.min(0.98, L[i]));
  const r = Math.max(-0.98, Math.min(0.98, R[i]));
  buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}
fs.writeFileSync(outPath, buf);
console.log("Audio B v2 synthesized ->", outPath);
