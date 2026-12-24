// All 4 Worlds (2022 -> 2028), friendly NPCs, and the 10 lessons in plain, human English.
// Every jump gap (<= 60px) and vertical rise (<= 44px) is tuned for generous Mario feel.

export const SHIFTS = [
  {
    id: "tailwind",
    world: 2,
    title: "Ride every AI upgrade",
    desc: "Build so smarter AI makes your product better, instead of relying on fragile shortcuts."
  },
  {
    id: "next_gen",
    world: 3,
    title: "Build for where AI is going",
    desc: "If people already love your idea while AI is still bumpy, the next wave of progress makes it shine."
  },
  {
    id: "workflow",
    world: 2,
    title: "Solve the messy real work",
    desc: "Lasting value lives in customer records, daily habits, and real integrations, not a thin coat of paint."
  },
  {
    id: "outcomes",
    world: 4,
    title: "Deliver finished work",
    desc: "When simple logins stop feeling special, customers gladly pay for completed results."
  },
  {
    id: "eval_flywheel",
    world: 3,
    title: "Learn from every fix",
    desc: "Save every customer correction and edge case so your product gets sharper with every user."
  },
  {
    id: "avoid_labs",
    world: 2,
    title: "Go deep, not broad",
    desc: "General AI already handles everyday prompts well. Founders win by going deep into specialized, real-world problems."
  },
  {
    id: "model_agnostic",
    world: 2,
    title: "Stay flexible across models",
    desc: "Great new models keep arriving. Build so you can swap or mix them anytime for better speed and value."
  },
  {
    id: "distribution",
    world: 3,
    title: "Care, taste, and trust win",
    desc: "Features are easy to copy now. Thoughtful design, speed, and genuine customer trust are what stick."
  },
  {
    id: "verification",
    world: 3,
    title: "Keep a human check early on",
    desc: "Start where mistakes are easy to spot and cheap to fix. Earn trust before handing over full control."
  },
  {
    id: "unit_economics",
    world: 2,
    title: "Design for healthy costs",
    desc: "Unlike old software, AI costs money on every run. Smart caching and picking the right model keep profits healthy."
  }
];

export const GROUND_Y = 224;

export function createWorlds() {
  return [
    // =========================================================================
    // WORLD 1: 2022 - OLD SOFTWARE (Easy start, simple business rules)
    // =========================================================================
    {
      index: 0,
      era: "WORLD 1 · 2022",
      title: "OLD SOFTWARE",
      desc: "Walk out of the office in 2022. Launch simple features, sign up paying users, and squash bugs. Jumping is free because normal software costs almost nothing to run.",
      rule: "Goal: Reach the flag. Enjoy easy 85% profits while they last.",
      width: 1520,
      groundY: GROUND_Y,
      hasOffice: true,
      spawn: { x: 214, y: GROUND_Y - 22 },
      goalX: 1410,
      palette: {
        skyTop: "#3ba9f4",
        skyBot: "#8ad4ff",
        cloud: "#ffffff",
        cloudShade: "#c7ecff",
        cityFar: "#2f83c4",
        cityNear: "#1f6199",
        window: "#75c9ff",
        sun: "#ffe680"
      },
      billboards: [
        { x: 260, w: 46, h: 98, label: "SimpleApp", dot: "#e85d35", fg: "#1c222b" },
        { x: 430, w: 54, h: 120, label: "PerSeat $29", dot: "#2c82e8", fg: "#1c222b" },
        { x: 640, w: 50, h: 108, label: "TaskBoard", dot: "#2684ff", fg: "#1c222b" },
        { x: 860, w: 52, h: 118, label: "CloudSoft", dot: "#42b883", fg: "#1c222b" }
      ],
      ground: [
        { x: 0, w: 590, pipe: true },
        { x: 642, w: 320, pipe: true },
        { x: 1016, w: 520, pipe: false }
      ],
      platforms: [
        { x: 340, y: 178, w: 20, h: 18, kind: "question", tag: "APP", icon: "$", reward: "seat_pack", msg: "Launched your first app. 10 new paying users." },
        { x: 420, y: 184, w: 72, h: 14, kind: "brick", label: "HARD TO COPY" },
        { x: 515, y: 152, w: 20, h: 18, kind: "question", tag: "PRO", icon: "$", reward: "seat_pack", msg: "Added a Pro plan. Simple business in 2022." },
        { x: 604, y: 196, w: 30, h: 28, kind: "pipe", label: "WEB" },
        { x: 750, y: 182, w: 74, h: 14, kind: "brick", label: "TEAM PLAN" },
        { x: 854, y: 148, w: 20, h: 18, kind: "question", tag: "REPORTS", icon: "$", reward: "seat_pack", msg: "Added PDF reports. 10 more customers signed up." },
        { x: 970, y: 192, w: 34, h: 32, kind: "pipe", label: "GROW" },
        { x: 1120, y: 184, w: 80, h: 14, kind: "brick", label: "BIG LAUNCH" },
        { x: 1230, y: 150, w: 74, h: 14, kind: "brick", label: "85% PROFIT" }
      ],
      enemies: [
        { x: 470, y: GROUND_Y - 14, minX: 390, maxX: 560, vx: -38, kind: "bug" },
        { x: 820, y: GROUND_Y - 14, minX: 740, maxX: 930, vx: -42, kind: "bug" },
        { x: 1180, y: GROUND_Y - 14, minX: 1040, maxX: 1330, vx: -45, kind: "bug" }
      ],
      collectibles: [
        { x: 305, y: 204, kind: "seat" },
        { x: 325, y: 204, kind: "seat" },
        { x: 434, y: 164, kind: "seat" },
        { x: 458, y: 164, kind: "seat" },
        { x: 690, y: 204, kind: "seat" },
        { x: 710, y: 204, kind: "seat" },
        { x: 775, y: 162, kind: "seat" },
        { x: 1142, y: 164, kind: "seat" },
        { x: 1166, y: 164, kind: "seat" },
        { x: 1255, y: 130, kind: "seat" }
      ],
      npcs: [
        {
          x: 266,
          name: "Sam",
          role: "Coworker",
          skin: "#f1c29b",
          hair: "#3c2718",
          shirt: "#2d82d6",
          accent: "#246cb5",
          text: "Good luck! Software is simple right now, and jumping is free."
        },
        {
          x: 668,
          name: "Maya",
          role: "Customer",
          skin: "#d69a6c",
          hair: "#1f1814",
          longHair: true,
          shirt: "#2ba86c",
          accent: "#1e8755",
          text: "Saves me an hour every day. Happy to pay $29 a month!"
        }
      ],
      signs: [
        { x: 1050, text: "It took months to build this. Back then, nobody could copy it fast." }
      ],
      triggers: [
        {
          x: 1350,
          id: "w1_clone_twist",
          msg: "Then AI coding tools arrived. Building basic apps suddenly got 10x faster.",
          spawnCloneBurst: true
        }
      ],
      clearMsg: "2022 cleared. Now AI changes the game."
    },

    // =========================================================================
    // WORLD 2: 2024 - FOCUS ON WHAT LASTS (AI update wave, costs, flexibility)
    // =========================================================================
    {
      index: 1,
      era: "WORLD 2 · 2024",
      title: "FOCUS ON WHAT LASTS",
      desc: "AI is getting better fast, and every click now has a real cost. Choose between quick shortcuts up top or deeper daily work below. Smarter AI lifts real workflows while thin shortcuts fade away.",
      rule: "How this level works: Jumping uses Profit %. Hit SMART CACHE and MODEL SWITCH to lower bills and stay flexible.",
      width: 1960,
      groundY: GROUND_Y,
      hasOffice: false,
      hasCogs: true,
      keynoteZones: [
        { triggerX: 540, minX: 430, maxX: 950, beamY: 105, beamH: 62 }
      ],
      spawn: { x: 48, y: GROUND_Y - 22 },
      checkpointX: 1020,
      goalX: 1850,
      palette: {
        skyTop: "#274c73",
        skyBot: "#6493ba",
        cloud: "#e8eff5",
        cloudShade: "#a8c0d4",
        cityFar: "#203d5c",
        cityNear: "#162c44",
        window: "#ffcf70",
        sun: null
      },
      billboards: [
        { x: 170, w: 58, h: 142, label: "AI v4", dot: "#10a37f", fg: "#141a21", spotlight: true },
        { x: 420, w: 56, h: 136, label: "NextGen", dot: "#4285f4", fg: "#141a21", spotlight: true },
        { x: 670, w: 56, h: 134, label: "QuickWrap", dot: "#d97757", fg: "#141a21" },
        { x: 930, w: 56, h: 118, label: "DeepFlow", dot: "#45c476", fg: "#141a21" },
        { x: 1150, w: 58, h: 122, label: "SmartSwitch", dot: "#3cc7e8", fg: "#141a21" }
      ],
      ground: [
        { x: 0, w: 460, pipe: false },
        { x: 500, w: 470, pipe: true },
        { x: 1015, w: 430, pipe: true },
        { x: 1495, w: 490, pipe: false }
      ],
      platforms: [
        { x: 350, y: 184, w: 58, h: 14, kind: "brick", label: "CHAT APP" },
        { x: 440, y: 148, w: 88, h: 16, kind: "wrapper_cloud", label: "EASY AI CHAT" },
        { x: 565, y: 142, w: 94, h: 16, kind: "wrapper_cloud", label: "PROMPT TRICK" },
        { x: 700, y: 146, w: 92, h: 16, kind: "wrapper_cloud", label: "PDF READER" },
        { x: 830, y: 146, w: 86, h: 16, kind: "wrapper_cloud", label: "QUICK SHORTCUT" },

        { x: 525, y: 178, w: 120, h: 14, kind: "workflow_stone", label: "INSURANCE DOCS" },
        { x: 680, y: 178, w: 126, h: 14, kind: "workflow_stone", label: "REAL WORKFLOW" },
        { x: 840, y: 178, w: 112, h: 14, kind: "workflow_stone", label: "CLIENT RECORDS" },

        { x: 1090, y: 178, w: 22, h: 18, kind: "question", tag: "SMART CACHE", icon: "C", reward: "cache", msg: "Smart caching on! Repeat AI work now costs 80% less.", shift: "unit_economics" },
        { x: 1240, y: 176, w: 24, h: 18, kind: "question", tag: "MODEL SWITCH", icon: "S", reward: "router", msg: "Model switcher live! Pick the best model for each task. Wall open.", shift: "model_agnostic" },

        { x: 1390, y: 144, w: 22, h: 80, kind: "vendor_wall" },

        { x: 1560, y: 182, w: 86, h: 14, kind: "workflow_stone", label: "ANY AI MODEL" },
        { x: 1680, y: 154, w: 86, h: 14, kind: "workflow_stone", label: "78% PROFIT" }
      ],
      enemies: [
        { x: 740, y: GROUND_Y - 14, minX: 540, maxX: 930, vx: -40, kind: "bug" },
        { x: 1170, y: GROUND_Y - 16, minX: 1040, maxX: 1340, vx: -52, kind: "loop_bot" },
        { x: 1620, y: GROUND_Y - 16, minX: 1510, maxX: 1780, vx: -50, kind: "loop_bot" }
      ],
      collectibles: [
        { x: 472, y: 124, kind: "seat" },
        { x: 604, y: 118, kind: "seat" },
        { x: 738, y: 122, kind: "seat" },
        { x: 560, y: 204, kind: "seat" },
        { x: 720, y: 204, kind: "seat" },
        { x: 880, y: 204, kind: "seat" },
        { x: 1595, y: 162, kind: "seat" },
        { x: 1715, y: 134, kind: "seat" }
      ],
      npcs: [
        {
          x: 205,
          name: "Leo",
          role: "Founder",
          skin: "#e8b48e",
          hair: "#221a16",
          shirt: "#d96b38",
          accent: "#c45120",
          text: "Shortcuts fade as AI improves. Try the real-work path below!"
        },
        {
          x: 1052,
          name: "Nadia",
          role: "Ops Lead",
          skin: "#c6895b",
          hair: "#1d1816",
          longHair: true,
          shirt: "#4f7de8",
          accent: "#325dc2",
          text: "AI bills jumped! Hit Smart Cache and Model Switch ahead."
        }
      ],
      signs: [
        { x: 112, text: "Top path: quick shortcuts. Bottom path: deeper daily work." }
      ],
      triggers: [
        { x: 600, minY: 180, id: "w2_workflow_safe", shift: "workflow", msg: "Deep industry work! Customers rely on this every day." },
        { x: 780, minY: 180, id: "w2_avoid_labs", shift: "avoid_labs", msg: "Go deep into messy real problems where domain knowledge matters." },
        { x: 900, minY: 180, id: "w2_tailwind", shift: "tailwind", msg: "New AI upgrade lifted your workflow and boosted your speed!", tailwind: true }
      ],
      clearMsg: "You built on real work and got your AI costs under control."
    },

    // =========================================================================
    // WORLD 3: 2026 - BUILT FOR TOMORROW (Blinking bridges, Human Check, Upgrade)
    // =========================================================================
    {
      index: 2,
      era: "WORLD 3 · 2026",
      title: "BUILT FOR TOMORROW",
      desc: "New AI ideas can be bumpy at first, so the blue bridges blink on and off. Pick up the blue Check shield so a slip stays safe, then grab the gold Upgrade star to lock every bridge solid.",
      rule: "How this level works: Blue bridges fade on and off. Grab the Check shield for safety, then reach the gold Upgrade star to make every bridge solid.",
      width: 2040,
      groundY: GROUND_Y,
      hasOffice: false,
      hasCogs: true,
      hasTrust: true,
      spawn: { x: 46, y: GROUND_Y - 22 },
      checkpointX: 1020,
      goalX: 1920,
      palette: {
        skyTop: "#1b2842",
        skyBot: "#c76c4a",
        cloud: "#f2c3a7",
        cloudShade: "#9e6258",
        cityFar: "#2b3652",
        cityNear: "#1b2338",
        window: "#ffd27d",
        stars: true,
        sun: "#f4976c"
      },
      billboards: [
        { x: 180, w: 54, h: 122, label: "FastClone", dot: "#f0875f", fg: "#1c222b" },
        { x: 460, w: 54, h: 128, label: "TestLab", dot: "#45e69e", fg: "#1c222b" },
        { x: 760, w: 52, h: 118, label: "TrustCo", dot: "#3cc7e8", fg: "#1c222b" },
        { x: 1060, w: 54, h: 130, label: "CopyCat", dot: "#9aa4b2", fg: "#1c222b" }
      ],
      ground: [
        { x: 0, w: 320, pipe: true },
        { x: 700, w: 340, pipe: true },
        { x: 1410, w: 630, pipe: true }
      ],
      platforms: [
        { x: 345, y: 190, w: 68, h: 14, kind: "ghost65", period: 2.6, duty: 0.68, offset: 0.0 },
        { x: 455, y: 170, w: 68, h: 14, kind: "ghost65", period: 2.6, duty: 0.68, offset: 0.55 },
        { x: 565, y: 184, w: 74, h: 14, kind: "ghost65", period: 2.6, duty: 0.68, offset: 1.1 },

        { x: 790, y: 178, w: 22, h: 18, kind: "question", tag: "FEEDBACK", icon: "F", reward: "eval_boost", msg: "Customer fixes now teach your app to get better every week.", shift: "eval_flywheel" },
        { x: 910, y: 162, w: 76, h: 14, kind: "workflow_stone", label: "USERS READY" },

        { x: 1065, y: 184, w: 72, h: 14, kind: "ghost65", period: 2.2, duty: 0.65, offset: 0.2 },
        { x: 1175, y: 162, w: 72, h: 14, kind: "ghost65", period: 2.2, duty: 0.65, offset: 0.9 },
        { x: 1285, y: 178, w: 78, h: 14, kind: "ghost65", period: 2.2, duty: 0.65, offset: 1.5 },

        { x: 1514, y: 212, w: 58, h: 12, kind: "launchpad", label: "WORD OF MOUTH", boostVy: -420, boostVx: 210, shift: "distribution", msg: "Happy fans share what they make. Copycats cannot copy trust." },
        { x: 1665, y: 156, w: 88, h: 14, kind: "workflow_stone", label: "TASTE + SPEED" },
        { x: 1785, y: 186, w: 56, h: 14, kind: "brick", label: "TRUST" }
      ],
      enemies: [
        { x: 840, y: GROUND_Y - 18, minX: 740, maxX: 980, vx: -46, kind: "clone" },
        { x: 1590, y: GROUND_Y - 18, minX: 1480, maxX: 1830, vx: -58, kind: "clone" },
        { x: 1710, y: GROUND_Y - 18, minX: 1480, maxX: 1850, vx: -64, kind: "clone" }
      ],
      collectibles: [
        { x: 255, y: 196, kind: "shield", shift: "verification", msg: "Human Check shield on! If a blue bridge blinks out, you bounce right back." },
        { x: 482, y: 148, kind: "eval" },
        { x: 745, y: 202, kind: "eval" },
        { x: 938, y: 136, kind: "star", shift: "next_gen", msg: "AI upgrade arrived! Every blinking blue bridge just locked solid." },
        { x: 1205, y: 140, kind: "eval" },
        { x: 1700, y: 134, kind: "seat" }
      ],
      npcs: [
        {
          x: 168,
          name: "Priya",
          role: "Early Fan",
          skin: "#b87c52",
          hair: "#1a1412",
          longHair: true,
          shirt: "#2ba3c4",
          accent: "#197e9c",
          text: "Blue bridges blink! Grab the Check shield so slips stay safe."
        },
        {
          x: 1448,
          name: "Marco",
          role: "Designer",
          skin: "#f0c29e",
          hair: "#573922",
          shirt: "#8d5be0",
          accent: "#6b3cb8",
          text: "Anyone can copy features. Taste and happy fans win!"
        }
      ],
      signs: [
        { x: 725, text: "Hit FEEDBACK to learn from users, then grab the gold UPGRADE star." }
      ],
      triggers: [],
      clearMsg: "Your product improved with every user, and the AI upgrade locked it in."
    },

    // =========================================================================
    // WORLD 4: 2028+ - PAID FOR RESULTS (Finished jobs + Directing an AI Team)
    // =========================================================================
    {
      index: 3,
      era: "WORLD 4 · 2028+",
      title: "PAID FOR RESULTS",
      desc: "Simple logins are worth pennies now, because people want finished work instead. Press E (or hit HIRE AI TEAM) to guide your AI helpers as they deliver real jobs and open the final gate.",
      rule: "How this level works: Stop doing every jump yourself. Guide your AI team to finish 3 real jobs.",
      width: 1620,
      groundY: GROUND_Y,
      hasOffice: false,
      hasCogs: true,
      hasTrust: true,
      isOutcomesWorld: true,
      spawn: { x: 46, y: GROUND_Y - 22 },
      checkpointX: 740,
      goalX: 1430,
      palette: {
        skyTop: "#2f7cb8",
        skyBot: "#f5cd82",
        cloud: "#fffaf0",
        cloudShade: "#f0d7b4",
        cityFar: "#48749c",
        cityNear: "#2c4c6b",
        window: "#fff0b3",
        sun: "#ffe17d"
      },
      billboards: [
        { x: 190, w: 58, h: 126, label: "DoneForYou", dot: "#f4c542", fg: "#1c222b" },
        { x: 470, w: 54, h: 118, label: "PayPerJob", dot: "#e85d35", fg: "#1c222b" },
        { x: 770, w: 58, h: 134, label: "TeamMesh", dot: "#45e69e", fg: "#1c222b" },
        { x: 1050, w: 54, h: 120, label: "WorkBot", dot: "#3cc7e8", fg: "#1c222b" }
      ],
      ground: [
        { x: 0, w: 620, pipe: true },
        { x: 676, w: 944, pipe: true }
      ],
      platforms: [
        { x: 260, y: 184, w: 86, h: 14, kind: "brick", label: "1c PER USER" },
        { x: 440, y: 174, w: 26, h: 18, kind: "question", tag: "HIRE AI TEAM", icon: "A", reward: "deploy_squad", msg: "AI team live! Fast, Smart, and Checker are finishing real jobs.", shift: "outcomes" },
        { x: 632, y: 194, w: 34, h: 30, kind: "pipe", label: "TEAM" },
        { x: 760, y: 176, w: 86, h: 14, kind: "workflow_stone", label: "WORK LOG" },
        { x: 920, y: 152, w: 86, h: 14, kind: "workflow_stone", label: "PAID PER JOB" },
        { x: 1080, y: 176, w: 86, h: 14, kind: "workflow_stone", label: "YOU STEER" },
        { x: 1280, y: 140, w: 24, h: 84, kind: "castle_gate" }
      ],
      enemies: [
        { x: 830, y: GROUND_Y - 16, minX: 700, maxX: 1040, vx: -46, kind: "loop_bot" }
      ],
      collectibles: [
        { x: 274, y: 166, kind: "penny" },
        { x: 294, y: 166, kind: "penny" },
        { x: 314, y: 166, kind: "penny" },
        { x: 790, y: 154, kind: "crate", label: "INVOICE" },
        { x: 952, y: 130, kind: "crate", label: "AUDIT" },
        { x: 1112, y: 154, kind: "crate", label: "SUPPORT" }
      ],
      npcs: [
        {
          x: 168,
          name: "Elena",
          role: "Shop Owner",
          skin: "#e9be9b",
          hair: "#4a2c18",
          longHair: true,
          shirt: "#e09132",
          accent: "#b86b14",
          text: "Skip another dashboard. Finish the job and I'll gladly pay!"
        },
        {
          x: 1205,
          name: "Dev",
          role: "Teammate",
          skin: "#9c6644",
          hair: "#1a1614",
          shirt: "#32a885",
          accent: "#1f7d61",
          text: "Your AI helpers do busywork while you guide quality."
        }
      ],
      signs: [
        { x: 110, text: "Press E or hit HIRE AI TEAM to deliver 3 real jobs." }
      ],
      triggers: [],
      clearMsg: "You made it from 2022 to 2028."
    }
  ];
}
