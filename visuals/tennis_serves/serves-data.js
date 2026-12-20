// Serve settings. Speeds and spin rates are typical men's tour values gathered from
// published serve studies and broadcast tracking ranges, rounded; usage shares are the
// page's own estimates, because the tours do not publish serve type.
// Targets are for a right-hander serving from the deuce court (y > 0 is the server's left).

export const SERVES = [
  {
    id: 'flat', name: 'Flat', nickname: 'The cannonball',
    color: '#c4573a', ink: '#9c3d24',
    speedKmh: 200, contactH: 2.85,
    spin: { rpm: 1600, top: 0.8, side: 0.45, rifle: 0 },
    target: [17.75, 0.35], targetLabel: 'down the T',
    usage: { first: 40, second: 3 },
    blurb: 'All pace, little spin. The window over the net is narrow, so it is a first-serve weapon and a second-serve gamble.',
  },
  {
    id: 'slice', name: 'Slice', nickname: 'The swerver',
    color: '#2f6b45', ink: '#24553a',
    speedKmh: 180, contactH: 2.85,
    spin: { rpm: 2700, top: 0.45, side: 0.89, rifle: 0 },
    target: [17.0, 3.75], targetLabel: 'out wide',
    usage: { first: 34, second: 12 },
    blurb: 'Sidespin bends the ball away from the receiver and keeps the bounce low, dragging them off the court.',
  },
  {
    id: 'topslice', name: 'Topspin-slice', nickname: 'The all-rounder',
    color: '#3b6ea8', ink: '#2c5584',
    speedKmh: 165, contactH: 2.85,
    spin: { rpm: 3300, top: 0.72, side: 0.69, rifle: 0 },
    target: [17.35, 2.1], targetLabel: 'into the body',
    usage: { first: 16, second: 30 },
    blurb: 'Half topspin, half slice: it dips into the box and still drifts, giving a safe margin without giving up much pace.',
  },
  {
    id: 'kick', name: 'Kick', nickname: 'The jumper',
    color: '#d9a524', ink: '#7a5a0c',
    speedKmh: 150, contactH: 2.85,
    spin: { rpm: 4500, top: 0.84, side: -0.18, rifle: 0.5 },
    target: [17.5, 1.0], targetLabel: 'to the backhand',
    usage: { first: 10, second: 55 },
    blurb: 'Heavy topspin on a tilted axis. It clears the net high, dives in and leaps up and sideways off the court.',
  },
  {
    id: 'underarm', name: 'Underarm', nickname: 'The ambush',
    color: '#8a4f7d', ink: '#73406a',
    speedKmh: 50, contactH: 0.6, elev0: 0.45,
    spin: { rpm: 1800, top: -0.5, side: 0.87, rifle: 0 },
    target: [14.2, 3.0], targetLabel: 'short and wide',
    usage: { first: 0.1, second: 0.1 },
    blurb: 'Legal, rare and still argued about. It floats over short and wide, and it works because the receiver is standing well behind the baseline.',
  },
];

export const CONTACT = { x: 0.4, y: -0.7 };
