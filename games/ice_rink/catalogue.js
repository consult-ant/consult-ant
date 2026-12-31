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
  { id: 'eagle', name: 'Spread Eagle', kind: 'glide', tier: 3, price: 105, added: 1.1, desc: 'Turn both feet out, heel to heel, and sail sideways with your arms wide.' },
  { id: 'sit', name: 'Sit Spin', kind: 'spin', tier: 3, price: 115, desc: 'Sink down over one bent knee and keep turning.' },
  { id: 'splitjump', name: 'Split Jump', kind: 'jump', tier: 3, rot: 0.5, price: 120, added: 1.1, desc: 'Take off backwards, kick into the splits in mid-air and land facing forwards.' },
  { id: 'loop', name: 'Loop Jump', kind: 'jump', tier: 3, rot: 1, price: 130, desc: 'Spring up from one back outside edge, with no help from the toe pick.' },
  { id: 'camel', name: 'Camel Spin', kind: 'spin', tier: 4, price: 155, desc: 'Spin in the shape of a T, with your back and free leg level.' },
  { id: 'flipjump', name: 'Flip Jump', kind: 'jump', tier: 4, rot: 1, price: 170, added: 1.1, desc: 'A back inside edge, then a tap of the toe pick. A Lutz leaves from the outside edge instead.' },
  { id: 'lutz', name: 'Lutz', kind: 'jump', tier: 4, rot: 1, price: 180, desc: 'A long backward glide, a toe pick, then a turn against the way you were curving.' },
  { id: 'bauer', name: 'Ina Bauer', kind: 'glide', tier: 4, price: 190, added: 1.1, desc: 'One knee bent, one leg straight, back arched. Named after the German skater Ina Bauer.' },
  { id: 'layback', name: 'Layback Spin', kind: 'spin', tier: 4, price: 205, desc: 'Arch back and look up at the lights while you spin.' },
  { id: 'axel', name: 'Axel', kind: 'jump', tier: 4, rot: 1.5, price: 240, desc: 'It takes off forwards and lands backwards, so it needs an extra half turn.' },
  { id: 'daxel', name: 'Double Axel', kind: 'jump', tier: 5, rot: 2.5, price: 320, desc: 'Two and a half turns before you land. Go high.' },
  { id: 'hydro', name: 'Hydroblade', kind: 'glide', tier: 5, price: 340, added: 1.1, desc: 'Lean so low over one deep knee that your hand skims the ice.' },
  { id: 'biellmann', name: 'Biellmann', kind: 'spin', tier: 5, price: 370, added: 1.1, desc: 'A spin with your free foot pulled up behind you, over your head. Denise Biellmann made it famous.' },
  { id: 'backflip', name: 'Backflip', kind: 'jump', tier: 5, rot: 0, flip: 1, price: 400, desc: 'Head over heels, backwards. Banned in figure skating contests for decades, allowed again since 2024.' },
  { id: 'taxel', name: 'Triple Axel', kind: 'jump', tier: 5, rot: 3.5, price: 480, added: 1.1, desc: 'Three and a half turns. First landed in competition by Vern Taylor in 1978.' },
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
  { id: 'c7', name: 'Turquoise', c: '#1fa79d' }, { id: 'c8', name: 'Midnight', c: '#39427f' },
];
export const HAIRCOL = [
  { id: 'h1', name: 'Black', c: '#2b2430', price: 0 }, { id: 'h2', name: 'Dark brown', c: '#4d3024', price: 0 },
  { id: 'h3', name: 'Chestnut', c: '#7e4a2b', price: 0 }, { id: 'h4', name: 'Ginger', c: '#c9652a', price: 0 },
  { id: 'h5', name: 'Blonde', c: '#e6bd62', price: 0 }, { id: 'h6', name: 'Silver', c: '#b9bcc6', price: 0 },
  { id: 'h7', name: 'Bubblegum', c: '#f27fb2', price: 30 }, { id: 'h8', name: 'Lagoon', c: '#2f9fc4', price: 30 },
  { id: 'h9', name: 'Mint', c: '#5cc9a0', price: 45 }, { id: 'h10', name: 'Lilac', c: '#a884dc', price: 45 },
  { id: 'h11', name: 'Cherry', c: '#c22b45', price: 45, added: 1.1 }, { id: 'h12', name: 'Royal blue', c: '#3a54c4', price: 45, added: 1.1 },
  { id: 'h13', name: 'Snow', c: '#eef0f6', price: 60, added: 1.1 },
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
  { id: 'hoodie', name: 'Cosy Hoodie', price: 50, added: 1.1, desc: 'A lilac hoodie and joggers, for early practice.',
    top: { c: '#a98ad8', neck: 'high', sleeve: 'long', trim: '#7f5fb4', detail: 'pocket', mark: '#ffd45c', hood: '#8f6fc6' }, legs: { type: 'trousers', c: '#69708a' } },
  { id: 'striker', name: 'Top Scorer', price: 65, added: 1.1, desc: 'A football kit with a number 10 on the back.',
    top: { c: '#2f9e6a', neck: 'vee', sleeve: 'short', trim: '#ffffff', detail: 'kit', mark: '#ffffff' }, legs: { type: 'shorts', c: '#ffffff', stripe: '#2f9e6a', sock: '#2f9e6a' } },
  { id: 'berry', name: 'Strawberry', price: 70, added: 1.1, desc: 'Red all over, with seeds and a leafy collar.',
    top: { c: '#e23b4e', neck: 'scoop', sleeve: 'short', trim: '#4fa35c', detail: 'seeds', mark: '#ffe7a3', leaves: '#4fa35c' }, skirt: { c: '#e23b4e', c2: '#4fa35c', len: 17, flare: 17, style: 'petal' }, legs: { type: 'tights', c: '#fff1e4' } },
  { id: 'penguin', name: 'Penguin Suit', price: 85, added: 1.1, desc: 'Black and white, and very much at home on ice.',
    top: { c: '#2d3550', neck: 'high', sleeve: 'long', trim: '#f59a35', detail: 'belly', plain: true, mark: '#fdfcf5' }, legs: { type: 'trousers', c: '#2d3550', slim: true } },
  { id: 'fling', name: 'Highland Fling', price: 105, added: 1.1, desc: 'A tartan kilt that swirls, with a velvet waistcoat.',
    top: { c: '#2b2a3a', neck: 'vee', sleeve: 'long', trim: '#e5c15a', detail: 'waistcoat', mark: '#e5c15a', shirt: '#fbf7ec', sleeveC: '#fbf7ec' }, skirt: { c: '#b8323c', c2: '#23563f', len: 21, flare: 10, style: 'tartan', line: '#23563f', line2: '#f0c14a' }, legs: { type: 'tights', c: '#fbf7ec' } },
  { id: 'mermaid', name: 'Mermaid', price: 130, added: 1.1, desc: 'Sea-green scales and a rippling fin of a skirt.',
    gems: ['#fff1c7', '#8ff0dc', '#ff9ccb'], top: { c: '#8b5cc4', c2: '#1fa79d', neck: 'scoop', sleeve: 'none', trim: '#ffb3c8', detail: 'scales', mark: '#7fe3d2' }, skirt: { c: '#1fa79d', c2: '#8b5cc4', len: 23, flare: 13, style: 'petal' }, legs: { type: 'tights', c: '#23867f' } },
  { id: 'hero', name: 'Super Skater', price: 150, added: 1.1, desc: 'A lightning bolt and a cape that streams behind you.',
    top: { c: '#2b62c4', neck: 'high', sleeve: 'long', trim: '#ffd23f', detail: 'bolt', mark: '#ffd23f', cape: '#df3b3b' }, legs: { type: 'trousers', c: '#2b62c4', slim: true, stripe: '#ffd23f' } },
  { id: 'firebird', name: 'Firebird', price: 240, added: 1.1, desc: 'Feathers of flame, from gold at the collar to crimson.',
    gems: ['#ffe27a', '#ff7a2b', '#fff6d8'], top: { c: '#ffb52e', c2: '#d92f2f', neck: 'vee', sleeve: 'long', trim: '#ffe27a', detail: 'feathers', mark: '#ffe08a' }, skirt: { c: '#ee4b2b', c2: '#ffb52e', len: 19, flare: 20, style: 'flame' }, legs: { type: 'tights', c: '#7a1f2b' } },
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
  { id: 'spacebuns', name: 'Space Buns', price: 45, added: 1.1, desc: 'Two neat buns, one each side.' },
  { id: 'mohawk', name: 'Mohawk', price: 60, added: 1.1, desc: 'A tall crest, and nothing gets in your eyes.' },
  { id: 'braid', name: 'Long Plait', price: 60, added: 1.1, desc: 'One thick plait, down past your waist.' },
  { id: 'locs', name: 'Beaded Braids', price: 75, added: 1.1, desc: 'Lots of slim braids with a gold bead on each.' },
];

export const SKATES = [
  { id: 'white', name: 'Classic White', price: 0, desc: 'White boots with tidy laces.', c: '#fbf7ef', lace: '#c9bfb4', sole: '#8a5a3c', blade: '#aeb9c6' },
  { id: 'black', name: 'Classic Black', price: 0, desc: 'Black boots, polished.', c: '#37323d', lace: '#cfc9d4', sole: '#6b4a38', blade: '#aeb9c6' },
  { id: 'red', name: 'Cherry Racers', price: 35, desc: 'Red with a white stripe.', c: '#d23c3f', lace: '#ffffff', sole: '#ffffff', blade: '#aeb9c6', stripe: '#ffffff' },
  { id: 'rainbow', name: 'Rainbow Laces', price: 60, desc: 'Every row of laces a new colour.', c: '#fbf7ef', lace: 'rainbow', sole: '#8658b8', blade: '#aeb9c6' },
  { id: 'fluffy', name: 'Snow Boots', price: 75, desc: 'Fluffy cuffs for cold rinks.', c: '#9cc7dd', lace: '#ffffff', sole: '#ffffff', blade: '#aeb9c6', fluff: '#ffffff' },
  { id: 'neon', name: 'Glow Blades', price: 110, desc: 'The blades light up the ice.', c: '#352a52', lace: '#5ff2c8', sole: '#5ff2c8', blade: '#5ff2c8', glow: '#5ff2c8' },
  { id: 'gold', name: 'Golden Blades', price: 160, desc: 'White boots, gold steel.', c: '#fffaf0', lace: '#e3ab2e', sole: '#e3ab2e', blade: '#eab93c', stripe: '#e3ab2e' },
  { id: 'ladybird', name: 'Ladybirds', price: 50, added: 1.1, desc: 'Red with black spots. Said to be lucky.', c: '#dc3a37', lace: '#2f2830', sole: '#2f2830', blade: '#aeb9c6', pat: 'spots', mark: '#2f2830' },
  { id: 'tiger', name: 'Tiger Paws', price: 85, added: 1.1, desc: 'Orange, striped and fast.', c: '#f39a33', lace: '#fff3dc', sole: '#fff3dc', blade: '#aeb9c6', pat: 'stripes', mark: '#3a2a2c' },
  { id: 'starry', name: 'Starry Night', price: 95, added: 1.1, desc: 'Deep blue with gold stars on the sides.', c: '#2c3a7a', lace: '#f6d36a', sole: '#f6d36a', blade: '#cdd6e6', pat: 'stars', mark: '#f6d36a' },
  { id: 'crystal', name: 'Ice Crystal', price: 145, added: 1.1, desc: 'Pale blue boots on blades that shine like frost.', c: '#c9edf9', lace: '#ffffff', sole: '#6fc3ea', blade: '#8fe3ff', glow: '#8fe3ff', stripe: '#ffffff' },
];

// slot: one thing can be worn in each of head, face and extra.
export const SLOTS = ['head', 'face', 'extra'];
export const EXTRAS = [
  { id: 'bobble', name: 'Bobble Hat', slot: 'head', price: 20, desc: 'Knitted, with a big pom-pom.' },
  { id: 'gloves', name: 'Mittens', slot: 'extra', price: 20, desc: 'Falls are warmer in these.' },
  { id: 'freckles', name: 'Freckles', slot: 'face', price: 15, added: 1.1, desc: 'A sprinkle across the nose.' },
  { id: 'bow', name: 'Big Bow', slot: 'head', price: 25, added: 1.1, desc: 'Satin, and nearly as wide as your head.' },
  { id: 'scarf', name: 'Stripy Scarf', slot: 'extra', price: 30, desc: 'It trails behind you at speed.' },
  { id: 'whiskers', name: 'Cat Face Paint', slot: 'face', price: 30, added: 1.1, desc: 'A pink nose and whiskers. Goes with the ears.' },
  { id: 'warmers', name: 'Leg Warmers', slot: 'extra', price: 35, added: 1.1, desc: 'Chunky, stripy and pulled over your boots.' },
  { id: 'muffs', name: 'Ear Muffs', slot: 'head', price: 35, desc: 'Soft, round and very pink.' },
  { id: 'starface', name: 'Star Face Paint', slot: 'face', price: 40, added: 1.1, desc: 'A gold star round one eye, with sparkles.' },
  { id: 'glasses', name: 'Round Glasses', slot: 'face', price: 40, desc: 'They stay on, even in a sit spin.' },
  { id: 'cat', name: 'Cat Ears', slot: 'head', price: 50, desc: 'You should always land on your feet.' },
  { id: 'shades', name: 'Sunglasses', slot: 'face', price: 55, added: 1.1, desc: 'For the glare off the ice.' },
  { id: 'flowers', name: 'Flower Crown', slot: 'head', price: 65, desc: 'Daisies and roses all the way round.' },
  { id: 'tophat', name: 'Top Hat', slot: 'head', price: 80, added: 1.1, desc: 'It stays put, whichever way up you are.' },
  { id: 'cape', name: 'Starry Cape', slot: 'extra', price: 95, added: 1.1, desc: 'Purple, with gold stars. It lifts when you jump.' },
  { id: 'unicorn', name: 'Unicorn Horn', slot: 'head', price: 100, added: 1.1, desc: 'Pearly, on a band with two small ears.' },
  { id: 'wings', name: 'Fairy Wings', slot: 'extra', price: 120, desc: 'They flutter when you jump.' },
  { id: 'tiara', name: 'Tiara', slot: 'head', price: 150, desc: 'For champions, or anyone who feels like one.' },
];

for (const list of [OUTFITS, HAIR, SKATES, EXTRAS]) list.sort((a, b) => a.price - b.price);   // cheapest first on the rails

// The line the blades cut in the ice. css paints the button.
export const TRAILS = [
  { id: 'frost', name: 'Frost', c: '#ffffff', price: 0 },
  { id: 'rose', name: 'Rose', c: '#ff6fa5', price: 25, added: 1.1 },
  { id: 'golden', name: 'Gold', c: '#f0b32c', price: 45, added: 1.1 },
  { id: 'stardust', name: 'Stardust', c: '#b79bff', css: 'radial-gradient(circle at 30% 35%,#fff 0 9%,transparent 11%),radial-gradient(circle at 68% 62%,#ffe37a 0 11%,transparent 13%),#8f6be0', price: 70, added: 1.1 },
  { id: 'rainbow', name: 'Rainbow', c: '#ee6352', css: 'linear-gradient(#ee6352 0 20%,#f3a83b 0 40%,#5fb48a 0 60%,#3c9ad6 0 80%,#8658b8 0)', price: 90, added: 1.1 },
];

export const RINKS = [
  { id: 'local', name: 'Local Rink', price: 0, desc: 'Big windows, bunting and a friendly crowd.' },
  { id: 'square', name: 'Town Square', price: 140, desc: 'Outdoors at dusk, with snow, stalls and string lights.' },
  { id: 'reef', name: 'Coral Reef', price: 220, added: 1.1, desc: 'A rink at the bottom of the sea. The fish have front-row seats.' },
  { id: 'arena', name: 'Grand Arena', price: 300, desc: 'Spotlights, a full house and mint-green ice.' },
  { id: 'moon', name: 'Moon Base', price: 380, added: 1.1, float: 1.35, desc: 'Low gravity, so every jump goes higher. The locals are friendly.' },
];

// ---------- the dressing room ----------
// The first in each list is free and is what everyone starts with.
export const LIGHTS = [
  { id: 'bulbs', name: 'Warm Bulbs', price: 0, desc: 'The classic dressing-room glow.' },
  { id: 'disco', name: 'Colour Chase', price: 30, added: 1.1, desc: 'Coloured bulbs that chase each other round the mirror.' },
  { id: 'stars', name: 'Star Lights', price: 45, added: 1.1, desc: 'Gold stars that twinkle one by one.' },
  { id: 'flakes', name: 'Snowflake Lights', price: 45, added: 1.1, desc: 'Cool white snowflakes all the way round.' },
  { id: 'neon', name: 'Neon Tube', price: 75, added: 1.1, desc: 'One long pink tube with a soft glow.' },
];
export const FRAMES = [
  { id: 'classic', name: 'Golden Frame', price: 0, desc: 'Square, with rounded corners.', c: '#f0b32c', shape: 'round' },
  { id: 'arch', name: 'Silver Arch', price: 35, added: 1.1, desc: 'A tall arch, like a palace window.', c: '#c3cedb', shape: 'arch' },
  { id: 'oval', name: 'Rose Oval', price: 50, added: 1.1, desc: 'An oval mirror in rose pink.', c: '#ee8fae', shape: 'oval' },
  { id: 'kitty', name: 'Cat Mirror', price: 70, added: 1.1, desc: 'Black, with a pair of ears on top.', c: '#4b3f52', shape: 'round', ears: '#f4a0b8' },
];
export const WALLS = [
  { id: 'mint', name: 'Mint Stripes', price: 0, desc: 'Fresh green stripes over plum panels.', c: '#a9cfc0', c2: '#9cc5b5', panel: '#6d3a5b', rail: '#8a4d72', inset: '#5b2e4c' },
  { id: 'hearts', name: 'Pink Hearts', price: 30, added: 1.1, desc: 'Rows of hearts over cream panels.', c: '#f7c1cf', c2: '#ee93ab', panel: '#f8ead8', rail: '#ffffff', inset: '#ecd7bf', pat: 'hearts' },
  { id: 'night', name: 'Night Sky', price: 50, added: 1.1, desc: 'Deep blue, with stars that glow.', c: '#2c3568', c2: '#ffe08a', panel: '#1f2549', rail: '#5a63a8', inset: '#2a3160', pat: 'stars' },
  { id: 'alpine', name: 'Snowy Peaks', price: 65, added: 1.1, desc: 'A painted view of the mountains.', c: '#a8d8f0', c2: '#ffffff', panel: '#8a5a3c', rail: '#b27a4d', inset: '#754a30', pat: 'peaks' },
];
export const RUGS = [
  { id: 'cherry', name: 'Cherry Rug', price: 0, desc: 'Round and red, with a cream border.' },
  { id: 'flake', name: 'Snowflake Rug', price: 25, added: 1.1, desc: 'Ice blue, with a snowflake in the middle.' },
  { id: 'fluffy', name: 'Fluffy Cloud', price: 40, added: 1.1, desc: 'So soft you lose your toes in it.' },
  { id: 'rainbow', name: 'Rainbow Rug', price: 55, added: 1.1, desc: 'Six rings of colour.' },
];
export const PALS = [
  { id: 'none', name: 'Just Me', price: 0, desc: 'Nobody else in the dressing room.' },
  { id: 'kitten', name: 'Marmalade', price: 60, added: 1.1, desc: 'A ginger kitten with a very busy tail.' },
  { id: 'puppy', name: 'Biscuit', price: 60, added: 1.1, desc: 'A puppy who thinks you are the best skater in the world.' },
  { id: 'penguin', name: 'Pebble', price: 85, added: 1.1, desc: 'A small penguin, here to give advice.' },
];
// kind: [heading, list]
export const ROOM = { lights: ['Mirror lights', LIGHTS], frame: ['Mirror', FRAMES], walls: ['Walls', WALLS], rug: ['Rug', RUGS], pal: ['Company', PALS] };
export const LATEST = 1.1;                    // things added in this version wear a "New" tag until they are bought

export const byId = (list, id) => list.find((x) => x.id === id) || list[0];
// Everything with a price, by the save-file list it is kept in.
export const SHOP = { outfit: OUTFITS, hair: HAIR, hairCol: HAIRCOL, skates: SKATES, extra: EXTRAS, trail: TRAILS, trick: TRICKS, rink: RINKS, ...Object.fromEntries(Object.entries(ROOM).map(([k, v]) => [k, v[1]])) };
