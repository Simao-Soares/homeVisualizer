// A made-up home, so there is something to try before you draw your own.
const SAMPLE = {
  id: 'sample', name: 'Sample home', sample: true, ceil: 262,
  walls: [
    { id: 'n', a: [0, 0], b: [1100, 0], t: 30, open: [{ id: 'n1', k: 'window', at: 210, w: 170, y0: 85, y1: 215 }, { id: 'n2', k: 'window', at: 575, w: 60, y0: 140, y1: 215 }, { id: 'n3', k: 'window', at: 870, w: 180, y0: 85, y1: 215 }] },
    { id: 'e', a: [1100, 0], b: [1100, 940], t: 30, open: [{ id: 'e1', k: 'door', at: 435, w: 95, y0: 0, y1: 212 }] },
    { id: 's', a: [1100, 940], b: [0, 940], t: 30, open: [{ id: 's1', k: 'window', at: 200, w: 140, y0: 105, y1: 215 }, { id: 's2', k: 'glass', at: 570, w: 250, y0: 0, y1: 225 }] },
    { id: 'w', a: [0, 940], b: [0, 0], t: 30, open: [{ id: 'w1', k: 'window', at: 480, w: 110, y0: 60, y1: 220 }] },
    { id: 'i1', a: [0, 370], b: [1100, 370], t: 12, open: [{ id: 'd1', k: 'door', at: 355, w: 84, y0: 0, y1: 208 }, { id: 'd2', k: 'door', at: 530, w: 84, y0: 0, y1: 208 }, { id: 'd3', k: 'door', at: 800, w: 84, y0: 0, y1: 208 }] },
    { id: 'i2', a: [300, 370], b: [300, 500], t: 12, open: [] },
    { id: 'i3', a: [300, 500], b: [1100, 500], t: 12, open: [{ id: 'd4', k: 'door', at: 170, w: 90, y0: 0, y1: 208 }] },
    { id: 'i4', a: [700, 500], b: [700, 940], t: 12, open: [{ id: 'g1', k: 'gap', at: 340, w: 130, y0: 0, y1: 222 }] },
    { id: 'i5', a: [420, 0], b: [420, 370], t: 12, open: [] }, { id: 'i6', a: [640, 0], b: [640, 370], t: 12, open: [] },
    { id: 't1', a: [0, 940], b: [0, 1210], t: 6, k: 'line', open: [] }, { id: 't2', a: [0, 1210], b: [700, 1210], t: 6, k: 'line', open: [] }, { id: 't3', a: [700, 1210], b: [700, 940], t: 6, k: 'line', open: [] }
  ],
  fixed: [
    { t: 'fireplace', x: 35, z: 720, r: 90, w: 140, d: 40 },
    { t: 'units', x: 832, z: 895, r: 180, w: 56 }, { t: 'sinkunit', x: 900, z: 895, r: 180, w: 80 }, { t: 'units', x: 1012, z: 895, r: 180, w: 145 },
    { t: 'units', x: 1055, z: 820, r: 270, w: 90 }, { t: 'hobunit', x: 1055, z: 745, r: 270 }, { t: 'tallunit', x: 1054, z: 684, r: 270 }, { t: 'wallunit', x: 1067, z: 810, r: 270, w: 190 },
    { t: 'shower', x: 472, z: 61, r: 0 }, { t: 'toilet', x: 606, z: 95, r: 270 }, { t: 'basin', x: 451, z: 225, r: 90, w: 90 }, { t: 'washer', x: 603, z: 190, r: 270 }
  ].map((i, k) => ({ id: 'f' + k, ...i })),
  rooms: [
    { id: 'living', n: 'Living and dining', k: 'living', floor: 'wood', set: 1, at: [430, 700] }, { id: 'kitchen', n: 'Kitchen', k: 'kitchen', floor: 'tile', set: 1, at: [860, 700] },
    { id: 'hall', n: 'Hall', k: 'hall', floor: 'wood', set: 1, at: [690, 435] }, { id: 'bed', n: 'Bedroom', k: 'bedroom', floor: 'wood', set: 1, at: [210, 200] },
    { id: 'bath', n: 'Bathroom', k: 'bath', floor: 'tile', set: 1, at: [530, 250] }, { id: 'study', n: 'Study', k: 'study', floor: 'wood', set: 1, at: [870, 190] }, { id: 'terrace', n: 'Terrace', k: 'outdoor', floor: 'terrace', set: 1, at: [350, 1080] }
  ],
  photos: []
};
if (typeof module !== 'undefined') module.exports = { SAMPLE };
