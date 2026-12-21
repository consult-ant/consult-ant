// Ant Alert: every number that shapes the game. No DOM here, so tools/ant-alert/match.mjs can load it in Node.
export const SIZE = 96;          // map width and height, in tiles
export const TICK = 20;          // simulation steps per second
export const DIRS = 16;          // facings in the unit sprite sheets

export const START_SUGAR = 3000;
export const BASE_STORAGE = 3000;    // held by the Queen's Chamber
export const STORE_STORAGE = 2000;   // added by each Sugar Store
export const BUILD_RADIUS = 5;       // how far from your own buildings you may dig, in tiles
export const UNIT_CAP = 50;          // per colony
export const WING_SLOTS = 4;         // Winged Ants per Flight Mound

export const COLONIES = [
  { id: 'fire', name: 'Fire ants', colour: '#e2402b' },
  { id: 'electric', name: 'Electric ants', colour: '#2f86e8' },
  { id: 'honeypot', name: 'Honeypot ants', colour: '#f0ac1f' },
  { id: 'ghost', name: 'Ghost ants', colour: '#efe9dc' },
];

// queue: which sidebar queue builds it. food: + grows it, - eats it. need: buildings you must own first.
export const BUILDINGS = {
  queen:   { name: "Queen's Chamber", w: 3, h: 3, hp: 2400, cost: 0, food: 0, sight: 8, queue: null, need: [], blurb: 'Lets you dig new chambers' },
  fungus:  { name: 'Fungus Garden', w: 2, h: 2, hp: 650, cost: 300, food: 100, sight: 5, queue: 'dig', need: ['queen'], blurb: 'Grows food for the colony' },
  store:   { name: 'Sugar Store', w: 3, h: 2, hp: 1300, cost: 1200, food: -30, sight: 6, queue: 'dig', need: ['fungus'], blurb: 'Banks sugar. Comes with a Worker' },
  nursery: { name: 'Nursery', w: 2, h: 2, hp: 650, cost: 300, food: -20, sight: 6, queue: 'dig', need: ['fungus'], blurb: 'Raises Soldiers and Spitters' },
  turret:  { name: 'Acid Turret', w: 1, h: 1, hp: 480, cost: 500, food: -20, sight: 8, queue: 'dig', need: ['nursery'], blurb: 'Hits ground and air. Stops if food runs short',
             weapon: { kind: 'acid', dmg: 24, range: 6.2, rate: 1.1, air: true, speed: 13, mult: { ant: 1, shell: 0.9, worker: 1, air: 1.2, building: 0.5 } } },
  pen:     { name: 'Beetle Pen', w: 3, h: 3, hp: 1300, cost: 1200, food: -30, sight: 6, queue: 'dig', need: ['store', 'nursery'], blurb: 'Raises Workers and beetle riders' },
  lookout: { name: 'Lookout Stem', w: 2, h: 2, hp: 750, cost: 800, food: -40, sight: 12, queue: 'dig', need: ['store'], blurb: 'Turns on the minimap' },
  flight:  { name: 'Flight Mound', w: 3, h: 2, hp: 950, cost: 800, food: -30, sight: 7, queue: 'dig', need: ['lookout', 'pen'], blurb: 'Raises and rearms four Winged Ants' },
  lens:    { name: 'Magnifying Glass', w: 2, h: 2, hp: 1000, cost: 2500, food: -150, sight: 6, queue: 'dig', need: ['flight'], limit: 1, blurb: 'Burns a moving beam of sunlight across the map' },
};

export const UNITS = {
  worker:  { name: 'Worker', cost: 500, hp: 260, speed: 2.15, r: 0.36, armour: 'worker', sight: 4, queue: 'beetle', from: 'pen', need: ['store'], carry: 160, blurb: 'Gathers sugar' },
  soldier: { name: 'Soldier', cost: 100, hp: 70, speed: 2.32, r: 0.27, armour: 'ant', sight: 6, queue: 'ant', from: 'nursery', need: [], blurb: 'Cheap bite. Good against Spitters and buildings',
             weapon: { kind: 'bite', dmg: 12, range: 0.35, rate: 0.7, mult: { ant: 1, shell: 0.42, worker: 0.8, air: 0, building: 0.8 } } },
  spitter: { name: 'Spitter', cost: 200, hp: 55, speed: 1.98, r: 0.27, armour: 'ant', sight: 7, queue: 'ant', from: 'nursery', need: [], blurb: 'Ranged acid. Good against fliers and beetles',
             weapon: { kind: 'acid', dmg: 20, range: 4.6, rate: 1.25, air: true, speed: 10, mult: { ant: 0.5, shell: 1.9, worker: 0.8, air: 1.6, building: 0.4 } } },
  ladybird:{ name: 'Ladybird Rider', cost: 500, hp: 250, speed: 4.3, r: 0.42, armour: 'shell', sight: 8, queue: 'beetle', from: 'pen', need: [], blurb: 'Fast raider. Good against Workers, Soldiers and Bombardiers',
             weapon: { kind: 'ram', dmg: 24, range: 0.45, rate: 0.75, mult: { ant: 1.25, shell: 0.5, worker: 1.5, air: 0, building: 0.45 } } },
  stag:    { name: 'Stag Beetle Rider', cost: 900, hp: 560, speed: 1.63, r: 0.55, armour: 'shell', sight: 6, queue: 'beetle', from: 'pen', need: ['lookout'], blurb: 'Heavy. Good against Soldiers and buildings',
             weapon: { kind: 'horn', dmg: 46, range: 0.5, rate: 1.1, splash: 0.85, mult: { ant: 1.1, shell: 1, worker: 1.1, air: 0, building: 1.3 } } },
  bombardier: { name: 'Bombardier Beetle', cost: 800, hp: 180, speed: 1.55, r: 0.46, armour: 'shell', sight: 9, queue: 'beetle', from: 'pen', need: ['lookout'], blurb: 'Long range. Good against Turrets and groups',
             weapon: { kind: 'mortar', dmg: 55, range: 8.5, min: 2.6, rate: 2.6, splash: 1.3, speed: 7, mult: { ant: 0.8, shell: 0.5, worker: 0.8, air: 0, building: 1.5 } } },
  wing:    { name: 'Winged Ant', cost: 800, hp: 150, speed: 4.82, r: 0.4, armour: 'air', sight: 6, queue: 'air', from: 'flight', need: [], flies: true, ammo: 3, blurb: 'Air strike, then home to reload. Good against beetles and Workers',
             weapon: { kind: 'drop', dmg: 95, range: 0.7, rate: 0.5, splash: 0.7, mult: { ant: 0.5, shell: 1.3, worker: 1.3, air: 0, building: 0.7 } } },
};

export const QUEUES = ['dig', 'ant', 'beetle', 'air'];
export const BUILD_ORDER = ['fungus', 'store', 'nursery', 'turret', 'pen', 'lookout', 'flight', 'lens'];
export const UNIT_ORDER = ['worker', 'soldier', 'spitter', 'ladybird', 'stag', 'bombardier', 'wing'];

// Seconds to build something: about a second for every 55 sugar, never under 3.
export const buildTime = (def) => Math.max(3, def.cost / 55);

export const LENS = { charge: 210, first: 210, burn: 8, speed: 2.4, radius: 1.7, dps: 170, warn: 1.6 };

export const LEVELS = {
  easy:   { name: 'Easy', think: 3.2, first: 420, wave: 800, growth: 1.15, workers: 2, stores: 1, bank: 700, lens: false, focus: false },
  normal: { name: 'Normal', think: 1.5, first: 270, wave: 1500, growth: 1.3, workers: 3, stores: 2, bank: 250, lens: true, focus: false },
  hard:   { name: 'Hard', think: 0.7, first: 230, wave: 2600, growth: 1.3, workers: 5, stores: 3, bank: 0, lens: true, focus: true },
};
export const STYLES = {
  rusher:   { name: 'Rusher', guard: 0.25, first: 0.8, wave: 1, turrets: 1, wings: 0, mix: { soldier: 4, spitter: 4, ladybird: 2, stag: 3, bombardier: 0 } },
  defender: { name: 'Defender', guard: 0.45, first: 1.9, wave: 1.7, turrets: 4, wings: 0, mix: { soldier: 3, spitter: 3, ladybird: 0, stag: 2, bombardier: 2 } },
  airforce: { name: 'Air force', guard: 0.3, first: 1.2, wave: 1.1, turrets: 2, wings: 6, mix: { soldier: 3, spitter: 3, ladybird: 1, stag: 1, bombardier: 1 } },
};
