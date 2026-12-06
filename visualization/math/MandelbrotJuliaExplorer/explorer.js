import {createRenderer} from "./escape-renderer.js";

const root = document.querySelector("#mj-explorer");
const get = id => root.querySelector("#mj-" + id);
const mandel = get("m"), julia = get("j"), field = get("c");
const download = get("download");
let juliaCanvas;
const renderM = createRenderer(mandel);
const renderJ = createRenderer(julia, canvas => {
  juliaCanvas = canvas;
  download.disabled = false;
});
const initialCenter = [-0.7, 0];
const full = 2.6, juliaSpan = 4;
let center = initialCenter, span = full;

const decimal = String.raw`(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?`;
const pair = new RegExp(`^([+-]?${decimal})([+-])(${decimal})?i$`, "i");
const imaginary = new RegExp(`^([+-]?)(${decimal})?i$`, "i");
const real = new RegExp(`^[+-]?${decimal}$`, "i");
function parse(value) {
  const s = value.trim().replace(/\s+/g, "").replaceAll("−", "-");
  let m = s.match(pair);
  if (m) return [+m[1], (m[2] === "-" ? -1 : 1) * Number(m[3] || 1)];
  m = s.match(imaginary);
  if (m) return [0, (m[1] === "-" ? -1 : 1) * Number(m[2] || 1)];
  if (real.test(s)) return [+s, 0];
}
let c = parse(field.defaultValue), seed = null;

function format([x,y], digits) {
  return `${+x.toPrecision(digits)} ${y < 0 ? "−" : "+"} ${+Math.abs(y).toPrecision(digits)}i`;
}
function point(plane, event, origin, width) {
  const r = plane.getBoundingClientRect();
  return [origin[0] + ((event.clientX-r.left)/r.width-.5)*width,
          origin[1] + (.5-(event.clientY-r.top)/r.height)*width];
}
function marker() {
  const x = 50+100*(c[0]-center[0])/span, y = 50-100*(c[1]-center[1])/span;
  const indicator = mandel.querySelector(".mj-parameter");
  indicator.style.display = x>=0 && x<=100 && y>=0 && y<=100 ? "" : "none";
  if (!indicator.style.display) indicator.setAttribute("transform", `translate(${x} ${y})`);
}
const mandelIterations = get("limit");
const juliaIterations = get("j-limit");
function drawM() {
  const limit = mandelIterations.value === "Auto"
    ? 50 + Math.round(32 * Math.log2(full/span))
    : Number(mandelIterations.value);
  renderM({center, span, limit});
  marker();
}
const critical = get("critical");
// Compare the tail in complex coordinates, starting with the smallest candidate.
function detectedPeriod(samples) {
  for (let period = 1; period + Math.max(12, 3 * period) <= samples.length; period++) {
    const comparisons = Math.max(12, 3 * period);
    let matches = true;
    for (let i = samples.length - comparisons; i < samples.length; i++) {
      const [x, y] = samples[i];
      const [previousX, previousY] = samples[i - period];
      if (Math.hypot(x - previousX, y - previousY) > 1e-10) {
        matches = false;
        break;
      }
    }
    if (matches) return period;
  }
  return null;
}
function orbit() {
  const start = critical.checked ? [0, 0] : seed;
  const group = julia.querySelector("g");
  group.replaceChildren();
  const readout = get("seed");
  if (!start) {
    readout.textContent = "";
    return;
  }
  let [x,y] = start;
  const radius = Math.max(2, Math.hypot(...c));
  const samples = [];
  let escaped = false;
  function add(tag, attrs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
    group.append(node);
  }
  const limit = critical.checked ? 1000 : 50;
  for (let n=0; n<=limit; n++) {
    samples.push([x,y]);
    if (Math.hypot(x,y)>radius) {
      escaped = true;
      break;
    }
    [x,y] = [x*x-y*y+c[0], 2*x*y+c[1]];
  }
  if (critical.checked) {
    const period = escaped ? null : detectedPeriod(samples);
    readout.textContent = period ? `z₀=0, period=${period}` : "z₀=0";
  } else {
    readout.textContent = "z₀=" + format(start, 7);
  }
  const points = samples.map(([x,y]) => [50+100*x/juliaSpan, 50-100*y/juliaSpan]);
  // Composite each step separately so repeated visits reinforce one another.
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i-1], [x2, y2] = points[i];
    add("line", {x1, y1, x2, y2, opacity: .35});
  }
  for (const [cx,cy] of points) add("circle", {cx,cy,r: .45, opacity: .6});
  add("circle", {cx:points[0][0],cy:points[0][1],r:.85,fill:"white"});
}
function drawJ() {
  download.disabled = true;
  renderJ({center:[0,0], span:juliaSpan, c, limit:Number(juliaIterations.value)});
  orbit();
}
download.onclick = async () => {
  const canvas = document.createElement("canvas");
  canvas.width = juliaCanvas.width;
  canvas.height = juliaCanvas.height;
  const context = canvas.getContext("2d");
  context.drawImage(juliaCanvas, 0, 0);
  const filename = `julia-c-${c[0]}_${c[1]}i.png`;
  if (critical.checked) {
    const svg = julia.querySelector("svg").cloneNode(true);
    svg.setAttribute("width", canvas.width);
    svg.setAttribute("height", canvas.height);
    const style = getComputedStyle(julia.querySelector(".mj-orbit"));
    const group = svg.querySelector("g");
    for (const property of ["stroke", "stroke-width", "fill", "filter"])
      group.style.setProperty(property, style.getPropertyValue(property));
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await image.decode();
    context.drawImage(image, 0, 0);
  }
  canvas.toBlob(blob => {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }, "image/png");
};
function setC(value) {
  c = value;
  field.value = format(c, 17);
  field.setCustomValidity("");
  marker();
  drawJ();
}
field.oninput = () => field.setCustomValidity("");
field.form.onsubmit = event => {
  event.preventDefault();
  const value = parse(field.value);
  if (value && value.every(Number.isFinite)) {
    clearTimeout(pendingClick?.timer);
    pendingClick = null;
    setC(value);
  }
  else {
    field.setCustomValidity("Enter a complex number such as −0.8 + 0.156i.");
    field.reportValidity();
  }
};
const selection = mandel.querySelector(".mj-selection");
let gesture = null, pendingClick = null;

function finishClick() {
  if (!pendingClick) return;
  clearTimeout(pendingClick.timer);
  setC(pendingClick.value);
  pendingClick = null;
}
function handleClick(event) {
  const value = point(mandel, event, center, span);
  if (pendingClick && Math.hypot(event.clientX-pendingClick.x, event.clientY-pendingClick.y) <= 6) {
    clearTimeout(pendingClick.timer);
    pendingClick = null;
    zoom(.5, value);
  } else {
    finishClick();
    pendingClick = {value, x:event.clientX, y:event.clientY, timer:setTimeout(finishClick, 350)};
  }
}
function endGesture() {
  gesture = null;
  selection.setAttribute("width", 0);
}
function updateBox(event) {
  const {left, top, width, height} = mandel.getBoundingClientRect();
  const clamp = v => Math.max(0, Math.min(1, v));
  const x0 = clamp((gesture.x-left)/width), y0 = clamp((gesture.y-top)/height);
  const x1 = clamp((event.clientX-left)/width), y1 = clamp((event.clientY-top)/height);
  const side = Math.max(Math.abs(x1-x0), Math.abs(y1-y0));
  // Fit both corners in a square so that zooming preserves the complex-plane scale.
  const start = (a,b) => Math.max(0, Math.min(1-side, (a+b-side)/2));
  const x = start(x0,x1), y = start(y0,y1);
  if (side * width >= 5) gesture.dragged = true;
  if (gesture.dragged) {
    for (const [key, value] of Object.entries({x,y,width:side,height:side}))
      selection.setAttribute(key, 100*value);
  }
  return {side, center:[center[0]+(x+side/2-.5)*span, center[1]+(.5-y-side/2)*span]};
}
mandel.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0 || gesture) return;
  gesture = {id:event.pointerId, x:event.clientX, y:event.clientY, dragged:false};
  mandel.setPointerCapture(event.pointerId);
};
mandel.onpointermove = event => {
  if (gesture?.id === event.pointerId) updateBox(event);
};
mandel.onpointerup = event => {
  if (gesture?.id !== event.pointerId) return;
  const box = updateBox(event);
  if (!gesture.dragged) handleClick(event);
  else if (box.side * mandel.clientWidth >= 5) zoom(box.side, box.center);
  endGesture();
};
mandel.onpointercancel = mandel.onlostpointercapture = event => {
  if (gesture?.id === event.pointerId) endGesture();
};
function zoom(factor, anchor) {
  center = [...anchor];
  span = Math.min(full, Math.max(1e-11, span*factor));
  drawM();
}
mandelIterations.onchange = drawM;
juliaIterations.onchange = drawJ;
get("reset").onclick = () => {
  center = initialCenter;
  span = full;
  mandelIterations.value = "50";
  drawM();
};
critical.onchange = () => { seed = null; orbit(); };
function trace(event) {
  if (critical.checked) return;
  seed = point(julia,event,[0,0],juliaSpan);
  orbit();
}
julia.onpointerdown = julia.onpointermove = trace;
julia.onpointerleave = event => { if (!critical.checked && event.pointerType === "mouse") { seed=null; orbit(); } };
julia.onkeydown = event => {
  const d = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,1], ArrowDown:[0,-1]}[event.key];
  if (!d || critical.checked) return;
  event.preventDefault();
  seed = d.map((v,i) => Math.max(-2, Math.min(2, (seed?.[i] || 0)+v*.02)));
  orbit();
};
new ResizeObserver(() => { drawM(); drawJ(); }).observe(mandel);
drawM();
drawJ();
