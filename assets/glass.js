const cards = [...document.querySelectorAll(".glass-card")];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const mouse = matchMedia("(any-hover: hover) and (any-pointer: fine)");
const sceneUrl = new URL("glass-light.webp", document.currentScript.src);

// The sampled transmission and RGB dispersion are inspired by drei MeshTransmissionMaterial.
// https://github.com/pmndrs/drei/blob/master/src/core/MeshTransmissionMaterial.tsx
const vertexSource = `
  attribute vec2 position;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const fragmentSource = `
  precision mediump float;
  uniform sampler2D scene;
  uniform vec2 size;
  uniform vec2 pixelScale;
  uniform vec2 origin;
  uniform vec2 sceneSize;
  uniform vec2 pointer;
  uniform float hover;

  float roundedBox(vec2 point, vec2 halfSize, float radius) {
    vec2 edge = abs(point) - halfSize + radius;
    return length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0) - radius;
  }

  vec3 transmission(vec2 base, vec2 direction, vec2 blur) {
    // Three refractive indices give the thinner edges a blue and cyan fringe.
    vec2 redOffset = direction * 0.94;
    vec2 blueOffset = direction * 1.07;
    vec3 center = vec3(texture2D(scene, base + redOffset).r,
                       texture2D(scene, base + direction).g,
                       texture2D(scene, base + blueOffset).b);
    vec3 scattered = texture2D(scene, base + direction + vec2(0.91, 0.41) * blur).rgb;
    scattered += texture2D(scene, base + direction + vec2(-0.84, 0.55) * blur).rgb;
    scattered += texture2D(scene, base + direction + vec2(0.22, -0.98) * blur).rgb;
    scattered += texture2D(scene, base + direction + vec2(-0.36, -0.75) * blur).rgb;
    scattered += texture2D(scene, base + direction + vec2(0.49, 0.88) * blur).rgb;
    return center * 0.28 + scattered * 0.144;
  }

  void main() {
    vec2 pixel = gl_FragCoord.xy * pixelScale;
    pixel.y = size.y - pixel.y;
    vec2 point = pixel - size * 0.5;
    vec2 halfSize = size * 0.5 - 0.75;
    float radius = 22.0;
    float edge = roundedBox(point, halfSize, radius);
    float coverage = 1.0 - smoothstep(-1.0, 0.7, edge);
    float bevel = 1.0 - smoothstep(0.0, 27.0, -edge);
    vec2 slope = vec2(
      roundedBox(point + vec2(1.0, 0.0), halfSize, radius)
        - roundedBox(point - vec2(1.0, 0.0), halfSize, radius),
      roundedBox(point + vec2(0.0, 1.0), halfSize, radius)
        - roundedBox(point - vec2(0.0, 1.0), halfSize, radius)
    );
    vec2 lightDelta = (pointer - pixel) / 160.0;
    vec3 normal = normalize(vec3(slope * bevel * 0.9 - lightDelta * min(0.15, hover * 0.15), 1.0));
    vec3 ray = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / 1.49);
    float fresnel = 0.04 + 0.96 * pow(max(1.0 - normal.z, 0.0), 5.0);
    vec2 sceneUV = (origin + pixel) / sceneSize;
    vec2 offset = ray.xy * (22.0 + 20.0 * hover) / sceneSize;
    vec3 throughGlass = transmission(sceneUV, offset, vec2(12.0) / sceneSize);

    vec3 halfVector = normalize(normalize(vec3(lightDelta, 0.56)) + vec3(0.0, 0.0, 1.0));
    float alignment = max(dot(normal, halfVector), 0.0);
    float proximity = exp(-dot(lightDelta, lightDelta) * 0.68);
    float reflection = hover * proximity * pow(alignment, 12.0);
    float rim = exp(-abs(edge + 2.2) * 0.52);
    float caustic = exp(-abs(edge + 7.5) * 0.25) * proximity * hover;
    float edgeLight = max(dot(normal.xy, normalize(vec2(-0.58, -0.82))), 0.0);
    vec3 ice = mix(throughGlass, vec3(0.96, 0.985, 1.0), 0.37 + fresnel);
    ice -= vec3(0.14, 0.075, 0.004) * (bevel * 0.38 + caustic * 0.7);
    ice = mix(ice, vec3(1.0), min(0.83, reflection * 0.68 + rim * (0.21 + edgeLight * 0.74)));
    gl_FragColor = vec4(ice, coverage * (0.81 + bevel * 0.19));
  }
`;

async function createRenderer() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: false });
  if (!gl) return null;

  function compile(kind, source) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  const program = gl.createProgram();
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const image = new Image();
  image.src = sceneUrl;
  await image.decode();
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const uniforms = {};
  for (const name of ["size", "pixelScale", "origin", "sceneSize", "pointer", "hover"]) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }

  return ({ card, field, surface, context, x, y, lift }) => {
    if (gl.isContextLost()) return false;
    const width = surface.width;
    const height = surface.height;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(uniforms.size, card.clientWidth, card.clientHeight);
    gl.uniform2f(uniforms.pixelScale, card.clientWidth / width, card.clientHeight / height);
    gl.uniform2f(uniforms.origin, card.offsetLeft, card.offsetTop - lift * 10);
    gl.uniform2f(uniforms.sceneSize, field.clientWidth, field.clientHeight);
    gl.uniform2f(uniforms.pointer, x * card.clientWidth, y * card.clientHeight);
    gl.uniform1f(uniforms.hover, lift);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    context.globalCompositeOperation = "copy";
    context.drawImage(canvas, 0, 0);
    return true;
  };
}

const glass = cards.map((card) => ({
  card, field: card.parentElement, visible: !("IntersectionObserver" in window),
  x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5,
  lift: 0, velocity: 0, hovered: false, dirty: true,
}));

let renderGlass;
let frame = 0;
let lastTime = 0;
let pointer = null;
let active;

function requestPaint() {
  if (!frame) frame = requestAnimationFrame(paint);
}

function paint(time) {
  frame = 0;
  const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 1 / 60;
  const follow = 1 - Math.exp(-15 * dt);
  let moving = false;

  for (const state of glass) {
    if (!state.visible) continue;
    const { card } = state;
    const target = state.hovered ? 1 : 0;
    const isMoving = Math.abs(state.lift - target) > 0.002 || Math.abs(state.velocity) > 0.014
      || Math.abs(state.x - state.targetX) + Math.abs(state.y - state.targetY) > 0.002;
    if (!state.dirty && !isMoving) continue;

    // Exact integration of a critically damped spring. Its motion is independent of refresh rate.
    const displacement = state.lift - target;
    const decay = Math.exp(-16 * dt);
    const spring = state.velocity + 16 * displacement;
    state.lift = isMoving ? target + (displacement + spring * dt) * decay : target;
    state.velocity = isMoving ? (state.velocity - 16 * spring * dt) * decay : 0;
    state.x = isMoving ? state.x + (state.targetX - state.x) * follow : state.targetX;
    state.y = isMoving ? state.y + (state.targetY - state.y) * follow : state.targetY;

    card.style.setProperty("--lift", String(state.lift));
    card.style.setProperty("--light-x", `${state.x * 100}%`);
    card.style.setProperty("--light-y", `${state.y * 100}%`);
    card.style.setProperty("--tilt-x", `${(0.5 - state.y) * 3.5 * state.lift}deg`);
    card.style.setProperty("--tilt-y", `${(state.x - 0.5) * 4.5 * state.lift}deg`);

    if (renderGlass && card.clientWidth > 1 && card.clientHeight > 1) {
      const scale = Math.min(1, 720 / card.clientWidth, 380 / card.clientHeight);
      const width = Math.ceil(card.clientWidth * scale);
      const height = Math.ceil(card.clientHeight * scale);
      if (!state.surface) {
        state.surface = document.createElement("canvas");
        state.surface.className = "glass-surface";
        state.surface.setAttribute("aria-hidden", "true");
        state.context = state.surface.getContext("2d");
        if (state.context) card.prepend(state.surface);
      }
      if (state.context) {
        if (state.surface.width !== width) state.surface.width = width;
        if (state.surface.height !== height) state.surface.height = height;
        card.classList.toggle("has-glass-render", renderGlass(state));
      }
    }
    state.dirty = isMoving;
    moving ||= isMoving;
  }

  lastTime = moving ? time : 0;
  if (moving) requestPaint();
}

function updatePointer() {
  let next;
  if (pointer && mouse.matches && !reduced.matches) {
    for (const state of glass) {
      if (!state.visible || state.card.classList.contains("awaiting-reveal")) continue;
      const { card, field } = state;
      const bounds = field.getBoundingClientRect();
      const x = (pointer.x - bounds.left - card.offsetLeft) / card.offsetWidth;
      const y = (pointer.y - bounds.top - card.offsetTop) / card.offsetHeight;
      if (x < 0 || x > 1 || y < 0 || y > 1) continue;
      state.targetX = x;
      state.targetY = y;
      next = state;
      break;
    }
  }
  if (active && active !== next) {
    active.hovered = false;
    active.targetX = 0.5;
    active.targetY = 0.5;
    if (reduced.matches) {
      active.lift = 0;
      active.velocity = 0;
      active.x = active.y = 0.5;
      active.dirty = true;
    }
  }
  active = next;
  if (active) active.hovered = true;
  requestPaint();
}

if ("IntersectionObserver" in window) {
  const byCard = new Map(glass.map((state) => [state.card, state]));
  const visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const state = byCard.get(entry.target);
      state.visible = entry.isIntersecting;
      state.dirty = true;
    }
    updatePointer();
  }, { rootMargin: "30px" });

  const reveal = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.remove("awaiting-reveal");
      reveal.unobserve(entry.target);
    }
  }, { threshold: 0.14 });

  for (const { card } of glass) {
    visibility.observe(card);
    if (card.matches(".feature-card") && !reduced.matches && card.getBoundingClientRect().top >= innerHeight) {
      card.classList.add("awaiting-reveal");
      reveal.observe(card);
      card.addEventListener("focusin", () => {
        card.classList.remove("awaiting-reveal");
        reveal.unobserve(card);
      }, { once: true });
    }
  }
}

function refresh() {
  for (const state of glass) state.dirty = true;
  updatePointer();
}

window.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  pointer = { x: event.clientX, y: event.clientY };
  updatePointer();
}, { passive: true });

function clearPointer() {
  pointer = null;
  updatePointer();
}

document.documentElement.addEventListener("pointerleave", clearPointer);
window.addEventListener("blur", clearPointer);
window.addEventListener("scroll", updatePointer, { passive: true });
window.addEventListener("resize", refresh, { passive: true });
mouse.addEventListener("change", clearPointer);
reduced.addEventListener("change", () => {
  if (reduced.matches) {
    for (const card of cards) card.classList.remove("awaiting-reveal");
  }
  clearPointer();
});

createRenderer().then((renderer) => {
  renderGlass = renderer;
  refresh();
}).catch(() => {
  // CSS keeps the material and interaction available without WebGL.
});
