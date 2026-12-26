export const waterVertex = /* glsl */ `
uniform float uTime;
uniform int uCount;
uniform float uPeakX[4];
uniform float uCrestZ[4];
uniform float uAmp[4];
uniform float uKind[4];
uniform float uJack[4];
uniform float uBreak[4];
uniform float uPeel[4];
uniform vec2 uSurfer;
uniform float uHeading;
uniform float uSpeed;

varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vFace;
varying float vHeight;
varying float vCrest;
varying float vJack;

float envelope(float dx, float kind) {
  if (kind > 2.5) {
    float a = abs(dx);
    if (a < 22.0) return 1.0;
    float edge = a - 22.0;
    return exp(-(edge * edge) / 18.0);
  }
  if (kind > 1.5) return exp(-(dx * dx) / 78.0);
  if (kind < 0.5) {
    if (dx < 0.0) return exp(-(dx * dx) / 11.0);
    return exp(-(dx * dx) / 168.0);
  }
  if (dx > 0.0) return exp(-(dx * dx) / 11.0);
  return exp(-(dx * dx) / 168.0);
}

float swellProfile(float dz, float jack, float brk, float closeout) {
  float faceW = mix(closeout > 0.5 ? 5.8 : 4.6, closeout > 0.5 ? 4.6 : 2.7, jack);
  float backW = 9.2 - jack * 1.6;
  float height = 0.0;
  if (dz < 0.0) {
    float t = min(1.0, -dz / max(1.4, faceW));
    float power = closeout > 0.5 ? 0.88 - jack * 0.22 : 1.15 - jack * 0.72;
    height = pow(max(0.0, 1.0 - t), power);
    height += -0.12 * jack * exp(-pow(dz + faceW * 1.2, 2.0) / 8.5);
  } else {
    float t = min(1.0, dz / backW);
    height = pow(max(0.0, 1.0 - t), 1.48);
  }
  float lip = max(brk, max(0.0, jack - 0.72) * 0.55);
  height += lip * exp(-(dz * dz) / 0.55) * mix(0.46, 0.22, closeout);
  return height;
}

float foamAmount(float dx, float dz, float kind, float jack, float brk, float peel) {
  float feather = max(0.0, jack - 0.7) * envelope(dx, kind) * exp(-(dz * dz) / 0.42) * 0.48;
  if (brk <= 0.02) return feather;
  float crest = exp(-(dz * dz) / (kind > 2.5 ? 0.7 : 1.7)) * (kind > 2.5 ? 0.82 : 1.0);
  float along = 0.0;
  if (kind > 2.5) {
    along = brk;
  } else if (kind < 0.5) {
    float front = -1.4 + peel * 24.0;
    along = (dx > -2.4 && dx < front) ? brk : 0.0;
  } else if (kind < 1.5) {
    float front = 1.4 - peel * 24.0;
    along = (dx < 2.4 && dx > front) ? brk : 0.0;
  } else {
    along = abs(dx) < peel * 16.0 ? brk : 0.0;
  }
  float trailSpan = kind > 2.5 ? -1.4 : -3.6;
  float trail = along * exp(-max(0.0, -dz) * 0.34) * ((dz < 0.35 && dz > trailSpan) ? 0.7 : 0.0);
  float lipFeather = feather * ((along > 0.0 || kind > 2.5) ? 1.0 : 0.35);
  return min(1.0, max(lipFeather, along * crest + trail));
}

float waveHeight(float x, float z, int i) {
  float dz = z - uCrestZ[i];
  float dx = x - uPeakX[i];
  float env = envelope(dx, uKind[i]);
  float closeout = uKind[i] > 2.5 ? 1.0 : 0.0;
  float profile = swellProfile(dz, uJack[i], uBreak[i], closeout);
  float shoulderDrop = closeout > 0.5 ? 1.0 : 0.78 + 0.22 * env;
  return uAmp[i] * env * profile * shoulderDrop;
}

vec3 gerstner(vec2 p, vec2 dir, float steep, float wavelength, float speed) {
  float k = 6.2831853 / wavelength;
  float amp = steep / k;
  float phase = k * (dot(dir, p) - sqrt(9.8 / k) * speed * uTime);
  float s = sin(phase);
  float c = cos(phase);
  return vec3(dir.x * amp * c, amp * s, dir.y * amp * c);
}

vec3 chop(vec2 p) {
  vec3 d = vec3(0.0);
  d += gerstner(p, normalize(vec2(0.18, 0.98)), 0.12, 18.0, 0.85);
  d += gerstner(p, normalize(vec2(-0.42, 0.90)), 0.08, 11.0, 1.05);
  d += gerstner(p, normalize(vec2(0.72, 0.68)), 0.05, 6.4, 1.25);
  d += gerstner(p, normalize(vec2(-0.86, 0.50)), 0.03, 3.8, 1.45);
  return d;
}

float swellField(float x, float z) {
  float height = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uCount) break;
    height += waveHeight(x, z, i);
  }
  return height;
}

vec3 gerstnerNormal(vec2 p) {
  vec3 n = vec3(0.0, 1.0, 0.0);
  // Cheap slope from the two longest chop waves.
  float k1 = 6.2831853 / 18.0;
  float p1 = k1 * (dot(normalize(vec2(0.18, 0.98)), p) - sqrt(9.8 / k1) * 0.85 * uTime);
  float k2 = 6.2831853 / 11.0;
  float p2 = k2 * (dot(normalize(vec2(-0.42, 0.90)), p) - sqrt(9.8 / k2) * 1.05 * uTime);
  n.x -= 0.12 * cos(p1) * 0.18 + 0.08 * cos(p2) * -0.42;
  n.z -= 0.12 * cos(p1) * 0.98 + 0.08 * cos(p2) * 0.90;
  return n;
}

void main() {
  vec3 pos = position;
  vec3 swell = chop(pos.xz);
  pos.x += swell.x;
  pos.z += swell.z;
  float h = swell.y;
  float foam = 0.0;
  float face = 0.0;
  float crest = 0.0;
  float jackMax = 0.0;

  for (int i = 0; i < 4; i++) {
    if (i >= uCount) break;
    float dz = pos.z - uCrestZ[i];
    float dx = pos.x - uPeakX[i];
    float env = envelope(dx, uKind[i]);
    float closeout = uKind[i] > 2.5 ? 1.0 : 0.0;
    float wh = waveHeight(pos.x, pos.z, i);
    h += wh;

    float faceMask = dz < 0.0 ? exp(-(dz * dz) / 10.0) : 0.0;
    pos.z += uJack[i] * env * faceMask * (closeout > 0.5 ? 0.35 : 0.7);
    float lip = max(uBreak[i], max(0.0, uJack[i] - 0.7) * 0.65) * env * exp(-(dz * dz) / 0.7);
    pos.z -= lip * (closeout > 0.5 ? 0.45 : 0.95);
    pos.y += lip * 0.12;

    float broken = foamAmount(dx, dz, uKind[i], uJack[i], uBreak[i], uPeel[i]);
    float churn = broken * (0.18 + 0.22 * sin(pos.x * 2.4 + uTime * 7.0) * cos(pos.z * 2.1 - uTime * 5.5));
    h += churn;
    foam = max(foam, broken);
    float faceW = mix(closeout > 0.5 ? 5.8 : 4.6, closeout > 0.5 ? 4.6 : 2.7, uJack[i]);
    float profile = dz < 0.0 ? exp(-(dz * dz) / max(1.2, faceW * faceW * 0.55)) : 0.0;
    face = max(face, env * profile * uJack[i] * (1.0 - broken * 0.55));
    crest = max(crest, env * exp(-(dz * dz) / 1.6) * uJack[i]);
    jackMax = max(jackMax, uJack[i] * env);
  }

  vec2 toBoard = pos.xz - uSurfer;
  float dist = length(toBoard);
  vec2 fwd = vec2(sin(uHeading), cos(uHeading));
  float behind = max(0.0, -dot(normalize(toBoard + 0.0001), fwd));
  float wake = exp(-dist * 0.42) * behind * clamp(uSpeed * 0.18, 0.0, 1.0);
  h -= wake * 0.08;
  foam = max(foam, wake * 0.85);

  pos.y += h;

  float hx = swellField(pos.x + 0.42, pos.z) - swellField(pos.x - 0.42, pos.z);
  float hz = swellField(pos.x, pos.z + 0.42) - swellField(pos.x, pos.z - 0.42);
  vec3 chopN = gerstnerNormal(pos.xz);
  vNormal = normalize(vec3(-hx + chopN.x, 0.9, -hz + chopN.z));
  vWorld = (modelMatrix * vec4(pos, 1.0)).xyz;
  vHeight = h;
  vFoam = foam;
  vFace = face;
  vCrest = crest;
  vJack = jackMax;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`

export const waterFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform vec2 uSurfer;
uniform float uStroke;
uniform float uCoach;
uniform float uCoachX;
uniform float uCoachZ;

varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vFace;
varying float vHeight;
varying float vCrest;
varying float vJack;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.07 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 flow = vWorld.xz * 0.22 + vec2(uTime * 0.035, -uTime * 0.05);
  float n1 = fbm(flow * 3.4);
  float n2 = noise(flow * 9.5 + 12.0);
  float streak = noise(vec2(vWorld.x * 2.4, vWorld.z * 0.7 - uTime * 0.55));
  vec3 N = normalize(vNormal + vec3((n1 - 0.5) * 0.28, 0.0, (n2 - 0.5) * 0.28));
  vec3 V = normalize(uCameraPos - vWorld);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  float ndotl = max(dot(N, L), 0.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
  float spec = pow(max(dot(N, H), 0.0), 140.0);
  float sparkle = pow(max(dot(N, H), 0.0), 380.0) * smoothstep(0.45, 0.9, n2);

  vec3 deep = vec3(0.004, 0.035, 0.07);
  vec3 body = vec3(0.01, 0.16, 0.22);
  vec3 lit = vec3(0.03, 0.34, 0.36);
  vec3 face = vec3(0.03, 0.46, 0.40);
  vec3 glass = vec3(0.08, 0.62, 0.52);
  vec3 sss = vec3(0.10, 0.70, 0.55);

  float depthMix = smoothstep(-0.6, 1.8, vHeight);
  vec3 color = mix(deep, body, depthMix);
  color = mix(color, lit, smoothstep(0.3, 2.4, vHeight) * 0.7);
  color *= 0.72 + ndotl * 0.45;

  float faceAmt = clamp(vFace * 1.2, 0.0, 1.0);
  float faceLift = smoothstep(0.4, 3.4, vHeight);
  vec3 deepFace = vec3(0.015, 0.22, 0.24);
  vec3 faceShade = mix(deepFace, face, faceLift);
  faceShade = mix(faceShade, glass, streak * 0.08);
  color = mix(color, faceShade, faceAmt);
  float thin = faceAmt * (0.35 + vJack * 0.55);
  float backlight = pow(clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0), 1.6);
  color += sss * thin * (0.12 + backlight * 0.38);
  color = mix(color, glass, faceAmt * backlight * 0.12);
  color *= 1.0 - faceAmt * (1.0 - ndotl) * 0.22;

  color = mix(color, vec3(0.42, 0.62, 0.68), fresnel * 0.55);
  float specMask = 1.0 - faceAmt * 0.35;
  color += vec3(1.0, 0.95, 0.82) * spec * 0.48 * specMask;
  color += vec3(1.0) * sparkle * 0.28;

  float dist = distance(vWorld.xz, uSurfer);
  float ripple = sin(dist * 9.0 - uTime * 10.0) * exp(-dist * 0.7) * uStroke;
  color += vec3(0.7, 0.9, 0.86) * max(ripple, 0.0) * 0.16;

  float foamNoise = fbm(vWorld.xz * 1.15 + vec2(uTime * 0.25, -uTime * 0.4));
  float foamMask = smoothstep(0.08, 0.42, vFoam + foamNoise * 0.34 * max(vFoam, vCrest * 0.45));
  float feather = vCrest * smoothstep(0.5, 0.84, foamNoise) * (0.18 + vJack * 0.35);
  float foam = clamp(max(foamMask, feather), 0.0, 1.0);
  vec3 foamColor = mix(vec3(0.78, 0.88, 0.86), vec3(0.98, 0.995, 0.99), foamNoise);
  foamColor += vec3(0.06) * sparkle;
  color = mix(color, foamColor, foam);

  if (uCoach > 0.5) {
    float glow = exp(-pow(vWorld.x - uCoachX, 2.0) / 8.0) * exp(-pow(vWorld.z - uCoachZ, 2.0) / 6.5);
    color += vec3(0.98, 0.82, 0.42) * glow * (0.16 + 0.1 * sin(uTime * 3.0));
  }

  float fog = smoothstep(62.0, 150.0, length(uCameraPos - vWorld));
  color = mix(color, vec3(0.55, 0.7, 0.74), fog * 0.72);

  gl_FragColor = vec4(color, 1.0);
}
`

export const skyVertex = /* glsl */ `
varying vec3 vP;
void main() {
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const skyFragment = /* glsl */ `
uniform vec3 uSunDir;
varying vec3 vP;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  vec3 dir = normalize(vP);
  float h = dir.y;
  vec3 zenith = vec3(0.18, 0.42, 0.62);
  vec3 mid = vec3(0.42, 0.66, 0.78);
  vec3 horizon = vec3(0.78, 0.84, 0.82);
  vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.22, h));
  col = mix(col, zenith, smoothstep(0.18, 0.72, h));
  float sun = pow(max(dot(dir, normalize(uSunDir)), 0.0), 220.0);
  float glow = pow(max(dot(dir, normalize(uSunDir)), 0.0), 8.0);
  col += vec3(1.0, 0.9, 0.7) * sun * 1.4;
  col += vec3(1.0, 0.78, 0.5) * glow * 0.18;
  float clouds = noise(dir.xz * 4.0 + dir.y * 2.0);
  clouds = smoothstep(0.52, 0.78, clouds) * smoothstep(0.02, 0.28, h);
  col = mix(col, vec3(0.9, 0.93, 0.94), clouds * 0.35);
  gl_FragColor = vec4(col, 1.0);
}
`
