// Render scanlines off the UI thread using JavaScript's double precision.
self.onmessage = ({data}) => {
  const {size, center, span, c, limit, colors} = data;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const radius = c ? Math.max(2, Math.hypot(...c)) : 2;
  const threshold = c ? radius*radius : 8;
  for (let row = 0; row < size; row++) {
    const py = center[1] + (0.5 - (row + 0.5) / size) * span;
    for (let col = 0; col < size; col++) {
      const px = center[0] + ((col + 0.5) / size - 0.5) * span;
      const a = c ? c[0] : px, b = c ? c[1] : py;
      let x = px, y = py;
      let n = 0;
      while (n < limit && (c ? x*x + y*y <= threshold : x*x + y*y < threshold)) {
        const next = x*x - y*y + a;
        y = 2*x*y + b;
        x = next;
        n++;
      }
      const offset = (row * size + col) * 4;
      if (c ? x*x + y*y > threshold : n < limit) {
        const index = 4 * (n % limit);
        for (let k = 0; k < 3; k++) pixels[offset+k] = colors[index+k];
      }
      pixels[offset+3] = 255;
    }
  }
  self.postMessage(pixels, [pixels.buffer]);
};
