(() => {
  const motion = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  const size = 576;
  const halfSize = size / 2;
  const flockSize = 42;
  const maxWake = 264;
  const idleLimit = 960;
  const flock = [];
  const path = [];
  let wakeLength = 0;
  let mask;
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
    [650, "216 43 81"], [601, "237 113 17"], [555, "169 155 14"], [511, "11 164 117"],
    [483, "1 146 215"], [451, "46 89 228"], [424, "122 55 220"],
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
    path.length = 0;
    wakeLength = 0;
    canvas.hidden = true;
    context.clearRect(0, 0, size, size);
  }

  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = canvas.height = Math.ceil(size * scale);
    context.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0);
    mask = context.createRadialGradient(halfSize, halfSize, 235, halfSize, halfSize, halfSize - 1);
    mask.addColorStop(0, "white");
    mask.addColorStop(0.55, "rgb(255 255 255 / 0.7)");
    mask.addColorStop(1, "rgb(255 255 255 / 0)");
    reset();
  }

  function start(x, y) {
    flock.length = 0;
    path.length = 0;
    path.push({ x, y, distance: 0, tx: 1, ty: 0 });
    wakeLength = 0;
    for (let i = 0; i < flockSize; i++) {
      const phase = i * 2.399963;
      const radius = 5 + (i % 6) * 1.8;
      flock.push({
        x: x + Math.cos(phase) * radius,
        y: y + Math.sin(phase) * radius,
        vx: -Math.sin(phase) * 16,
        vy: Math.cos(phase) * 16,
        phase,
        depth: i / (flockSize - 1),
        lane: ((i * 5) % 7) - 3,
        band: (i * 5) % spectrum.length,
        weight: 0.68 + (i % 6) * 0.064,
        target: null,
        targetVX: 0,
        targetVY: 0,
        trail: [],
      });
    }
  }

  function recordPointer(x, y) {
    const previous = path.at(-1);
    const dx = x - previous.x;
    const dy = y - previous.y;
    const segment = Math.hypot(dx, dy);
    if (segment < 2) return;
    const distance = previous.distance + segment;
    const tx = dx / segment;
    const ty = dy / segment;
    if (path.length === 1) Object.assign(previous, { tx, ty });
    path.push({ x, y, distance, tx, ty });
    while (path.length > 2 && path[1].distance < distance - maxWake - 30) path.shift();
  }

  // Arc length keeps the lights spaced along the actual route, including around corners.
  function samplePath(distanceBehind) {
    const distance = Math.max(path[0].distance, path.at(-1).distance - distanceBehind);
    let low = 0;
    let high = path.length - 1;
    while (low + 1 < high) {
      const mid = (low + high) >> 1;
      if (path[mid].distance < distance) low = mid;
      else high = mid;
    }
    const from = path[low];
    const to = path[high];
    const mix = (distance - from.distance) / Math.max(1, to.distance - from.distance);
    const tx = from.tx + (to.tx - from.tx) * mix;
    const ty = from.ty + (to.ty - from.ty) * mix;
    const magnitude = Math.hypot(tx, ty);
    return {
      x: from.x + (to.x - from.x) * mix,
      y: from.y + (to.y - from.y) * mix,
      tx: magnitude > 0.2 ? tx / magnitude : to.tx,
      ty: magnitude > 0.2 ? ty / magnitude : to.ty,
    };
  }

  // Reynolds' Boids: local separation, matching velocities, and attraction to neighbors.
  // https://www.red3d.com/cwr/boids/
  function steer(particle, seconds, dt, idle) {
    let separationX = 0, separationY = 0;
    let centerX = 0, centerY = 0, velocityX = 0, velocityY = 0, weight = 0;
    for (const neighbor of flock) {
      if (neighbor === particle) continue;
      const dx = neighbor.x - particle.x;
      const dy = neighbor.y - particle.y;
      const squared = dx * dx + dy * dy;
      if (squared >= 34 * 34) continue;
      const distance = Math.sqrt(squared);
      const influence = 1 - distance / 34;
      centerX += dx * influence;
      centerY += dy * influence;
      velocityX += (neighbor.vx - particle.vx) * influence;
      velocityY += (neighbor.vy - particle.vy) * influence;
      weight += influence;
      const repulsion = Math.max(0, 8 - distance) / Math.max(2, distance);
      separationX -= dx * repulsion;
      separationY -= dy * repulsion;
    }

    const phase = particle.phase + seconds * (2 + particle.weight * 0.7);
    const route = samplePath(4 + particle.depth * wakeLength + Math.sin(phase) * 4);
    const spread = 0.8 + 0.72 * Math.sin(Math.PI * particle.depth);
    const drift = (particle.lane * 3 + Math.sin(phase) * 3.5) * spread;
    const along = Math.cos(phase) * 4;
    const target = {
      x: route.x - route.ty * drift + route.tx * along,
      y: route.y + route.tx * drift + route.ty * along,
    };
    if (particle.target) {
      const dx = target.x - particle.target.x;
      const dy = target.y - particle.target.y;
      const factor = Math.min(1 / dt, 1350 / Math.max(1, Math.hypot(dx, dy)));
      const smoothing = 1 - Math.exp(-20 * dt);
      particle.targetVX += (dx * factor - particle.targetVX) * smoothing;
      particle.targetVY += (dy * factor - particle.targetVY) * smoothing;
    }
    particle.target = target;
    const neighbors = Math.max(1, weight);
    const alignment = (idle < 100 ? 0.65 : 1.3) / neighbors;
    particle.ax = (target.x - particle.x) * 540 + particle.targetVX * 33 - particle.vx * 39
      + separationX * 48 + centerX * 8 / neighbors + velocityX * alignment;
    particle.ay = (target.y - particle.y) * 540 + particle.targetVY * 33 - particle.vy * 39
      + separationY * 48 + centerY * 8 / neighbors + velocityY * alignment;
  }

  function record(particle, time) {
    const trail = particle.trail;
    const endpoint = trail.at(-1);
    if (!endpoint || time - endpoint.time >= 12) {
      trail.push({ x: particle.x, y: particle.y, time });
    }
    const lifetime = 56 + (particle.band % 5) * 11;
    while (trail.length > 1 && trail[0].time < time - lifetime) trail.shift();
  }

  function stroke(points, normal, offset, width, color, opacity) {
    const dx = normal.x * offset;
    const dy = normal.y * offset;
    const first = points[0];
    const end = points.at(-1);
    const gradient = context.createLinearGradient(first.x + dx, first.y + dy, end.x + dx, end.y + dy);
    gradient.addColorStop(0, rgba(color, 0));
    gradient.addColorStop(0.38, rgba(color, opacity * 0.13));
    gradient.addColorStop(0.76, rgba(color, opacity * 0.62));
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
    const glint = incidence ** 16;
    const flicker = 0.73 + 0.27 * (0.5 + 0.5 * Math.sin(seconds * 11 + particle.phase));
    const taper = 1 - 0.65 * particle.depth ** 2.1;
    const intensity = visibility * particle.weight * flicker * taper;
    const dispersion = 3.5 + Math.min(3.6, speed * 0.005) + glint * 2.7;
    const primary = spectrum[particle.band];
    const secondary = spectrum[(particle.band + 3) % spectrum.length];

    const redOffset = (primary.angle - middleAngle) / angleSpan * dispersion;
    const blueOffset = (secondary.angle - middleAngle) / angleSpan * dispersion;
    stroke(points, normal, 0, 8.4 + glint * 3, primary.color, intensity * 0.13);
    stroke(points, normal, blueOffset, 1.7, secondary.color, intensity * 0.73);
    stroke(points, normal, redOffset, 1.55, primary.color, intensity * 0.87);
    stroke(points, normal, 0, 2.75, primary.color, intensity * (0.55 + glint * 0.21));
    stroke(points, normal, 0, 1.1 + glint * 0.8, "255 255 255", intensity * (0.81 + glint * 0.19));

    // A face catches the light briefly as it turns toward the virtual light source.
    if (glint > 0.32) {
      context.save();
      context.translate(particle.x, particle.y);
      context.rotate(direction);
      const radius = 4 + glint * 7;
      context.scale(1.8, 0.53);
      const halo = context.createRadialGradient(0, 0, 0, 0, 0, radius);
      halo.addColorStop(0, rgba("255 255 255", intensity * glint));
      halo.addColorStop(0.24, rgba("228 246 255", intensity * glint * 0.72));
      halo.addColorStop(0.45, rgba(primary.color, intensity * glint * 0.45));
      halo.addColorStop(1, rgba(primary.color, 0));
      context.fillStyle = halo;
      context.fillRect(-radius, -radius, radius * 2, radius * 2);
      context.restore();
    }
  }

  function animate(time) {
    frame = 0;
    const idle = time - lastMove;
    if (idle >= idleLimit) {
      reset();
      return;
    }
    const dt = lastFrame ? Math.min((time - lastFrame) / 1000, 1 / 30) : 1 / 60;
    const visibility = (1 - Math.max(0, (idle - 115) / (idleLimit - 115))) ** 1.55;
    const seconds = time / 1000;
    lastFrame = time;

    const speed = Math.hypot(pointer.vx, pointer.vy);
    const length = Math.min(maxWake, 58 + speed * 0.27) * Math.exp(-Math.max(0, idle - 90) / 320);
    wakeLength += (length - wakeLength) * (1 - Math.exp(-10 * dt));
    const left = pointer.x - halfSize;
    const top = pointer.y - halfSize;
    canvas.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    context.clearRect(0, 0, size, size);
    context.save();
    context.translate(-left, -top);
    context.lineCap = "round";

    for (const particle of flock) steer(particle, seconds, dt, idle);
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
    const velocityScale = Math.min(1000 / elapsed, 1150 / Math.max(distance, 1));
    const vx = pointer ? pointer.vx * 0.26 + dx * velocityScale * 0.74 : 0;
    const vy = pointer ? pointer.vy * 0.26 + dy * velocityScale * 0.74 : 0;
    if (!flock.length || distance > 390) start(x, y);
    recordPointer(x, y);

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
