import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6/+esm";

const OSU_SCARLET = "#bb0000";

// A normal curve with the area to the right of `cutoff` shaded.
export function normal_tail(mean = 2, sd = 0.5, cutoff = 2.6) {
  const density = (x) =>
    Math.exp(-((x - mean) ** 2) / (2 * sd ** 2)) / (sd * Math.sqrt(2 * Math.PI));
  const xmin = mean - 4 * sd;
  const xmax = mean + 4 * sd;
  const step = (xmax - xmin) / 400;
  const pts = d3.range(xmin, xmax + step / 2, step).map((x) => [x, density(x)]);
  const tail = d3.range(cutoff, xmax + step / 2, step).map((x) => [x, density(x)]);

  return Plot.plot({
    width: 750,
    height: 250,
    style: { background: "transparent", color: "inherit" },
    x: {
      domain: [xmin, xmax],
      ticks: d3.range(Math.ceil(xmin), Math.floor(xmax) + 1, 1),
      label: null
    },
    y: { domain: [0, density(mean) * 1.05], ticks: 4, label: null },
    marks: [
      Plot.areaY(tail, {
        x: (p) => p[0],
        y1: 0,
        y2: (p) => p[1],
        fill: OSU_SCARLET,
        fillOpacity: 0.3
      }),
      Plot.ruleX([0]),
      Plot.ruleY([0]),
      Plot.link([cutoff], {
        x1: cutoff,
        y1: 0,
        x2: cutoff,
        y2: density(cutoff),
        stroke: "currentColor",
        strokeWidth: 1
      }),
      Plot.line(pts, {
        x: (p) => p[0],
        y: (p) => p[1],
        stroke: "currentColor",
        strokeWidth: 2.5
      })
    ]
  });
}

// The margin in a game: positive means Ohio State won,
// negative means Michigan won, zero means a tie.
const margin = (o) => o.OSUScore - o.MichScore;

export function margin_histogram(games, {curve = true} = {}) {
  const binWidth = 10;
  const xDomain = [-42, 58];
  const n = games.length;
  const mean = d3.mean(games, margin);
  const sd = d3.deviation(games, margin);

  // Bin the margins by hand, one bar every binWidth points, with the bins
  // centered on zero so that the central bar spans [-binWidth/2, binWidth/2).
  const min = d3.min(games, margin);
  const max = d3.max(games, margin);
  const half = binWidth / 2;
  const firstLo = half + binWidth * Math.floor((min - half) / binWidth);
  const lastLo = half + binWidth * Math.floor((max - half) / binWidth);
  // Each bar's area (height * binWidth) is the fraction of games in that
  // bin, so the bars' total area is exactly one — a density scale.
  const bins = [];
  for (let lo = firstLo; lo <= lastLo; lo += binWidth) {
    const count = games.filter((g) => lo <= margin(g) && margin(g) < lo + binWidth).length;
    if (count > 0)
      bins.push({ x0: lo, x1: lo + binWidth, length: count, density: count / (n * binWidth) });
  }
  const ymax = d3.max(bins, (b) => b.density) * 1.12;

  // The actual normal density with the data's mean and standard deviation:
  // its total area is one, matching the normalized bars. Sampled only when
  // the curve will actually be drawn.
  const density = (x) =>
    Math.exp(-((x - mean) ** 2) / (2 * sd ** 2)) / (sd * Math.sqrt(2 * Math.PI));
  const curvePoints = curve
    ? d3.range(xDomain[0], xDomain[1] + 0.01, 0.5).map((x) => [x, density(x)])
    : null;

  const marks = [
    Plot.rectY(bins, {
      x1: "x0",
      x2: "x1",
      y: "density",
      fill: OSU_SCARLET,
      stroke: "black",
      strokeWidth: 2,
      channels: {
        margin: (b) => `${Math.ceil(b.x0)} to ${Math.ceil(b.x1) - 1}`,
        games: "length",
        share: (b) => d3.format(".3f")(b.length / n)
      },
      tip: { format: { margin: true, games: true, share: true, x1: false, x2: false, y: false, fill: false } }
    }),
    Plot.ruleX([mean], { strokeDasharray: "3 3", strokeWidth: 1, opacity: 0.6 }),
    Plot.text([{ x: mean + 1, y: ymax * 0.95 }], {
      text: `mean ≈ ${mean.toFixed(1)}`,
      anchor: "start",
      fontSize: 11
    })
  ];
  // The normal curve is optional so the histogram can also stand alone.
  if (curve) {
    marks.push(Plot.line(curvePoints, { stroke: "currentColor", strokeWidth: 2.5 }));
  }

  return Plot.plot({
    width: 650,
    height: 400,
    style: { background: "transparent", color: "inherit" },
    x: {
      domain: xDomain,
      ticks: d3.range(-40, 51, 10),
      label: "OSU score − Michigan score"
    },
    y: { domain: [0, ymax], ticks: 6, grid: true, tickFormat: d3.format(".3f"), label: "proportion of games per point" },
    marks
  });
}
