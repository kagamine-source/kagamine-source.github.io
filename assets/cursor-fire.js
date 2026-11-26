(() => {
  const motion = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)");
  const size = 184;
  const center = size / 2;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  canvas.className = "cursor-fire";
  canvas.setAttribute("aria-hidden", "true");
  canvas.hidden = true;
  document.body.append(canvas);

  // Peter's measured diamond dispersion (CC0) feeds a minimum-deviation prism model.
  // https://github.com/polyanskiy/refractiveindex.info-database/blob/master/database/data/main/C/nk/Peter.yml
  // Wavelength-split gem rendering reference: https://github.com/gkjohnson/three-mesh-bvh/blob/master/example/diamond.js
  const spectrum = [
    [655, "211,63,58", 0.68],
    [600, "222,124,41", 0.93],
    [551, "148,165,35", 0.86],
    [510, "38,167,107", 0.79],
    [478, "29,143,195", 0.95],
    [450, "57,104,228", 0.88],
    [425, "111,71,204", 0.67],
  ].map(([wavelength, color, intensity]) => {
    const wavelengthSquared = (wavelength / 1000) ** 2;
    const index = Math.sqrt(1
      + 0.3306 * wavelengthSquared / (wavelengthSquared - 0.175 ** 2)
      + 4.3356 * wavelengthSquared / (wavelengthSquared - 0.106 ** 2));
    const halfApex = Math.PI / 9;
    return { angle: 2 * Math.asin(index * Math.sin(halfApex)), color, intensity };
  });
  const redAngle = spectrum[0].angle;
  const spectralSpan = spectrum.at(-1).angle - redAngle;
  const colorAt = (color, opacity) => `rgba(${color},${opacity})`;
  const facets = [];
  let point;
  let lastEmission;
  let frame = 0;
  let emissionIndex = 0;
  let heading = 0;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    point = lastEmission = undefined;
    facets.length = 0;
    canvas.hidden = true;
    context.clearRect(0, 0, size, size);
  }

  function setResolution() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.ceil(size * scale);
    context.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0);
    reset();
  }

  function fillFacet(points, fill) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) context.lineTo(...points[i]);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
  }

  function paintSpectrum(length, width, alpha, tilt) {
    const light = context.createLinearGradient(0, -width, 0, width);
    light.addColorStop(0, colorAt(spectrum[0].color, 0));
    for (const band of spectrum) {
      const dispersion = (band.angle - redAngle) / spectralSpan;
      light.addColorStop(0.08 + dispersion * 0.84, colorAt(band.color, alpha * band.intensity));
    }
    light.addColorStop(1, colorAt(spectrum.at(-1).color, 0));
    context.save();
    context.rotate(tilt);
    fillFacet([
      [-2, 0], [length * 0.29, -width * 0.63], [length * 0.81, -width],
      [length, width * 0.24], [length * 0.63, width], [length * 0.23, width * 0.39],
    ], light);
    context.restore();
  }

  function paintGlint(length, alpha) {
    const halo = context.createRadialGradient(0, 0, 0, 0, 0, 6);
    halo.addColorStop(0, colorAt("255,255,255", alpha));
    halo.addColorStop(0.39, colorAt("190,219,249", alpha * 0.63));
    halo.addColorStop(1, colorAt("101,164,227", 0));
    context.fillStyle = halo;
    context.fillRect(-6, -6, 12, 12);

    const light = context.createLinearGradient(-length, 0, length * 0.53, 0);
    light.addColorStop(0, colorAt("113,159,210", 0));
    light.addColorStop(0.37, colorAt("143,179,226", alpha * 0.64));
    light.addColorStop(0.64, colorAt("255,255,255", alpha));
    light.addColorStop(1, colorAt("104,155,211", 0));
    for (const scale of [1, 0.59]) {
      const reach = length * scale;
      fillFacet([[-reach, 0], [-1.1, -0.65], [0, -1.5], [reach * 0.53, 0], [0, 1.3], [-1.1, 0.65]], light);
      context.rotate(Math.PI * 0.49);
    }
  }

  function emit(time, speed) {
    const angle = heading + emissionIndex * 2.39996;
    const sizeVariation = 0.5 + 0.5 * Math.sin(emissionIndex * 3.81 + 0.7);
    const radius = 21 + sizeVariation * 11;
    // Successive facets turn through different angles as the virtual stone moves.
    const energy = Math.min(1, 0.69 + speed * 0.31);
    facets.push({
      born: time, angle, radius, energy,
      length: 15 + sizeVariation * 13 + energy * 6,
      width: 2.5 + sizeVariation * 2.9,
      turn: Math.sin(emissionIndex * 1.61) * 0.19,
      life: 285 + sizeVariation * 195,
      driftX: Math.cos(heading) * 6,
      driftY: Math.sin(heading) * 6,
    });
    if (facets.length > 6) facets.shift();
    emissionIndex++;
    lastEmission = { x: point.x, y: point.y, time };
  }

  function paint(time) {
    frame = 0;
    context.clearRect(0, 0, size, size);
    while (facets.length && time - facets[0].born >= facets[0].life) facets.shift();
    let visible = false;
    for (const facet of facets) {
      const age = Math.max(0, time - facet.born);
      const progress = age / facet.life;
      if (progress >= 1) continue;
      const fadeIn = Math.min(1, (age + 19) / 36);
      const fade = fadeIn * (1 - progress) ** 1.6 * facet.energy;
      const radius = facet.radius + progress * 7;
      const angle = facet.angle + facet.turn * progress;
      const x = center + Math.cos(angle) * radius - facet.driftX * progress;
      const y = center + Math.sin(angle) * radius - facet.driftY * progress;

      context.save();
      context.translate(x, y);
      context.rotate(angle);
      paintSpectrum(facet.length * (0.92 + progress * 0.19), facet.width, fade * 0.95, facet.turn);
      paintGlint(facet.length * 0.53, Math.min(1, fade * 1.35));
      context.restore();
      visible = true;
    }

    canvas.hidden = !visible;
    if (visible) frame = requestAnimationFrame(paint);
  }

  function move(event) {
    if (event.pointerType !== "mouse" || !motion.matches) return;
    const time = performance.now();
    const dx = point ? event.clientX - point.x : 0;
    const dy = point ? event.clientY - point.y : 0;
    const distance = Math.hypot(dx, dy);
    const speed = point ? distance / Math.max(8, time - point.time) : 0.65;
    if (distance > 0.6) heading = Math.atan2(dy, dx);
    point = { x: event.clientX, y: event.clientY, time };
    canvas.style.transform = `translate3d(${point.x - center}px, ${point.y - center}px, 0)`;

    if (!lastEmission || (time - lastEmission.time > 45
        && Math.hypot(point.x - lastEmission.x, point.y - lastEmission.y) > 9)) {
      emit(time, speed);
      if (!frame) frame = requestAnimationFrame(paint);
    }
  }

  setResolution();
  window.addEventListener("resize", setResolution, { passive: true });
  window.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", reset);
  window.addEventListener("pointercancel", reset);
  window.addEventListener("blur", reset);
  window.addEventListener("pagehide", reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  motion.addEventListener("change", reset);
})();
