/*
 * Visor de la maqueta. WebGL2 sin bibliotecas.
 *
 * La luz ya viene calculada (ver /taller): cada superficie trae tres capas sueltas,
 * S sol, A cielo y W ventanas. Acá sólo se suman con el peso de cada momento, y por eso
 * anochecer o prender una ventana no cuesta más que dibujar un cuadro.
 *
 * Se dibuja únicamente cuando algo cambió.
 */

const LUCES = 64, GRUPOS = 40, GENTE = 6, HUMO = 54;

const COMUN = `#version 300 es
precision highp float;
precision highp int;
uniform mat4 u_vp;
uniform vec3 u_ojo;
uniform vec3 u_eje;
uniform float u_on[${LUCES}];
uniform vec3 u_mat[24];
`;

/* lo que se mueve: persianas que suben, postigos que giran, gente que camina. a: cuánto se corre y gira; b: bisagra, rumbo y largo del paso */
const MUEVE = `
uniform vec4 u_ga[${GRUPOS}], u_gb[${GRUPOS}];
uniform vec2 u_viento;                                  // tiempo y fuerza
vec3 mover(vec3 p, uint g) {
  if (g == 0u) return p;
  if (g == 32u) {                                       // toldos: la tela se infla y el faldón ondea
    float k = clamp(-min(p.x, p.y) / 1.15, 0., 1.), l = p.x - p.y, t = u_viento.x;
    float n = floor((l + 4.) / 9.);                     // cada toldo entero va junto: si se torciera, el revés asomaría por el derecho
    p.xy += u_viento.y * step(p.z, 2.45) * .035 * sin(t * 5.2 - l * 4.);
    p.z += u_viento.y * k * k * (.055 * sin(t * 1.9 + n) + .022 * sin(t * 4.3 - n * 2.2));
    return p;
  }
  vec4 a = u_ga[g], b = u_gb[g];
  p.xy -= b.xy;
  vec2 r = vec2(cos(b.z), sin(b.z));
  p.xy += r * dot(p.xy, r) * (b.w - 1.) * clamp((.92 - p.z) * 1.6, 0., 1.) * step(.016, p.z);   // las piernas se abren y se cierran
  float c = cos(a.w), s = sin(a.w);
  p.xy = mat2(c, s, -s, c) * p.xy + b.xy + a.xy;
  if (p.z > .016 || a.z < 0.) p.z += a.z;               // al bajar a la calle, baja con peana y todo
  return p;
}
`;

/* el viento en los árboles. Cada uno trae ya resuelto en qué está (cuánto lo inclina la racha que le pasa por encima): acá se dobla,
   casi nada abajo y todo en la copa, y cada rama va un poco por su lado */
const VIENTO = `
uniform vec4 u_arbol[7];                                // hacia dónde se inclina la copa, en metros, y cuánta racha le toca
vec3 doblar(vec3 p, vec4 a, float t) {
  float h = clamp(p.z / 7., 0., 1.05), r = a.z * smoothstep(1.8, 5.5, p.z);
  p.xy += a.xy * h * h;
  p.z -= dot(a.xy, a.xy) * h * h * .12;
  return p + r * vec3(.085, .085, .075) * sin(vec3(2.3, 1.9, 2.7) * t + p.yzx * vec3(1.1, .9, 1.3) + p.zxy * .6 + a.w);
}
`;

const LUZ = `
uniform vec2 u_sol, u_cie;      // peso abajo / arriba del nivel
uniform vec3 u_cS, u_cA, u_cW, u_fondo, u_ojo;
uniform float u_nivel, u_linea, u_exp;
uniform vec3 u_foco;            // distancia, fuerza, tope
uniform vec3 u_k;
uniform vec2 u_mesa;
out vec4 o_c;

vec3 agx(vec3 c) {
  c = mat3(.842479062253094, .0423282422610123, .0423756549057051,
           .0784335999999992, .878468636469772, .0784336,
           .0792237451477643, .0791661274605434, .879142973793104) * c;
  c = clamp((log2(max(c, 1e-6)) + 12.47393) / 16.5, 0., 1.);
  vec3 d = c * c, e = d * d;
  c = 15.5 * e * d - 40.14 * e * c + 31.96 * e - 6.868 * d * c + .4298 * d + .1191 * c - .00232;
  return clamp(mat3(1.19687900512017, -.0528968517574562, -.0529716355144438,
           -.0980208811401368, 1.15190312990417, -.0980434501171241,
           -.0990297440797205, -.0989611768448433, 1.15107367264116) * c, 0., 1.);
}
float coc(float d) { return .5 + .5 * clamp(u_foco.y * (d - u_foco.x) / d, -u_foco.z, u_foco.z); }

vec3 luz(vec3 alb, vec3 l, float on, vec3 p) {
  float bajo = 1. - smoothstep(u_nivel - .10, u_nivel + .10, p.z);
  vec3 L = l.x * l.x * u_k.x * u_cS * mix(u_sol.y, u_sol.x, bajo)
         + l.y * l.y * u_k.y * u_cA * mix(u_cie.y, u_cie.x, bajo)
         + l.z * l.z * l.z * u_k.z * u_cW * on;
  vec3 c = alb * L;
  float t = (p.z - u_nivel) / .045;
  c += u_linea * vec3(1., .66, .34) * exp(-t * t) * .95 * (.25 + .75 * l.y);
  return c;
}
`;

const V_L = COMUN + MUEVE + `
layout(location=0) in vec3 a_p;
layout(location=1) in uvec2 a_mb;
layout(location=2) in vec2 a_uv;
layout(location=3) in vec2 a_q;
layout(location=4) in float a_t;
layout(location=5) in uint a_g;
out vec3 v_p; out vec2 v_uv, v_q; out float v_d;
out vec3 v_alb; out float v_on, v_m;
void main() {
  v_p = mover(a_p * .002, a_g); v_uv = a_uv; v_q = a_q * .005;
  int m = int(a_mb.x); v_m = float(m); v_alb = u_mat[m] * (1. + a_t * .001); v_on = u_on[int(a_mb.y)];
  gl_Position = u_vp * vec4(v_p, 1.);
  v_d = dot(v_p - u_ojo, u_eje);
}`;

const F_L = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_S, u_A, u_W;
in vec3 v_p; in vec2 v_uv, v_q; in float v_d;
in vec3 v_alb; in float v_on, v_m;
${LUZ}
uniform vec3 u_haciasol;
uniform vec3 u_gente[${GENTE}];                          // dónde está parado cada uno y cuánto mide
float azar(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y);
}
float junta(float x, float ancho, float px) {          // línea fina que se apaga sola cuando no entra en el píxel
  float d = abs(fract(x + .5) - .5);
  return (1. - smoothstep(ancho, ancho + px, d)) * clamp(ancho * 2.2 / px, 0., 1.);
}
void main() {
  int mt = int(v_m + .5);
  vec3 alb = v_alb;
  vec2 q = v_q, px = fwidth(q);
  if (mt == 2) {                                       // pizarras
    float f = q.y / .27, fila = floor(f);
    float c = q.x / .34 + .5 * mod(fila, 2.);
    float n = azar(vec2(floor(c), fila));
    float lejos = clamp(1.4 - max(px.x, px.y) * 9., 0., 1.);
    alb *= 1. + (n - .5) * .16 * lejos;
    alb *= 1. - .34 * max(junta(f, .035, px.y / .27), .7 * junta(c, .02, px.x / .34)) * lejos;
  } else if (mt == 6) {                                // vereda de vainillas
    float lejos = clamp(1.3 - max(px.x, px.y) * 7., 0., 1.);
    alb *= 1. + (azar(floor(q / .4)) - .5) * .05 * lejos;
    alb *= 1. - .16 * max(junta(q.x / .4, .02, px.x / .4), junta(q.y / .4, .02, px.y / .4)) * lejos;
  } else if (mt == 4) {                                // veta de la madera de la base
    float v = ruido(vec2(q.x * .35, q.y * 7.)) * .6 + ruido(vec2(q.x * 1.3, q.y * 34.)) * .4;
    alb *= .84 + .32 * v;
  } else if (mt == 0 || mt == 7) {                    // yeso
    alb *= 1. + (ruido(q * 1.7 + v_uv * 90.) - .5) * .035;
  } else if (mt == 5) {
    alb *= 1. + (ruido(q * 2.3) - .5) * .05;
  }
  vec3 l = vec3(texture(u_S, v_uv).r, texture(u_A, v_uv).r, texture(u_W, v_uv).r);
  if (v_p.z > -.2 && v_p.z < 1.8 && mt != 15) {       // la sombra de los que caminan, sobre lo que tengan al lado
    vec2 h = normalize(u_haciasol.xy); float sube = u_haciasol.z / length(u_haciasol.xy);
    for (int i = 0; i < ${GENTE}; i++) {
      vec2 d = u_gente[i].xy - v_p.xy;
      float t = dot(d, h), a = length(d - h * t), z = v_p.z + t * sube, H = u_gente[i].z;
      float ancho = H * (z > .8 * H ? .09 : .15);
      l.x *= 1. - .9 * smoothstep(ancho + .07, ancho - .05, a) * step(0., t) * smoothstep(H, H - .12, z);
      l.y *= 1. - .3 * smoothstep(.5, .1, length(d)) * smoothstep(.6, 0., v_p.z) * step(.1, H);
    }
  }
  vec3 c = luz(alb, l, v_on, v_p);
  if (mt == 15) {
    float r = length(v_p.xy - vec2(9.));
    c = mix(c, u_fondo, smoothstep(u_mesa.x, u_mesa.y, r));
  }
  o_c = vec4(agx(c * u_exp), coc(v_d));
}`;

const V_V = COMUN + MUEVE + VIENTO + `
layout(location=0) in vec3 a_p;
layout(location=1) in vec3 a_l;
layout(location=2) in float a_t;
layout(location=3) in uvec2 a_mb;
layout(location=4) in uint a_g;
layout(location=5) in uint a_v;                         // qué le hace el viento: 1 a 6, madera de ese árbol; 7, cortina
out vec3 v_p, v_l; out float v_d;
out vec3 v_alb; out float v_on, v_e;
void main() {
  v_p = mover(a_p * .002, a_g); v_l = a_l;
  if (a_v == 7u) v_p.xy += u_viento.y * .034 * vec2(1, -1) * sin(u_viento.x * 1.15 + v_p.z * 1.4 + (v_p.x - v_p.y) * 1.9);
  else if (a_v > 0u) v_p = doblar(v_p, u_arbol[a_v], u_viento.x);
  int m = int(a_mb.x);
  v_alb = u_mat[m] * (1. + a_t * .001); v_on = u_on[int(a_mb.y)];
  v_e = m == 21 ? v_on : 0.;
  gl_Position = u_vp * vec4(v_p, 1.);
  v_d = dot(v_p - u_ojo, u_eje);
}`;

const F_V = `#version 300 es
precision highp float;
in vec3 v_p, v_l; in float v_d;
in vec3 v_alb; in float v_on, v_e;
${LUZ}
void main() {
  vec3 c = luz(v_alb, v_l, v_on, v_p) + v_e * vec3(5.5, 3.5, 1.7);
  o_c = vec4(agx(c * u_exp), coc(v_d));
}`;

const V_H = COMUN + VIENTO + `
layout(location=0) in vec3 a_p;
layout(location=1) in vec4 a_f;
layout(location=2) in vec3 a_r;
layout(location=3) in uint a_v;
uniform vec2 u_viento;                                  // tiempo y fuerza
out vec3 v_p; out float v_d;
out vec3 v_f, v_r, v_alb; out float v_on;
void main() {
  v_p = a_p * .002; v_f = a_f.rgb; v_r = a_r;
  // la copa se inclina con la racha, las ramas van cada una por su lado y cada hoja tiembla y gira sobre sí misma
  vec4 a = u_arbol[a_v]; float t = u_viento.x, ola = sin(t * 3.1 - dot(v_p, vec3(1.05, -1.05, .35)) + a.w);
  v_p = doblar(v_p, a, t);
  vec3 f = vec3(7.3, 6.1, 8.2) * t + a_f.a * vec3(61., 83., 47.);
  v_p += a.z * .035 * sin(f) + a.z * .03 * sin(f.zxy * .8 + 1.57 * float(gl_VertexID & 3));
  v_alb = u_mat[12] * mix(vec3(.86, .88, .84), vec3(1.14, 1.12, 1.08), a_f.a) * (1. + a.z * .2 * ola);   // el envés, más claro, que se da vuelta al pasar la racha
  v_on = u_on[0];
  gl_Position = u_vp * vec4(v_p, 1.);
  v_d = dot(v_p - u_ojo, u_eje);
}`;

const F_H = `#version 300 es
precision highp float;
in vec3 v_p; in float v_d;
in vec3 v_f, v_r, v_alb; in float v_on;
${LUZ}
void main() {
  vec3 c = luz(v_alb, gl_FrontFacing ? v_f : v_r, v_on, v_p);
  o_c = vec4(agx(c * u_exp), coc(v_d));
}`;

const V_G = COMUN + `
layout(location=0) in vec3 a_p;
layout(location=1) in uvec2 a_b;                        // ventana y número de paño
out vec3 v_p; out float v_d, v_on; out vec2 v_n;
void main() {
  v_p = a_p * .002; v_on = u_on[int(a_b.x)]; v_n = fract(float(a_b.y) * vec2(.754878, .569840) + .5);
  gl_Position = u_vp * vec4(v_p, 1.);
  v_d = dot(v_p - u_ojo, u_eje);
}`;

const F_G = `#version 300 es
precision highp float;
in vec3 v_p; in float v_d, v_on; in vec2 v_n;
${LUZ}
void main() {
  vec3 n = normalize(cross(dFdx(v_p), dFdy(v_p)));
  vec3 v = normalize(u_ojo - v_p);
  if (dot(n, v) < 0.) n = -n;
  // ninguna hoja cierra perfectamente a plomo: cada paño devuelve la luz con otro ángulo
  n = normalize(n + vec3(v_n - .5, (v_n.x - v_n.y) * .6) * .05);
  float f = .045 + .955 * pow(1. - clamp(dot(n, v), 0., 1.), 5.);
  vec3 r = reflect(-v, n);
  float bajo = 1. - smoothstep(u_nivel - .10, u_nivel + .10, v_p.z);
  float s = mix(u_sol.y, u_sol.x, bajo), k = mix(u_cie.y, u_cie.x, bajo);
  // caja de luz del estudio, a la izquierda, y el cielo raso
  float az = atan(r.y, r.x), caja = smoothstep(.62, .42, abs(abs(az) - 2.75)) * smoothstep(-.02, .16, r.z) * smoothstep(.72, .5, r.z);
  vec3 e = u_cS * s * caja * 1.7 + u_cA * k * (.35 + 1.5 * smoothstep(-.1, .9, r.z)) + u_fondo * 1.2;
  vec3 c = e * f * 3.2;
  vec3 q = agx(c * u_exp);
  o_c = vec4(q, clamp(f * 1.6 + .05, 0., 1.));
}`;

/* el humo de dos chimeneas: lo único que se mueve en lo más alto, cuando el encuadre no muestra ni árboles ni gente. Bocanadas sin modelo, salen del número de orden */
const V_U = COMUN + `
uniform vec2 u_viento;
out vec3 v_p; out vec2 v_q; out float v_a;
void main() {
  int n = ${HUMO / 2}; float i = float(gl_InstanceID % n), otra = float(gl_InstanceID / n), t = u_viento.x;
  float k = fract(t / 8.5 + (i + otra * .5) / float(n)), n0 = floor(t / 8.5 + (i + otra * .5) / float(n)) * 7. + i * 2.4 + otra * 3.;
  v_q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  v_p = mix(vec3(3.6, 11.2, 23.6), vec3(16.9, 4.4, 23.6), otra);
  float lado = k * k * (2.3 + .9 * sin(t * .5 + otra)) + .3 * k * sin(t * 1.1 - k * 7. + otra * 2.);
  v_p += vec3(.707 * lado, -.707 * lado, 5.4 * k * (1. - .25 * k)) + k * .28 * sin(vec3(n0, n0 * 1.7, n0 * 2.3));
  float R = .12 + .72 * k;
  v_p += (vec3(u_eje.y, -u_eje.x, 0) * v_q.x + vec3(0, 0, v_q.y)) * R;
  v_a = u_viento.y * smoothstep(0., .08, k) * pow(1. - k, 1.6);
  gl_Position = u_vp * vec4(v_p, 1.);
}`;
const F_U = `#version 300 es
precision highp float;
in vec3 v_p; in vec2 v_q; in float v_a;
${LUZ}
void main() {
  float d = max(0., 1. - dot(v_q, v_q)), a = v_a * d * d * .27;
  float bajo = 1. - smoothstep(u_nivel - .10, u_nivel + .10, v_p.z);
  vec3 c = u_cS * mix(u_sol.y, u_sol.x, bajo) * .42 + u_cA * mix(u_cie.y, u_cie.x, bajo) * 1.5 + u_cW * .012;
  o_c = vec4(agx(c * u_exp) * a, a);
}`;

/* líneas de plano: grosor constante en píxeles, con remates y trazo que avanza */
const V_R = `#version 300 es
precision highp float;
uniform mat4 u_vp; uniform vec2 u_px; uniform float u_g, u_alfa, u_oculta; uniform float u_t[8];
layout(location=0) in vec3 a_a; layout(location=1) in vec3 a_b; layout(location=2) in vec4 a_c; // grupo, inicio, fin, grosor
out float v_l, v_w, v_a, v_s; out vec3 v_q;
void main() {
  int i = gl_VertexID;
  float s = float(i & 1), u = float((i >> 1) & 1);
  float t = clamp((u_t[int(a_c.x)] - a_c.y) / max(a_c.z - a_c.y, 1e-4), 0., 1.);
  vec4 A = u_vp * vec4(a_a, 1.), B = u_vp * vec4(mix(a_a, a_b, t), 1.);
  vec2 p = A.xy / A.w / u_px, q = B.xy / B.w / u_px, d = q - p;
  float L = length(d); d = L > 1e-3 ? d / L : vec2(1, 0);
  float g = u_g * abs(a_c.w), w = g * .5 + 1.;
  vec4 P = u < .5 ? A : B;
  vec2 o = vec2(-d.y, d.x) * (s * 2. - 1.) * w + d * (u * 2. - 1.) * .5;
  P.xy += o * u_px * P.w;
  P.z -= .0006 * P.w;
  gl_Position = P;
  v_l = (s * 2. - 1.) * w; v_w = g * .5; v_a = u_alfa * step(1e-4, t) * (u_oculta > .5 ? step(a_c.w, 0.) : 1.);
  v_s = u * L / u_g; v_q = mix(a_a, mix(a_a, a_b, t), u);
}`;
const F_R = `#version 300 es
precision highp float;
uniform vec3 u_c; uniform float u_oculta; in float v_l, v_w, v_a, v_s; in vec3 v_q; out vec4 o_c;
void main() {
  float a = v_a * clamp(v_w + .5 - abs(v_l), 0., 1.);
  if (u_oculta > .5) a *= .55 * step(fract(v_s / 13.), .58);              // lo que queda detrás, en trazos
  if (v_q.z < -1.) a *= .8 * (1. - smoothstep(26., 60., length(v_q.xy - 9.)));  // el catastro se pierde en la mesa
  o_c = vec4(u_c, a);
}`;

const V_P = `#version 300 es
out vec2 v; void main() { v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0, 1); }`;

const F_BRILLO = `#version 300 es
precision highp float; uniform sampler2D u_c; uniform vec2 u_px; in vec2 v; out vec4 o;
void main() {
  vec3 s = vec3(0);
  for (int i = 0; i < 4; i++) { vec3 c = texture(u_c, v + (vec2(i & 1, i >> 1) - .5) * u_px * 2.).rgb; float l = max(c.r, max(c.g, c.b)); s += c * smoothstep(.70, .98, l) * smoothstep(.10, .34, c.r - c.b); }
  o = vec4(s * .25, 1);
}`;
const F_BLUR = `#version 300 es
precision highp float; uniform sampler2D u_c; uniform vec2 u_px; in vec2 v; out vec4 o;
void main() {
  vec3 s = texture(u_c, v).rgb * .1964;
  s += (texture(u_c, v + u_px * 1.4118).rgb + texture(u_c, v - u_px * 1.4118).rgb) * .2969;
  s += (texture(u_c, v + u_px * 3.2941).rgb + texture(u_c, v - u_px * 3.2941).rgb) * .0945;
  s += (texture(u_c, v + u_px * 5.1765).rgb + texture(u_c, v - u_px * 5.1765).rgb) * .0104;
  o = vec4(s, 1);
}`;

const F_FIN = `#version 300 es
precision highp float;
uniform int u_n;                // muestras del desenfoque: pocas al moverse, muchas al quedarse quieta
uniform sampler2D u_c, u_b; uniform vec2 u_px; uniform float u_R, u_brillo, u_grano, u_vin; uniform vec4 u_vista;
in vec2 v; out vec4 o;
float azar(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 c0 = texture(u_c, v);
  vec3 c = c0.rgb;
  float k0 = (c0.a * 2. - 1.) * u_R;
  if (u_R > .5 && u_n > 0) {
    float n = 1., g = azar(gl_FragCoord.xy) * 6.2832;
    float r1 = max(abs(k0), u_R * .5);
    for (int i = 0; i < u_n; i++) {
      float r = sqrt((float(i) + .5) / float(u_n)) * u_R, t = float(i) * 2.39996 + g;
      vec4 s = texture(u_c, v + vec2(cos(t), sin(t)) * r * u_px);
      float ks = (s.a * 2. - 1.) * u_R;
      float cob = ks > k0 ? min(abs(ks), abs(k0) * 1.5) : abs(ks);
      float w = smoothstep(r - .6, r + .6, cob);
      c += mix(c / n, s.rgb, w); n += 1.;
    }
    c /= n;
  }
  vec3 b = texture(u_b, v).rgb;
  c = 1. - (1. - c) * (1. - b * u_brillo);
  vec2 q = (v - u_vista.xy) * u_vista.zw;
  c *= 1. - u_vin * smoothstep(.35, 1.25, length(q));
  c += (azar(gl_FragCoord.xy + 17.) - .5) * u_grano;
  o = vec4(c, 1);
}`;

// la misma curva de revelado que usan los sombreadores, para igualar el fondo de la página
export function agx(c) {
  const M = [[0.842479062253094, 0.0784335999999992, 0.0792237451477643], [0.0423282422610123, 0.878468636469772, 0.0791661274605434], [0.0423756549057051, 0.0784336, 0.879142973793104]];
  const N = [[1.19687900512017, -0.0980208811401368, -0.0990297440797205], [-0.0528968517574562, 1.15190312990417, -0.0989611768448433], [-0.0529716355144438, -0.0980434501171241, 1.15107367264116]];
  const por = (m, v) => m.map((f) => f[0] * v[0] + f[1] * v[1] + f[2] * v[2]);
  const v = por(M, c).map((x) => {
    x = Math.min(1, Math.max(0, (Math.log2(Math.max(x, 1e-6)) + 12.47393) / 16.5));
    const d = x * x, e = d * d;
    return 15.5 * e * d - 40.14 * e * x + 31.96 * e - 6.868 * d * x + 0.4298 * d + 0.1191 * x - 0.00232;
  });
  return por(N, v).map((x) => Math.min(1, Math.max(0, x)));
}

const lin = (h) => [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });

/* Abrir una imagen grande frena la página: lo hace un ayudante y, si el navegador no sabe, se abre acá. Va entera: Firefox sube mal a la placa las que vienen recortadas */
const abrirAparte = (archivo) => new Promise((ok, mal) => {
  const como = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, aca = () => createImageBitmap(archivo, como).then(ok, mal);
  try {
    const u = URL.createObjectURL(new Blob([`onmessage = (e) => createImageBitmap(e.data, ${JSON.stringify(como)}).then((i) => postMessage(i, [i]), () => postMessage(0));`], { type: 'text/javascript' }));
    const w = new Worker(u), fin = (e) => { w.terminate(); URL.revokeObjectURL(u); e.data ? ok(e.data) : aca(); };
    w.onmessage = w.onerror = fin; w.postMessage(archivo);
  } catch { aca(); }
});

export async function crearVisor(canvas, { archivos, movil = false, conservar = false, sinPlaca = false, turno = () => new Promise((r) => setTimeout(r)) }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default', preserveDrawingBuffer: conservar, failIfMajorPerformanceCaveat: !sinPlaca });   // dibujar con el procesador trabaría la página: mejor las fotos
  if (!gl) throw new Error('sin WebGL2');

  // ------------------------------------------------ programas (sin frenar el hilo principal)
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const fuentes = {
    L: [V_L, F_L], V: [V_V, F_V], H: [V_H, F_H], G: [V_G, F_G], U: [V_U, F_U], R: [V_R, F_R],
    brillo: [V_P, F_BRILLO], blur: [V_P, F_BLUR], fin: [V_P, F_FIN],
  };
  const prog = {};
  for (const k in fuentes) {
    const p = gl.createProgram();
    fuentes[k].forEach((f, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, f); gl.compileShader(s); gl.attachShader(p, s); });
    gl.linkProgram(p);
    prog[k] = { p };
  }

  // ------------------------------------------------ el armado va de a un paso: cada uno espera su turno (ver historia.js) y a que la placa termine
  // con el anterior. Así ni el hilo principal ni la placa juntan trabajo, y la página responde y se desplaza mientras tanto
  const respiro = async () => {
    const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); gl.flush();
    do await turno(); while (f && !gl.isContextLost() && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t < 2000);
    if (f) gl.deleteSync(f);
  };

  // ------------------------------------------------ datos y mapas de luz: los abren dos ayudantes, y cada cosa sube a la placa apenas llega
  const ayuda = new URL('maqueta-datos.js', import.meta.url), ayudantes = [new Worker(ayuda), new Worker(ayuda)];
  const abrir = (w, cual) => new Promise((ok, mal) => {
    w.addEventListener('message', ({ data: d }) => { if (d.cual === cual) d.error ? mal(new Error(d.error)) : ok(d); });
    w.addEventListener('error', mal);
    archivos[cual].then((archivo) => w.postMessage({ cual, archivo }, cual === 'bin' ? [archivo] : []), mal);
  });
  const datos = abrir(ayudantes[0], 'bin'), mapas = {};
  for (const c of 'SAW') mapas[c] = abrir(ayudantes[1], c);
  Promise.allSettled([datos, ...Object.values(mapas)]).then(() => ayudantes.forEach((w) => w.terminate()));

  if (par) for (const k in prog) while (!gl.getProgramParameter(prog[k].p, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 12));
  for (const k in prog) {
    const o = prog[k];
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) {
      const s = gl.getAttachedShaders(o.p).map((x) => gl.getShaderInfoLog(x)).join('\n');
      throw new Error(k + ': ' + gl.getProgramInfoLog(o.p) + s);
    }
    o.u = {};
    const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i).name; o.u[a.replace('[0]', '')] = gl.getUniformLocation(o.p, a); }
    await respiro();
  }

  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const tex = {};
  for (const k of 'SAW') {
    const { im } = await mapas[k], t = (tex[k] = gl.createTexture());
    await respiro();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im);
    im.close();
    // los paños están pegados unos a otros: pocos niveles, para que no se mezclen
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 1);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, movil ? 2 : 4);
  }

  /* la misma luz con más detalle: se arma aparte, de a poco y cuando hay lugar (turno). Devuelve cómo ponerla, los tres mapas en el mismo cuadro */
  async function relevo(archivos, turno) {
    const t = {}, lado = 2048;
    for (const k of 'SAW') {
      const im = await abrirAparte(await archivos[k]); await turno();
      t[k] = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t[k]); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texStorage2D(gl.TEXTURE_2D, 2, gl.R8, lado, lado);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, lado, lado, gl.RED, gl.UNSIGNED_BYTE, im); im.close();
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const [c, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, c, x);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
    return () => { for (const k in t) { gl.deleteTexture(tex[k]); tex[k] = t[k]; } };
  }

  const buf = (obj, d) => { const b = gl.createBuffer(); gl.bindBuffer(obj, b); gl.bufferData(obj, d, gl.STATIC_DRAW); return b; };
  const malla = (vb, ib, at, paso) => {
    const a = gl.createVertexArray();
    gl.bindVertexArray(a);
    buf(gl.ARRAY_BUFFER, vb);
    for (const [l, n, t, norm, o, ent] of at) { gl.enableVertexAttribArray(l); ent ? gl.vertexAttribIPointer(l, n, t, paso, o) : gl.vertexAttribPointer(l, n, t, norm, paso, o); }
    if (ib) buf(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bindVertexArray(null);
    return { a, n: ib ? ib.length : 0 };
  };
  const { SHORT, UNSIGNED_BYTE: UB, BYTE, UNSIGNED_SHORT: US } = gl;
  const FORMA = {                                        // cada atributo: lugar, cuántos, tipo, si va de 0 a 1, desde qué byte y si es entero; y los bytes por vértice
    L: [[[0, 3, SHORT, false, 0], [1, 2, UB, false, 6, 1], [2, 2, US, true, 8], [3, 2, SHORT, false, 12], [4, 1, BYTE, false, 16], [5, 1, UB, false, 17, 1]], 20],
    V: [[[0, 3, SHORT, false, 0], [1, 3, UB, true, 8], [2, 1, BYTE, false, 11], [3, 2, UB, false, 12, 1], [4, 1, UB, false, 14, 1], [5, 1, UB, false, 15, 1]], 16],
    H: [[[0, 3, SHORT, false, 0], [1, 4, UB, true, 8], [2, 3, UB, true, 12], [3, 1, UB, false, 6, 1]], 16],
    G: [[[0, 3, SHORT, false, 0], [1, 2, UB, false, 6, 1]], 8],
  };

  // ------------------------------------------------ la placa termina de compilar cada programa la primera vez que dibuja con él. Mientras viaja
  // el resto se usa cada uno, de a uno por turno, con un triángulo vacío: si no, todo eso caería junto en el primer cuadro
  {
    const blanco = (tx, sueltos) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (tx) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0); for (const [donde, r] of sueltos) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, donde, gl.RENDERBUFFER, r); return f; };
    const suelto = (fmt) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), fmt, 8, 8); return r; };
    const chica = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, chica); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 8, 8);
    const escena = blanco(null, [[gl.COLOR_ATTACHMENT0, suelto(gl.RGBA8)], [gl.DEPTH_ATTACHMENT, suelto(gl.DEPTH_COMPONENT24)]]), paso = blanco(chica, []), nada = gl.createVertexArray();
    const trazos = gl.createVertexArray(); gl.bindVertexArray(trazos); buf(gl.ARRAY_BUFFER, new Float32Array(10));
    [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(l, 1); });
    const molde = (k) => malla(new ArrayBuffer(FORMA[k][1] * 3), new Uint32Array(3), ...FORMA[k]).a;
    const pieza = () => gl.drawElements(gl.TRIANGLES, 3, gl.UNSIGNED_INT, 0), tira = () => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1), lleno = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    const vidrio = [gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE], tinta = [gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA];
    for (const [k, donde, a, dibuja, mezcla] of [['L', escena, molde('L'), pieza], ['V', escena, molde('V'), pieza], ['H', escena, molde('H'), pieza], ['G', escena, molde('G'), pieza, vidrio], ['U', escena, nada, tira, vidrio], ['R', escena, trazos, tira, tinta], ['brillo', paso, nada, lleno], ['blur', paso, nada, lleno], ['fin', null, nada, lleno]]) {
      if (!prog[k]) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, donde); gl.viewport(0, 0, 8, 8); gl.useProgram(prog[k].p); gl.bindVertexArray(a);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.S);
      donde === escena ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); gl.depthMask(!mezcla);
      if (mezcla) { gl.enable(gl.BLEND); gl.blendFuncSeparate(...mezcla); } else gl.disable(gl.BLEND);
      dibuja(); gl.bindVertexArray(null);
      await respiro();
    }
  }

  const D = await datos, M = {}; await respiro();
  M.L = malla(D.L, D.Li, ...FORMA.L); await respiro();
  M.V = malla(D.V, D.Vi, ...FORMA.V); await respiro();
  M.H = malla(D.H, D.Hi, ...FORMA.H); await respiro();
  M.G = malla(D.G, D.Gi, ...FORMA.G);
  const vacio = gl.createVertexArray();
  for (const k of ['L', 'Li', 'V', 'Vi', 'H', 'Hi', 'G', 'Gi']) D[k] = null;   // ya están en la placa

  const colores = new Float32Array(72);
  for (const k in D.info.colores) colores.set(lin(D.info.colores[k]), k * 3);

  // ------------------------------------------------ líneas de plano
  let nLineas = 0;
  const vaoR = gl.createVertexArray(), bR = gl.createBuffer();
  function lineas(segs) {                               // [ax,ay,az,bx,by,bz,grupo,ini,fin,grosor]
    nLineas = segs.length;
    gl.bindVertexArray(vaoR);
    gl.bindBuffer(gl.ARRAY_BUFFER, bR);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(segs.flat()), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(l, 1); });
    gl.bindVertexArray(null);
  }

  // ------------------------------------------------ superficies de dibujo
  let T = null;
  const juegos = [];                                    // el de moverse y el de quedarse quieta
  const maxS = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  function superficie(w, h) {
    if (T && T.w === w && T.h === h) return;
    const listo = juegos.find((j) => j.w === w && j.h === h);
    if (listo) { T = listo; return; }
    if (juegos.length > 1) { const x = juegos.splice(juegos[0] === T ? 1 : 0, 1)[0]; x.tx.forEach((t) => gl.deleteTexture(t)); x.fb.forEach((f) => gl.deleteFramebuffer(f)); x.rb.forEach((r) => gl.deleteRenderbuffer(r)); }
    const tx = [], fb = [], rb = [];
    const T2 = (a, b) => {
      const t = gl.createTexture(), f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, a, b);
      for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      tx.push(t); fb.push(f);
      return { t, f, w: a, h: b };
    };
    const R = (fmt) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, maxS, fmt, w, h); rb.push(r); return r; };
    const ms = gl.createFramebuffer(); fb.push(ms);
    const c = R(gl.RGBA8), z = R(gl.DEPTH_COMPONENT24);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    const qw = Math.max(2, w >> 2), qh = Math.max(2, h >> 2);
    T = { w, h, tx, fb, rb, ms, color: T2(w, h), b1: T2(qw, qh), b2: T2(qw, qh) };
    juegos.push(T);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE || gl.getError() !== gl.NO_ERROR) throw new Error('sin memoria de video');
  }

  // ------------------------------------------------ cámara de fotografía de arquitectura: horizontal, con lente descentrada
  const m = new Float32Array(16);
  let ojo = [0, 0, 0], eje = [0, 0, 0], der = [0, 0, 0], camW = 1, camH = 1;
  function camara(c, W, H) {
    const az = (c.az * Math.PI) / 180, el = (c.el * Math.PI) / 180;
    const dh = c.d * Math.cos(el);
    ojo = [c.x + Math.cos(az) * dh, c.y + Math.sin(az) * dh, c.z + c.d * Math.sin(el)];
    eje = [-Math.cos(az), -Math.sin(az), 0];
    der = [eje[1], -eje[0], 0];
    const kx = (2 * c.px * dh) / W, ky = (2 * c.px * dh) / H;
    const ox = (2 * c.cx) / W - 1, oy = 1 - (2 * c.cy) / H - (ky * (c.z - ojo[2])) / dh;
    const n = Math.max(4, dh - 46), f = dh + 85;
    const A = (f + n) / (f - n), B = (-2 * f * n) / (f - n);
    const filas = [
      [kx * der[0] + ox * eje[0], kx * der[1] + ox * eje[1], 0],
      [oy * eje[0], oy * eje[1], ky],
      [A * eje[0], A * eje[1], 0],
      [eje[0], eje[1], 0],
    ];
    const add = [0, 0, B, 0];
    for (let i = 0; i < 4; i++) {
      const r = filas[i];
      m[i] = r[0]; m[4 + i] = r[1]; m[8 + i] = r[2];
      m[12 + i] = -(r[0] * ojo[0] + r[1] * ojo[1] + r[2] * ojo[2]) + add[i];
    }
    camW = W; camH = H;
  }
  const proyectar = (p) => {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * 0.5 + 0.5) * camW, (0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * 0.5) * camH];
  };

  const on = new Float32Array(LUCES), vida = { a: new Float32Array(GRUPOS * 4), b: new Float32Array(GRUPOS * 4), gente: new Float32Array(GENTE * 3), viento: [0, 0], arbol: new Float32Array(28) };

  function dibujar(e, W, H, escala, quieta = true) {                   // W,H en píxeles CSS; escala = píxeles reales por píxel CSS de la escena
    const w = Math.max(2, Math.round(W * escala)), h = Math.max(2, Math.round(H * escala));
    superficie(w, h);
    camara(e.cam, W, H);
    const alto = e.recorte === undefined ? 1 : e.recorte, cortar = (a, b) => gl.scissor(0, Math.floor(b * (1 - alto)), a, Math.ceil(b * alto));
    gl.enable(gl.SCISSOR_TEST); cortar(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    const F = agx(e.fondo.map((x) => x * e.exp));
    gl.clearColor(F[0], F[1], F[2], 0.5 + 0.5 * Math.min(1, e.foco[1])); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const usar = (P) => {
      const { p, u } = P;
      gl.useProgram(p);
      gl.uniformMatrix4fv(u.u_vp, false, m); gl.uniform3fv(u.u_ojo, ojo); gl.uniform3fv(u.u_eje, eje);
      gl.uniform1fv(u.u_on, on); if (u.u_mat) gl.uniform3fv(u.u_mat, colores);
      gl.uniform2fv(u.u_sol, e.sol); gl.uniform2fv(u.u_cie, e.cie);
      gl.uniform3fv(u.u_cS, e.cS); gl.uniform3fv(u.u_cA, e.cA); gl.uniform3fv(u.u_cW, e.cW); gl.uniform3fv(u.u_fondo, e.fondo);
      gl.uniform1f(u.u_nivel, e.nivel); gl.uniform1f(u.u_linea, e.linea); gl.uniform1f(u.u_exp, e.exp);
      gl.uniform3f(u.u_foco, e.cam.d * Math.cos((e.cam.el * Math.PI) / 180) + e.foco[0], e.foco[1], 1); gl.uniform3fv(u.u_k, D.info.k); if (u.u_mesa) gl.uniform2fv(u.u_mesa, e.mesa);
      if (u.u_ga) { gl.uniform4fv(u.u_ga, vida.a); gl.uniform4fv(u.u_gb, vida.b); }
      if (u.u_gente) { gl.uniform3fv(u.u_gente, vida.gente); gl.uniform3fv(u.u_haciasol, D.info.sol); }
      if (u.u_viento) gl.uniform2fv(u.u_viento, vida.viento);
      if (u.u_arbol) gl.uniform4fv(u.u_arbol, vida.arbol);
      return u;
    };
    let u = usar(prog.L);
    ['S', 'A', 'W'].forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[k]); gl.uniform1i(u['u_' + k], i); });
    gl.bindVertexArray(M.L.a); gl.drawElements(gl.TRIANGLES, M.L.n, gl.UNSIGNED_INT, 0);
    usar(prog.V); gl.bindVertexArray(M.V.a); gl.drawElements(gl.TRIANGLES, M.V.n, gl.UNSIGNED_INT, 0);
    usar(prog.H); gl.bindVertexArray(M.H.a); gl.drawElements(gl.TRIANGLES, M.H.n, gl.UNSIGNED_INT, 0);
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    usar(prog.G); gl.bindVertexArray(M.G.a); gl.drawElements(gl.TRIANGLES, M.G.n, gl.UNSIGNED_INT, 0);
    if (vida.viento[1] > 0) { usar(prog.U); gl.bindVertexArray(vacio); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, HUMO); }
    if (nLineas && e.lineas > 0.001) {
      const R = prog.R; gl.useProgram(R.p);
      gl.uniformMatrix4fv(R.u.u_vp, false, m); gl.uniform2f(R.u.u_px, 2 / w, 2 / h); gl.uniform1f(R.u.u_g, escala * 1.15); gl.uniform1f(R.u.u_alfa, e.lineas);
      gl.uniform1fv(R.u.u_t, e.trazo); gl.uniform3fv(R.u.u_c, e.tinta);
      gl.blendColor(0, 0, 0, 0.5); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(vaoR);
      gl.uniform1f(R.u.u_oculta, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nLineas);
      gl.depthFunc(gl.GREATER); gl.uniform1f(R.u.u_oculta, 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nLineas); gl.depthFunc(gl.LESS);
    }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.color.f);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);

    gl.bindVertexArray(vacio);
    const paso = (P, dst, t, px) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); cortar(dst.w, dst.h);
      gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u.u_c, 0); gl.uniform2fv(P.u.u_px, px);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    paso(prog.brillo, T.b1, T.color.t, [1 / w, 1 / h]);
    for (const k of [1, 2.2]) { paso(prog.blur, T.b2, T.b1.t, [k / T.b1.w, 0]); paso(prog.blur, T.b1, T.b2.t, [0, k / T.b1.h]); }

    const cw = canvas.width, ch = canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); cortar(cw, ch);
    const P = prog.fin; gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.color.t); gl.uniform1i(P.u.u_c, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.b1.t); gl.uniform1i(P.u.u_b, 1);
    gl.uniform2f(P.u.u_px, 1 / w, 1 / h); gl.uniform1i(P.u.u_n, (movil ? 14 : 28) >> (quieta ? 0 : 1)); gl.uniform1f(P.u.u_R, e.desenfoque * escala * (Math.min(W, H * 1.4) / 1000));
    gl.uniform1f(P.u.u_brillo, e.brillo); gl.uniform1f(P.u.u_grano, e.grano); gl.uniform1f(P.u.u_vin, e.vin);
    gl.uniform4f(P.u.u_vista, e.cam.cx / W, 1 - e.cam.cy / H, (2 * W) / Math.max(W, H), (2 * H) / Math.max(W, H));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { gl, info: D.info, on, vida, dibujar, proyectar, lineas, camara, lin, respiro, relevo };
}
