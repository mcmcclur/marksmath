// Sample the Ocean gradient once per escape count (mandelzoom's Match MaxIter).
const oceanLight = [219, 249, 247];
const oceanDark = [9, 67, 129];
const textureWidth = 256;
function makePalette(length) {
  const colors = new Uint8Array(textureWidth * Math.ceil(length / textureWidth) * 4);
  for (let i = 0; i < length; i++) {
    const t = i / Math.max(1, length - 1);
    for (let k = 0; k < 3; k++)
      colors[4*i+k] = Math.round(oceanLight[k] + t*(oceanDark[k]-oceanLight[k]));
    colors[4*i+3] = 255;
  }
  return colors;
}

// One full-screen triangle. Each fragment iterates its own initial condition.
function gpuRenderer(canvas, preserveDrawingBuffer) {
  const gl = canvas.getContext("webgl2", {alpha: false, antialias: false, preserveDrawingBuffer});
  if (!gl) return null;
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(2.0*p-1.0, 0, 1);
    }`);
  attach(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform vec2 center, parameter;
    uniform float size, span, radius;
    uniform int julia, limit;
    uniform highp sampler2D colors;
    out vec4 color;
    void main() {
      vec2 p = center + (gl_FragCoord.xy / size - 0.5) * span;
      vec2 z = p;
      vec2 c = julia == 1 ? parameter : p;
      int n = 0;
      while (n < limit && (julia == 1 ? dot(z,z) <= radius*radius : dot(z,z) < 8.0)) {
        z = vec2(z.x*z.x-z.y*z.y, 2.0*z.x*z.y) + c;
        n++;
      }
      bool escaped = julia == 1 ? dot(z,z) > radius*radius : n < limit;
      int i = n % limit;
      color = escaped ? texelFetch(colors, ivec2(i % ${textureWidth}, i / ${textureWidth}), 0)
                      : vec4(0,0,0,1);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const u = Object.fromEntries(["center","parameter","size","span","radius","julia","limit","colors"]
    .map(name => [name, gl.getUniformLocation(program, name)]));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.uniform1i(u.colors, 0);
  let uploaded;
  return ({center, c, size, span, limit, colors}) => {
    gl.viewport(0, 0, size, size);
    gl.uniform2fv(u.center, center);
    gl.uniform2fv(u.parameter, c || [0,0]);
    gl.uniform1i(u.julia, Number(Boolean(c)));
    gl.uniform1i(u.limit, limit);
    gl.uniform1f(u.size, size);
    gl.uniform1f(u.span, span);
    gl.uniform1f(u.radius, c ? Math.max(2, Math.hypot(...c)) : 2);
    if (colors !== uploaded) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, textureWidth, colors.length/(4*textureWidth),
                    0, gl.RGBA, gl.UNSIGNED_BYTE, colors);
      uploaded = colors;
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

export function createRenderer(plane, onRendered) {
  const cpu = plane.querySelector("canvas");
  const gpu = cpu.cloneNode(false);
  plane.prepend(gpu);
  let drawGPU = gpuRenderer(gpu, Boolean(onRendered));
  let worker, frame, latest, colors, paletteLength;
  gpu.addEventListener("webglcontextlost", () => {
    drawGPU = null;
    if (latest) render(latest);
  });
  function render(options) {
    latest = options;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const size = Math.max(1, Math.min(1024, Math.round(plane.clientWidth * devicePixelRatio)));
      if (paletteLength !== options.limit) {
        paletteLength = options.limit;
        colors = makePalette(paletteLength);
      }
      const data = {...options, size, colors};
      const useGPU = drawGPU && options.span / size > 2e-6 &&
        (!options.c || Math.hypot(...options.c) < 1e12);
      worker?.terminate();
      worker = null;
      const target = useGPU ? gpu : cpu;
      if (target.width !== size || target.height !== size) target.width = target.height = size;
      if (useGPU) {
        drawGPU(data);
        cpu.hidden = true;
        gpu.hidden = false;
        onRendered?.(gpu);
      } else {
        worker = new Worker(new URL("./escape-worker.js", import.meta.url));
        worker.onmessage = ({data: pixels}) => {
          cpu.getContext("2d").putImageData(new ImageData(pixels, size, size), 0, 0);
          cpu.hidden = false;
          gpu.hidden = true;
          onRendered?.(cpu);
          worker.terminate();
          worker = null;
        };
        worker.postMessage(data);
      }
    });
  }
  return render;
}
