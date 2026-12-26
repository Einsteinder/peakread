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
varying float vThin;
varying float vBroken;

float envelope(float dx, float kind) {
  if (kind > 2.5) {
    float a = abs(dx);
    if (a < 28.0) return 1.0;
    float edge = a - 28.0;
    return exp(-(edge * edge) / 18.0);
  }
  if (kind > 1.5) return exp(-(dx * dx) / 78.0);
  if (kind < 0.5) {
    if (dx < 0.0) return exp(-(dx * dx) / 7.2);
    return exp(-(dx * dx) / 240.0);
  }
  if (dx > 0.0) return exp(-(dx * dx) / 7.2);
  return exp(-(dx * dx) / 240.0);
}

float swellProfile(float dz, float jack, float brk, float closeout) {
  float faceW = mix(closeout > 0.5 ? 7.4 : 6.1, closeout > 0.5 ? 4.6 : 2.55, jack);
  float backW = 13.8 - jack * 2.6;
  float height = 0.0;
  if (dz < 0.0) {
    float t = min(1.0, -dz / max(1.25, faceW));
    float power = closeout > 0.5 ? 0.78 - jack * 0.22 : 1.62 - jack * 1.02;
    height = pow(max(0.0, 1.0 - t), max(0.34, power));
    height += -0.24 * jack * exp(-pow(dz + faceW * 1.08, 2.0) / 7.4);
  } else {
    float t = min(1.0, dz / backW);
    height = pow(max(0.0, 1.0 - t), 1.38);
  }
  float lip = max(brk * 0.28, max(0.0, jack - 0.52) * 0.62);
  height += lip * exp(-(dz * dz) / 0.48) * mix(0.46, 0.2, closeout);
  height *= 1.0 - brk * 0.08;
  return height;
}

float brokenAlong(float dx, float kind, float brk, float peel) {
  if (brk <= 0.03) return 0.0;
  if (kind > 2.5) return brk;
  if (kind < 0.5) {
    float front = -1.1 + peel * 24.0;
    return (dx > -2.4 && dx < front) ? brk : 0.0;
  }
  if (kind < 1.5) {
    float front = 1.1 - peel * 24.0;
    return (dx < 2.4 && dx > front) ? brk : 0.0;
  }
  return abs(dx) < peel * 15.0 ? brk : 0.0;
}

float foamAmount(float dx, float dz, float kind, float jack, float brk, float peel) {
  float feather = max(0.0, jack - 0.62) * envelope(dx, kind) * exp(-(dz * dz) / 0.22) * 0.28;
  float along = brokenAlong(dx, kind, brk, peel);
  if (along <= 0.02) return feather;
  float crest = exp(-(dz * dz) / (kind > 2.5 ? 1.15 : 0.95));
  float bore = (dz < 0.35 && dz > (kind > 2.5 ? -3.6 : -2.5)) ? exp(-max(0.0, -dz) * (kind > 2.5 ? 0.42 : 0.62)) * (kind > 2.5 ? 1.0 : 0.92) : 0.0;
  float lace = (dz < -2.2 && dz > -4.4) ? exp(-max(0.0, -dz - 2.2) * 0.7) * 0.28 : 0.0;
  return min(1.0, max(feather * 0.55, along * max(crest, bore) + along * lace));
}

float waveHeight(float x, float z, int i) {
  float dz = z - uCrestZ[i];
  float dx = x - uPeakX[i];
  float env = envelope(dx, uKind[i]);
  float closeout = uKind[i] > 2.5 ? 1.0 : 0.0;
  float profile = swellProfile(dz, uJack[i], uBreak[i], closeout);
  float shoulderDrop = closeout > 0.5 ? 1.0 : 0.62 + 0.38 * env;
  float broken = brokenAlong(dx, uKind[i], uBreak[i], uPeel[i]);
  float collapse = 1.0 - broken * ((dz < 0.4 && dz > -2.2) ? 0.18 : 0.04);
  return uAmp[i] * env * profile * shoulderDrop * collapse;
}

void gerstner(vec2 p, vec2 dir, float steep, float wavelength, float speed, inout vec3 disp) {
  float k = 6.2831853 / wavelength;
  float amp = steep / k;
  float phase = k * (dot(dir, p) - sqrt(9.8 / k) * speed * uTime);
  float s = sin(phase);
  float c = cos(phase);
  disp.x += dir.x * steep / k * c * 0.55;
  disp.z += dir.y * steep / k * c * 0.55;
  disp.y += amp * s;
}

vec3 chopDisp(vec2 p) {
  vec3 disp = vec3(0.0);
  gerstner(p, normalize(vec2(0.18, 0.98)), 0.11, 28.0, 0.72, disp);
  gerstner(p, normalize(vec2(-0.42, 0.91)), 0.07, 16.4, 0.92, disp);
  gerstner(p, normalize(vec2(0.68, 0.73)), 0.042, 9.2, 1.12, disp);
  gerstner(p, normalize(vec2(-0.78, 0.62)), 0.024, 5.4, 1.32, disp);
  gerstner(p, normalize(vec2(0.34, -0.22)), 0.012, 3.2, 1.52, disp);
  return disp;
}

float chop(vec2 p) {
  return chopDisp(p).y;
}

float swellField(float x, float z) {
  float height = chop(vec2(x, z));
  for (int i = 0; i < 4; i++) {
    if (i >= uCount) break;
    height += waveHeight(x, z, i);
  }
  return height;
}

void main() {
  vec3 pos = position;
  vec3 chop = chopDisp(pos.xz);
  pos.x += chop.x;
  pos.z += chop.z;
  float h = chop.y;
  float foam = 0.0;
  float face = 0.0;
  float crest = 0.0;
  float jackMax = 0.0;
  float thin = 0.0;
  float brokenMax = 0.0;

  for (int i = 0; i < 4; i++) {
    if (i >= uCount) break;
    float dz = pos.z - uCrestZ[i];
    float dx = pos.x - uPeakX[i];
    float env = envelope(dx, uKind[i]);
    float closeout = uKind[i] > 2.5 ? 1.0 : 0.0;
    float wh = waveHeight(pos.x, pos.z, i);
    h += wh;

    float faceMask = dz < 0.0 ? exp(-(dz * dz) / 14.0) : 0.0;
    pos.z += uJack[i] * env * faceMask * (closeout > 0.5 ? 0.18 : 0.38);
    float lip = max(uBreak[i] * 0.4, max(0.0, uJack[i] - 0.55) * 0.7) * env * exp(-(dz * dz) / 0.55);
    pos.z -= lip * (closeout > 0.5 ? 0.42 : 0.78);
    pos.y += lip * 0.16;

    float broken = foamAmount(dx, dz, uKind[i], uJack[i], uBreak[i], uPeel[i]);
    float churn = broken * (0.08 + 0.1 * sin(pos.x * 2.8 + uTime * 6.6) * cos(pos.z * 2.4 - uTime * 5.2));
    h += churn;
    foam = max(foam, broken);
    brokenMax = max(brokenMax, brokenAlong(dx, uKind[i], uBreak[i], uPeel[i]));
    float faceW = mix(closeout > 0.5 ? 7.4 : 6.1, closeout > 0.5 ? 4.6 : 2.55, uJack[i]);
    float profile = dz < 0.0 ? exp(-(dz * dz) / max(1.2, faceW * faceW * 0.42)) : 0.0;
    face = max(face, env * profile * uJack[i] * (1.0 - broken * 0.82));
    crest = max(crest, env * exp(-(dz * dz) / 1.15) * uJack[i]);
    jackMax = max(jackMax, uJack[i] * env);
    thin = max(thin, env * exp(-(dz * dz) / 0.72) * uJack[i] * (1.0 - broken * 0.75));
  }

  vec2 toBoard = pos.xz - uSurfer;
  float dist = length(toBoard);
  vec2 fwd = vec2(sin(uHeading), cos(uHeading));
  float behind = max(0.0, -dot(normalize(toBoard + 0.0001), fwd));
  float wake = exp(-dist * 0.42) * behind * clamp(uSpeed * 0.18, 0.0, 1.0);
  h -= wake * 0.06;
  foam = max(foam, wake * 0.72);

  pos.y += h;

  float hx = swellField(pos.x + 0.34, pos.z) - swellField(pos.x - 0.34, pos.z);
  float hz = swellField(pos.x, pos.z + 0.34) - swellField(pos.x, pos.z - 0.34);
  vNormal = normalize(vec3(-hx, 0.68, -hz));
  vWorld = (modelMatrix * vec4(pos, 1.0)).xyz;
  vHeight = h;
  vFoam = foam;
  vFace = face;
  vCrest = crest;
  vJack = jackMax;
  vThin = thin;
  vBroken = brokenMax;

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
uniform float uCoachPeel;

varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vFace;
varying float vHeight;
varying float vCrest;
varying float vJack;
varying float vThin;
varying float vBroken;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

vec2 hash2(vec2 p) {
  return vec2(hash(p), hash(p + 19.19));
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
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.07 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

float voronoi(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float md = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash2(i + g);
      o = 0.5 + 0.45 * sin(uTime * 0.55 + 6.2831 * o);
      vec2 r = g + o - f;
      md = min(md, dot(r, r));
    }
  }
  return sqrt(md);
}

void main() {
  vec2 flow = vWorld.xz * 0.16 + vec2(uTime * 0.028, -uTime * 0.04);
  float n1 = fbm(flow * 1.55);
  float n2 = noise(flow * 6.2 + 12.0);
  float n3 = noise(flow * 13.0 + vec2(uTime * 0.08, -uTime * 0.06));
  float streak = noise(vec2(vWorld.x * 0.55, vWorld.z * 2.2 - uTime * 0.42));
  float rippleAmt = mix(0.055, 0.022, clamp(vFace, 0.0, 1.0));
  vec3 N = normalize(vNormal + vec3((n1 - 0.5) * rippleAmt + (n3 - 0.5) * 0.012, 0.0, (n2 - 0.5) * rippleAmt));
  vec3 V = normalize(uCameraPos - vWorld);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  float ndotl = max(dot(N, L), 0.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
  float spec = pow(max(dot(N, H), 0.0), 180.0);
  float sparkle = pow(max(dot(N, H), 0.0), 320.0) * smoothstep(0.58, 0.95, n2);

  vec3 deep = vec3(0.012, 0.07, 0.09);
  vec3 body = vec3(0.02, 0.18, 0.2);
  vec3 lit = vec3(0.04, 0.34, 0.32);
  vec3 faceDeep = vec3(0.02, 0.28, 0.28);
  vec3 face = vec3(0.035, 0.42, 0.36);
  vec3 glass = vec3(0.07, 0.56, 0.46);
  vec3 sss = vec3(0.12, 0.7, 0.52);

  float depthMix = smoothstep(-0.55, 1.8, vHeight);
  vec3 color = mix(deep, body, depthMix);
  color = mix(color, lit, smoothstep(0.3, 2.4, vHeight) * 0.7);
  color *= 0.72 + ndotl * 0.46;
  float trough = smoothstep(0.15, -0.55, vHeight);
  color = mix(color, deep, trough * 0.45);

  float faceAmt = clamp(vFace * 1.2, 0.0, 1.0);
  float faceLift = smoothstep(0.15, 3.6, vHeight);
  vec3 faceShade = mix(faceDeep, face, faceLift);
  faceShade = mix(faceShade, glass, streak * 0.1 + faceLift * 0.22);
  faceShade *= 0.78 + ndotl * 0.38;
  color = mix(color, faceShade, faceAmt);
  color *= 1.0 - faceAmt * (1.0 - faceLift) * 0.22;
  color += glass * faceAmt * smoothstep(2.2, 4.2, vHeight) * 0.18;

  float backlight = pow(clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0), 1.35);
  float thin = clamp(vThin * 1.3, 0.0, 1.0);
  color += sss * thin * (0.16 + backlight * 0.7);
  color = mix(color, glass, faceAmt * backlight * 0.22);

  vec3 skyReflect = mix(vec3(0.42, 0.62, 0.72), vec3(0.86, 0.82, 0.7), fresnel);
  color = mix(color, skyReflect, fresnel * 0.46);
  color += vec3(1.0, 0.94, 0.8) * spec * 0.22 * (1.0 - faceAmt * 0.2);
  color += vec3(1.0, 0.97, 0.9) * sparkle * 0.06;

  float dist = distance(vWorld.xz, uSurfer);
  float ripple = sin(dist * 9.4 - uTime * 10.5) * exp(-dist * 0.72) * uStroke;
  color += vec3(0.72, 0.9, 0.86) * max(ripple, 0.0) * 0.12;

  float foamNoise = fbm(vWorld.xz * 1.15 + vec2(uTime * 0.24, -uTime * 0.4));
  float bubbles = vFoam > 0.05 ? 1.0 - voronoi(vWorld.xz * 2.8 + vec2(uTime * 0.16, -uTime * 0.22)) : 0.0;
  float lace = smoothstep(0.16, 0.58, bubbles) * smoothstep(0.32, 0.78, foamNoise);
  float foamMask = smoothstep(0.16, 0.5, vFoam + foamNoise * 0.12 * vFoam);
  float feather = vCrest * smoothstep(0.68, 0.92, foamNoise) * (0.02 + vJack * 0.1) * (1.0 - step(0.2, vBroken));
  float foam = clamp(max(foamMask, feather) + lace * vFoam * 0.4, 0.0, 1.0);
  float foamBody = foam * (0.42 + foamNoise * 0.28 + lace * 0.34);
  vec3 foamColor = mix(vec3(0.74, 0.84, 0.82), vec3(0.96, 0.98, 0.97), foamNoise);
  foamColor = mix(foamColor, vec3(0.86, 0.93, 0.9), lace * 0.4);
  foamColor += vec3(0.03) * sparkle;
  color = mix(color, foamColor, clamp(foamBody, 0.0, 0.88));

  if (uCoach > 0.5) {
    float glow = exp(-pow(vWorld.x - uCoachX, 2.0) / 6.4) * exp(-pow(vWorld.z - uCoachZ, 2.0) / 5.2);
    color += vec3(0.98, 0.82, 0.42) * glow * (0.12 + 0.06 * sin(uTime * 3.0));
    float peelBand = exp(-pow(vWorld.z - uCoachZ, 2.0) / 3.2) * smoothstep(0.0, 1.0, (vWorld.x - uCoachX) * uCoachPeel);
    color += vec3(0.72, 0.9, 0.84) * peelBand * 0.07;
  }

  float fog = smoothstep(62.0, 156.0, length(uCameraPos - vWorld));
  color = mix(color, vec3(0.58, 0.7, 0.74), fog * 0.8);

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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.05;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vP);
  float h = dir.y;
  vec3 zenith = vec3(0.22, 0.48, 0.72);
  vec3 mid = vec3(0.5, 0.7, 0.82);
  vec3 horizon = vec3(0.78, 0.8, 0.74);
  vec3 col = mix(horizon, mid, smoothstep(-0.04, 0.22, h));
  col = mix(col, zenith, smoothstep(0.18, 0.78, h));
  float sun = pow(max(dot(dir, normalize(uSunDir)), 0.0), 320.0);
  float glow = pow(max(dot(dir, normalize(uSunDir)), 0.0), 8.0);
  col += vec3(1.0, 0.92, 0.72) * sun * 1.7;
  col += vec3(1.0, 0.8, 0.52) * glow * 0.2;
  float clouds = fbm(dir.xz * 3.2 + dir.y * 1.5);
  clouds = smoothstep(0.48, 0.78, clouds) * smoothstep(0.02, 0.32, h);
  col = mix(col, vec3(0.94, 0.95, 0.93), clouds * 0.42);
  float haze = smoothstep(0.14, -0.03, h);
  col = mix(col, vec3(0.7, 0.76, 0.76), haze * 0.38);
  gl_FragColor = vec4(col, 1.0);
}
`

export const lipVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying float vBreak;
attribute float aBreak;
void main() {
  vUv = uv;
  vBreak = aBreak;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const lipFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
varying vec2 vUv;
varying vec3 vWorld;
varying float vBreak;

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
    p *= 2.08;
    a *= 0.5;
  }
  return v;
}

void main() {
  if (vBreak < 0.05) discard;
  float n = fbm(vWorld.xz * 1.7 + vec2(uTime * 0.38, -uTime * 0.5));
  float lace = fbm(vWorld.xz * 4.8 - uTime * 0.28);
  vec3 water = vec3(0.04, 0.4, 0.36);
  vec3 glass = vec3(0.08, 0.54, 0.46);
  vec3 foam = mix(vec3(0.78, 0.86, 0.84), vec3(0.96, 0.98, 0.97), n);
  float curl = smoothstep(0.28, 0.86, vUv.y);
  vec3 body = mix(water, glass, 0.3 + n * 0.18);
  vec3 color = mix(body, foam, clamp(vBreak * (0.08 + curl * 0.86) + n * 0.08, 0.0, 1.0));
  float alpha = clamp(vBreak * (0.2 + curl * 0.74) * (0.55 + lace * 0.3), 0.0, 0.78);
  if (alpha < 0.06) discard;
  gl_FragColor = vec4(color, alpha);
}
`
