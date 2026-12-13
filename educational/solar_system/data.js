// Solar System Explorer: bodies, facts, curriculum links, lessons and quiz.
// Figures are rounded from NASA's planetary fact sheets and mission pages (and ESA
// where it led a mission). Moon counts are those recognised as of 2025.

export const AU_KM = 149597870.7;
export const EARTH_RADIUS_KM = 6371;
export const EARTH_G = 9.81;

// Curriculum statements. KS2 and KS3 wording is from the national curriculum in
// England: science programmes of study (DfE, 2013). GCSE wording is from the AQA
// GCSE Physics specification (8463), section 4.8 Space physics.
export const CURRICULUM = {
  ks2Planets: {
    stage: 'KS2 · Year 5', topic: 'Earth and space',
    text: 'Describe the movement of the Earth, and other planets, relative to the Sun in the solar system.'
  },
  ks2Moon: {
    stage: 'KS2 · Year 5', topic: 'Earth and space',
    text: 'Describe the movement of the Moon relative to the Earth.'
  },
  ks2Spheres: {
    stage: 'KS2 · Year 5', topic: 'Earth and space',
    text: 'Describe the Sun, Earth and Moon as approximately spherical bodies.'
  },
  ks2DayNight: {
    stage: 'KS2 · Year 5', topic: 'Earth and space',
    text: 'Use the idea of the Earth’s rotation to explain day and night and the apparent movement of the sun across the sky.'
  },
  ks2Guidance: {
    stage: 'KS2 · Year 5', topic: 'Notes and guidance (non-statutory)',
    text: 'The Sun is a star at the centre of our solar system and it has eight planets. Pluto was reclassified as a dwarf planet in 2006. A moon is a celestial body that orbits a planet.'
  },
  ks3Weight: {
    stage: 'KS3', topic: 'Space physics',
    text: 'Gravity force, weight = mass × gravitational field strength (g), on Earth g = 10 N/kg, different on other stars and planets.'
  },
  ks3Stars: {
    stage: 'KS3', topic: 'Space physics',
    text: 'Our Sun as a star, other stars in our galaxy, other galaxies.'
  },
  ks3Seasons: {
    stage: 'KS3', topic: 'Space physics',
    text: 'The seasons and the Earth’s tilt, day length at different times of year, in different hemispheres.'
  },
  ks3LightYear: {
    stage: 'KS3', topic: 'Space physics',
    text: 'The light year as a unit of astronomical distance.'
  },
  gcseSolar: {
    stage: 'GCSE Physics', topic: 'AQA 4.8.1.1 Our solar system',
    text: 'Within our solar system there is one star, the Sun, plus the eight planets and the dwarf planets that orbit around the Sun. Natural satellites, the moons that orbit planets, are also part of the solar system.'
  },
  gcseNebula: {
    stage: 'GCSE Physics', topic: 'AQA 4.8.1.1 Our solar system',
    text: 'The Sun was formed from a cloud of dust and gas (nebula) pulled together by gravitational attraction.'
  },
  gcseLifeCycle: {
    stage: 'GCSE Physics', topic: 'AQA 4.8.1.2 The life cycle of a star',
    text: 'A star like the Sun spends most of its life as a main sequence star, then swells into a red giant before becoming a white dwarf.'
  },
  gcseOrbits: {
    stage: 'GCSE Physics', topic: 'AQA 4.8.1.3 Orbital motion, natural and artificial satellites',
    text: 'Gravity provides the force that allows planets and satellites (both natural and artificial) to maintain their circular orbits.'
  }
};

// JPL "Approximate positions of the planets" (Standish), table 1, valid 1800–2050.
// [a (AU), e, I (deg), L (deg), long. of perihelion (deg), long. of node (deg)] and rates per century.
const JPL = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus: [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255], [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418]],
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0]],
  mars: [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
  pluto: [[39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684], [-0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482]]
};

const jpl = (id) => ({ type: 'jpl', el: JPL[id][0], rate: JPL[id][1] });
// Simplified orbit: a (AU), e, i, node, argument of perihelion (deg), and a year of perihelion.
const kep = (a, e, i, node, peri, perihelionYear) => ({ type: 'kep', a, e, i, node, peri, perihelionYear });
// Moon orbit around its parent: semi-major axis (km), period (days), inclination to the parent's equator (deg).
const sat = (aKm, periodDays, incl = 0, phase = 0, retro = false) => ({ type: 'sat', aKm, periodDays, incl, phase, retro });

// pole: IAU north pole right ascension/declination (deg); spin: W0 + rate × days since J2000.
export const BODIES = [
  {
    id: 'sun', name: 'The Sun', short: 'Sun', kind: 'star', group: 'star', color: '#ffc857',
    type: 'Star (a yellow dwarf)',
    radiusKm: 695700, massEarth: 333000, gravity: 274,
    pole: [286.13, 63.87], spin: [84.176, 14.1844],
    stats: {
      day: 'About 25 Earth days at its equator and about 35 near its poles',
      temp: 'About 5,500 °C at the surface and about 15 million °C in the core',
      atmosphere: 'Mostly hydrogen (about 73%) and helium (about 25%)',
      age: 'About 4.6 billion years'
    },
    look: { kind: 'sun' },
    summary: 'The Sun is the star at the centre of our Solar System. It is a huge, glowing ball of hot gas, mostly hydrogen and helium, held together by its own gravity. Everything else in the Solar System – planets, dwarf planets, moons, asteroids and comets – travels around it.',
    facts: [
      'The Sun contains about 99.8% of all the mass in the Solar System.',
      'About 1.3 million Earths could fit inside it, and it is 109 times wider than Earth.',
      'In its core, nuclear fusion joins hydrogen together to make helium. Every second it turns about 4 million tonnes of matter into energy, which leaves the Sun as light and heat.',
      'Light from the Sun travels 150 million km to reach Earth, which takes about 8 minutes 20 seconds. You always see the Sun as it was 8 minutes ago.',
      'The Sun formed about 4.6 billion years ago from a huge cloud of gas and dust, called a nebula, that was pulled together by gravity.',
      'It is about halfway through its life. In about 5 billion years it will swell into a red giant, then shrink to a white dwarf.',
      'Sunspots are darker patches that are about 1,500 °C cooler than the surface around them.',
      'The Sun is just one of hundreds of billions of stars in our galaxy, the Milky Way. It takes about 230 million years to travel once around the centre of the galaxy.',
      'Never look straight at the Sun, even with sunglasses: it can damage your eyes permanently.'
    ],
    curriculum: ['ks3Stars', 'gcseSolar', 'gcseNebula', 'gcseLifeCycle', 'ks2Spheres'],
    tryThis: 'Make a shadow clock: push a stick into the ground on a sunny day and mark the end of its shadow every hour. The shadow moves because the Earth is spinning, not because the Sun is moving around us.',
    missions: 'SOHO (ESA and NASA, watching since 1995), Solar Dynamics Observatory, Solar Orbiter (ESA) and Parker Solar Probe, which in December 2024 passed just 6.1 million km from the Sun’s surface – the closest any spacecraft has been.'
  },

  // ---------------- Planets ----------------
  {
    id: 'mercury', name: 'Mercury', kind: 'planet', group: 'planets', parent: 'sun', color: '#b4aea6',
    type: 'Rocky (terrestrial) planet',
    radiusKm: 2439.7, massEarth: 0.055, gravity: 3.7, yearDays: 87.97, tilt: 0.03,
    orbit: jpl('mercury'), pole: [281.01, 61.42], spin: [329.5988, 6.1385108],
    stats: {
      day: 'Spins once every 59 Earth days; sunrise to sunrise takes 176 Earth days',
      temp: 'Up to 430 °C in the day, down to −180 °C at night',
      moons: 'None', atmosphere: 'Almost none – just a very thin “exosphere”'
    },
    look: { kind: 'rocky', base: ['#5f5953', '#a49d94'], craters: 260, seed: 11 },
    summary: 'Mercury is the smallest planet and the closest to the Sun. It is a rocky world covered in craters, only a little bigger than our Moon, and it races around the Sun faster than any other planet.',
    facts: [
      'A year on Mercury lasts just 88 Earth days – the shortest of any planet.',
      'Mercury is not the hottest planet, even though it is closest to the Sun. With almost no atmosphere to trap heat, its night side cools to about −180 °C.',
      'From one sunrise to the next takes 176 Earth days, so a single Mercury day lasts two Mercury years.',
      'Despite the heat, there is water ice hidden in deep craters near its poles, where sunlight never reaches.',
      'Mercury has a huge iron core that fills about 85% of the way from its centre to its surface.',
      'As the core cooled, the whole planet shrank slightly, wrinkling its surface into cliffs hundreds of kilometres long.',
      'The Caloris Basin is a giant impact crater about 1,550 km across.'
    ],
    curriculum: ['ks2Planets', 'gcseSolar', 'ks3Weight'],
    tryThis: 'Mercury never strays far from the Sun in our sky, so it is only seen low down just after sunset or just before sunrise. Check a sky guide for the best evenings and never look near the Sun itself.',
    missions: 'Mariner 10 (flybys, 1974–75), MESSENGER (in orbit 2011–2015) and BepiColombo (ESA and JAXA, launched 2018).'
  },
  {
    id: 'venus', name: 'Venus', kind: 'planet', group: 'planets', parent: 'sun', color: '#e9c98f',
    type: 'Rocky (terrestrial) planet',
    radiusKm: 6051.8, massEarth: 0.815, gravity: 8.87, yearDays: 224.7, tilt: 177.4,
    orbit: jpl('venus'), pole: [272.76, 67.16], spin: [160.20, -1.4813688],
    stats: {
      day: 'Spins once every 243 Earth days, backwards; sunrise to sunrise takes 117 Earth days',
      temp: 'About 465 °C, day and night',
      moons: 'None', atmosphere: 'About 96% carbon dioxide, with clouds of sulfuric acid'
    },
    look: { kind: 'venus', seed: 21 }, atmosphere: { color: '#ffe3a8', strength: 0.9 },
    summary: 'Venus is the second planet from the Sun and almost the same size as Earth, but it is a very different place. Thick clouds trap the Sun’s heat, making Venus the hottest planet in the Solar System.',
    facts: [
      'Venus is the hottest planet, at about 465 °C – hot enough to melt lead. Its thick carbon dioxide atmosphere traps heat in a runaway greenhouse effect.',
      'The air pressure on the surface is about 90 times Earth’s – like being nearly a kilometre deep in the ocean.',
      'Venus spins the opposite way to most planets, so there the Sun rises in the west and sets in the east.',
      'It spins so slowly that turning once (243 Earth days) takes longer than going around the Sun (225 Earth days).',
      'After the Moon, Venus is the brightest natural object in the night sky. It is often called the morning star or evening star, even though it is a planet.',
      'In 1970 the Soviet probe Venera 7 became the first spacecraft to send back information from the surface of another planet.',
      'Venus and Earth are sometimes called twins because they are so similar in size and mass.'
    ],
    curriculum: ['ks2Planets', 'gcseSolar', 'ks3Weight'],
    tryThis: 'Look for Venus as a dazzling “star” in the west after sunset or in the east before dawn. Through a small telescope it shows phases, just like the Moon. Never point binoculars or a telescope near the Sun.',
    missions: 'Venera and Vega landers (USSR), Magellan (radar map, 1990–94), Venus Express (ESA) and Akatsuki (JAXA).'
  },
  {
    id: 'earth', name: 'Earth', kind: 'planet', group: 'planets', parent: 'sun', color: '#5b9bf0',
    type: 'Rocky (terrestrial) planet',
    radiusKm: 6371, massEarth: 1, gravity: 9.81, yearDays: 365.256, tilt: 23.44,
    orbit: jpl('earth'), pole: [0, 90], spin: [190.147, 360.9856235],
    stats: {
      day: '23 h 56 min to spin once; 24 hours from one noon to the next',
      temp: 'About 15 °C on average', moons: '1 (the Moon)',
      atmosphere: '78% nitrogen, 21% oxygen'
    },
    look: { kind: 'earth' }, atmosphere: { color: '#6cb8ff', strength: 1.25 },
    summary: 'Earth is our home: the third planet from the Sun and the only place we know of with life. It is a rocky planet with liquid water on its surface, air we can breathe and a magnetic field that protects us from the solar wind.',
    facts: [
      'Earth spins on its axis once a day. As it turns, places move into the Sun’s light (day) and then round into shadow (night).',
      'The Sun seems to travel across the sky from east to west, but really it is the Earth spinning from west to east.',
      'Earth takes about 365¼ days to travel around the Sun. Those extra quarter days are why we add a leap day every four years.',
      'Earth’s axis is tilted by about 23.4°. The tilt, not our distance from the Sun, causes the seasons.',
      'Earth is actually closest to the Sun in early January, during the northern hemisphere’s winter.',
      'About 71% of Earth’s surface is covered in water.',
      'Earth is not a perfect sphere: it bulges a little at the equator, where it is about 43 km wider than it is from pole to pole.',
      'Earth races around the Sun at about 107,000 km/h.',
      'Gravity on Earth gives a gravitational field strength of about 9.8 N/kg, often rounded to 10 N/kg.'
    ],
    curriculum: ['ks2DayNight', 'ks2Spheres', 'ks2Planets', 'ks3Seasons', 'ks3Weight'],
    tryThis: 'In a dark room, shine a torch at a ball and turn the ball slowly: watch one spot move from day into night. Then tilt the ball and carry it around the torch to see how the tilt makes the seasons.',
    missions: 'Thousands of satellites watch the Earth, and astronauts live on the International Space Station.',
    extra: 'earth'
  },
  {
    id: 'mars', name: 'Mars', kind: 'planet', group: 'planets', parent: 'sun', color: '#e0703f',
    type: 'Rocky (terrestrial) planet',
    radiusKm: 3389.5, massEarth: 0.107, gravity: 3.71, yearDays: 686.98, tilt: 25.19,
    orbit: jpl('mars'), pole: [317.68, 52.89], spin: [176.049863, 350.891982443297],
    stats: {
      day: '24 h 37 min', temp: 'About −65 °C on average',
      moons: '2 (Phobos and Deimos)', atmosphere: 'Very thin – about 95% carbon dioxide'
    },
    look: { kind: 'mars', seed: 41 }, atmosphere: { color: '#ffb08a', strength: 0.45 },
    summary: 'Mars is the fourth planet from the Sun: a cold, dusty desert world. Its red colour comes from iron minerals in its rocks and dust that have rusted.',
    facts: [
      'Mars looks red because its surface is covered in iron oxide – rust.',
      'Olympus Mons on Mars is the biggest volcano in the Solar System. It is about 22 km high, about two and a half times the height of Mount Everest.',
      'Valles Marineris is a system of canyons about 4,000 km long – about ten times longer than the Grand Canyon.',
      'A day on Mars is only about 40 minutes longer than a day on Earth.',
      'Mars has seasons like Earth because its axis is tilted by a similar amount, but each season lasts about twice as long.',
      'Its polar ice caps are made of water ice and frozen carbon dioxide (dry ice).',
      'Long ago, rivers and lakes flowed on Mars. Rovers have found rocks that could only have formed in water.',
      'In 2021 NASA’s Ingenuity helicopter made the first powered, controlled flight on another planet.',
      'Dust storms on Mars can grow until they cover the whole planet.'
    ],
    curriculum: ['ks2Planets', 'gcseSolar', 'ks3Weight'],
    tryThis: 'When Mars is well placed, it looks like a bright orange-red “star”. Compare its colour with the stars around it.',
    missions: 'Viking landers (1976), Curiosity (since 2012), Perseverance with the Ingenuity helicopter (2021), Zhurong (China, 2021), and orbiters including Mars Express (ESA) and the ExoMars Trace Gas Orbiter (ESA and Roscosmos).'
  },
  {
    id: 'jupiter', name: 'Jupiter', kind: 'planet', group: 'planets', parent: 'sun', color: '#dcb991',
    type: 'Gas giant',
    radiusKm: 69911, massEarth: 317.8, gravity: 24.79, yearDays: 4332.6, tilt: 3.13,
    orbit: jpl('jupiter'), pole: [268.06, 64.50], spin: [284.95, 870.536],
    stats: {
      day: '9 h 56 min – the shortest day of any planet',
      temp: 'About −110 °C at the cloud tops',
      moons: '95 officially recognised', atmosphere: 'About 90% hydrogen and 10% helium'
    },
    gravityNote: 'at the cloud tops',
    look: { kind: 'jupiter', seed: 51 },
    rings: { inner: 1.72, outer: 1.81, kind: 'faint', color: '#b9a68c', opacity: 0.25 },
    summary: 'Jupiter is the biggest planet in the Solar System: a gas giant made mostly of hydrogen and helium, with no solid surface to stand on. It is more than twice as massive as all the other planets put together.',
    facts: [
      'More than 1,300 Earths could fit inside Jupiter.',
      'Jupiter spins faster than any other planet: its day lasts under 10 hours. The fast spin makes it bulge at the equator.',
      'The Great Red Spot is a giant storm, wider than Earth, that astronomers have watched for well over 150 years.',
      'The coloured stripes are bands of cloud blown around the planet by strong winds.',
      'Jupiter has faint rings made of dust. They were discovered by Voyager 1 in 1979.',
      'In 1610 Galileo Galilei discovered Jupiter’s four largest moons. Seeing moons go around another planet helped show that not everything in the sky orbits the Earth.',
      'Jupiter has the strongest magnetic field of any planet, and huge auroras glow at its poles.',
      'Gravity at Jupiter’s cloud tops is about two and a half times as strong as on Earth.'
    ],
    curriculum: ['ks2Planets', 'ks2Guidance', 'gcseSolar', 'ks3Weight'],
    tryThis: 'Rest a pair of binoculars on a wall and look at Jupiter. You may see up to four tiny dots in a line – the moons Galileo found. Look again the next night and they will have moved.',
    missions: 'Pioneer 10 and 11, Voyager 1 and 2, Galileo (in orbit 1995–2003), Juno (in orbit since 2016), Europa Clipper (NASA, due 2030) and Juice (ESA, due 2031).'
  },
  {
    id: 'saturn', name: 'Saturn', kind: 'planet', group: 'planets', parent: 'sun', color: '#e8d197',
    type: 'Gas giant',
    radiusKm: 58232, massEarth: 95.2, gravity: 10.44, yearDays: 10759, tilt: 26.73,
    orbit: jpl('saturn'), pole: [40.59, 83.54], spin: [38.90, 810.7939024],
    stats: {
      day: '10 h 34 min', temp: 'About −140 °C at the cloud tops',
      moons: '274 known', atmosphere: 'About 96% hydrogen and 3% helium'
    },
    gravityNote: 'at the cloud tops',
    look: { kind: 'saturn', seed: 61 },
    rings: { inner: 1.24, outer: 2.27, kind: 'saturn', opacity: 1 },
    summary: 'Saturn is the sixth planet from the Sun and the second largest. This gas giant is famous for its spectacular rings, made of countless pieces of ice and rock.',
    facts: [
      'Saturn’s main rings stretch about 280,000 km from edge to edge but in most places are only about 10 metres thick.',
      'The rings are made of chunks of water ice and rock, from specks of dust to lumps as big as a house.',
      'Saturn is the least dense planet. It is less dense than water, so in a big enough bath it would float!',
      'Saturn has more known moons than any other planet: 274 by 2025.',
      'A six-sided cloud pattern, called the hexagon, swirls around Saturn’s north pole. Each side is wider than Earth.',
      'Every 13 to 15 years the rings line up edge-on to Earth and almost vanish from view. This last happened in March 2025.',
      'The Cassini spacecraft orbited Saturn from 2004 to 2017, then dived into the planet on purpose.',
      'Saturn is the farthest planet you can easily see without a telescope.'
    ],
    curriculum: ['ks2Planets', 'gcseSolar', 'ks3Weight'],
    tryThis: 'Even a small telescope shows Saturn’s rings. Many astronomy societies run free public observing evenings.',
    missions: 'Pioneer 11, Voyager 1 and 2, and Cassini–Huygens (NASA, ESA and ASI, 2004–2017).'
  },
  {
    id: 'uranus', name: 'Uranus', kind: 'planet', group: 'planets', parent: 'sun', color: '#a5e4ea',
    type: 'Ice giant',
    radiusKm: 25362, massEarth: 14.54, gravity: 8.87, yearDays: 30688.5, tilt: 97.77,
    orbit: jpl('uranus'), pole: [257.31, -15.18], spin: [203.81, -501.1600928],
    stats: {
      day: '17 h 14 min (spinning backwards)', temp: 'About −195 °C at the cloud tops',
      moons: '29 known', atmosphere: 'Hydrogen, helium and a little methane'
    },
    gravityNote: 'at the cloud tops',
    look: { kind: 'uranus', seed: 71 }, atmosphere: { color: '#bff4ff', strength: 0.5 },
    rings: { inner: 1.64, outer: 2.0, kind: 'narrow', color: '#9aa3a8', opacity: 0.55 },
    summary: 'Uranus is the seventh planet from the Sun: an ice giant that spins on its side. Its blue-green colour comes from methane gas in its atmosphere.',
    facts: [
      'Uranus is tipped over by about 98°, so it rolls around the Sun on its side. A giant collision long ago may have knocked it over.',
      'Because of this tilt, each pole gets about 42 years of sunlight followed by 42 years of darkness.',
      'Uranus was the first planet discovered with a telescope. William Herschel spotted it in 1781 from his garden in Bath, England.',
      'Methane in its atmosphere absorbs red light, which gives Uranus its blue-green colour.',
      'It is called an ice giant because much of it is made of “icy” materials such as water, methane and ammonia, around a small rocky core.',
      'Uranus has 13 known rings, which are thin and dark.',
      'Its moons are named after characters from the works of William Shakespeare and Alexander Pope.',
      'Only one spacecraft has ever visited: Voyager 2 flew past in 1986.',
      'Uranus has the coldest atmosphere of any planet, dropping to about −224 °C.'
    ],
    curriculum: ['ks2Planets', 'gcseSolar', 'ks3Weight'],
    tryThis: 'From a very dark site, Uranus is just about visible to the naked eye as a faint dot. With binoculars and a star chart you can find it and see it move against the stars over a few weeks.',
    missions: 'Voyager 2 (flyby, 1986).'
  },
  {
    id: 'neptune', name: 'Neptune', kind: 'planet', group: 'planets', parent: 'sun', color: '#5b7ff0',
    type: 'Ice giant',
    radiusKm: 24622, massEarth: 17.15, gravity: 11.15, yearDays: 60195, tilt: 28.32,
    orbit: jpl('neptune'), pole: [299.36, 43.46], spin: [249.978, 541.1397757],
    stats: {
      day: '16 h 6 min', temp: 'About −200 °C at the cloud tops',
      moons: '16 known', atmosphere: 'Hydrogen, helium and methane'
    },
    gravityNote: 'at the cloud tops',
    look: { kind: 'neptune', seed: 81 }, atmosphere: { color: '#7fa6ff', strength: 0.55 },
    rings: { inner: 2.15, outer: 2.54, kind: 'narrow', color: '#8a8f9a', opacity: 0.35 },
    summary: 'Neptune is the eighth and farthest planet from the Sun: a dark, cold and very windy ice giant. It is the only planet you cannot see without a telescope.',
    facts: [
      'Neptune has the fastest winds in the Solar System, reaching more than 2,000 km/h.',
      'It was the first planet found using maths. Urbain Le Verrier in France and John Couch Adams in England used the wobbles in Uranus’s orbit to predict where it should be, and Johann Galle spotted it in 1846.',
      'A year on Neptune lasts about 165 Earth years. In 2011 it finished its first orbit since it was discovered.',
      'Sunlight at Neptune is about 900 times dimmer than on Earth.',
      'Voyager 2 is the only spacecraft to have visited. It flew past in 1989 and saw a huge storm called the Great Dark Spot.',
      'Like Uranus, Neptune gets its blue colour from methane in its atmosphere.',
      'Neptune has five main rings, which are faint and dark.'
    ],
    curriculum: ['ks2Planets', 'gcseSolar', 'ks3LightYear', 'ks3Weight'],
    tryThis: 'Use the live distance in this panel to work out how long a radio message to Neptune would take. Then imagine waiting that long for every reply!',
    missions: 'Voyager 2 (flyby, 1989).'
  },

  // ---------------- Moons ----------------
  {
    id: 'moon', name: 'The Moon', short: 'Moon', kind: 'moon', group: 'moons', parent: 'earth', color: '#cfcac2',
    type: 'Earth’s natural satellite',
    radiusKm: 1737.4, massEarth: 0.0123, gravity: 1.62, periodDays: 27.32,
    orbit: { type: 'luna', aKm: 384400 }, pole: [269.99, 66.54],
    stats: {
      day: 'Spins once every 27.3 days, so the same side always faces Earth',
      temp: 'Up to 127 °C in sunlight, down to −173 °C in the dark',
      atmosphere: 'Almost none'
    },
    look: { kind: 'moon', seed: 101 },
    summary: 'The Moon is Earth’s only natural satellite. It travels around the Earth about once a month. It does not make its own light: we see it because it reflects light from the Sun.',
    facts: [
      'The Moon orbits Earth once every 27.3 days. Because Earth is moving around the Sun at the same time, it takes 29.5 days to go from one new moon to the next.',
      'The Moon spins exactly once for every trip around the Earth, so the same side always faces us. This is called tidal locking.',
      'Half of the Moon is always lit by the Sun. Its phases happen because, as it orbits, we see different amounts of that sunlit half.',
      'The pull of the Moon’s gravity on Earth’s oceans causes the tides.',
      'Twelve astronauts walked on the Moon between 1969 and 1972 on NASA’s Apollo missions. Neil Armstrong was the first, in July 1969.',
      'The dark patches are called maria (Latin for “seas”). They are huge plains of old lava, not water.',
      'The Moon probably formed about 4.5 billion years ago from rubble thrown out when a Mars-sized object crashed into the young Earth.',
      'The Moon is slowly drifting away from Earth, by about 3.8 cm a year.',
      'Gravity on the Moon is about one-sixth of Earth’s, so you could jump about six times higher.'
    ],
    curriculum: ['ks2Moon', 'ks2Spheres', 'gcseOrbits', 'ks3Weight'],
    tryThis: 'Keep a Moon diary: on every clear evening for a month, draw the shape of the Moon and write the date. Can you name the phases?',
    missions: 'Luna (USSR), Apollo (USA), Chang’e (China), Chandrayaan (India) and NASA’s Artemis programme with its partners.',
    extra: 'moon'
  },
  {
    id: 'phobos', name: 'Phobos', kind: 'moon', group: 'moons', parent: 'mars', color: '#9b8f86',
    type: 'Moon of Mars', radiusKm: 11.1, gravity: 0.0057, periodDays: 0.31891, shape: [1.17, 0.82, 1.03],
    orbit: sat(9376, 0.31891, 1.1, 40),
    stats: { day: 'Always shows the same face to Mars' },
    look: { kind: 'rocky', base: ['#3f3934', '#7d736a'], craters: 60, seed: 111 },
    summary: 'Phobos is the larger of Mars’s two small moons: a lumpy, potato-shaped rock about 22 km across. Its name means “fear” in Greek.',
    facts: [
      'Phobos orbits only about 6,000 km above the surface of Mars – closer to its planet than any other moon in the Solar System.',
      'It goes around Mars three times a day, every 7 hours 39 minutes, so from Mars it rises in the west and sets in the east.',
      'Phobos is slowly spiralling inwards. In about 50 million years it may break up into a ring or crash into Mars.',
      'Its biggest crater, Stickney, is about 9 km wide – almost half the width of the whole moon.',
      'The American astronomer Asaph Hall discovered Phobos and Deimos in 1877.'
    ],
    curriculum: ['gcseSolar', 'gcseOrbits'],
    missions: 'JAXA’s Martian Moons eXploration (MMX) mission plans to bring a sample of Phobos back to Earth.'
  },
  {
    id: 'deimos', name: 'Deimos', kind: 'moon', group: 'moons', parent: 'mars', color: '#a99c90',
    type: 'Moon of Mars', radiusKm: 6.2, gravity: 0.003, periodDays: 1.26244, shape: [1.21, 0.84, 0.98],
    orbit: sat(23463, 1.26244, 0.9, 200),
    stats: { day: 'Always shows the same face to Mars' },
    look: { kind: 'rocky', base: ['#5a524b', '#94897e'], craters: 25, seed: 121, smooth: true },
    summary: 'Deimos is the smaller and more distant of Mars’s two moons, only about 12 km across. Its name means “dread” in Greek.',
    facts: [
      'Deimos takes about 30 hours to orbit Mars.',
      'A thick layer of loose dust covers its surface and fills in many of its craters, making it look smoother than Phobos.',
      'Seen from the surface of Mars, Deimos would look like a bright star rather than a moon.',
      'Like Phobos, it may be a captured asteroid, or rubble thrown up when something hit Mars.'
    ],
    curriculum: ['gcseSolar', 'gcseOrbits']
  },
  {
    id: 'io', name: 'Io', kind: 'moon', group: 'moons', parent: 'jupiter', color: '#e8d36c',
    type: 'Moon of Jupiter (Galilean moon)', radiusKm: 1821.6, gravity: 1.80, periodDays: 1.769,
    orbit: sat(421700, 1.769138, 0.05, 10),
    stats: { temp: 'About −130 °C, but lava can reach over 1,200 °C' },
    look: { kind: 'io', seed: 131 },
    summary: 'Io is the closest of Jupiter’s four large moons and the most volcanically active world in the Solar System.',
    facts: [
      'Io has around 400 active volcanoes. Some blast plumes of sulfur hundreds of kilometres into space.',
      'Its yellow, orange, red and white colours come from sulfur and sulfur compounds.',
      'Jupiter’s gravity squeezes and stretches Io as it orbits, heating its insides. This is called tidal heating.',
      'Io is slightly bigger than our Moon.',
      'It is one of the four moons Galileo discovered in 1610.'
    ],
    curriculum: ['ks2Guidance', 'gcseSolar'],
    missions: 'Galileo and Juno have both flown close to Io.'
  },
  {
    id: 'europa', name: 'Europa', kind: 'moon', group: 'moons', parent: 'jupiter', color: '#e7dccb',
    type: 'Moon of Jupiter (Galilean moon)', radiusKm: 1560.8, gravity: 1.31, periodDays: 3.551,
    orbit: sat(671034, 3.551181, 0.47, 95),
    stats: { temp: 'About −160 °C at the equator, colder at the poles' },
    look: { kind: 'europa', seed: 141 },
    summary: 'Europa is a moon of Jupiter covered by a smooth shell of ice. Underneath, scientists think there is a deep ocean of salty water.',
    facts: [
      'Europa’s hidden ocean may hold about twice as much water as all of Earth’s oceans put together.',
      'Because it has liquid water, energy and the right chemicals, Europa is one of the most promising places to look for life beyond Earth.',
      'The reddish-brown lines criss-crossing its surface are cracks and ridges in the ice.',
      'Europa is slightly smaller than our Moon.',
      'NASA’s Europa Clipper spacecraft launched in 2024 and is due to arrive at Jupiter in 2030.'
    ],
    curriculum: ['ks2Guidance', 'gcseSolar'],
    missions: 'Galileo (1995–2003), Europa Clipper (due 2030) and Juice (ESA, which will make two flybys).'
  },
  {
    id: 'ganymede', name: 'Ganymede', kind: 'moon', group: 'moons', parent: 'jupiter', color: '#b8ad9e',
    type: 'Moon of Jupiter (Galilean moon)', radiusKm: 2634.1, gravity: 1.43, periodDays: 7.155,
    orbit: sat(1070412, 7.154553, 0.2, 230),
    look: { kind: 'ganymede', seed: 151 },
    summary: 'Ganymede is the largest moon in the Solar System – even bigger than the planet Mercury.',
    facts: [
      'Ganymede is about 5,268 km across, wider than Mercury (4,879 km).',
      'It is the only moon known to have its own magnetic field, which makes auroras glow around its poles.',
      'It probably has a salty ocean buried deep beneath its icy crust.',
      'Its surface is a patchwork of old, dark, cratered areas and younger, lighter areas covered in grooves.',
      'ESA’s Juice spacecraft is due to go into orbit around Ganymede in 2034 – the first spacecraft ever to orbit a moon other than our own.'
    ],
    curriculum: ['ks2Guidance', 'gcseSolar'],
    missions: 'Galileo, Juno and ESA’s Juice (launched 2023).'
  },
  {
    id: 'callisto', name: 'Callisto', kind: 'moon', group: 'moons', parent: 'jupiter', color: '#8a7f73',
    type: 'Moon of Jupiter (Galilean moon)', radiusKm: 2410.3, gravity: 1.24, periodDays: 16.689,
    orbit: sat(1882709, 16.689018, 0.19, 300),
    look: { kind: 'callisto', seed: 161 },
    summary: 'Callisto is Jupiter’s second-largest moon and the third-largest moon in the Solar System. Its ancient surface is covered in craters.',
    facts: [
      'Callisto is one of the most heavily cratered objects in the Solar System.',
      'Its surface is thought to be about 4 billion years old, and has hardly changed since.',
      'Callisto is almost exactly the same size as Mercury, but has only about a third of its mass.',
      'There may be an ocean hidden deep below its surface.',
      'Its largest impact feature, Valhalla, is a set of rings about 3,800 km across.'
    ],
    curriculum: ['ks2Guidance', 'gcseSolar']
  },
  {
    id: 'mimas', name: 'Mimas', kind: 'moon', group: 'moons', parent: 'saturn', color: '#c9c6c1',
    type: 'Moon of Saturn', radiusKm: 198.2, gravity: 0.064, periodDays: 0.942,
    orbit: sat(185539, 0.942422, 1.57, 15),
    look: { kind: 'icy', base: ['#8f8c88', '#d6d3cf'], craters: 140, bigCrater: true, seed: 171 },
    summary: 'Mimas is the smallest of Saturn’s round moons, about 400 km across, with one enormous crater.',
    facts: [
      'Herschel crater is about 130 km wide – roughly a third of the width of Mimas itself.',
      'The impact that made Herschel crater nearly broke Mimas apart.',
      'William Herschel discovered Mimas in 1789, and its giant crater is named after him.',
      'Studies of the way Mimas wobbles suggest it may hide a young ocean under its icy shell.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'enceladus', name: 'Enceladus', kind: 'moon', group: 'moons', parent: 'saturn', color: '#f2f6f8',
    type: 'Moon of Saturn', radiusKm: 252.1, gravity: 0.11, periodDays: 1.370,
    orbit: sat(237948, 1.370218, 0.01, 120),
    stats: { temp: 'About −198 °C' },
    look: { kind: 'enceladus', seed: 181 },
    summary: 'Enceladus is a small, icy moon of Saturn, only about 500 km across, that sprays water into space.',
    facts: [
      'Geysers near its south pole blast jets of water vapour and ice into space from an ocean under the ice.',
      'The spray from Enceladus feeds Saturn’s wide, faint E ring.',
      'Its fresh ice makes Enceladus one of the most reflective objects in the Solar System: it bounces back almost all the sunlight that hits it.',
      'The Cassini spacecraft flew through the plumes and found salts and the chemical building blocks of life, making Enceladus a top place to search for life.',
      'The geysers come from four long cracks nicknamed “tiger stripes”.'
    ],
    curriculum: ['gcseSolar'],
    missions: 'Cassini (2004–2017).'
  },
  {
    id: 'tethys', name: 'Tethys', kind: 'moon', group: 'moons', parent: 'saturn', color: '#dcd8d2',
    type: 'Moon of Saturn', radiusKm: 531.1, gravity: 0.15, periodDays: 1.888,
    orbit: sat(294619, 1.887802, 1.12, 260),
    look: { kind: 'icy', base: ['#a29f9b', '#e2dfdb'], craters: 160, seed: 191 },
    summary: 'Tethys is a mid-sized moon of Saturn made almost entirely of water ice.',
    facts: [
      'A huge canyon, Ithaca Chasma, runs about 2,000 km across its surface – three-quarters of the way around the moon.',
      'Its biggest crater, Odysseus, is about 450 km across.',
      'Tethys is so icy that it is less dense than most other moons.',
      'Giovanni Cassini discovered it in 1684.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'dione', name: 'Dione', kind: 'moon', group: 'moons', parent: 'saturn', color: '#cfccc7',
    type: 'Moon of Saturn', radiusKm: 561.4, gravity: 0.23, periodDays: 2.737,
    orbit: sat(377396, 2.736915, 0.02, 75),
    look: { kind: 'icy', base: ['#7f7c78', '#d1cec9'], craters: 170, streaks: true, seed: 201 },
    summary: 'Dione is a moon of Saturn made of ice and rock, crossed by bright cliffs of ice.',
    facts: [
      'Bright streaks on one side of Dione turned out to be ice cliffs hundreds of kilometres long.',
      'Dione shares its orbit with two tiny moons, Helene and Polydeuces.',
      'Giovanni Cassini discovered Dione in 1684.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'rhea', name: 'Rhea', kind: 'moon', group: 'moons', parent: 'saturn', color: '#c4c0ba',
    type: 'Moon of Saturn', radiusKm: 763.8, gravity: 0.26, periodDays: 4.518,
    orbit: sat(527108, 4.518212, 0.35, 330),
    look: { kind: 'icy', base: ['#77736e', '#cbc7c1'], craters: 220, seed: 211 },
    summary: 'Rhea is Saturn’s second-largest moon: a cold, heavily cratered ball of ice and rock.',
    facts: [
      'Rhea is about 1,527 km across.',
      'It is made of about three-quarters ice and one-quarter rock.',
      'Giovanni Cassini discovered Rhea in 1672.',
      'Its surface temperature drops to around −220 °C in the shade.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'titan', name: 'Titan', kind: 'moon', group: 'moons', parent: 'saturn', color: '#e0a64e',
    type: 'Moon of Saturn', radiusKm: 2574.7, gravity: 1.35, periodDays: 15.945,
    orbit: sat(1221870, 15.945, 0.35, 160),
    stats: { temp: 'About −179 °C', atmosphere: 'Thick: about 95% nitrogen, 5% methane' },
    look: { kind: 'titan', seed: 221 }, atmosphere: { color: '#ffb35c', strength: 1.1 },
    summary: 'Titan is Saturn’s largest moon and the second-largest moon in the Solar System. It is the only moon with a thick atmosphere, and the only place apart from Earth known to have liquid on its surface.',
    facts: [
      'Titan’s atmosphere is mostly nitrogen, like Earth’s, and it is thicker than ours: the pressure on the ground is about 1.5 times Earth’s.',
      'It is so cold, about −179 °C, that its lakes and seas are made of liquid methane and ethane, not water.',
      'It rains methane on Titan, filling rivers, lakes and seas in a cycle a bit like Earth’s water cycle.',
      'In 2005 ESA’s Huygens probe landed on Titan – the most distant landing ever made.',
      'Titan is bigger than the planet Mercury.',
      'An orange haze hides the surface from ordinary cameras.',
      'NASA plans to send Dragonfly, a flying robot rotorcraft, to explore Titan in the 2030s.'
    ],
    curriculum: ['gcseSolar'],
    missions: 'Cassini–Huygens (Huygens landed in January 2005) and NASA’s planned Dragonfly.'
  },
  {
    id: 'iapetus', name: 'Iapetus', kind: 'moon', group: 'moons', parent: 'saturn', color: '#a79c8e',
    type: 'Moon of Saturn', radiusKm: 734.5, gravity: 0.22, periodDays: 79.32,
    orbit: sat(3560820, 79.3215, 15.47, 210),
    look: { kind: 'iapetus', seed: 231 },
    summary: 'Iapetus is Saturn’s third-largest moon, famous for being two-toned: one side is dark and the other bright.',
    facts: [
      'One side of Iapetus is as dark as coal and the other is as bright as snow.',
      'Giovanni Cassini discovered it in 1671 and noticed he could only see it on one side of Saturn. The reason: its dark side faced Earth when it was on the other side.',
      'A ridge of mountains up to about 20 km high runs along part of its equator, giving it a walnut-like look.',
      'Iapetus orbits far from Saturn and takes 79 days to go around once.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'miranda', name: 'Miranda', kind: 'moon', group: 'moons', parent: 'uranus', color: '#bdbab6',
    type: 'Moon of Uranus', radiusKm: 235.8, gravity: 0.079, periodDays: 1.413,
    orbit: sat(129390, 1.413479, 4.34, 20),
    look: { kind: 'miranda', seed: 241 },
    summary: 'Miranda is the smallest of Uranus’s five large moons and looks as if it has been patched together.',
    facts: [
      'Miranda’s surface is a jumble of grooves, ridges and canyons.',
      'Its cliff Verona Rupes is estimated to be up to 20 km high, which could make it the tallest cliff known in the Solar System.',
      'It is named after the daughter of Prospero in Shakespeare’s play The Tempest.',
      'Gerard Kuiper discovered Miranda in 1948.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'ariel', name: 'Ariel', kind: 'moon', group: 'moons', parent: 'uranus', color: '#c9c6c2',
    type: 'Moon of Uranus', radiusKm: 578.9, gravity: 0.27, periodDays: 2.520,
    orbit: sat(191020, 2.520379, 0.04, 140),
    look: { kind: 'icy', base: ['#8d8a87', '#d5d2ce'], craters: 90, seed: 251 },
    summary: 'Ariel is the brightest of Uranus’s large moons, with valleys and canyons cutting across its icy surface.',
    facts: [
      'Ariel may have the youngest surface of Uranus’s large moons, with fewer big craters.',
      'The English astronomer William Lassell discovered Ariel in 1851.',
      'It is named after a spirit in Shakespeare’s The Tempest.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'umbriel', name: 'Umbriel', kind: 'moon', group: 'moons', parent: 'uranus', color: '#7b7772',
    type: 'Moon of Uranus', radiusKm: 584.7, gravity: 0.2, periodDays: 4.144,
    orbit: sat(266300, 4.144177, 0.13, 250),
    look: { kind: 'icy', base: ['#4a4744', '#7f7b76'], craters: 150, brightRing: true, seed: 261 },
    summary: 'Umbriel is the darkest of Uranus’s large moons.',
    facts: [
      'Umbriel’s surface is old and covered in craters.',
      'A bright ring on the floor of Wunda crater stands out against its dark surface; scientists nicknamed it the “fluorescent Cheerio”.',
      'William Lassell discovered Umbriel in 1851, along with Ariel.',
      'It is named after a character in a poem by Alexander Pope.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'titania', name: 'Titania', kind: 'moon', group: 'moons', parent: 'uranus', color: '#bdb6ad',
    type: 'Moon of Uranus', radiusKm: 788.4, gravity: 0.37, periodDays: 8.706,
    orbit: sat(435910, 8.705872, 0.08, 10),
    look: { kind: 'icy', base: ['#77716a', '#c3bcb2'], craters: 150, seed: 271 },
    summary: 'Titania is the largest moon of Uranus, about 1,577 km across.',
    facts: [
      'Titania is the eighth-largest moon in the Solar System.',
      'Huge canyons up to about 1,500 km long cross its surface.',
      'William Herschel discovered Titania in 1787, six years after he discovered Uranus.',
      'It is named after the queen of the fairies in Shakespeare’s A Midsummer Night’s Dream.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'oberon', name: 'Oberon', kind: 'moon', group: 'moons', parent: 'uranus', color: '#a89f95',
    type: 'Moon of Uranus', radiusKm: 761.4, gravity: 0.35, periodDays: 13.463,
    orbit: sat(583520, 13.463239, 0.07, 190),
    look: { kind: 'icy', base: ['#625b54', '#ada397'], craters: 200, seed: 281 },
    summary: 'Oberon is the outermost of Uranus’s large moons and the second largest.',
    facts: [
      'Oberon’s old surface is covered in craters, some with dark floors.',
      'William Herschel discovered Oberon on the same night as Titania, in January 1787.',
      'It is named after the king of the fairies in Shakespeare’s A Midsummer Night’s Dream.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'triton', name: 'Triton', kind: 'moon', group: 'moons', parent: 'neptune', color: '#dcc7bb',
    type: 'Moon of Neptune', radiusKm: 1353.4, gravity: 0.78, periodDays: 5.877,
    orbit: sat(354759, 5.876854, 23, 60, true),
    stats: { temp: 'About −235 °C' },
    look: { kind: 'triton', seed: 291 },
    summary: 'Triton is Neptune’s largest moon and one of the coldest places ever measured, at about −235 °C.',
    facts: [
      'Triton orbits Neptune backwards, in the opposite direction to the way Neptune spins. It is the only large moon to do this.',
      'Its backwards orbit suggests Triton was once a dwarf planet from the Kuiper Belt that Neptune captured.',
      'Voyager 2 saw geysers on Triton shooting nitrogen gas and dark dust about 8 km high.',
      'Triton is slowly spiralling closer to Neptune. Billions of years from now it may be torn apart to form a ring.',
      'William Lassell discovered Triton in 1846, just 17 days after Neptune itself was found.'
    ],
    curriculum: ['gcseSolar'],
    missions: 'Voyager 2 (1989).'
  },

  // ---------------- Dwarf planets ----------------
  {
    id: 'ceres', name: 'Ceres', kind: 'dwarf', group: 'dwarfs', parent: 'sun', color: '#aaa69f',
    type: 'Dwarf planet (in the asteroid belt)',
    radiusKm: 469.7, massEarth: 0.00016, gravity: 0.28, yearDays: 1680, tilt: 4,
    orbit: kep(2.7675, 0.0785, 10.59, 80.31, 73.60, 2022.93), spin: [170, 952.15],
    stats: { day: '9 h 4 min', temp: 'About −105 °C', moons: 'None' },
    look: { kind: 'ceres', seed: 301 },
    summary: 'Ceres is the largest object in the asteroid belt between Mars and Jupiter, and the only dwarf planet in the inner Solar System.',
    facts: [
      'Giuseppe Piazzi discovered Ceres in 1801. It was the first asteroid ever found and was called a planet for about 50 years.',
      'Ceres became a dwarf planet in 2006, when astronomers agreed new definitions for planets.',
      'Ceres makes up about a quarter of the mass of the whole asteroid belt.',
      'It is about 940 km across – roughly the distance from Land’s End to John o’ Groats in a straight line.',
      'NASA’s Dawn spacecraft orbited Ceres from 2015 to 2018 and found that its famous bright spots are salts left behind by salty water from below.'
    ],
    curriculum: ['gcseSolar', 'ks2Guidance'],
    missions: 'Dawn (NASA, in orbit 2015–2018).'
  },
  {
    id: 'pluto', name: 'Pluto', kind: 'dwarf', group: 'dwarfs', parent: 'sun', color: '#d9b99b',
    type: 'Dwarf planet (in the Kuiper Belt)',
    radiusKm: 1188.3, massEarth: 0.0022, gravity: 0.62, yearDays: 90560, tilt: 122.5,
    orbit: jpl('pluto'), pole: [132.99, -6.16], spin: [302.695, -56.3625225],
    stats: {
      day: '6 days 9 hours (spinning backwards)', temp: 'About −230 °C',
      moons: '5 (Charon, Nix, Hydra, Kerberos and Styx)',
      atmosphere: 'Very thin: nitrogen, methane and carbon monoxide'
    },
    look: { kind: 'pluto', seed: 311 },
    summary: 'Pluto is a dwarf planet in the Kuiper Belt, beyond Neptune. It was called the ninth planet from its discovery in 1930 until 2006, when astronomers reclassified it as a dwarf planet.',
    facts: [
      'Clyde Tombaugh discovered Pluto in 1930 at Lowell Observatory in Arizona.',
      'The name Pluto was suggested by Venetia Burney, an 11-year-old girl from Oxford, England.',
      'In 2006 the International Astronomical Union decided that a planet must have cleared the area around its orbit of other objects. Pluto shares its neighbourhood with many Kuiper Belt objects, so it became a dwarf planet.',
      'Pluto is smaller than our Moon: about 2,377 km across.',
      'NASA’s New Horizons spacecraft flew past in July 2015 and found a huge heart-shaped plain of nitrogen ice, now called Tombaugh Regio.',
      'Pluto’s orbit is stretched and tilted. For 20 years of each orbit – most recently from 1979 to 1999 – it is closer to the Sun than Neptune is.',
      'A year on Pluto lasts 248 Earth years, so it has not completed a single orbit since it was discovered.',
      'Pluto and its moon Charon are so close in size that they both circle a point in space between them.'
    ],
    curriculum: ['ks2Guidance', 'gcseSolar', 'ks3Weight'],
    missions: 'New Horizons (NASA, flyby in July 2015).'
  },
  {
    id: 'charon', name: 'Charon', kind: 'moon', group: 'moons', parent: 'pluto', color: '#a49e98',
    type: 'Moon of Pluto', radiusKm: 606, gravity: 0.29, periodDays: 6.387,
    orbit: sat(19591, 6.3872, 0, 100),
    look: { kind: 'charon', seed: 321 },
    summary: 'Charon is Pluto’s largest moon. It is about half as wide as Pluto, making it the biggest moon compared with the body it orbits.',
    facts: [
      'Pluto and Charon always show the same face to each other: they are both tidally locked.',
      'A reddish patch at Charon’s north pole was nicknamed Mordor Macula by the New Horizons team.',
      'James Christy discovered Charon in 1978.',
      'Charon is about 1,212 km across.'
    ],
    curriculum: ['gcseSolar']
  },
  {
    id: 'eris', name: 'Eris', kind: 'dwarf', group: 'dwarfs', parent: 'sun', color: '#e6e4e0',
    type: 'Dwarf planet (scattered disc)',
    radiusKm: 1163, massEarth: 0.0028, gravity: 0.82, yearDays: 204000, tilt: 78,
    orbit: kep(67.86, 0.4407, 44.04, 35.95, 151.6, 2257.5), spin: [0, 22.8],
    stats: { day: 'About 15.8 Earth days', temp: 'About −240 °C', moons: '1 (Dysnomia)' },
    look: { kind: 'plain', base: ['#cfcdc9', '#f2f1ee'], seed: 331 },
    summary: 'Eris is one of the largest dwarf planets: almost exactly the same size as Pluto, but about 27% more massive. It travels on a long, steeply tilted orbit far beyond Neptune.',
    facts: [
      'Eris was discovered in 2005 by Mike Brown, Chad Trujillo and David Rabinowitz.',
      'Its discovery started the debate that led astronomers to define the word “planet” in 2006, which made Pluto a dwarf planet.',
      'Fittingly, it is named after the Greek goddess of strife and discord.',
      'Eris is now almost 100 times farther from the Sun than Earth is. One orbit takes about 559 years.',
      'Its surface is one of the brightest in the Solar System, probably coated in frozen methane.'
    ],
    curriculum: ['gcseSolar', 'ks2Guidance']
  },
  {
    id: 'haumea', name: 'Haumea', kind: 'dwarf', group: 'dwarfs', parent: 'sun', color: '#dcdfe2',
    type: 'Dwarf planet (in the Kuiper Belt)',
    radiusKm: 798, yearDays: 103400, tilt: 30, shape: [1.31, 0.67, 1.05],
    orbit: kep(43.12, 0.195, 28.2, 122.2, 239.0, 2133), spin: [0, 2215],
    stats: { day: '3 h 55 min', temp: 'About −240 °C', moons: '2 (Hiʻiaka and Namaka)' },
    look: { kind: 'plain', base: ['#c9ccd0', '#f1f3f5'], redSpot: true, seed: 341 },
    rings: { inner: 2.8, outer: 2.95, kind: 'narrow', color: '#9aa0a8', opacity: 0.5 },
    summary: 'Haumea is a dwarf planet in the Kuiper Belt shaped like a squashed egg, because it spins so quickly.',
    facts: [
      'Haumea spins once every 3.9 hours – one of the fastest-spinning large objects in the Solar System.',
      'The fast spin has stretched it into an oval about twice as long as it is thick.',
      'In 2017 astronomers discovered that Haumea has a ring.',
      'It is named after the Hawaiian goddess of childbirth and fertility, and its two moons after her daughters.',
      'Its surface is covered in crystalline water ice.'
    ],
    curriculum: ['gcseSolar', 'ks2Guidance']
  },
  {
    id: 'makemake', name: 'Makemake', kind: 'dwarf', group: 'dwarfs', parent: 'sun', color: '#cf9a7b',
    type: 'Dwarf planet (in the Kuiper Belt)',
    radiusKm: 715, yearDays: 111800, tilt: 30,
    orbit: kep(45.43, 0.161, 28.98, 79.6, 294.8, 2186), spin: [0, 379],
    stats: { day: 'About 22.8 hours', temp: 'About −240 °C', moons: '1 (nicknamed MK2)' },
    look: { kind: 'plain', base: ['#9a6247', '#d6a184'], seed: 351 },
    summary: 'Makemake is a dwarf planet in the Kuiper Belt and, after Pluto, the brightest object there.',
    facts: [
      'Makemake was discovered in 2005, shortly after Easter, so the team nicknamed it “Easterbunny”.',
      'It is named after Makemake, the creator god of the Rapa Nui people of Easter Island.',
      'Its reddish-brown surface is covered in frozen methane and ethane.',
      'The Hubble Space Telescope found a small moon around it in 2016.'
    ],
    curriculum: ['gcseSolar', 'ks2Guidance']
  },

  // ---------------- Small bodies and regions ----------------
  {
    id: 'asteroid-belt', name: 'The asteroid belt', short: 'Asteroid belt', kind: 'region', group: 'small', parent: 'sun', color: '#b3a58f',
    type: 'Region of rocky asteroids between Mars and Jupiter',
    region: { inner: 2.1, outer: 3.3, labelAU: 2.75, labelAngle: 300 },
    stats: { distance: 'About 2.2 to 3.2 AU from the Sun (330 to 480 million km)' },
    summary: 'The asteroid belt is a wide ring between Mars and Jupiter containing millions of rocky objects called asteroids, left over from when the planets formed.',
    facts: [
      'More than 1.3 million asteroids are known, and most of them orbit in the main belt.',
      'Unlike in films, asteroids are very spread out – usually hundreds of thousands of kilometres apart – so spacecraft can fly straight through.',
      'All the asteroids added together have less mass than our Moon: about 3% of it.',
      'Jupiter’s strong gravity stopped these rocks from clumping together to form a planet.',
      'Thousands of “Trojan” asteroids share Jupiter’s orbit, gathered in two groups 60° ahead of and behind the planet. They are shown here too. NASA’s Lucy spacecraft is on its way to visit them.',
      'In 2022 NASA’s DART spacecraft crashed into a small asteroid called Dimorphos and changed its orbit – the first test of a way to defend Earth from asteroids.'
    ],
    curriculum: ['gcseSolar'],
    missions: 'Dawn (Vesta and Ceres), Lucy (Trojan asteroids), plus asteroid sample-return missions Hayabusa2 (JAXA) and OSIRIS-REx (NASA).'
  },
  {
    id: 'vesta', name: 'Vesta', kind: 'small', group: 'small', parent: 'sun', color: '#bdae98',
    type: 'Asteroid (the second-largest in the belt)',
    radiusKm: 262.7, gravity: 0.25, yearDays: 1325, tilt: 29, shape: [1.08, 0.85, 1.06],
    orbit: kep(2.3615, 0.0887, 7.14, 103.85, 151.2, 2025.4), spin: [0, 1617.3],
    stats: { day: '5 h 20 min' },
    look: { kind: 'rocky', base: ['#6d6256', '#b3a691'], craters: 90, seed: 361 },
    summary: 'Vesta is the second-largest object in the asteroid belt, about 525 km across, and the brightest asteroid seen from Earth.',
    facts: [
      'Vesta is sometimes bright enough to see with the naked eye from a dark place.',
      'A giant crater, Rheasilvia, covers much of its south pole. Its central peak is about 22 km high – one of the tallest mountains in the Solar System.',
      'Pieces knocked off Vesta by impacts have landed on Earth as meteorites.',
      'NASA’s Dawn spacecraft orbited Vesta in 2011–2012 before travelling on to Ceres.'
    ],
    curriculum: ['gcseSolar'],
    missions: 'Dawn (NASA, in orbit 2011–2012).'
  },
  {
    id: 'halley', name: 'Halley’s Comet', short: 'Halley', kind: 'comet', group: 'small', parent: 'sun', color: '#9fdcff',
    type: 'Comet (short-period)',
    radiusKm: 5.5, yearDays: 27510, shape: [1.4, 0.75, 0.9],
    orbit: kep(17.834, 0.96714, 162.26, 58.42, 111.33, 1986.11), spin: [0, 162],
    stats: { day: 'About 2.2 to 7.4 days (it tumbles)', size: 'Nucleus about 15 km × 8 km' },
    look: { kind: 'plain', base: ['#1d1b1a', '#3a3633'], seed: 371 },
    summary: 'Halley’s Comet is the most famous comet. It comes back to the inner Solar System about every 76 years, and it is the only short-period comet that can regularly be seen with the naked eye.',
    facts: [
      'A comet is a “dirty snowball” of ice, dust and rock. Near the Sun its ice turns to gas, making a glowing head (the coma) and tails that always point away from the Sun.',
      'The English astronomer Edmond Halley worked out that comets seen in 1531, 1607 and 1682 were the same object. He predicted it would return in 1758, and it did, after his death.',
      'Halley’s Comet appears on the Bayeux Tapestry, which shows its visit in 1066 before the Battle of Hastings.',
      'It was last near the Sun in 1986 and will be back in 2061. Set the date to 2061 to watch it grow its tails.',
      'In 1986 ESA’s Giotto spacecraft flew within 600 km of its nucleus and photographed it.',
      'Dust from Halley’s Comet causes two meteor showers every year: the Eta Aquariids in May and the Orionids in October.',
      'Its nucleus is about 15 km long and darker than coal.'
    ],
    curriculum: ['gcseSolar', 'gcseOrbits'],
    missions: 'Giotto (ESA), Vega 1 and 2 (USSR), Suisei and Sakigake (Japan), all in 1986.',
    extra: 'comet'
  },
  {
    id: 'kuiper-belt', name: 'The Kuiper Belt', short: 'Kuiper Belt', kind: 'region', group: 'small', parent: 'sun', color: '#8fb4d9',
    type: 'Region of icy bodies beyond Neptune',
    region: { inner: 30, outer: 50, labelAU: 44, labelAngle: 120 },
    stats: { distance: 'About 30 to 50 AU from the Sun (4.5 to 7.5 billion km)' },
    summary: 'The Kuiper Belt is a huge doughnut-shaped region of icy objects beyond Neptune, about 30 to 50 times farther from the Sun than Earth.',
    facts: [
      'It is home to dwarf planets including Pluto, Haumea and Makemake.',
      'Kuiper Belt objects are made of frozen water, methane and ammonia – leftovers from when the planets formed.',
      'The first Kuiper Belt object after Pluto and Charon was found in 1992. Thousands are now known.',
      'In 2019 New Horizons flew past Arrokoth, a snowman-shaped object 6.6 billion km from the Sun – the most distant object ever explored up close.',
      'Many comets that return within 200 years started out in the Kuiper Belt.',
      'It is named after the astronomer Gerard Kuiper.'
    ],
    curriculum: ['gcseSolar'],
    missions: 'New Horizons (Pluto in 2015, Arrokoth in 2019).'
  },
  {
    id: 'oort-cloud', name: 'The Oort Cloud', short: 'Oort Cloud', kind: 'region', group: 'small', parent: 'sun', color: '#7f8fb0',
    type: 'Distant shell of icy objects (never seen directly)',
    region: { inner: 2000, outer: 100000, labelAU: 6000, labelAngle: 45, labelLat: 30 },
    stats: { distance: 'About 2,000 to 100,000 AU or more from the Sun' },
    summary: 'The Oort Cloud is a vast, distant shell of icy objects thought to surround the whole Solar System. Nobody has seen it directly yet: the dots here show where scientists think it is.',
    facts: [
      'It probably starts about 2,000 AU from the Sun and may reach 100,000 AU or more – over a third of the way to the nearest star.',
      'Long-period comets, which take hundreds to millions of years to orbit the Sun, are thought to come from here.',
      'It is named after the Dutch astronomer Jan Oort, who suggested it in 1950.',
      'Even Voyager 1, moving at about 17 km every second, will take around 300 years to reach its inner edge and perhaps 30,000 years to fly through it.',
      'Zoom out a long way to see it: it is so big that the planets’ orbits shrink to a dot in the middle.'
    ],
    curriculum: ['gcseSolar', 'ks3LightYear']
  },

  // ---------------- Spacecraft ----------------
  {
    id: 'iss', name: 'International Space Station', short: 'ISS', kind: 'craft', group: 'craft', parent: 'earth', color: '#ffffff',
    type: 'Artificial satellite (crewed space station)',
    radiusKm: 0.055, periodDays: 0.06451,
    orbit: sat(6771, 0.06451, 51.64, 0),
    stats: { size: 'About 109 m wide', height: 'About 400 km above Earth', speed: 'About 28,000 km/h' },
    summary: 'The International Space Station is a science laboratory orbiting about 400 km above Earth. Astronauts have lived on board without a break since November 2000.',
    facts: [
      'It travels at about 28,000 km/h, going around Earth roughly every 90 minutes – about 16 times a day.',
      'That means the crew see about 16 sunrises and 16 sunsets every day.',
      'It is the largest object people have put into space: about as long as a football pitch.',
      'It is an artificial satellite. Like the Moon, it is kept in orbit by Earth’s gravity.',
      'Gravity up there is still about 90% as strong as on the ground. Astronauts float because they and the station are falling around the Earth together.',
      'In 2015–16 Tim Peake became the first British ESA astronaut to live on the ISS.',
      'You can often see it from the UK as a bright, steady light that crosses the sky in a few minutes.'
    ],
    curriculum: ['gcseOrbits', 'ks3Weight'],
    note: 'The station is drawn far bigger than it really is so that you can find it, and its position along its orbit is illustrative.'
  },
  {
    id: 'voyager1', name: 'Voyager 1', kind: 'craft', group: 'craft', parent: 'sun', color: '#ffd36b',
    type: 'Spacecraft (the most distant human-made object)',
    radiusKm: 0.002, orbit: { type: 'voyager' },
    stats: { launched: '5 September 1977', speed: 'About 17 km/s (61,000 km/h) away from the Sun' },
    summary: 'Voyager 1 is the most distant object ever made by people. NASA launched it in 1977. It flew past Jupiter and Saturn and is now travelling through interstellar space.',
    facts: [
      'In 2012 it became the first spacecraft to cross the heliopause – the edge of the bubble of solar wind around the Sun – into interstellar space.',
      'It is so far away that radio signals, travelling at the speed of light, take almost a whole day to reach it.',
      'In 1990 it turned its camera back and took the “Pale Blue Dot” photo, showing Earth as a tiny speck from 6 billion km away.',
      'It carries a Golden Record of sounds, music and pictures from Earth, in case anyone ever finds it.',
      'Its nuclear power supply is slowly running down, so engineers switch off instruments one by one to keep it working.'
    ],
    curriculum: ['ks3LightYear'],
    note: 'Voyager 1’s direction and distance here are approximate. It is shown only from 1981, after it left Saturn.'
  }
];

export const GROUPS = [
  { id: 'star', label: 'Star' },
  { id: 'planets', label: 'Planets and their moons' },
  { id: 'dwarfs', label: 'Dwarf planets' },
  { id: 'small', label: 'Asteroids, comets and distant regions' },
  { id: 'craft', label: 'Spacecraft' }
];

// Guided lessons. Each step can set the view: focus a body, a preset view, time speed, date or scale.
export const LESSONS = [
  {
    id: 'solar-system', title: 'What is in our Solar System?', stage: 'KS2 · Year 5 / GCSE',
    curriculum: ['ks2Guidance', 'gcseSolar'],
    steps: [
      { text: 'Our Solar System is the Sun and everything that travels around it: eight planets, several dwarf planets, hundreds of moons, millions of asteroids and countless comets.', action: { view: 'overview', speed: 4 } },
      { text: 'The four inner planets – Mercury, Venus, Earth and Mars – are small and rocky. They are called terrestrial planets.', action: { view: 'inner' } },
      { text: 'Beyond the asteroid belt are the four giant planets. Jupiter and Saturn are gas giants; Uranus and Neptune are ice giants.', action: { view: 'outer' } },
      { text: 'Pluto was called the ninth planet until 2006. Now it is one of several dwarf planets, out in the icy Kuiper Belt beyond Neptune.', action: { focus: 'pluto', angle: 'lit' } },
      { text: 'Moons (natural satellites) orbit planets. Earth has one; Jupiter has four large moons and dozens of small ones.', action: { focus: 'jupiter', angle: 'lit' } }
    ]
  },
  {
    id: 'orbits', title: 'Planets orbit the Sun', stage: 'KS2 · Year 5 / GCSE',
    curriculum: ['ks2Planets', 'gcseOrbits'],
    steps: [
      { text: 'This is the view from high above the Sun’s north pole. Time is running at one month per second. Watch how every planet travels around the Sun in the same direction, on a path called an orbit.', action: { view: 'top-inner', speed: 6 } },
      { text: 'Planets closer to the Sun move faster and have a shorter path to travel, so their years are shorter. Mercury’s year is 88 Earth days; Mars takes nearly two Earth years.', action: { view: 'top-inner', speed: 6 } },
      { text: 'Zoom out to the giant planets. At one year per second you can see Jupiter crawl around in about 12 seconds, while Neptune barely moves: its year lasts 165 Earth years.', action: { view: 'top', speed: 7 } },
      { text: 'What keeps the planets going round? Gravity. The Sun’s gravity pulls every planet towards it. Without that pull, each planet would fly off in a straight line.', action: { view: 'overview', speed: 6 } }
    ]
  },
  {
    id: 'day-night', title: 'Day and night', stage: 'KS2 · Year 5',
    curriculum: ['ks2DayNight', 'ks2Spheres'],
    steps: [
      { text: 'Earth spins on its axis once every 24 hours. Time is running at one hour per second. The half of Earth facing the Sun has day; the half facing away has night.', action: { focus: 'earth', angle: 'half', speed: 2, axes: true } },
      { text: 'The orange dot marks the country picked in the Explore tab (to start with, the country your device’s settings point to). Watch it turn out of the darkness: that is sunrise. About 12 hours later it turns away from the Sun again: sunset.', action: { focus: 'earth', angle: 'half', speed: 2, axes: true } },
      { text: 'From the ground, the Sun seems to rise in the east, cross the sky and set in the west. In fact the Sun is not moving across the sky: the Earth is turning from west to east.', action: { focus: 'earth', angle: 'half', speed: 2, axes: true } },
      { text: 'The Sun, Earth and Moon are all roughly spherical. Earth bulges a tiny bit at the equator because of its spin, but you could not see the bulge from space.', action: { focus: 'earth', angle: 'lit', speed: 2, axes: false } }
    ]
  },
  {
    id: 'seasons', title: 'Seasons and Earth’s tilt', stage: 'KS3',
    curriculum: ['ks3Seasons'],
    steps: [
      { text: 'Earth’s axis is tilted by 23.4°. As Earth orbits the Sun, the axis keeps pointing the same way in space – towards the North Star.', action: { focus: 'earth', angle: 'side', paused: true, axes: true } },
      { text: 'This is June. The northern hemisphere leans towards the Sun: in the UK the Sun climbs high in the sky, days are long (about 16½ hours in London) and it is summer.', action: { focus: 'earth', angle: 'side', paused: true, axes: true, date: '06-21' } },
      { text: 'This is December. The northern hemisphere leans away from the Sun: the Sun stays low, days are short (under 8 hours in London) and it is winter. Meanwhile it is summer in Australia – the seasons are opposite in the two hemispheres.', action: { focus: 'earth', angle: 'side', paused: true, axes: true, date: '12-21' } },
      { text: 'It is not about distance! Earth is actually closest to the Sun in early January. Seasons happen because the tilt changes how high the Sun gets and how long it shines each day.', action: { focus: 'earth', angle: 'side', paused: true, axes: true, date: '01-04' } }
    ]
  },
  {
    id: 'moon', title: 'The Moon and its phases', stage: 'KS2 · Year 5',
    curriculum: ['ks2Moon', 'ks2Spheres'],
    steps: [
      { text: 'The Moon orbits the Earth about once every 27 days. Time is running at one day per second – watch it go round.', action: { focus: 'earth', system: true, angle: 'top', speed: 4 } },
      { text: 'The Moon does not make its own light. The Sun always lights up half of it. As it travels around us we see different amounts of that lit half, so its shape seems to change: these are the phases.', action: { focus: 'earth', system: true, angle: 'top', speed: 4 } },
      { text: 'From new moon to full moon and back takes about 29½ days – a little longer than one orbit, because the Earth has moved along its own orbit in that time.', action: { focus: 'moon', angle: 'half', speed: 4 } },
      { text: 'The same side of the Moon always faces Earth, because it spins exactly once each time it goes around us.', action: { focus: 'moon', angle: 'earth', speed: 4 } }
    ]
  },
  {
    id: 'weight', title: 'Weight on other worlds', stage: 'KS3',
    curriculum: ['ks3Weight'],
    steps: [
      { text: 'Your mass – the amount of matter you are made of – is the same everywhere. Your weight is the force of gravity pulling on you, and it changes from world to world.', action: { view: 'overview', speed: 3 } },
      { text: 'Weight (N) = mass (kg) × gravitational field strength (N/kg). Type your mass below to see what you would weigh around the Solar System.', widget: 'weight', action: { view: 'overview', speed: 3 } },
      { text: 'On the Moon, g is only 1.6 N/kg, so astronauts weigh about one-sixth of their Earth weight and can bounce along in big leaps.', action: { focus: 'moon', angle: 'lit', speed: 3 } }
    ]
  },
  {
    id: 'scale', title: 'How big? How far?', stage: 'KS3',
    curriculum: ['ks3LightYear', 'gcseSolar'],
    steps: [
      { text: 'Distances in space are enormous. Light travels about 300,000 km every second, yet sunlight still takes about 8 minutes 20 seconds to reach Earth, and over 4 hours to reach Neptune.', action: { view: 'overview', speed: 3, scale: 'explorer' } },
      { text: 'To fit on a screen, this model normally makes the planets much bigger and squashes the distances. Here is the Solar System at its true scale. Now the planets are far too small to see – only their labels show where they are.', action: { view: 'overview', speed: 3, scale: 'true' } },
      { text: 'At true scale, the Earth is a speck. Even the gap between Earth and the Moon is about 30 Earths wide.', action: { focus: 'earth', system: true, angle: 'lit', speed: 3, scale: 'true' } },
      { text: 'A light year is the distance light travels in a year: about 9.5 million million km. The nearest star to the Sun, Proxima Centauri, is about 4.2 light years away. Voyager 1, our most distant spacecraft, has not yet travelled one light day.', action: { focus: 'voyager1', speed: 3, scale: 'explorer' } }
    ]
  },
  {
    id: 'sun-star', title: 'The Sun is a star', stage: 'KS3 / GCSE',
    curriculum: ['ks3Stars', 'gcseNebula', 'gcseLifeCycle'],
    steps: [
      { text: 'The Sun is a star – a fairly ordinary one. It only looks so much bigger and brighter than the stars at night because it is so much closer to us.', action: { focus: 'sun', angle: 'lit', speed: 3 } },
      { text: 'About 4.6 billion years ago, a cloud of gas and dust (a nebula) was pulled together by gravity. The middle became hot and dense enough for nuclear fusion to start: the Sun was born. Leftover material formed the planets.', action: { focus: 'sun', angle: 'lit', speed: 3 } },
      { text: 'Today the Sun is a main sequence star, fusing hydrogen into helium. In about 5 billion years it will run short of hydrogen in its core, swell into a red giant and finally shrink into a white dwarf.', action: { focus: 'sun', angle: 'lit', speed: 3 } },
      { text: 'Our Sun is one of hundreds of billions of stars in the Milky Way galaxy, and there are billions of galaxies. The faint band across the background of this model is the Milky Way, seen from inside.', action: { view: 'overview', speed: 3 } }
    ]
  }
];

// Quiz bank: answer is the index of the correct option; body is where "Show me" flies to.
export const QUIZ = [
  { q: 'Which planet is closest to the Sun?', options: ['Mercury', 'Venus', 'Earth', 'Mars'], answer: 0, body: 'mercury', explain: 'Mercury orbits closest to the Sun, at about 58 million km, and its year is only 88 Earth days.' },
  { q: 'Which is the hottest planet?', options: ['Mercury', 'Venus', 'Mars', 'Jupiter'], answer: 1, body: 'venus', explain: 'Venus, at about 465 °C. Its thick carbon dioxide atmosphere traps heat, so it is even hotter than Mercury.' },
  { q: 'What causes day and night on Earth?', options: ['The Earth orbiting the Sun', 'The Earth spinning on its axis', 'The Sun moving around the Earth', 'The Moon blocking the Sun'], answer: 1, body: 'earth', explain: 'Earth spins once every 24 hours. The side facing the Sun has day; the side facing away has night.' },
  { q: 'About how long does Earth take to travel once around the Sun?', options: ['24 hours', '27 days', '365¼ days', '88 days'], answer: 2, body: 'earth', explain: 'About 365¼ days – one year. The extra quarter day is why we have leap years.' },
  { q: 'What causes the seasons on Earth?', options: ['The Earth getting closer to and further from the Sun', 'The tilt of the Earth’s axis', 'The Moon’s gravity', 'The Sun getting hotter and cooler'], answer: 1, body: 'earth', explain: 'Earth’s 23.4° tilt. When your hemisphere leans towards the Sun, the Sun is higher and days are longer: summer.' },
  { q: 'Why does the Moon seem to change shape during the month?', options: ['Earth’s shadow covers part of it', 'We see different amounts of its sunlit half', 'Clouds on the Moon hide part of it', 'The Moon really changes shape'], answer: 1, body: 'moon', explain: 'Half of the Moon is always lit by the Sun. As it orbits Earth, we see different amounts of the lit half. (Earth’s shadow only falls on the Moon during a lunar eclipse.)' },
  { q: 'Which is the largest planet?', options: ['Saturn', 'Neptune', 'Jupiter', 'Uranus'], answer: 2, body: 'jupiter', explain: 'Jupiter. More than 1,300 Earths could fit inside it.' },
  { q: 'Which planet has the most known moons?', options: ['Jupiter', 'Saturn', 'Uranus', 'Mars'], answer: 1, body: 'saturn', explain: 'Saturn, with 274 known moons by 2025.' },
  { q: 'Which planet spins on its side?', options: ['Neptune', 'Venus', 'Uranus', 'Mars'], answer: 2, body: 'uranus', explain: 'Uranus is tilted by about 98°, so it rolls around the Sun on its side.' },
  { q: 'Why is Pluto no longer called a planet?', options: ['It is too cold', 'It has no moons', 'It has not cleared its orbit of other objects', 'It is too far from the Sun'], answer: 2, body: 'pluto', explain: 'In 2006 astronomers decided a planet must clear its neighbourhood of other objects. Pluto shares its region with many Kuiper Belt objects, so it is a dwarf planet.' },
  { q: 'What is the largest moon in the Solar System?', options: ['Titan', 'Ganymede', 'The Moon', 'Europa'], answer: 1, body: 'ganymede', explain: 'Ganymede, a moon of Jupiter. It is even wider than the planet Mercury.' },
  { q: 'Weight is mass multiplied by…', options: ['speed', 'gravitational field strength', 'volume', 'distance from the Sun'], answer: 1, body: 'earth', explain: 'W = m × g. On Earth, g is about 10 N/kg.' },
  { q: 'On Mars, g is about 3.7 N/kg. What would a 40 kg person weigh there?', options: ['40 N', '148 N', '400 N', '10.8 N'], answer: 1, body: 'mars', explain: 'W = m × g = 40 kg × 3.7 N/kg = 148 N. On Earth they would weigh about 400 N.' },
  { q: 'What is a light year?', options: ['A unit of time', 'The distance light travels in one year', 'A year on a planet close to the Sun', 'The speed of light'], answer: 1, body: 'voyager1', explain: 'A light year is a distance: about 9.5 million million km, the distance light travels in a year.' },
  { q: 'Which planet looks red because of rusty dust?', options: ['Mercury', 'Venus', 'Mars', 'Jupiter'], answer: 2, body: 'mars', explain: 'Mars. Its surface is covered in iron oxide – rust.' },
  { q: 'Which moon has lakes and seas of liquid methane?', options: ['Europa', 'Titan', 'Io', 'Triton'], answer: 1, body: 'titan', explain: 'Saturn’s moon Titan. It is so cold there that methane is liquid and falls as rain.' },
  { q: 'What keeps the planets in their orbits around the Sun?', options: ['Magnetism', 'The solar wind', 'Gravity', 'Air pressure'], answer: 2, body: 'sun', explain: 'The Sun’s gravity pulls on every planet. Without it they would fly off in straight lines.' },
  { q: 'Which planet did William Herschel discover from Bath in 1781?', options: ['Neptune', 'Uranus', 'Saturn', 'Pluto'], answer: 1, body: 'uranus', explain: 'Uranus – the first planet discovered with a telescope.' },
  { q: 'Roughly how long does sunlight take to reach Earth?', options: ['8 seconds', '8 minutes', '8 hours', '8 days'], answer: 1, body: 'sun', explain: 'About 8 minutes 20 seconds, travelling 150 million km.' },
  { q: 'Where is the main asteroid belt?', options: ['Between Earth and Mars', 'Between Mars and Jupiter', 'Between Saturn and Uranus', 'Beyond Neptune'], answer: 1, body: 'asteroid-belt', explain: 'Between Mars and Jupiter, about 2.2 to 3.2 times as far from the Sun as Earth.' },
  { q: 'What shape are the Sun, Earth and Moon?', options: ['Flat discs', 'Roughly spheres', 'Cubes', 'Cones'], answer: 1, body: 'earth', explain: 'They are all approximately spherical – gravity pulls large bodies into ball shapes.' },
  { q: 'Which way does the Sun appear to move across the sky?', options: ['West to east', 'East to west', 'North to south', 'It does not seem to move'], answer: 1, body: 'earth', explain: 'From east to west, because the Earth spins from west to east.' },
  { q: 'Which planet has the shortest day?', options: ['Mercury', 'Earth', 'Jupiter', 'Neptune'], answer: 2, body: 'jupiter', explain: 'Jupiter spins once in just under 10 hours.' },
  { q: 'What did the Sun form from?', options: ['A cloud of dust and gas called a nebula', 'A giant comet', 'Pieces of an older planet', 'A black hole'], answer: 0, body: 'sun', explain: 'About 4.6 billion years ago, a nebula was pulled together by gravity until fusion started in its core.' },
  { q: 'When will Halley’s Comet next come close to the Sun?', options: ['2030', '2046', '2061', '2099'], answer: 2, body: 'halley', explain: 'In 2061, about 76 years after its last visit in 1986.' },
  { q: 'Which of these is NOT a giant planet?', options: ['Saturn', 'Mars', 'Neptune', 'Uranus'], answer: 1, body: 'mars', explain: 'Mars is a small rocky planet. Saturn is a gas giant; Uranus and Neptune are ice giants.' },
  { q: 'Which is the only planet you cannot see without a telescope?', options: ['Neptune', 'Saturn', 'Mercury', 'Mars'], answer: 0, body: 'neptune', explain: 'Neptune is too faint to see with the naked eye.' },
  { q: 'The ISS is an example of…', options: ['a natural satellite', 'an artificial satellite', 'a dwarf planet', 'a comet'], answer: 1, body: 'iss', explain: 'An artificial satellite – made by people and kept in orbit by Earth’s gravity, just as the Moon (a natural satellite) is.' }
];
