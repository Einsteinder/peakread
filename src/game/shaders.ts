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
uniform float uLoft;

varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vFace;
varying float vHeight;
varying float vCrest;
varying float vJack;
varying float vThin;
varying float vBroken;
varying float vDepth;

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
  float faceW = mix(closeout > 0.5 ? 8.2 : 7.1, closeout > 0.5 ? 5.8 : 4.95, jack);
  float backW = 15.2 - jack * 2.2;
  float height = 0.0;
  if (dz < 0.0) {
    float t = min(1.0, -dz / max(1.6, faceW));
    float power = closeout > 0.5 ? 1.22 + jack * 0.34 : 1.48 + jack * 0.7;
    height = pow(max(0.0, 1.0 - t), power);
    height += -0.28 * jack * exp(-pow(dz + faceW * 1.12, 2.0) / 8.2);
  } else {
    float t = min(1.0, dz / backW);
    height = pow(max(0.0, 1.0 - t), 1.22);
  }
  float lip = max(brk * 0.22, max(0.0, jack - 0.58) * 0.48);
  height += lip * exp(-(dz * dz) / 0.62) * mix(0.34, 0.16, closeout);
  height *= 1.0 - brk * 0.06;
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

float shoulderEnv(float dx, float kind) {
  float env = envelope(dx, kind);
  if (kind > 2.5) return env;
  return env * (0.58 + 0.42 * env);
}

float visualShoulder(float dx, float kind) {
  if (kind > 2.5) {
    float a = abs(dx);
    if (a < 46.0) return 1.0;
    float edge = a - 46.0;
    return exp(-(edge * edge) / 110.0);
  }
  if (kind > 1.5) return exp(-(dx * dx) / 320.0);
  if (kind < 0.5) {
    if (dx < 0.0) return exp(-(dx * dx) / 90.0);
    return exp(-(dx * dx) / 1600.0);
  }
  if (dx > 0.0) return exp(-(dx * dx) / 90.0);
  return exp(-(dx * dx) / 1600.0);
}

float breakerFace(float dz, float jack, float amp, float kind) {
  float faceW = max(6.8, (kind > 2.5 ? 9.6 : 8.4) - jack * 0.85);
  float backW = 38.0 - jack * 0.6;
  if (dz >= 0.0) {
    float t = min(1.0, dz / backW);
    float shoulder = cos(t * 1.5707963);
    return amp * pow(max(0.0, shoulder), 1.12);
  }
  if (dz > -faceW) {
    float t = min(1.0, -dz / faceW);
    float pocket = smoothstep(0.05, 0.2, t);
    float wall = pow(t, 0.5);
    float drop = pocket * (0.02 + 0.96 * wall);
    float concave = sin(min(1.0, t) * 3.14159) * (0.18 + jack * 0.1) * pocket;
    return max(0.015 * amp, amp * (1.0 - drop) - amp * concave * 0.55);
  }
  float tail = min(1.0, (-dz - faceW) / 8.4);
  float eased = tail * tail * (3.0 - 2.0 * tail);
  return amp * 0.04 * (1.0 - eased) * max(0.3, jack);
}

float loftCoverAt(float x, float z, int i) {
  if (uJack[i] < 0.12) return 0.0;
  float span = uKind[i] > 2.5 ? 104.0 : uKind[i] > 1.5 ? 78.0 : 120.0;
  float origin = uKind[i] < 0.5 ? uPeakX[i] - 32.0 : uKind[i] < 1.5 ? uPeakX[i] + 32.0 - span : uPeakX[i] - span * 0.5;
  float u = (x - origin) / span;
  float along = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.86, u);
  float back = 30.0;
  float front = max(6.8, (uKind[i] > 2.5 ? 9.6 : 8.4) - uJack[i] * 0.85) + 8.6;
  float dz = z - uCrestZ[i];
  float across = smoothstep(-front - 2.2, -front + 2.2, dz) * smoothstep(back + 3.2, back - 2.4, dz);
  float env = visualShoulder(x - uPeakX[i], uKind[i]);
  return along * across * min(1.0, (uJack[i] - 0.12) / 0.22) * smoothstep(0.02, 0.16, env);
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
  gerstner(p, normalize(vec2(-0.55, 0.83)), 0.016, 4.1, 1.4, disp);
  gerstner(p, normalize(vec2(0.81, 0.58)), 0.009, 2.4, 1.7, disp);
  return disp;
}

float chop(vec2 p) {
  return chopDisp(p).y;
}

float jackedFace(float x, float z, int i) {
  float dz = z - uCrestZ[i];
  float dx = x - uPeakX[i];
  float face = breakerFace(dz, uJack[i], uAmp[i] * visualShoulder(dx, uKind[i]), uKind[i]);
  float swell = waveHeight(x, z, i);
  float jackBlend = smoothstep(0.12, 0.55, uJack[i]);
  return mix(swell, face, jackBlend);
}

float swellField(float x, float z) {
  float height = chop(vec2(x, z));
  for (int i = 0; i < 4; i++) {
    if (i >= uCount) break;
    height += jackedFace(x, z, i);
  }
  return height;
}

void main() {
  vec3 pos = position;
  vec3 chop = chopDisp(pos.xz);
  float coverDamp = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uCount) break;
    if (uJack[i] < 0.12) continue;
    float dzFace = pos.z - uCrestZ[i];
    if (dzFace < 12.0 && dzFace > -16.0) coverDamp = max(coverDamp, min(1.0, (uJack[i] - 0.12) / 0.22));
  }
  float chopScale = 1.0 - coverDamp * 0.74;
  pos.x += chop.x * chopScale;
  pos.z += chop.z * chopScale;
  float h = chop.y * chopScale;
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
    // The heightfield is the only rideable surface. The loft mesh draws the thrown lip, not a second face.
    h += jackedFace(pos.x, pos.z, i);

    float faceMask = dz < 0.0 ? exp(-(dz * dz) / 14.0) : 0.0;
    pos.z += uJack[i] * env * faceMask * (closeout > 0.5 ? 0.08 : 0.14);

    float broken = foamAmount(dx, dz, uKind[i], uJack[i], uBreak[i], uPeel[i]);
    float churn = broken * (0.05 + 0.07 * sin(pos.x * 3.4 + uTime * 6.6) * cos(pos.z * 3.1 - uTime * 5.2));
    h += churn;
    foam = max(foam, broken);
    brokenMax = max(brokenMax, brokenAlong(dx, uKind[i], uBreak[i], uPeel[i]));
    float faceW = mix(closeout > 0.5 ? 8.2 : 7.1, closeout > 0.5 ? 5.8 : 4.95, uJack[i]);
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
  float wake = exp(-dist * 0.55) * behind * clamp(uSpeed * 0.2, 0.0, 1.0);
  h -= wake * 0.05;
  foam = max(foam, wake * 0.62);

  pos.y += h;

  float e = 0.28;
  float hx = swellField(pos.x + e, pos.z) - swellField(pos.x - e, pos.z);
  float hz = swellField(pos.x, pos.z + e) - swellField(pos.x, pos.z - e);
  vNormal = normalize(vec3(-hx, e * 2.0, -hz));
  vWorld = (modelMatrix * vec4(pos, 1.0)).xyz;
  vHeight = h;
  vFoam = foam;
  vFace = face;
  vCrest = crest;
  vJack = jackMax;
  vThin = thin;
  vBroken = brokenMax;
  vDepth = clamp(3.4 - h * 0.42 + max(0.0, -pos.z - 8.0) * 0.012, 0.12, 5.2);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`

export const waterFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform vec2 uSurfer;
uniform float uHeading;
uniform float uStroke;
uniform float uCoach;
uniform float uCoachX;
uniform float uCoachZ;
uniform float uCoachPeel;
uniform float uCoachKind;
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
uniform vec2 uShadowMapSize;
uniform sampler2D uReflect;
uniform float uReflectOn;
uniform mat4 uReflectMatrix;

varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vFace;
varying float vHeight;
varying float vCrest;
varying float vJack;
varying float vThin;
varying float vBroken;
varying float vDepth;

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
    p = p * 2.13 + vec2(1.7, 9.2);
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
      o = 0.5 + 0.45 * sin(uTime * 0.7 + 6.2831 * o);
      vec2 r = g + o - f;
      md = min(md, dot(r, r));
    }
  }
  return sqrt(md);
}

float rippleHeight(vec2 p) {
  float h = noise(p) * 0.52;
  h += noise(p * 2.17 + 3.1) * 0.28;
  h += noise(p * 4.63 - 1.4) * 0.14;
  h += noise(p * 9.4 + 6.2) * 0.06;
  return h;
}

vec3 rippleNormal(vec3 base, vec2 p) {
  float e = 0.08;
  float h = rippleHeight(p);
  float hx = rippleHeight(p + vec2(e, 0.0));
  float hz = rippleHeight(p + vec2(0.0, e));
  vec3 n = normalize(base);
  vec3 tangent = normalize(cross(abs(n.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), n));
  vec3 bitangent = normalize(cross(n, tangent));
  float steep = smoothstep(0.18, 0.78, n.y);
  float amp = mix(0.1, 0.42, steep);
  return normalize(n + (tangent * (h - hx) + bitangent * (h - hz)) * amp);
}

float sampleSunShadow(vec3 world) {
  if (uShadowOn < 0.5) return 1.0;
  vec4 coord = uShadowMatrix * vec4(world, 1.0);
  vec3 p = coord.xyz / max(coord.w, 0.0001);
  p = p * 0.5 + 0.5;
  if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0 || p.z <= 0.0 || p.z >= 1.0) return 1.0;
  float shadow = 0.0;
  vec2 texel = 1.0 / max(uShadowMapSize, vec2(1.0));
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      shadow += texture(uShadowMap, vec3(p.xy + vec2(float(x), float(y)) * texel, p.z - 0.0016));
    }
  }
  return mix(0.08, 1.0, shadow / 9.0);
}

float ggx(float ndoth, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float d = ndoth * ndoth * (a2 - 1.0) + 1.0;
  return a2 / max(0.0008, 3.14159 * d * d);
}

void main() {
  vec2 flowDir = normalize(vec2(0.18, -0.98));
  vec2 faceUv = vec2(vWorld.x * 0.42 + vWorld.z * 0.08, vWorld.y * 0.55 + vWorld.z * 0.12);
  vec2 flowA = vec2(dot(faceUv, vec2(-flowDir.y, flowDir.x)), dot(faceUv, flowDir)) * 0.28 + vec2(uTime * 0.02, -uTime * 0.11);
  vec2 flowB = vec2(faceUv.x * 0.7, faceUv.y * 0.35) + vec2(-uTime * 0.04, uTime * 0.09);
  float n1 = noise(flowA * 1.6);
  float n2 = noise(flowB * 2.8 + 4.0);
  vec3 N = rippleNormal(normalize(vNormal), flowA * 1.8);
  N = rippleNormal(N, flowB * 1.4);
  N = rippleNormal(N, vec2(vWorld.x, vWorld.z) * 0.55 + vec2(uTime * 0.04, -uTime * 0.07));
  vec3 V = normalize(uCameraPos - vWorld);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);
  float ndotl = max(dot(N, L), 0.0);
  float ndotv = max(dot(N, V), 0.0);
  float ndoth = max(dot(N, H), 0.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 5.0);
  float rough = mix(0.022, 0.16, n1 * 0.65 + n2 * 0.35);
  float spec = ggx(ndoth, rough) * ndotl * (1.0 - vFoam * 0.75);
  float glitter = pow(ndoth, 280.0) * smoothstep(0.55, 0.92, n2) * (1.0 - vFoam) * (1.0 - vFace * 0.2) * 0.7;
  float shadow = sampleSunShadow(vWorld);

  vec3 deep = vec3(0.012, 0.045, 0.07);
  vec3 body = vec3(0.02, 0.14, 0.18);
  vec3 shelf = vec3(0.035, 0.24, 0.26);
  float absorb = 1.0 - exp(-vDepth * 0.55);
  vec3 color = mix(shelf, body, absorb);
  color = mix(color, deep, smoothstep(0.48, 1.7, absorb));
  color *= (0.7 + ndotl * 0.62) * mix(0.38, 1.0, shadow);

  float faceAmt = clamp(vFace * 1.15, 0.0, 1.0);
  float faceLift = smoothstep(0.15, 3.6, vHeight);
  float wrapFace = max(dot(N, L) * 0.45 + 0.55, 0.0);
  float faceBack = pow(clamp(dot(-V, L) * 0.55 + 0.2, 0.0, 1.0), 1.15);
  vec3 faceShade = mix(vec3(0.02, 0.12, 0.16), vec3(0.04, 0.28, 0.3), faceLift);
  faceShade = mix(faceShade, vec3(0.07, 0.38, 0.36), smoothstep(2.2, 4.8, vHeight) * 0.45);
  faceShade *= (0.66 + wrapFace * 0.55) * mix(0.4, 1.0, shadow);
  faceShade += vec3(0.08, 0.32, 0.24) * faceAmt * faceBack * smoothstep(1.0, 3.4, vHeight);
  faceShade += vec3(0.012, 0.024, 0.024) * n2;
  color = mix(color, faceShade, faceAmt);
  float trough = smoothstep(0.35, -0.7, vHeight) * (1.0 - faceAmt);
  color = mix(color, deep * 1.08, trough * 0.48);

  float backlight = pow(clamp(dot(-V, L) * 0.75 + 0.18, 0.0, 1.0), 1.2);
  float thin = clamp(vThin * 1.35, 0.0, 1.0);
  float lipGlow = thin * smoothstep(1.8, 3.8, vHeight);
  color += vec3(0.03, 0.22, 0.18) * lipGlow * (0.08 + backlight * 0.7);
  color += vec3(0.16, 0.4, 0.34) * lipGlow * backlight * 0.2;

  vec3 R = reflect(-V, N);
  vec3 skyReflect = mix(vec3(0.62, 0.72, 0.78), vec3(0.18, 0.38, 0.64), clamp(R.y * 1.5, 0.0, 1.0));
  skyReflect = mix(skyReflect, vec3(1.0, 0.9, 0.68), pow(max(dot(R, L), 0.0), 28.0));
  color = mix(color, skyReflect, fresnel * mix(0.42, 0.78, smoothstep(0.2, 0.75, N.y)));
  if (uReflectOn > 0.5) {
    vec4 reflClip = uReflectMatrix * vec4(vWorld, 1.0);
    vec2 reflUv = reflClip.xy / max(reflClip.w, 0.0001) * 0.5 + 0.5;
    if (reflUv.x > 0.0 && reflUv.x < 1.0 && reflUv.y > 0.0 && reflUv.y < 1.0) {
      vec3 planar = texture2D(uReflect, reflUv).rgb;
      color = mix(color, planar, fresnel * 0.28 * smoothstep(0.15, 0.7, N.y));
    }
  }
  color += vec3(1.0, 0.95, 0.8) * spec * 0.85 * shadow;
  color += vec3(1.0, 0.98, 0.92) * glitter * 0.9 * shadow;

  vec2 advect = vWorld.xz + flowDir * uTime * 1.6;
  float foamNoise = fbm(advect * 2.6 + vec2(uTime * 0.22, -uTime * 0.34));
  float lace = voronoi(advect * 5.2 - uTime * 0.18);
  float jacobian = clamp(length(vNormal.xz) * 1.8 + (1.0 - vNormal.y) * 0.8, 0.0, 1.0);
  float threads = smoothstep(0.16, 0.02, lace) * max(vFoam, vBroken * 0.55);
  float streak = smoothstep(0.42, 0.78, foamNoise) * vFoam;
  float foamMask = smoothstep(0.28, 0.74, vFoam + (foamNoise - 0.5) * 0.16 * vFoam);
  float baseFoam = smoothstep(0.55, 0.05, vHeight) * vFace * 0.35;
  float foam = clamp(foamMask * 0.7 + threads * 0.28 + streak * 0.22 + vBroken * 0.08 + jacobian * vCrest * 0.18 + baseFoam, 0.0, 1.0);
  vec3 foamColor = mix(vec3(0.78, 0.84, 0.82), vec3(0.99, 0.995, 0.98), foamNoise);
  foamColor *= (0.8 + ndotl * 0.26) * mix(0.74, 1.0, shadow);
  color = mix(color, foamColor, clamp(foam * (0.78 + foamNoise * 0.16), 0.0, 0.97));

  if (uCoach > 0.5) {
    float glow = exp(-pow(vWorld.x - uCoachX, 2.0) / 6.4) * exp(-pow(vWorld.z - uCoachZ, 2.0) / 5.2);
    color += vec3(0.98, 0.82, 0.42) * glow * 0.08;
  }

  float distCam = length(uCameraPos - vWorld);
  float heightFog = exp(-max(vWorld.y, 0.0) * 0.038);
  float fog = (1.0 - exp(-max(0.0, distCam - 72.0) * 0.0026)) * (0.22 + 0.78 * heightFog);
  vec3 horizon = vec3(0.58, 0.7, 0.78);
  float sunFog = pow(max(dot(normalize(vWorld - uCameraPos), normalize(uSunDir)), 0.0), 6.0);
  horizon = mix(horizon, vec3(0.88, 0.8, 0.64), sunFog * 0.28);
  float far = smoothstep(140.0, 260.0, distCam);
  color = mix(color, horizon, clamp(max(fog, far * 0.62), 0.0, 0.82));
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
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vP);
  float h = dir.y;
  vec3 zenith = vec3(0.08, 0.28, 0.62);
  vec3 mid = vec3(0.32, 0.54, 0.78);
  vec3 horizon = vec3(0.62, 0.74, 0.8);
  vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.2, h));
  col = mix(col, zenith, smoothstep(0.14, 0.86, h));
  vec3 sunDir = normalize(uSunDir);
  float mu = max(dot(dir, sunDir), 0.0);
  float disk = smoothstep(0.99935, 0.9999, mu);
  float glow = pow(mu, 18.0);
  float halo = pow(mu, 3.4);
  col += vec3(1.0, 0.95, 0.78) * disk * 8.4;
  col += vec3(1.0, 0.86, 0.54) * glow * 1.05;
  col += vec3(1.0, 0.8, 0.5) * halo * 0.28;
  float cloud = fbm(dir.xz / max(0.12, dir.y + 0.18) * 2.1);
  float cloudMask = smoothstep(0.5, 0.76, cloud) * smoothstep(0.03, 0.24, h) * smoothstep(0.7, 0.28, h);
  col = mix(col, vec3(0.94, 0.92, 0.86), cloudMask * 0.34);
  float haze = smoothstep(0.12, -0.08, h);
  col = mix(col, horizon, haze * 0.72);
  col = min(col, vec3(4.0));
  gl_FragColor = vec4(col, 1.0);
}
`

export const lipVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vBreak;
varying float vShow;
varying float vFace;
varying float vLip;
attribute float aBreak;
attribute float aShow;
attribute float aFace;
attribute float aLip;
void main() {
  vUv = uv;
  vBreak = aBreak;
  vShow = aShow;
  vFace = aFace;
  vLip = aLip;
  vec3 n = normal;
  if (length(n) < 0.001) n = vec3(0.0, 0.4, -0.9);
  vNormal = normalize(mat3(modelMatrix) * n);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const lipFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
uniform vec2 uShadowMapSize;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vBreak;
varying float vShow;
varying float vFace;
varying float vLip;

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

float lipShadow(vec3 world) {
  if (uShadowOn < 0.5) return 1.0;
  vec4 coord = uShadowMatrix * vec4(world, 1.0);
  vec3 p = coord.xyz / max(coord.w, 0.0001);
  p = p * 0.5 + 0.5;
  if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0 || p.z <= 0.0 || p.z >= 1.0) return 1.0;
  float shadow = 0.0;
  vec2 texel = 1.0 / max(uShadowMapSize, vec2(1.0));
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      shadow += texture(uShadowMap, vec3(p.xy + vec2(float(x), float(y)) * texel, p.z - 0.0024));
    }
  }
  return mix(0.1, 1.0, shadow / 9.0);
}

void main() {
  if (vShow < 0.08) discard;
  float alpha = 1.0;
  vec3 N0 = normalize(vNormal);
  vec2 flowUv = vec2(vWorld.x * 0.42 + uTime * 0.18, vWorld.y * 0.28 + vWorld.z * 0.16 - uTime * 0.22);
  float n = noise(flowUv * 2.2);
  float lace = fbm(flowUv * 3.6 + vec2(-uTime * 0.1, uTime * 0.14));
  float threads = smoothstep(0.48, 0.78, lace);
  vec3 N = normalize(N0 + vec3((n - 0.5) * 0.22, (lace - 0.5) * 0.12, (n - 0.5) * 0.18));
  vec3 V = normalize(uCameraPos - vWorld);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);
  float ndotl = max(dot(N, L), 0.0);
  float ndotv = max(dot(N, V), 0.0);
  float wrap = max(dot(N, L) * 0.5 + 0.5, 0.0);
  float fresnel = 0.03 + 0.97 * pow(1.0 - ndotv, 4.0);
  float spec = pow(max(dot(N, H), 0.0), 90.0);
  float backlight = pow(clamp(dot(-V, L) * 0.7 + 0.22, 0.0, 1.0), 1.2);
  float shadow = lipShadow(vWorld);
  float lip = clamp(vLip, 0.0, 1.0);
  float face = clamp(vFace, 0.0, 1.0);
  float underside = max(smoothstep(0.08, -0.35, N0.y) * lip, lip * smoothstep(0.5, 0.62, vUv.y) * smoothstep(0.76, 0.64, vUv.y));

  vec3 deep = vec3(0.01, 0.045, 0.07);
  vec3 bodyCol = vec3(0.02, 0.15, 0.2);
  vec3 faceCol = vec3(0.03, 0.28, 0.3);
  vec3 body = mix(deep, bodyCol, 0.62 + fresnel * 0.16);
  body = mix(body, faceCol, 0.22 + face * 0.7);
  float slope = clamp(1.0 - N0.y, 0.0, 1.0);
  body = mix(body, faceCol * 0.78, slope * 0.55);
  body *= (0.48 + wrap * 0.22 + ndotl * 0.42) * mix(0.28, 1.0, shadow);
  body += vec3(0.015, 0.05, 0.055) * (0.12 + face * 0.16);

  float through = pow(max(dot(-N, L), 0.0), 1.05);
  float thin = lip * (0.28 + through * 0.9);
  body += vec3(0.05, 0.42, 0.32) * thin * (through * 0.7 + backlight * 1.05);
  body += vec3(0.12, 0.36, 0.26) * thin * backlight * 0.4;
  body = mix(body, body * 0.28 + vec3(0.01, 0.04, 0.05), underside * 0.88);

  vec3 R = reflect(-V, N);
  vec3 skyReflect = mix(vec3(0.42, 0.58, 0.66), vec3(0.12, 0.3, 0.5), clamp(R.y * 1.4, 0.0, 1.0));
  skyReflect = mix(skyReflect, vec3(0.92, 0.84, 0.66), pow(max(dot(R, L), 0.0), 24.0));
  body = mix(body, skyReflect, fresnel * 0.18);
  float crestRim = lip * pow(1.0 - ndotv, 2.2);
  body += vec3(0.12, 0.34, 0.3) * crestRim * 0.4;

  // Foam stays on the thrown lip and the collapsing base. The ride wall stays translucent water.
  float lipFoam = smoothstep(0.42, 0.78, lip) * (0.34 + vBreak * 0.28 + threads * 0.22);
  float baseFoam = face * smoothstep(0.55, 0.02, vWorld.y) * (0.22 + threads * 0.18 + vBreak * 0.28);
  float broken = vBreak * smoothstep(0.5, 0.85, lip) * (0.18 + threads * 0.24);
  float foamAmt = clamp(lipFoam + baseFoam + broken, 0.0, 0.88);
  vec3 foam = mix(vec3(0.74, 0.82, 0.8), vec3(0.97, 0.99, 0.98), lace);
  foam *= (0.76 + ndotl * 0.28) * mix(0.72, 1.0, shadow);
  vec3 color = mix(body, foam, foamAmt);
  color += vec3(1.0, 0.96, 0.84) * spec * 0.42 * shadow * (1.0 - foamAmt * 0.7);

  float distCam = length(uCameraPos - vWorld);
  float heightFog = exp(-max(vWorld.y, 0.0) * 0.034);
  float fog = (1.0 - exp(-max(0.0, distCam - 64.0) * 0.0028)) * (0.22 + 0.78 * heightFog);
  color = mix(color, vec3(0.62, 0.74, 0.8), clamp(fog, 0.0, 0.78));
  gl_FragColor = vec4(color, alpha);
}
`

export const gradeVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const gradeFragment = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uExposure;
uniform vec2 uSunUv;
uniform float uSunAmount;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

vec3 rrtAndOdtFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

vec3 aces(vec3 color) {
  const mat3 inputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 outputMat = mat3(
    vec3(1.60475, -0.10208, -0.00327),
    vec3(-0.53108, 1.10813, -0.07276),
    vec3(-0.07367, -0.00605, 1.07602)
  );
  color *= uExposure / 0.78;
  color = inputMat * color;
  color = rrtAndOdtFit(color);
  color = outputMat * color;
  return clamp(color, 0.0, 1.0);
}

void main() {
  vec3 color = aces(texture2D(tDiffuse, vUv).rgb);
  vec2 sunDelta = vUv - uSunUv;
  float sunDist = length(sunDelta * vec2(1.0, 1.35));
  float glare = exp(-sunDist * 6.4) * uSunAmount;
  float streak = exp(-abs(sunDelta.y) * 24.0) * exp(-abs(sunDelta.x) * 3.1) * uSunAmount;
  color += vec3(1.0, 0.86, 0.6) * (glare * 0.12 + streak * 0.04);

  color = clamp(color * vec3(1.04, 1.0, 0.94), 0.0, 1.0);
  vec3 contrasted = color * color * (3.0 - 2.0 * color);
  color = mix(color, contrasted, 0.16);
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, 1.08);
  color = pow(clamp(color, 0.0, 1.0), vec3(0.96));

  vec2 vc = vUv * 2.0 - 1.0;
  float vig = smoothstep(1.55, 0.42, dot(vc, vc));
  color *= mix(0.86, 1.0, vig);

  float grain = hash(vUv * vec2(1920.0, 1080.0) + uTime * 37.0) - 0.5;
  color += grain * 0.02;

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`
