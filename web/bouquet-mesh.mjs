import { auraFor, formFor, GROWTH_STAGES, growthFor } from "./flower-design.mjs";

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const add = (a, b) => a.map((value, index) => value + b[index]);
const scale = (v, factor) => v.map((value) => value * factor);
export const sub = (a, b) => add(a, scale(b, -1));
export const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (v) => scale(v, 1 / (Math.hypot(...v) || 1));

const mix = (a, b, t) => add(scale(a, 1 - t), scale(b, t));
const rgb = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const fromBasis = (origin, x, y, z, a, b, c) => add(origin, add(scale(x, a), add(scale(y, b), scale(z, c))));

function patches(faces, rows, cols, point, color, wrap = false) {
  const grid = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: cols + (wrap ? 0 : 1) }, (_, col) => point(row / rows, col / cols)));
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const next = wrap ? (col + 1) % cols : col + 1;
      const vertices = [grid[row][col], grid[row + 1][col], grid[row + 1][next], grid[row][next]];
      const normal = unit(cross(sub(vertices[2], vertices[0]), sub(vertices[3], vertices[1])));
      faces.push({ vertices, normal, color: color((row + .5) / rows, (col + .5) / cols) });
    }
  }
}

function tube(faces, path, radius, color, rows = 14, sides = 7) {
  patches(faces, rows, sides, (t, u) => {
    const center = path(t);
    const direction = unit(sub(path(Math.min(1, t + .01)), path(Math.max(0, t - .01))));
    const reference = Math.abs(direction[1]) > .85 ? [0, 0, 1] : [0, 1, 0];
    const x = unit(cross(direction, reference));
    const z = cross(direction, x);
    const r = radius * (1 - .5 * t);
    return add(center, add(scale(x, r * Math.cos(u * TAU)), scale(z, r * Math.sin(u * TAU))));
  }, () => color, true);
}

function leaf(faces, origin, axis, width, light, rows = 6) {
  const side = unit(cross(axis, [0, .25, 1]));
  const bend = unit(cross(side, axis));
  const muted = [47, 100, 77];
  patches(faces, rows, 4, (t, u) => {
    const profile = Math.sin(t * Math.PI);
    const spread = (u * 2 - 1);
    return fromBasis(origin, axis, side, bend,
      t, width * spread * profile, (.14 - spread * spread * .09) * profile);
  }, (t, u) => mix(muted, light, .38 + .42 * (1 - Math.abs(2 * u - 1)) + .18 * t));
}

function flowerHead(faces, origin, normal, design, size, detail) {
  const form = formFor(design.form);
  const [pale, middle, shadow] = design.palette.colors.map(rgb);
  const horizontal = unit(cross([0, 1, 0], normal));
  const vertical = cross(normal, horizontal);

  form.rings.forEach((count, ring) => {
    for (let petal = 0; petal < count; petal += 1) {
      const angle = petal * TAU / count + ring * .35;
      const outward = add(scale(horizontal, Math.cos(angle)), scale(vertical, Math.sin(angle)));
      const across = cross(normal, outward);
      const radius = [.66, .47, .31][ring] * size * form.length;
      const width = [.22, .17, .13][ring] * size * form.width;
      const rise = ring * .09 * size;
      patches(faces, detail, 4, (t, u) => {
        const edge = 2 * u - 1;
        const profile = Math.pow(Math.sin(Math.PI * t), form.profilePower ?? .69);
        const scallop = Math.cos(edge * Math.PI * 2) * t ** 5 * (form.scallop ?? 0);
        const lift = rise + size * ((form.cup * t ** 2 + .15 * Math.sin(t * Math.PI)) - edge ** 2 * profile * .10);
        return fromBasis(origin, outward, across, normal,
          radius * (.12 + t * (.88 + scallop)), width * edge * profile, lift);
      }, (t, u) => mix(mix(shadow, middle, Math.min(1, t * 2 + .24)), pale,
        Math.min(.98, .20 + .44 * t + .29 * (1 - Math.abs(2 * u - 1)))));
    }
  });

  const center = add(origin, scale(normal, .27 * size));
  const pollen = [248, 210, 126];
  patches(faces, 7, 14, (t, u) => {
    const theta = t * Math.PI;
    const phi = u * TAU;
    return fromBasis(center, horizontal, vertical, normal,
      .16 * size * Math.sin(theta) * Math.cos(phi), .16 * size * Math.sin(theta) * Math.sin(phi),
      .095 * size * Math.cos(theta));
  }, (t, u) => mix(pollen, [255, 245, 180], .24 + .27 * Math.cos(u * TAU * 5 + t * 24)), true);
}

function ribbon(faces) {
  const pink = [207, 122, 150];
  const pale = [255, 199, 207];
  const dark = [142, 64, 100];
  // İki ilmek ve iki serbest uç, sapların çevresinde uzayda birleşir.
  for (const side of [-1, 1]) {
    patches(faces, 20, 5, (t, u) => {
      const curl = t * TAU;
      const width = .13 * (.48 + .52 * Math.sin(t * Math.PI));
      return [side * (.52 * (1 - Math.cos(curl)) / 2 + .045), .49 + .24 * Math.sin(t * Math.PI)
        + (u - .5) * width * 2, .19 + .24 * Math.sin(curl) + (u - .5) * .12 * Math.cos(curl)];
    }, (t, u) => mix(mix(dark, pink, .55 + .35 * Math.sin(t * Math.PI)), pale, .5 * u));

    patches(faces, 13, 6, (t, u) => {
      const edge = 2 * u - 1;
      const tail = t - t ** 6 * .18 * (1 - Math.abs(edge));
      return [side * (.07 + .48 * tail + .09 * Math.sin(t * TAU)) + edge * .10,
        .47 - .65 * tail, .21 + .14 * Math.sin(t * 4.8) + edge * .05];
    }, (t, u) => mix(dark, pale, .36 + .47 * u + .1 * Math.sin(t * TAU)));
  }
  patches(faces, 6, 12, (t, u) => [
    (t - .5) * .29, .49 + .125 * Math.cos(u * TAU), .16 + .18 * Math.sin(u * TAU),
  ], () => pink, true);
}

function sprigs(faces) {
  for (let index = 0; index < 5; index += 1) {
    const angle = index * TAU / 5 + .6;
    const direction = [Math.cos(angle), 0, Math.sin(angle)];
    const path = (t) => add([0, .52 + t * (1.28 + (index % 3) * .19), 0],
      scale(direction, t ** 1.3 * (1.06 + index * .09)));
    tube(faces, path, .025, [96, 147, 108], 9, 5);
    for (let branch = 1; branch <= 4; branch += 1) {
      const t = branch / 5;
      for (const side of [-1, 1]) {
        const divergence = [Math.cos(angle + side * .82), .44, Math.sin(angle + side * .82)];
        leaf(faces, path(t), scale(divergence, .50 - t * .21), .076,
          index % 2 ? [159, 195, 122] : [128, 178, 135], 4);
      }
    }
  }
}

export function buildBouquet(designs) {
  const faces = [];
  const auras = [];
  const count = designs.length;
  const radius = Math.min(2.1, .89 + Math.sqrt(count) * .21);
  const size = Math.max(.43, Math.min(1, 1.32 / Math.sqrt(Math.max(1, count / 3))));
  designs.forEach((design, index) => {
    const angle = (index - 1) * GOLDEN_ANGLE - .02;
    const distance = index === 0 ? 0 : radius * (.64 + .36 * Math.sqrt(index / (count - 1)));
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance * .77;
    const growthLevel = design.growthLevel ?? GROWTH_STAGES.length;
    const bouquetHeight = index === 0 ? 3.48 : 2.55 + ((index * 7) % 5) * .15 - .22 * Math.sin(angle);
    const height = bouquetHeight - 2.15 * (1 - growthFor(growthLevel).scale);
    const head = [x, height, z];
    const normal = index === 0 ? unit([.06, .48, 1]) : unit([x * .41, .63, .76 + z * .5]);
    const stem = (t) => [(t - .18) ** 2 * x / .82 ** 2, -.19 + t * (height + .19), (t - .18) ** 2 * z / .82 ** 2];
    const end = stem(1);
    tube(faces, stem, .059 * size, index % 2 ? [103, 148, 97] : [84, 137, 104]);
    const orientation = index * GOLDEN_ANGLE + .5;
    for (const [t, sign] of [[.37, -1], [.59, 1], [.69, -1], [.77, 1]].slice(0, growthLevel + 1)) {
      const azimuth = orientation + sign * 1.08;
      leaf(faces, stem(t), [Math.cos(azimuth) * .64, .36, Math.sin(azimuth) * .64], .15 * size, [165, 198, 122]);
    }
    flowerHead(faces, head, normal, design, size, count > 12 ? 5 : 7);
    const aura = auraFor(design.auraLevel);
    auras.push({ center: end, color: design.palette.colors[3], opacity: aura.opacity,
      radius: (.90 + .19 * design.auraLevel) * size });
  });
  sprigs(faces);
  ribbon(faces);
  return { faces, auras, extent: Math.max(1.3, (count > 1 ? radius : 1.18) + .70 * size) };
}
