// Serve settings. Flat, slice and kick use the mean horizontal ball speed and spin rate
// measured by Sakurai, Reid & Elliott (2013) for elite male players; topspin-slice and
// underarm were not in that study, so their values are the page's own estimates.
// Targets are for a right-hander serving from the deuce court (y > 0 is the server's left).

export const SERVES = [
  {
    id: 'flat', name: 'Flat', nickname: 'The cannonball',
    color: '#ff7a59', ink: '#ff7a59',
    speedKmh: 187, contactH: 2.85, measured: true,
    spin: { rpm: 1217, top: 0.8, side: 0.45, rifle: 0 },
    target: [17.75, 0.35], targetLabel: 'down the T',
    blurb: 'All pace, little spin. The window over the net is narrow, so it is a first-serve weapon and a second-serve gamble.',
  },
  {
    id: 'slice', name: 'Slice', nickname: 'The swerver',
    color: '#4fd18b', ink: '#4fd18b',
    speedKmh: 167, contactH: 2.85, measured: true,
    spin: { rpm: 2216, top: 0.45, side: 0.89, rifle: 0 },
    target: [17.0, 3.75], targetLabel: 'out wide',
    blurb: 'Sidespin bends the ball away from the receiver and keeps the bounce low, dragging them off the court.',
  },
  {
    id: 'topslice', name: 'Topspin-slice', nickname: 'The all-rounder',
    color: '#5ab8ff', ink: '#5ab8ff',
    speedKmh: 157, contactH: 2.85,
    spin: { rpm: 2700, top: 0.72, side: 0.69, rifle: 0 },
    target: [17.35, 2.1], targetLabel: 'into the body',
    blurb: 'Half topspin, half slice: it dips into the box and still drifts, giving a safe margin without giving up much pace.',
  },
  {
    id: 'kick', name: 'Kick', nickname: 'The jumper',
    color: '#ffd230', ink: '#ffd230',
    speedKmh: 147, contactH: 2.85, measured: true,
    spin: { rpm: 3213, top: 0.84, side: -0.18, rifle: 0.5 },
    target: [17.5, 1.0], targetLabel: 'to the backhand',
    blurb: 'Heavy topspin on a tilted axis. It clears the net high, dives in and leaps up and sideways off the court.',
  },
  {
    id: 'underarm', name: 'Underarm', nickname: 'The ambush',
    color: '#f29be6', ink: '#f29be6',
    speedKmh: 50, contactH: 0.6, elev0: 0.45,
    spin: { rpm: 1800, top: -0.5, side: 0.87, rifle: 0 },
    target: [14.2, 3.0], targetLabel: 'short and wide',
    blurb: 'Legal, rare and still argued about. It floats over short and wide, and it works because the receiver is standing well behind the baseline.',
  },
];

export const CONTACT = { x: 0.4, y: -0.7 };

// Sakurai, Reid & Elliott (2013), Sports Biomechanics 12(1), corrected abstract: mean ± SD.
// Spin converted from rad/s (×60/2π), horizontal speed from m/s (×3.6).
export const STUDY = {
  cite: 'Sakurai, Reid & Elliott (2013), Sports Biomechanics 12(1)',
  url: 'https://doi.org/10.1080/14763141.2012.671355',
  corrigendum: 'https://doi.org/10.1080/14763141.2012.700189',
  rows: [
    { id: 'flat', spin: [127.4, 56.3], speed: [52.0, 2.9] },
    { id: 'slice', spin: [232.1, 34.8], speed: [46.4, 3.4] },
    { id: 'kick', spin: [336.5, 51.5], speed: [40.8, 2.8] },
  ],
};
