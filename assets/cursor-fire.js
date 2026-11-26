(() => {
  const motion = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  const size = 284;
  const halfSize = size / 2;
  const flockSize = 14;
  const tailLifetime = 117;
  const flock = [];
  const aim = { x: 0, y: 0, vx: 0, vy: 0 };
  let pointer;
  let lastMove = 0;
  let lastFrame = 0;
  let frame = 0;

  canvas.className = "cursor-fire";
  canvas.setAttribute("aria-hidden", "true");
  canvas.hidden = true;
  document.body.append(canvas);

  // Measured diamond dispersion (Peter, CC0) projected through a shallow prism.
  // https://github.com/polyanskiy/refractiveindex.info-database/blob/master/database/data/main/C/nk/Peter.yml
  const spectrum = [
    [650, "196 56 62"], [601, "231 119 37"], [555, "159 164 48"], [511, "33 160 115"],
    [483, "25 144 202"], [451, "58 100 219"], [424, "114 68 200"],
  ].map(([wavelength, color]) => {
    const squared = (wavelength / 1000) ** 2;
    const index = Math.sqrt(1 + 0.3306 * squared / (squared - 0.175 ** 2)
      + 4.3356 * squared / (squared - 0.106 ** 2));
    return { angle: 2 * Math.asin(index * Math.sin(Math.PI / 9)), color };
  });
  const middleAngle = spectrum[3].angle;
  const angleSpan = spectrum.at(-1).angle - spectrum[0].angle;
  const rgba = (rgb, alpha) => `rgb(${rgb} / ${alpha})`;

  function reset() {
    cancelAnimationFrame(frame);
    frame = lastFrame = lastMove = 0;
    pointer = undefined;
    flock.length = 0;
    canvas.hidden = true;
    context.clearRect(0, 0, size, size);
  }

  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.ceil(size * scale);
    context.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0);
    reset();
  }

  function start(x, y, vx, vy) {
    flock.length = 0;
    Object.assign(aim, { x, y, vx, vy });
    for (let i = 0; i < flockSize; i++) {
      const phase = i * 2.399963;
      const radius = 13 + (i % 5) * 5.5;
      flock.push({
        x: x + Math.cos(phase) * radius,
        y: y + Math.sin(phase) * radius,
        vx: vx * 0.35 - Math.sin(phase) * 45,
        vy: vy * 0.35 + Math.cos(phase) * 45,
        phase, radius,
        band: (i * 5) % spectrum.length,
        weight: 0.7 + (i % 4) * 0.12,
        closeToPointer: i % 4 === 0 ? 0.87 : 0.46,
        trail: [],
      });
    }
  }

  // Reynolds' Boids: local separation, matching velocities, and attraction to neighbors.
  // https://www.red3d.com/cwr/boids/
  function steer(particle, seconds) {
    let separationX = 0, separationY = 0;
    let centerX = 0, centerY = 0, velocityX = 0, velocityY = 0, weight = 0;
    for (const neighbor of flock) {
      if (neighbor === particle) continue;
      const dx = neighbor.x - particle.x;
      const dy = neighbor.y - particle.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= 49) continue;
      const influence = 1 - distance / 49;
      centerX += dx * influence;
      centerY += dy * influence;
      velocityX += (neighbor.vx - particle.vx) * influence;
      velocityY += (neighbor.vy - particle.vy) * influence;
      weight += influence;
      const repulsion = Math.max(0, 18 - distance) / Math.max(2, distance);
      separationX -= dx * repulsion;
      separationY -= dy * repulsion;
    }

    const phase = particle.phase + seconds * (1.35 + particle.weight * 0.54);
    const orbitX = Math.cos(phase) * particle.radius;
    const orbitY = Math.sin(phase) * particle.radius * 0.78;
    const aimX = aim.x + (pointer.x - aim.x) * particle.closeToPointer + orbitX;
    const aimY = aim.y + (pointer.y - aim.y) * particle.closeToPointer + orbitY;
    const neighbors = Math.max(0.3, weight);
    particle.ax = (aimX - particle.x) * 105 + aim.vx * 12.8 - particle.vx * 14
      + separationX * 72 + (centerX * 11 + velocityX * 2.2) / neighbors;
    particle.ay = (aimY - particle.y) * 105 + aim.vy * 12.8 - particle.vy * 14
      + separationY * 72 + (centerY * 11 + velocityY * 2.2) / neighbors;
  }

  function record(particle, time) {
    const trail = particle.trail;
    const endpoint = trail.at(-1);
    if (!endpoint || time - endpoint.time >= 12) {
      trail.push({ x: particle.x, y: particle.y, time });
    }
    const lifetime = tailLifetime * (0.74 + (particle.band % 4) * 0.09);
    while (trail.length > 1 && trail[0].time < time - lifetime) trail.shift();
  }

  function stroke(points, normal, offset, width, color, opacity) {
    const dx = normal.x * offset;
    const dy = normal.y * offset;
    const first = points[0];
    const end = points.at(-1);
    const gradient = context.createLinearGradient(first.x + dx, first.y + dy, end.x + dx, end.y + dy);
    gradient.addColorStop(0, rgba(color, 0));
    gradient.addColorStop(0.44, rgba(color, opacity * 0.21));
    gradient.addColorStop(0.82, rgba(color, opacity * 0.69));
    gradient.addColorStop(1, rgba(color, opacity));
    context.strokeStyle = gradient;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(first.x + dx, first.y + dy);
    for (let i = 1; i < points.length - 1; i++) {
      const current = points[i];
      const next = points[i + 1];
      context.quadraticCurveTo(current.x + dx, current.y + dy,
        (current.x + next.x) / 2 + dx, (current.y + next.y) / 2 + dy);
    }
    context.lineTo(end.x + dx, end.y + dy);
    context.stroke();
  }

  function paint(particle, seconds, visibility) {
    const speed = Math.hypot(particle.vx, particle.vy);
    if (particle.trail.length === 0 || speed < 1) return;
    const points = [...particle.trail, particle];
    const first = points[0];
    if (Math.hypot(particle.x - first.x, particle.y - first.y) < 0.65) return;
    const normal = { x: -particle.vy / speed, y: particle.vx / speed };
    const direction = Math.atan2(particle.vy, particle.vx);
    const incidence = Math.max(0, Math.cos(direction - particle.phase - seconds * 3.5));
    const glint = incidence ** 10;
    const flicker = 0.69 + 0.31 * (0.5 + 0.5 * Math.sin(seconds * 11 + particle.phase));
    const intensity = visibility * particle.weight * flicker;
    const dispersion = 2.2 + Math.min(3.2, speed * 0.009) + glint * 1.8;
    const primary = spectrum[particle.band];
    const secondary = spectrum[(particle.band + 3) % spectrum.length];

    stroke(points, normal, 0, 4.2, "105 170 231", intensity * 0.13);
    for (const band of [primary, secondary]) {
      const offset = (band.angle - middleAngle) / angleSpan * dispersion;
      const opacity = intensity * (band === primary ? 0.79 : 0.38);
      stroke(points, normal, offset, 2.6, band.color, opacity * 0.20);
      stroke(points, normal, offset, 0.94, band.color, opacity);
    }
    stroke(points, normal, 0, 0.74, "255 255 255", intensity * (0.45 + glint * 0.5));

    // A face catches the light briefly as it turns toward the virtual light source.
    if (glint > 0.15) {
      const radius = 2.4 + glint * 3.7;
      const halo = context.createRadialGradient(particle.x, particle.y, 0, particle.x, particle.y, radius);
      halo.addColorStop(0, rgba("255 255 255", intensity * glint));
      halo.addColorStop(0.24, rgba("228 246 255", intensity * glint * 0.72));
      halo.addColorStop(0.59, rgba(primary.color, intensity * glint * 0.36));
      halo.addColorStop(1, rgba(primary.color, 0));
      context.fillStyle = halo;
      context.fillRect(particle.x - radius, particle.y - radius, radius * 2, radius * 2);
    }
  }

  function animate(time) {
    frame = 0;
    const idle = time - lastMove;
    if (idle > 790) {
      reset();
      return;
    }
    const dt = lastFrame ? Math.min((time - lastFrame) / 1000, 1 / 30) : 1 / 60;
    const follow = 1 - Math.exp(-21 * dt);
    const speedDecay = Math.exp(-Math.max(0, idle - 26) / 75);
    const visibility = (1 - Math.max(0, (idle - 110) / 680)) ** 1.65;
    const seconds = (time % 120000) / 1000;
    lastFrame = time;

    aim.x += (pointer.x - aim.x) * follow;
    aim.y += (pointer.y - aim.y) * follow;
    const distance = Math.hypot(pointer.x - aim.x, pointer.y - aim.y);
    if (distance > 77) {
      const catchUp = 1 - 77 / distance;
      aim.x += (pointer.x - aim.x) * catchUp;
      aim.y += (pointer.y - aim.y) * catchUp;
    }
    aim.vx += (pointer.vx * speedDecay - aim.vx) * follow;
    aim.vy += (pointer.vy * speedDecay - aim.vy) * follow;
    const left = pointer.x - halfSize;
    const top = pointer.y - halfSize;
    canvas.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    context.clearRect(0, 0, size, size);
    context.save();
    context.translate(-left, -top);
    context.lineCap = "round";

    for (const particle of flock) steer(particle, seconds);
    for (const particle of flock) {
      record(particle, time);
      particle.vx += particle.ax * dt;
      particle.vy += particle.ay * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      paint(particle, seconds, visibility);
    }

    context.restore();
    // Soften distant parts of the wake before they reach the canvas boundary.
    const mask = context.createRadialGradient(halfSize, halfSize, 94, halfSize, halfSize, halfSize - 1);
    mask.addColorStop(0, "white");
    mask.addColorStop(0.48, "rgb(255 255 255 / 0.73)");
    mask.addColorStop(1, "rgb(255 255 255 / 0)");
    context.globalCompositeOperation = "destination-in";
    context.fillStyle = mask;
    context.fillRect(0, 0, size, size);
    context.globalCompositeOperation = "source-over";
    canvas.hidden = false;
    frame = requestAnimationFrame(animate);
  }

  function move(event) {
    if (event.pointerType !== "mouse" || !motion.matches) return;
    const time = performance.now();
    const x = event.clientX;
    const y = event.clientY;
    const dx = pointer ? x - pointer.x : 0;
    const dy = pointer ? y - pointer.y : 0;
    const distance = Math.hypot(dx, dy);
    if (pointer && distance < 0.45) return;
    const elapsed = Math.max(7, time - lastMove);
    const velocityScale = Math.min(1000 / elapsed, 680 / Math.max(distance, 1));
    const vx = pointer ? pointer.vx * 0.26 + dx * velocityScale * 0.74 : 0;
    const vy = pointer ? pointer.vy * 0.26 + dy * velocityScale * 0.74 : 0;
    if (!flock.length || distance > 160) start(x, y, vx, vy);

    pointer = { x, y, vx, vy };
    lastMove = time;
    if (!frame) frame = requestAnimationFrame(animate);
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });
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
