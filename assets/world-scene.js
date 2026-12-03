const vertexSource = `
attribute vec2 aPosition;

void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const fragmentSource = `
precision highp float;

uniform vec2 uResolution;
uniform vec3 uEye;
uniform vec3 uAim;
uniform float uFocal;

const float FAR = 1000.0;
const float BEAM_Y = 1.11;
const vec3 LENS_A = vec3(-3.75, 1.11, 0.0);
const vec3 LENS_B = vec3(-1.12, 1.11, 0.0);
const vec3 PRISM = vec3(1.48, 0.91, 0.0);
const vec3 SPHERE = vec3(4.06, 1.03, -0.08);

struct Surface {
  vec2 limits;
  vec3 nearNormal;
  vec3 farNormal;
};

vec2 sphereLimits(vec3 origin, vec3 direction, vec3 center, float radius) {
  vec3 local = origin - center;
  float projection = dot(local, direction);
  float discriminant = projection * projection - dot(local, local) + radius * radius;
  if (discriminant < 0.0) return vec2(FAR, -FAR);
  float extent = sqrt(discriminant);
  return vec2(-projection - extent, -projection + extent);
}

Surface lens(vec3 origin, vec3 direction, vec3 center, float radius, float offset) {
  vec3 first = center - vec3(offset, 0.0, 0.0);
  vec3 second = center + vec3(offset, 0.0, 0.0);
  vec2 a = sphereLimits(origin, direction, first, radius);
  vec2 b = sphereLimits(origin, direction, second, radius);
  vec2 limits = vec2(max(a.x, b.x), min(a.y, b.y));
  vec3 nearCenter = a.x > b.x ? first : second;
  vec3 farCenter = a.y < b.y ? first : second;
  return Surface(limits, normalize(origin + direction * limits.x - nearCenter),
    normalize(origin + direction * limits.y - farCenter));
}

void plane(vec3 origin, vec3 direction, vec3 normal, float level, inout Surface hit) {
  float distanceToPlane = dot(normal, origin) - level;
  float speed = dot(normal, direction);
  if (abs(speed) < 0.00001) {
    if (distanceToPlane > 0.0) hit.limits = vec2(FAR, -FAR);
    return;
  }
  float distanceRay = -distanceToPlane / speed;
  if (speed < 0.0 && distanceRay > hit.limits.x) {
    hit.limits.x = distanceRay;
    hit.nearNormal = normal;
  }
  if (speed > 0.0 && distanceRay < hit.limits.y) {
    hit.limits.y = distanceRay;
    hit.farNormal = normal;
  }
}

Surface triangularPrism(vec3 origin, vec3 direction) {
  vec3 point = origin - PRISM;
  Surface hit = Surface(vec2(-FAR, FAR), vec3(0.0), vec3(0.0));
  vec3 front = vec3(0.22, 0.0, 0.9755);
  vec3 right = vec3(0.8194, 0.541, -0.1848);
  vec3 left = vec3(-0.8194, 0.541, 0.1848);
  vec3 floor = vec3(0.0, -1.0, 0.0);
  plane(point, direction, front, .72, hit);
  plane(point, direction, -front, .72, hit);
  plane(point, direction, right, .50, hit);
  plane(point, direction, left, .50, hit);
  plane(point, direction, floor, .68, hit);
  plane(point, direction, normalize(front + right), .845, hit);
  plane(point, direction, normalize(front + left), .845, hit);
  plane(point, direction, normalize(-front + right), .845, hit);
  plane(point, direction, normalize(-front + left), .845, hit);
  plane(point, direction, normalize(floor + front), .973, hit);
  plane(point, direction, normalize(floor - front), .973, hit);
  plane(point, direction, vec3(0.0, 1.0, 0.0), .892, hit);
  return hit;
}

Surface opticalSurface(vec3 origin, vec3 direction, int objectId) {
  if (objectId == 0) return lens(origin, direction, LENS_A, 1.311, .733);
  if (objectId == 1) return lens(origin, direction, LENS_B, 1.11, .812);
  if (objectId == 2) return triangularPrism(origin, direction);
  vec2 limits = sphereLimits(origin, direction, SPHERE, .92);
  return Surface(limits, normalize(origin + direction * limits.x - SPHERE),
    normalize(origin + direction * limits.y - SPHERE));
}

float gaussian(float distance, float width) {
  float inputValue = distance / width;
  return exp(-inputValue * inputValue);
}

float ellipse(vec2 point, vec2 center, vec2 scale) {
  vec2 local = (point - center) / scale;
  return exp(-dot(local, local));
}

vec3 studioFloor(vec2 point) {
  vec3 color = mix(vec3(.767, .855, .955), vec3(.968, .985, .993),
    smoothstep(-1.3, 7.0, point.y));
  color = mix(color, vec3(.885, .939, .977), smoothstep(3.0, 26.0, length(point)));
  vec2 layout = abs(fract((point + .08) * 2.0 + .5) - .5) * .5;
  float hairline = 1.0 - smoothstep(.003, .014 + .001 * length(point), min(layout.x, layout.y));
  float etched = hairline * exp(-.09 * abs(point.y - .08)) * (1.0 - smoothstep(8., 24., abs(point.x)));
  color -= vec3(.086, .060, .038) * etched * .43;
  color -= vec3(.078, .06, .037) * gaussian(point.y, .015) * (1.0 - smoothstep(7.2, 8.5, abs(point.x)));

  // Soft contact shadows and focused caustics keep the glass grounded in the same studio.
  float shadow =
    1.15 * ellipse(point, LENS_A.xz + vec2(.06, .12), vec2(.67, .85)) +
    .82 * ellipse(point, LENS_B.xz + vec2(.07, .09), vec2(.46, .63)) +
    1.1 * ellipse(point, PRISM.xz + vec2(.17, .18), vec2(.85, .62)) +
    .89 * ellipse(point, SPHERE.xz + vec2(.12, .13), vec2(.82, .82));
  color -= shadow * vec3(.168, .123, .065);
  float focus =
    ellipse(point, LENS_A.xz + vec2(.68, -.17), vec2(.39, .10)) +
    ellipse(point, LENS_B.xz + vec2(.59, -.13), vec2(.29, .08)) +
    ellipse(point, PRISM.xz + vec2(.56, -.54), vec2(.60, .14)) +
    ellipse(point, SPHERE.xz + vec2(.48, -.34), vec2(.31, .15));
  color += focus * vec3(-.061, .031, .082);
  color += gaussian(length((point - SPHERE.xz - vec2(.25, -.25)) * vec2(1.3, 1.0)) - .43, .027) *
    ellipse(point, SPHERE.xz + vec2(.43, -.18), vec2(.6, .37)) * vec3(.061, .09, .05);
  return color;
}

float stripLight(vec3 direction, vec3 aim, vec3 along, float lengthSpread, float width) {
  vec3 across = normalize(cross(aim, along));
  return gaussian(dot(direction, along), lengthSpread) * gaussian(dot(direction, across), width) *
    smoothstep(.46, .88, dot(direction, aim));
}

vec3 environment(vec3 origin, vec3 direction, bool panels) {
  vec3 color = mix(vec3(.898, .942, .986), vec3(.813, .896, .976),
    gaussian(direction.y - .08, .27));
  if (direction.y < -.001) {
    float distanceToFloor = -origin.y / direction.y;
    if (distanceToFloor > 0.0) {
      vec2 point = origin.xz + distanceToFloor * direction.xz;
      color = mix(studioFloor(point), color, smoothstep(10., 52., distanceToFloor));
    }
  }
  if (panels) {
    color -= gaussian(direction.y + .17, .20) * vec3(.385, .299, .183);
    color -= gaussian(dot(direction, normalize(vec3(-.48, -.2, -.85))) - 1.0, .18) * vec3(.27, .18, .09);
    vec3 key = normalize(vec3(-.55, .69, .45));
    vec3 fill = normalize(vec3(.26, .53, -.81));
    float softbox = stripLight(direction, key, normalize(cross(key, vec3(0., 1., 0.))), .49, .096);
    float kicker = stripLight(direction, fill, normalize(cross(fill, vec3(1., 0., .1))), .55, .044);
    color = mix(color, vec3(1.0, 1.0, 1.0), clamp(softbox + kicker * .92, 0.0, 1.0));
  }
  return color;
}

vec3 throughGlass(vec3 point, vec3 direction, vec3 normal, int objectId, float index) {
  vec3 inside = refract(direction, normal, 1.0 / index);
  vec3 start = point + inside * .003;
  Surface farSlice = opticalSurface(start, inside, objectId);
  float thickness = max(0.0, farSlice.limits.y);
  vec3 end = start + inside * thickness;
  vec3 outRay = refract(inside, -farSlice.farNormal, index);
  if (dot(outRay, outRay) < .1) {
    vec3 bounce = reflect(inside, farSlice.farNormal);
    start = end + bounce * .003;
    farSlice = opticalSurface(start, bounce, objectId);
    end = start + bounce * max(0.0, farSlice.limits.y);
    outRay = refract(bounce, -farSlice.farNormal, index);
    if (dot(outRay, outRay) < .1) {
      return environment(end, reflect(bounce, farSlice.farNormal), true) * vec3(.64, .79, .92);
    }
  }
  vec3 transmitted = environment(end, outRay, true);
  // Illuminate the optical path on each inside surface with wavelength-dependent tint.
  float path = gaussian(point.y - BEAM_Y, .058) * gaussian(point.z, .63);
  transmitted += path * vec3(-.020, .026, .091);
  return transmitted;
}

vec3 shadeGlass(vec3 point, vec3 direction, vec3 normal, int objectId) {
  vec3 mirrorDirection = reflect(direction, normal);
  vec3 reflection = environment(point, mirrorDirection, true);
  float index = objectId == 2 ? 1.526 : 1.477;
  vec3 middle = throughGlass(point, direction, normal, objectId, index);
  vec3 dispersion = throughGlass(point, direction, normal, objectId, index + .031);
  vec3 transmitted = vec3(middle.r, mix(middle.g, dispersion.g, .37), dispersion.b);
  float cosine = clamp(dot(-direction, normal), 0.0, 1.0);
  float fresnel = .041 + .959 * pow(1.0 - cosine, 4.7);
  vec3 absorption = objectId == 1 || objectId == 3 ? vec3(.77, .901, .980) : vec3(.919, .968, .995);
  transmitted *= absorption;
  vec3 glass = mix(transmitted, reflection, fresnel);
  vec3 key = normalize(vec3(-.87, .24, -.43));
  vec3 soft = normalize(vec3(.49, .62, .60));
  float specular = stripLight(mirrorDirection, key, normalize(cross(key, vec3(0., 1., 0.))), .43, .074);
  specular += stripLight(mirrorDirection, soft, normalize(cross(soft, vec3(0., 1., .2))), .43, .089) * .85;
  glass += specular * mix(.22, .68, fresnel) * vec3(.97, 1.0, 1.04);
  glass += vec3(-.026, -.013, .006) * pow(1.0 - cosine, 2.0);
  return glass;
}

float segmentDistance(vec3 eye, vec3 ray, vec3 start, vec3 end, float limitDepth) {
  vec3 side = end - start;
  vec3 local = eye - start;
  float lengthSquared = dot(side, side);
  float skew = dot(ray, side);
  float projection = dot(ray, local);
  float u = clamp((dot(local, side) - skew * projection) / max(.00001, lengthSquared - skew * skew),
    0.0, 1.0);
  float t = clamp(u * skew - projection, 0.0, limitDepth);
  u = clamp(dot(eye + ray * t - start, side) / lengthSquared, 0.0, 1.0);
  return length(eye + ray * t - start - side * u);
}

vec3 beam(vec3 eye, vec3 direction, float limitDepth) {
  float onAxis = segmentDistance(eye, direction, vec3(-7.8, BEAM_Y, 0.), vec3(2.05, BEAM_Y, 0.), limitDepth);
  float longBeam = segmentDistance(eye, direction, vec3(2.05, BEAM_Y, 0.),
    vec3(7.05, .48, -.12), limitDepth);
  float core = gaussian(min(onAxis, longBeam), .014);
  float glow = gaussian(min(onAxis, longBeam), .056);
  vec3 color = core * vec3(-.23, .047, .059) + glow * vec3(-.038, .018, .039);
  float red = segmentDistance(eye, direction, vec3(1.62, 1.067, .045),
    vec3(7., .45, .89), limitDepth);
  float teal = segmentDistance(eye, direction, vec3(1.62, 1.074, .05),
    vec3(7., .73, .53), limitDepth);
  float blue = segmentDistance(eye, direction, vec3(1.62, 1.083, .055),
    vec3(7., .982, .13), limitDepth);
  color += gaussian(red, .009) * vec3(.07, -.086, -.075);
  color += gaussian(teal, .01) * vec3(-.19, .066, .022);
  color += gaussian(blue, .012) * vec3(-.16, -.06, .061);
  return color;
}

void main() {
  vec2 screen = (2.0 * gl_FragCoord.xy - uResolution) / uResolution.y;
  vec3 forward = normalize(uAim - uEye);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 vertical = cross(right, forward);
  vec3 direction = normalize(right * screen.x + vertical * screen.y + forward * uFocal);
  vec3 color = environment(uEye, direction, false);
  float depth = direction.y < -.001 ? min(FAR, -uEye.y / direction.y) : FAR;
  int objectId = -1;
  vec3 normal = vec3(0.);
  for (int index = 0; index < 4; index++) {
    Surface candidate = opticalSurface(uEye, direction, index);
    if (candidate.limits.x > 0.0 && candidate.limits.x < min(depth, candidate.limits.y)) {
      depth = candidate.limits.x;
      normal = candidate.nearNormal;
      objectId = index;
    }
  }
  if (objectId >= 0) {
    color = shadeGlass(uEye + direction * depth, direction, normal, objectId);
  }
  color += beam(uEye, direction, depth);
  color -= .028 * min(1.0, length(screen * vec2(.57, .70)));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  gl_FragColor = vec4(clamp(color + grain * .011, 0.0, 1.0), 1.0);
}
`;

const shots = [
  { eye: [-6.46, 2.38, 3.35], aim: [-3.52, .88, 0], focal: 1.95 },
  { eye: [-3.18, 2.59, 3.42], aim: [-1.12, .92, 0], focal: 1.87 },
  { eye: [-.33, 2.54, 3.17], aim: [1.43, .93, 0], focal: 1.81 },
  { eye: [2.00, 2.35, 3.82], aim: [4.13, .94, -.08], focal: 2.16 },
];

function interpolate(before, start, end, after, time) {
  const tangentStart = (end - before) / 2;
  const tangentEnd = (after - start) / 2;
  const square = time * time;
  const cube = square * time;
  return (2 * cube - 3 * square + 1) * start + (cube - 2 * square + time) * tangentStart
    + (-2 * cube + 3 * square) * end + (cube - square) * tangentEnd;
}

function cameraPose(progress) {
  const position = Math.max(0, Math.min(1, progress)) * (shots.length - 1);
  const segment = Math.min(shots.length - 2, Math.floor(position));
  const time = position - segment;
  const before = shots[Math.max(0, segment - 1)];
  const start = shots[segment];
  const end = shots[segment + 1];
  const after = shots[Math.min(shots.length - 1, segment + 2)];
  return {
    eye: start.eye.map((value, axis) => interpolate(before.eye[axis], value, end.eye[axis], after.eye[axis], time)),
    aim: start.aim.map((value, axis) => interpolate(before.aim[axis], value, end.aim[axis], after.aim[axis], time)),
    focal: interpolate(before.focal, start.focal, end.focal, after.focal, time),
  };
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  console.warn("Optical scene shader could not compile.", gl.getShaderInfoLog(shader));
  gl.deleteShader(shader);
  return null;
}

export function createOpticalWorld(canvas) {
  let gl;
  try {
    gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  } catch {
    return null;
  }
  if (!gl) return null;

  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    gl.deleteProgram(program);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Optical scene program could not link.", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const resolution = gl.getUniformLocation(program, "uResolution");
  const eye = gl.getUniformLocation(program, "uEye");
  const aim = gl.getUniformLocation(program, "uAim");
  const focal = gl.getUniformLocation(program, "uFocal");
  let destroyed = false;

  return {
    draw(progress) {
      if (destroyed || gl.isContextLost()) return;
      const cssWidth = Math.max(1, canvas.clientWidth);
      const cssHeight = Math.max(1, canvas.clientHeight);
      const pixelRatio = Math.min(1.25, window.devicePixelRatio || 1, 800 / Math.max(cssWidth, cssHeight));
      const width = Math.max(1, Math.round(cssWidth * pixelRatio));
      const height = Math.max(1, Math.round(cssHeight * pixelRatio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (!Number.isFinite(progress)) progress = 0;
      const camera = cameraPose(progress);
      gl.viewport(0, 0, width, height);
      gl.uniform2f(resolution, width, height);
      gl.uniform3fv(eye, camera.eye);
      gl.uniform3fv(aim, camera.aim);
      gl.uniform1f(focal, camera.focal * Math.min(1, width / height + .10));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
