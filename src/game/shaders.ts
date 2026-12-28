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

const skyLookup = /* glsl */ `
uniform sampler2D uSkyMap;
uniform float uSkyTurn;

vec3 skyColor(vec3 dir) {
  vec3 d = normalize(vec3(dir.x, max(dir.y, 0.004), dir.z));
  vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5 - uSkyTurn, asin(d.y) * 0.31830989 + 0.5);
  // Explicit level: the atan seam would otherwise pick the smallest mip.
  return min(textureLod(uSkyMap, uv, 0.0).rgb, vec3(14.0));
}
`

export const waterFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform float uCoach;
uniform float uCoachX;
uniform float uCoachZ;
uniform sampler2D uRipple;
uniform sampler2D uFoamMap;
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
uniform vec2 uShadowMapSize;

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
${skyLookup}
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
  return mix(0.35, 1.0, shadow / 9.0);
}

vec2 slopeAt(vec2 p, float scale, vec2 drift) {
  return texture2D(uRipple, p * scale + drift * uTime).xy * 2.0 - 1.0;
}

void main() {
  vec3 toEye = uCameraPos - vWorld;
  float dist = length(toEye);
  vec3 V = toEye / max(dist, 0.001);
  vec3 L = normalize(uSunDir);

  // Swell, wind chop and capillary ripples, each drifting at its own pace.
  vec2 p = vWorld.xz + vec2(0.0, vWorld.y * 0.9);
  vec2 slope = slopeAt(p, 0.021, vec2(0.004, -0.013)) * 0.55
    + slopeAt(p.yx, 0.083, vec2(-0.021, 0.017)) * 0.38
    + slopeAt(p, 0.31, vec2(0.031, -0.052)) * 0.22;
  slope *= mix(1.0, 0.35, smoothstep(30.0, 220.0, dist));
  vec3 base = normalize(vNormal);
  vec3 N = normalize(base + vec3(-slope.x, 0.0, -slope.y));
  if (dot(N, V) < 0.04) N = normalize(N + V * (0.04 - dot(N, V)));

  float ndotv = max(dot(N, V), 0.0);
  float ndotl = max(dot(N, L), 0.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 5.0);
  float shadow = sampleSunShadow(vWorld);
  vec3 sun = vec3(1.0, 0.93, 0.82);

  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 reflection = skyColor(R);

  // Light scattered back out of the water column, then through the thin wall of a standing wave.
  vec3 scatter = vec3(0.004, 0.040, 0.052) * (0.55 + 0.75 * ndotl * shadow);
  float thickness = clamp(vThin * 1.4 + vFace * 0.65 + vCrest * 0.35, 0.0, 1.0);
  float lift = smoothstep(0.2, 3.8, vHeight);
  float backlight = pow(clamp(dot(V, -vec3(L.x, 0.0, L.z)) * 0.5 + 0.5, 0.0, 1.0), 2.0);
  scatter += vec3(0.010, 0.215, 0.165) * thickness * lift * (0.3 + 1.1 * backlight) * shadow;
  scatter += vec3(0.0, 0.030, 0.026) * smoothstep(-0.2, 1.6, vHeight);

  vec3 color = mix(scatter, reflection, fresnel);

  vec3 H = normalize(L + V);
  float ndoth = max(dot(N, H), 0.0);
  float rough = mix(0.07, 0.24, smoothstep(10.0, 240.0, dist));
  float a2 = rough * rough * rough * rough;
  float d = ndoth * ndoth * (a2 - 1.0) + 1.0;
  float spec = a2 / max(3.14159 * d * d, 0.0000001);
  float fh = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  color += sun * min(spec * fh * ndotl * 5.0, 30.0) * shadow;

  // Foam: dense where the lip has broken, thinning into lace behind it.
  vec2 drift = vec2(0.0, uTime * 0.9);
  vec4 wide = texture2D(uFoamMap, (vWorld.xz + drift) * 0.085 + slope * 0.16);
  vec4 tight = texture2D(uFoamMap, (vWorld.xz + drift * 1.7 + vec2(vWorld.y * 0.6)) * 0.27 - slope * 0.2);
  float amount = clamp(vFoam * 1.05 + vBroken * vCrest * 0.45 + smoothstep(0.72, 1.0, vCrest) * smoothstep(0.7, 1.0, vJack) * 0.35, 0.0, 1.0);
  float pattern = clamp(wide.r * 0.25 + wide.g * 0.42 + tight.r * 0.18 + tight.g * 0.3 + tight.b * 0.12, 0.0, 1.0);
  float foam = smoothstep(1.0 - amount, 1.28 - amount, pattern + amount * 0.3) * smoothstep(0.02, 0.14, amount);
  // Old foam streaks left on the face and in the shallows.
  vec4 drawn = texture2D(uFoamMap, vec2(vWorld.x * 0.19 + slope.x * 0.12, (vWorld.y + vWorld.z * 0.3) * 0.028 - uTime * 0.11));
  float streak = smoothstep(0.62, 0.98, drawn.g) * (0.4 + 0.6 * tight.b) * vFace * 0.22;
  foam = clamp(foam + streak, 0.0, 1.0);
  float relief = 0.72 + 0.28 * tight.b;
  vec3 foamLit = vec3(0.72, 0.77, 0.80) * relief * (skyColor(vec3(0.0, 1.0, 0.0)) * 0.55 + sun * (0.35 + 0.75 * ndotl) * shadow);
  color = mix(color, foamLit, foam * 0.96);

  if (uCoach > 0.5) {
    float glow = exp(-pow(vWorld.x - uCoachX, 2.0) / 6.4) * exp(-pow(vWorld.z - uCoachZ, 2.0) / 5.2);
    color += vec3(0.95, 0.66, 0.2) * glow * 0.07;
  }

  vec3 haze = skyColor(vec3(-V.x, 0.015, -V.z));
  float fog = 1.0 - exp(-max(0.0, dist - 55.0) * 0.0046);
  color = mix(color, haze, clamp(fog, 0.0, 0.92));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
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
varying vec3 vP;
${skyLookup}
void main() {
  gl_FragColor = vec4(skyColor(normalize(vP)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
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

// Same ACES fit as the renderer's tone mapping, so both render paths match.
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
  color = inputMat * (color * uExposure / 0.6);
  vec3 a = color * (color + 0.0245786) - 0.000090537;
  vec3 b = color * (0.983729 * color + 0.4329510) + 0.238081;
  return clamp(outputMat * (a / b), 0.0, 1.0);
}

void main() {
  vec3 color = aces(texture2D(tDiffuse, vUv).rgb);
  vec2 sunDelta = vUv - uSunUv;
  color += vec3(1.0, 0.86, 0.6) * exp(-length(sunDelta * vec2(1.0, 1.35)) * 6.4) * uSunAmount * 0.05;
  color = mix(color * 12.92, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));

  vec2 vc = vUv * 2.0 - 1.0;
  color *= mix(0.84, 1.0, smoothstep(1.6, 0.4, dot(vc, vc)));
  color += (hash(vUv * vec2(1920.0, 1080.0) + uTime * 37.0) - 0.5) * 0.015;
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`
