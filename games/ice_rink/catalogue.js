// Everything there is to choose, earn or unlock in Ice Rink. Data only: moves.js says how a trick
// moves, skater.js draws the clothes and game.js does the sums.

// ---------- tricks ----------
// kind   jump: one ring, spin: three quick rings, glide: one slow wide ring
// tier   1 to 5. Sets how exact the timing must be, and the bonus stars in a show
// rot    turns in the air (jumps only)
export const TRICKS = [
  { id: 'swizzle', name: 'Swizzle', kind: 'glide', tier: 1, price: 0, desc: 'Push both feet out, then pull them back in, to draw a chain of ovals on the ice.' },
  { id: 'lunge', name: 'Lunge', kind: 'glide', tier: 1, price: 0, desc: 'Bend the front knee deep and trail the other leg behind.' },
  { id: 'bunny', name: 'Bunny Hop', kind: 'jump', tier: 1, rot: 0, price: 0, desc: 'Swing one leg forward and spring over it. No turn in the air.' },
  { id: 'twofoot', name: 'Two-Foot Spin', kind: 'spin', tier: 1, price: 0, desc: 'Spin on the spot with both skates on the ice.' },
  { id: 'waltz', name: 'Waltz Jump', kind: 'jump', tier: 2, rot: 0.5, price: 25, desc: 'Take off forwards, turn half way round and land backwards.' },
  { id: 'spiral', name: 'Spiral', kind: 'glide', tier: 2, price: 40, desc: 'Glide on one foot with the other leg held above your hips.' },
  { id: 'onefoot', name: 'One-Foot Spin', kind: 'spin', tier: 2, price: 55, desc: 'Lift one foot, pull your arms in and feel the spin speed up.' },
  { id: 'salchow', name: 'Salchow', kind: 'jump', tier: 3, rot: 1, price: 80, desc: 'Leave from a back inside edge. Named after the Swedish skater Ulrich Salchow.' },
  { id: 'toeloop', name: 'Toe Loop', kind: 'jump', tier: 3, rot: 1, price: 95, desc: 'Tap the toe pick into the ice behind you to help you up. One full turn.' },
  { id: 'sit', name: 'Sit Spin', kind: 'spin', tier: 3, price: 115, desc: 'Sink down over one bent knee and keep turning.' },
  { id: 'loop', name: 'Loop Jump', kind: 'jump', tier: 3, rot: 1, price: 130, desc: 'Spring up from one back outside edge, with no help from the toe pick.' },
  { id: 'camel', name: 'Camel Spin', kind: 'spin', tier: 4, price: 155, desc: 'Spin in the shape of a T, with your back and free leg level.' },
  { id: 'lutz', name: 'Lutz', kind: 'jump', tier: 4, rot: 1, price: 180, desc: 'A long backward glide, a toe pick, then a turn against the way you were curving.' },
  { id: 'layback', name: 'Layback Spin', kind: 'spin', tier: 4, price: 205, desc: 'Arch back and look up at the lights while you spin.' },
  { id: 'axel', name: 'Axel', kind: 'jump', tier: 4, rot: 1.5, price: 240, desc: 'It takes off forwards and lands backwards, so it needs an extra half turn.' },
  { id: 'daxel', name: 'Double Axel', kind: 'jump', tier: 5, rot: 2.5, price: 320, desc: 'Two and a half turns before you land. Go high.' },
  { id: 'backflip', name: 'Backflip', kind: 'jump', tier: 5, rot: 0, flip: 1, price: 400, desc: 'Head over heels, backwards. Banned in figure skating contests for decades, allowed again since 2024.' },
];
export const TRICK = Object.fromEntries(TRICKS.map((t) => [t.id, t]));
export const MAX_SET = 6;

// Half-widths in milliseconds either side of the exact moment, by tier.
export const WINDOWS = {
  perfect: [0, 90, 80, 72, 64, 56],
  good: [0, 180, 165, 150, 136, 122],
  wobble: [0, 300, 280, 255, 235, 215],
};
export const GLIDE_WIDER = 1.5;

// ---------- the free choices ----------
export const SKIN = [
  { id: 's1', name: 'Porcelain', c: '#f9dcc8' }, { id: 's2', name: 'Peach', c: '#f0c19c' },
  { id: 's3', name: 'Honey', c: '#dba274' }, { id: 's4', name: 'Bronze', c: '#b97a4c' },
  { id: 's5', name: 'Chestnut', c: '#8a5434' }, { id: 's6', name: 'Cocoa', c: '#5d3626' },
];
export const EYES = [
  { id: 'e1', name: 'Brown', c: '#6b3f22' }, { id: 'e2', name: 'Hazel', c: '#94703a' },
  { id: 'e3', name: 'Green', c: '#3f8455' }, { id: 'e4', name: 'Blue', c: '#3d7fc0' }, { id: 'e5', name: 'Grey', c: '#6e7f8d' },
];
export const STARTER = [
  { id: 'c1', name: 'Coral', c: '#ee6352' }, { id: 'c2', name: 'Sky', c: '#3c9ad6' }, { id: 'c3', name: 'Leaf', c: '#3f9b62' },
  { id: 'c4', name: 'Violet', c: '#8658b8' }, { id: 'c5', name: 'Sunshine', c: '#f0b32c' }, { id: 'c6', name: 'Raspberry', c: '#cf3b78' },
];
export const HAIRCOL = [
  { id: 'h1', name: 'Black', c: '#2b2430', price: 0 }, { id: 'h2', name: 'Dark brown', c: '#4d3024', price: 0 },
  { id: 'h3', name: 'Chestnut', c: '#7e4a2b', price: 0 }, { id: 'h4', name: 'Ginger', c: '#c9652a', price: 0 },
  { id: 'h5', name: 'Blonde', c: '#e6bd62', price: 0 }, { id: 'h6', name: 'Silver', c: '#b9bcc6', price: 0 },
  { id: 'h7', name: 'Bubblegum', c: '#f27fb2', price: 30 }, { id: 'h8', name: 'Lagoon', c: '#2f9fc4', price: 30 },
  { id: 'h9', name: 'Mint', c: '#5cc9a0', price: 45 }, { id: 'h10', name: 'Lilac', c: '#a884dc', price: 45 },
];

// ---------- the wardrobe ----------
// 'starter' as a colour means the colour chosen for the first outfit.
export const OUTFITS = [
  { id: 'dress', name: 'Practice Dress', price: 0, desc: 'Your first dress, in the colour you picked.',
    gems: ['#ffffff', '#ffe08a', '#bfe9ff'], top: { c: 'starter', neck: 'scoop', sleeve: 'long', trim: '#fff6e6' }, skirt: { c: 'starter', c2: '#fff6e6', len: 15, flare: 13, style: 'plain' }, legs: { type: 'tights', c: '#e9c9b4', skin: true } },
  { id: 'jacket', name: 'Practice Jacket', price: 0, desc: 'Your first jacket, in the colour you picked.',
    top: { c: 'starter', neck: 'collar', sleeve: 'long', trim: '#fff6e6', detail: 'zip', stripe: '#fff6e6' }, legs: { type: 'trousers', c: '#2c3554' } },
  { id: 'snowflake', name: 'Snowflake', price: 45, desc: 'Ice blue, with frost along the hem.',
    gems: ['#ffffff', '#4aa8ec', '#c3b4ff'], top: { c: '#8fd0ea', neck: 'scoop', sleeve: 'long', trim: '#ffffff', detail: 'flakes', mark: '#ffffff' }, skirt: { c: '#b9e4f4', c2: '#ffffff', len: 17, flare: 15, style: 'petal' }, legs: { type: 'tights', c: '#e9f4fa' } },
  { id: 'bee', name: 'Bumblebee', price: 60, desc: 'Stripes, and a hem that buzzes when you spin.',
    gems: ['#ffb81f', '#fff3c4', '#ff8a2b'], top: { c: '#f3bd2e', neck: 'scoop', sleeve: 'short', trim: '#33262e', detail: 'bands', mark: '#33262e' }, skirt: { c: '#33262e', c2: '#f3bd2e', len: 14, flare: 15, style: 'tutu' }, legs: { type: 'tights', c: '#33262e' } },
  { id: 'rocker', name: 'Rink Rocker', price: 75, desc: 'A studded black jacket over a red T-shirt.',
    top: { c: '#2f2b36', neck: 'collar', sleeve: 'long', trim: '#c9ccd6', detail: 'studs', mark: '#dfe3ec', shirt: '#d8413f' }, legs: { type: 'trousers', c: '#5a6f9e' } },
  { id: 'astro', name: 'Moonwalker', price: 95, desc: 'A silver suit for very high jumps.',
    top: { c: '#dfe4ee', neck: 'high', sleeve: 'long', trim: '#f07a3c', detail: 'badge', mark: '#2f62b5', stripe: '#f07a3c' }, legs: { type: 'trousers', c: '#dfe4ee', stripe: '#f07a3c' } },
  { id: 'sunset', name: 'Sunset', price: 110, desc: 'Orange melts into pink from shoulder to hem.',
    gems: ['#ffd45c', '#ff9ccb', '#fff1d6'], top: { c: '#f58a3c', c2: '#e8487c', neck: 'vee', sleeve: 'none', trim: '#ffd27a' }, skirt: { c: '#e8487c', c2: '#8d3b95', len: 21, flare: 15, style: 'petal' }, legs: { type: 'tights', c: '#e9c9b4', skin: true } },
  { id: 'dragon', name: 'Green Dragon', price: 135, desc: 'Scales on the front, spikes down the back.',
    top: { c: '#3c9a5f', neck: 'high', sleeve: 'long', trim: '#f3d25c', detail: 'belly', mark: '#f3d25c', spikes: '#f3d25c' }, legs: { type: 'trousers', c: '#3c9a5f', slim: true } },
  { id: 'swan', name: 'White Swan', price: 160, desc: 'A feather bodice and a wide tutu.',
    gems: ['#7cc4f5', '#ffffff', '#f3b5d4'], top: { c: '#fbfaf4', neck: 'vee', sleeve: 'none', trim: '#cfd8e6', detail: 'feathers', mark: '#d5deea' }, skirt: { c: '#ffffff', c2: '#dfe7f1', len: 11, flare: 25, style: 'tutu' }, legs: { type: 'tights', c: '#f6ece6' } },
  { id: 'gala', name: 'Midnight Gala', price: 200, desc: 'Navy velvet and gold stars, saved for the big night.',
    top: { c: '#28306b', c2: '#3b2b6b', neck: 'high', sleeve: 'long', trim: '#f2c14b', detail: 'stars', mark: '#f8d978', sash: '#f2c14b' }, legs: { type: 'trousers', c: '#28306b', stripe: '#f2c14b' } },
];

export const HAIR = [
  { id: 'tousled', name: 'Tousled', price: 0, desc: 'Short, and never quite tidy.' },
  { id: 'ponytail', name: 'Ponytail', price: 0, desc: 'Up, back and ready to spin.' },
  { id: 'bun', name: 'Ballet Bun', price: 25, desc: 'Neat enough for the strictest judge.' },
  { id: 'bob', name: 'Bob', price: 30, desc: 'Chin length, with a straight fringe.' },
  { id: 'plaits', name: 'Two Plaits', price: 40, desc: 'They fly out sideways when you spin.' },
  { id: 'spiky', name: 'Spikes', price: 45, desc: 'Held up by a lot of gel.' },
  { id: 'waves', name: 'Long Waves', price: 55, desc: 'Loose waves past the shoulders.' },
  { id: 'puffs', name: 'Afro Puffs', price: 55, desc: 'Two round puffs, up high.' },
  { id: 'curls', name: 'Big Curls', price: 65, desc: 'A full cloud of curls.' },
];

export const SKATES = [
  { id: 'white', name: 'Classic White', price: 0, desc: 'White boots with tidy laces.', c: '#fbf7ef', lace: '#c9bfb4', sole: '#8a5a3c', blade: '#aeb9c6' },
  { id: 'black', name: 'Classic Black', price: 0, desc: 'Black boots, polished.', c: '#37323d', lace: '#cfc9d4', sole: '#6b4a38', blade: '#aeb9c6' },
  { id: 'red', name: 'Cherry Racers', price: 35, desc: 'Red with a white stripe.', c: '#d23c3f', lace: '#ffffff', sole: '#ffffff', blade: '#aeb9c6', stripe: '#ffffff' },
  { id: 'rainbow', name: 'Rainbow Laces', price: 60, desc: 'Every row of laces a new colour.', c: '#fbf7ef', lace: 'rainbow', sole: '#8658b8', blade: '#aeb9c6' },
  { id: 'fluffy', name: 'Snow Boots', price: 75, desc: 'Fluffy cuffs for cold rinks.', c: '#9cc7dd', lace: '#ffffff', sole: '#ffffff', blade: '#aeb9c6', fluff: '#ffffff' },
  { id: 'neon', name: 'Glow Blades', price: 110, desc: 'The blades light up the ice.', c: '#352a52', lace: '#5ff2c8', sole: '#5ff2c8', blade: '#5ff2c8', glow: '#5ff2c8' },
  { id: 'gold', name: 'Golden Blades', price: 160, desc: 'White boots, gold steel.', c: '#fffaf0', lace: '#e3ab2e', sole: '#e3ab2e', blade: '#eab93c', stripe: '#e3ab2e' },
];

export const EXTRAS = [
  { id: 'bobble', name: 'Bobble Hat', slot: 'head', price: 20, desc: 'Knitted, with a big pom-pom.' },
  { id: 'gloves', name: 'Mittens', slot: 'extra', price: 20, desc: 'Falls are warmer in these.' },
  { id: 'scarf', name: 'Stripy Scarf', slot: 'extra', price: 30, desc: 'It trails behind you at speed.' },
  { id: 'muffs', name: 'Ear Muffs', slot: 'head', price: 35, desc: 'Soft, round and very pink.' },
  { id: 'glasses', name: 'Round Glasses', slot: 'extra', price: 40, desc: 'They stay on, even in a sit spin.' },
  { id: 'cat', name: 'Cat Ears', slot: 'head', price: 50, desc: 'You should always land on your feet.' },
  { id: 'flowers', name: 'Flower Crown', slot: 'head', price: 65, desc: 'Daisies and roses all the way round.' },
  { id: 'wings', name: 'Fairy Wings', slot: 'extra', price: 120, desc: 'They flutter when you jump.' },
  { id: 'tiara', name: 'Tiara', slot: 'head', price: 150, desc: 'For champions, or anyone who feels like one.' },
];

export const RINKS = [
  { id: 'local', name: 'Local Rink', price: 0, desc: 'Big windows, bunting and a friendly crowd.' },
  { id: 'square', name: 'Town Square', price: 140, desc: 'Outdoors at dusk, with snow, stalls and string lights.' },
  { id: 'arena', name: 'Grand Arena', price: 300, desc: 'Spotlights, a full house and mint-green ice.' },
];

export const byId = (list, id) => list.find((x) => x.id === id) || list[0];
// Everything with a price, by the save-file list it is kept in.
export const SHOP = { outfit: OUTFITS, hair: HAIR, hairCol: HAIRCOL, skates: SKATES, extra: EXTRAS, trick: TRICKS, rink: RINKS };
