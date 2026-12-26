/*
 * Visor de la maqueta. WebGL2 sin bibliotecas.
 *
 * La luz ya viene calculada (ver /taller): cada superficie trae tres capas sueltas,
 * S sol, A cielo y W ventanas. Acá sólo se suman con el peso de cada momento, y por eso
 * anochecer o prender una ventana no cuesta más que dibujar un cuadro.
 *
 * Mientras la cámara se mueve se dibuja la escena entera. Cuando se queda quieta, lo que no se mueve se dibuja una sola vez,
 * se guarda, y en cada cuadro de vida va encima sólo lo que cambió: copas, gente, persianas, cortinas, toldos, humo,
 * la sombra de los que caminan y las ventanas que se prenden o se apagan (ver dibujar()).
 */

const LUCES = 64, GRUPOS = 40, GENTE = 6, HUMO = 54;
const ESTADO = 40;                                       // cuántos números dicen si la cámara y la luz son las de antes
const CHIMENEAS = [[3.6, 11.2], [16.9, 4.4]];

/* Todo lo que cambia de un cuadro a otro viaja junto, en una sola lista de vectores: una llamada por programa.
   (No es un bloque de uniformes: en algunos Chrome de Android actualizarlos sale más caro que dibujar.) */
const CUADRO = 27;
const NOMBRES = `
uniform vec4 u_e[${CUADRO}];
#define u_ojo u_e[4].xyz
#define u_nivel u_e[4].w
#define u_eje u_e[5].xyz
#define u_linea u_e[5].w
#define u_sol u_e[6].xy
#define u_cie u_e[6].zw
#define u_cS u_e[7].rgb
#define u_exp u_e[7].w
#define u_cA u_e[8].rgb
#define u_cW u_e[9].rgb
#define u_foco vec2(u_e[8].w, u_e[9].w)
#define u_fondo u_e[10].rgb
#define u_k u_e[11].xyz
#define u_calle u_e[11].w
#define u_mesa u_e[12].xy
#define u_viento u_e[12].zw
#define u_haciasol u_e[13]
#define u_gente(i) u_e[14 + int(i)]
#define u_arbol(i) u_e[19 + int(i)]
#define u_hoja u_e[26].rgb
`;
const COMUN = `#version 300 es
precision highp float;
precision highp int;
${NOMBRES}
uniform float u_on[${LUCES}];                            // cuánto está prendida cada ventana
uniform vec3 u_mat[24];
invariant gl_Position;
vec4 pantalla(vec3 p) { return u_e[0] * p.x + u_e[1] * p.y + u_e[2] * p.z + u_e[3]; }
`;

/* lo que se mueve: persianas que suben, postigos que giran, gente que camina. a: cuánto se corre y gira; b: bisagra, rumbo y largo del paso */
const MUEVE = `
uniform vec4 u_g[${GRUPOS * 2}];
vec3 mover(vec3 p, uint g) {
  if (g == 0u) return p;
  if (g == 32u) {                                       // toldos: la tela se infla y el faldón ondea
    float k = clamp(-min(p.x, p.y) / 1.15, 0., 1.), l = p.x - p.y, t = u_viento.x;
    float n = floor((l + 4.) / 9.);                     // cada toldo entero va junto: si se torciera, el revés asomaría por el derecho
    p.xy += u_viento.y * step(p.z, 2.45) * .035 * sin(t * 5.2 - l * 4.);
    p.z += u_viento.y * k * k * (.055 * sin(t * 1.9 + n) + .022 * sin(t * 4.3 - n * 2.2));
    return p;
  }
  vec4 a = u_g[g], b = u_g[g + ${GRUPOS}u];
  p.xy -= b.xy;
  vec2 r = vec2(cos(b.z), sin(b.z));
  p.xy += r * dot(p.xy, r) * (b.w - 1.) * clamp((.92 - p.z) * 1.6, 0., 1.) * step(.016, p.z);   // las piernas se abren y se cierran
  float c = cos(a.w), s = sin(a.w);
  p.xy = mat2(c, s, -s, c) * p.xy + b.xy + a.xy;
  if (p.z > .016 || a.z < 0.) p.z += a.z;               // al bajar a la calle, baja con peana y todo
  return p;
}
`;

/* el viento en los árboles. Cada uno trae ya resuelto en qué está (u_arbol: hacia dónde se inclina la copa, en metros, y cuánta racha le toca): acá se dobla,
   casi nada abajo y todo en la copa, y cada rama va un poco por su lado */
const VIENTO = `
vec3 doblar(vec3 p, vec4 a, float t) {
  float h = clamp(p.z / 7., 0., 1.05), r = a.z * smoothstep(1.8, 5.5, p.z);
  p.xy += a.xy * h * h;
  p.z -= dot(a.xy, a.xy) * h * h * .12;
  return p + r * vec3(.085, .085, .075) * sin(vec3(2.3, 1.9, 2.7) * t + p.yzx * vec3(1.1, .9, 1.3) + p.zxy * .6 + a.w);
}
`;

const LUZ = `
/* u_sol y u_cie: peso abajo y arriba del nivel. u_foco: distancia y fuerza */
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
float coc(float d) { return .5 + .5 * clamp(u_foco.y * (d - u_foco.x) / d, -1., 1.); }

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
  gl_Position = pantalla(v_p);
  v_d = dot(v_p - u_ojo, u_eje);
}`;

const F_L = `#version 300 es
precision highp float;
precision highp int;
uniform mediump sampler2D u_luz;                         // las tres capas de luz: sol, cielo y ventanas
in vec3 v_p; in vec2 v_uv, v_q; in float v_d;
in vec3 v_alb; in float v_on, v_m;
out vec4 o_c;
${NOMBRES}
${LUZ}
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
  vec3 l = texture(u_luz, v_uv).rgb;
  if (u_calle > .5 && v_p.z > -.2 && v_p.z < 1.8 && mt != 15) {   // la sombra de los que caminan, sobre lo que tengan al lado. u_gente: dónde está cada uno y cuánto mide
    vec2 h = u_haciasol.xy; float sube = u_haciasol.z;
    for (int i = 0; i < ${GENTE}; i++) {
      vec3 g = u_gente(i).xyz; vec2 d = g.xy - v_p.xy;
      float t = dot(d, h), a = length(d - h * t), z = v_p.z + t * sube, H = g.z;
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
  else if (a_v > 0u) v_p = doblar(v_p, u_arbol(a_v), u_viento.x);
  int m = int(a_mb.x);
  v_alb = u_mat[m] * (1. + a_t * .001); v_on = u_on[int(a_mb.y)];
  v_e = m == 21 ? v_on : 0.;
  gl_Position = pantalla(v_p);
  v_d = dot(v_p - u_ojo, u_eje);
}`;

const F_V = `#version 300 es
precision highp float;
in vec3 v_p, v_l; in float v_d;
in vec3 v_alb; in float v_on, v_e;
out vec4 o_c;
${NOMBRES}
${LUZ}
void main() {
  vec3 c = luz(v_alb, v_l, v_on, v_p) + v_e * vec3(5.5, 3.5, 1.7);
  o_c = vec4(agx(c * u_exp), coc(v_d));
}`;

/* las hojas son miles y muy chicas: la luz de sus dos caras se resuelve por vértice, que en una hoja es siempre la misma */
const V_H = COMUN + VIENTO + `
layout(location=0) in vec3 a_p;
layout(location=1) in vec4 a_f;
layout(location=2) in vec3 a_r;
layout(location=3) in uint a_v;
${LUZ}
out vec4 v_f; out vec3 v_r;
void main() {
  vec3 p = a_p * .002;
  // la copa se inclina con la racha, las ramas van cada una por su lado y cada hoja tiembla y gira sobre sí misma
  vec4 a = u_arbol(a_v); float t = u_viento.x, ola = sin(t * 3.1 - dot(p, vec3(1.05, -1.05, .35)) + a.w);
  p = doblar(p, a, t);
  vec3 f = vec3(7.3, 6.1, 8.2) * t + a_f.a * vec3(61., 83., 47.);
  p += a.z * .035 * sin(f) + a.z * .03 * sin(f.zxy * .8 + 1.57 * float(gl_VertexID & 3));
  vec3 alb = u_hoja * mix(vec3(.86, .88, .84), vec3(1.14, 1.12, 1.08), a_f.a) * (1. + a.z * .2 * ola);   // el envés, más claro, que se da vuelta al pasar la racha
  gl_Position = pantalla(p);
  v_f = vec4(agx(luz(alb, a_f.rgb, u_e[26].w, p) * u_exp), coc(dot(p - u_ojo, u_eje)));
  v_r = agx(luz(alb, a_r, u_e[26].w, p) * u_exp);
}`;

const F_H = `#version 300 es
precision mediump float;
in vec4 v_f; in vec3 v_r;
out vec4 o_c;
void main() { o_c = vec4(gl_FrontFacing ? v_f.rgb : v_r, v_f.a); }`;

const V_G = COMUN + `
layout(location=0) in vec3 a_p;
layout(location=1) in uvec2 a_b;                        // ventana y número de paño
out vec3 v_p; out vec2 v_n;
void main() {
  v_p = a_p * .002; v_n = fract(float(a_b.y) * vec2(.754878, .569840) + .5);
  gl_Position = pantalla(v_p);
}`;

const F_G = `#version 300 es
precision highp float;
in vec3 v_p; in vec2 v_n;
out vec4 o_c;
${NOMBRES}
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
out vec3 v_p; out vec2 v_q; out float v_a;
void main() {
  int n = ${HUMO / 2}; float i = float(gl_InstanceID % n), otra = float(gl_InstanceID / n), t = u_viento.x;
  float k = fract(t / 8.5 + (i + otra * .5) / float(n)), n0 = floor(t / 8.5 + (i + otra * .5) / float(n)) * 7. + i * 2.4 + otra * 3.;
  v_q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  v_p = mix(vec3(${CHIMENEAS[0]}, 23.6), vec3(${CHIMENEAS[1]}, 23.6), otra);
  float lado = k * k * (2.3 + .9 * sin(t * .5 + otra)) + .3 * k * sin(t * 1.1 - k * 7. + otra * 2.);
  v_p += vec3(.707 * lado, -.707 * lado, 5.4 * k * (1. - .25 * k)) + k * .28 * sin(vec3(n0, n0 * 1.7, n0 * 2.3));
  float R = .12 + .72 * k;
  v_p += (vec3(u_eje.y, -u_eje.x, 0) * v_q.x + vec3(0, 0, v_q.y)) * R;
  v_a = u_viento.y * smoothstep(0., .08, k) * pow(1. - k, 1.6);
  gl_Position = pantalla(v_p);
}`;
const F_U = `#version 300 es
precision highp float;
in vec3 v_p; in vec2 v_q; in float v_a;
out vec4 o_c;
${NOMBRES}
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

/* con la cámara quieta: el contorno de lo que no se mueve, para que tape lo que le pasa por detrás… */
const V_Z = COMUN + `
layout(location=0) in vec3 a_p;
void main() { gl_Position = pantalla(a_p * .002); }`;
const F_Z = `#version 300 es
precision mediump float;
out vec4 o_c;
void main() { o_c = vec4(0); }`;

const V_P = `#version 300 es
out vec2 v; void main() { v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0, 1); }`;

/* …y su color, tal como quedó guardado. También junta las tres capas de luz en una sola textura, al empezar */
const F_Q = `#version 300 es
precision mediump float; uniform mediump sampler2D u_c; uniform bool u_una; out vec4 o;
void main() { o = texelFetch(u_c, ivec2(gl_FragCoord.xy), 0); if (u_una) o = o.rrrr; }`;

// u_de: qué parte de la textura está en uso, y hasta dónde se puede leer
const F_BRILLO = `#version 300 es
precision highp float; uniform mediump sampler2D u_c; uniform vec2 u_px; uniform vec4 u_de; in vec2 v; out mediump vec4 o;
void main() {
  mediump vec3 s = vec3(0);
  for (int i = 0; i < 4; i++) { mediump vec3 c = texture(u_c, min(v * u_de.xy + (vec2(i & 1, i >> 1) - .5) * u_px * 2., u_de.zw)).rgb; mediump float l = max(c.r, max(c.g, c.b)); s += c * smoothstep(.70, .98, l) * smoothstep(.10, .34, c.r - c.b); }
  o = vec4(s * .25, 1);
}`;
const F_BLUR = `#version 300 es
precision highp float; uniform mediump sampler2D u_c; uniform vec2 u_px; uniform vec4 u_de; in vec2 v; out mediump vec4 o;
mediump vec3 en(float k) { return texture(u_c, min(v * u_de.xy + u_px * k, u_de.zw)).rgb; }
void main() {
  o = vec4(en(0.) * .1964 + (en(1.4118) + en(-1.4118)) * .2969 + (en(3.2941) + en(-3.2941)) * .0945 + (en(5.1765) + en(-5.1765)) * .0104, 1);
}`;

/* el revelado final. Va en dos versiones: con desenfoque sólo cuando el foco es tan corto que se llega a notar */
const F_FIN = (desenfoque) => `#version 300 es
precision highp float;
uniform mediump sampler2D u_c, u_b;
uniform vec2 u_px, u_medida; uniform vec4 u_vista, u_franja, u_tope; uniform vec3 u_final;   // brillo, grano, viñeta
in vec2 v; out mediump vec4 o;
float azar(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 w = v * u_franja.xy + u_franja.zw;                // la escena guarda sólo la franja que se ve, y puede ocupar una parte de la textura
  vec4 c0 = texture(u_c, min(w, u_tope.xy));
  vec3 c = c0.rgb;
${desenfoque ? `  const int N = ${desenfoque}; float R = u_px.x, k0 = (c0.a * 2. - 1.) * R;
  float n = 1., g = azar(gl_FragCoord.xy) * 6.2832;
  for (int i = 0; i < N; i++) {
    float r = sqrt((float(i) + .5) / float(N)) * R, t = float(i) * 2.39996 + g;
    vec4 s = texture(u_c, min(w + vec2(cos(t), sin(t)) * r / vec2(textureSize(u_c, 0)), u_tope.xy));
    float ks = (s.a * 2. - 1.) * R;
    float cob = ks > k0 ? min(abs(ks), abs(k0) * 1.5) : abs(ks);
    c += mix(c / n, s.rgb, smoothstep(r - .6, r + .6, cob)); n += 1.;
  }
  c /= n;
` : ''}  vec3 b = texture(u_b, min(w * u_medida, u_tope.zw)).rgb;
  c = 1. - (1. - c) * (1. - b * u_final.x);
  vec2 q = (v - u_vista.xy) * u_vista.zw;
  c *= 1. - u_final.z * smoothstep(.35, 1.25, length(q));
  c += (azar(gl_FragCoord.xy + 17.) - .5) * u_final.y;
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

export async function crearVisor(canvas, { archivos, movil = false, conservar = false, sinPlaca = false, turno = () => new Promise((r) => setTimeout(r)) }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default', preserveDrawingBuffer: conservar, failIfMajorPerformanceCaveat: !sinPlaca });   // dibujar con el procesador trabaría la página: mejor las fotos
  if (!gl) throw new Error('sin WebGL2');

  // ------------------------------------------------ programas (sin frenar el hilo principal)
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const fuentes = {
    L: [V_L, F_L], V: [V_V, F_V], H: [V_H, F_H], G: [V_G, F_G], U: [V_U, F_U], R: [V_R, F_R], Z: [V_Z, F_Z], Q: [V_P, F_Q],
    brillo: [V_P, F_BRILLO], blur: [V_P, F_BLUR], fin: [V_P, F_FIN(0)],
  };
  const prog = {};
  function compilar(k, par) {
    const p = gl.createProgram();
    par.forEach((f, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, f); gl.compileShader(s); gl.attachShader(p, s); });
    gl.linkProgram(p);
    prog[k] = { p, u: {} };
  }
  function enlazar(k) {
    const o = prog[k];
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) {
      const s = gl.getAttachedShaders(o.p).map((x) => gl.getShaderInfoLog(x)).join('\n');
      throw new Error(k + ': ' + gl.getProgramInfoLog(o.p) + s);
    }
    const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(o.p, i).name; o.u[a.replace('[0]', '')] = gl.getUniformLocation(o.p, a); }
  }
  for (const k in fuentes) compilar(k, fuentes[k]);

  // ------------------------------------------------ el armado va de a un paso: cada uno espera su turno (ver historia.js) y a que la placa termine
  // con el anterior. Así ni el hilo principal ni la placa juntan trabajo, y la página responde y se desplaza mientras tanto
  const respiro = async () => {
    const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); gl.flush();
    do await turno(); while (f && !gl.isContextLost() && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t < 2000);
    if (f) gl.deleteSync(f);
  };

  // ------------------------------------------------ datos y mapas de luz: los abren dos ayudantes, y cada cosa sube a la placa apenas llega
  const ayuda = new URL('maqueta-datos.js', import.meta.url), ayudantes = [new Worker(ayuda), new Worker(ayuda)];
  const leer = (w, cual, viene) => new Promise((ok, mal) => {
    w.addEventListener('message', ({ data: d }) => { if (d.cual === cual) d.error ? mal(new Error(d.error)) : ok(d); });
    w.addEventListener('error', mal);
    viene.then((archivo) => w.postMessage({ cual, archivo }, cual === 'bin' ? [archivo] : []), mal);
  });
  const abrirLuz = (w, archivos) => { const a = {}; for (const c of 'SAW') a[c] = leer(w, c, archivos[c]); return a; };
  const datos = leer(ayudantes[0], 'bin', archivos.bin), mapas = abrirLuz(ayudantes[1], archivos);
  Promise.allSettled([datos, ...Object.values(mapas)]).then(() => ayudantes.forEach((w) => w.terminate()));

  if (par) for (const k in prog) while (!gl.getProgramParameter(prog[k].p, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 12));
  for (const k in prog) { enlazar(k); await respiro(); }

  const vacio = gl.createVertexArray();
  const textura = (niveles, a, b, filtro) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, niveles, gl.RGBA8, a, b);
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, filtro], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    return t;
  };
  /* Las tres capas llegan en tres imágenes de un solo color y se juntan en una: una lectura por píxel en vez de tres */
  let luz = null;
  const juegos = [], anterior = new Float32Array(ESTADO);     // las superficies de dibujo, y cómo estaban la cámara y la luz en el cuadro pasado
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  async function traerLuz(mapas, filtro, espera) {
    const { p, u } = prog.Q; let nueva = null, lado = 0;
    for (const [i, k] of [...'SAW'].entries()) {
      const { im } = await mapas[k]; await espera();
      if (!nueva) { lado = im.width; nueva = textura(2, lado, lado, gl.LINEAR_MIPMAP_LINEAR); }                             // los paños están pegados unos a otros: sólo dos niveles, para que no se mezclen
      const t = gl.createTexture(), f = gl.createFramebuffer();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); im.close();
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, nueva, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('sin memoria de video');
      gl.viewport(0, 0, lado, lado); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.colorMask(i === 0, i === 1, i === 2, false);
      gl.useProgram(p); gl.uniform1i(u.u_c, 0); gl.uniform1i(u.u_una, 1); gl.bindVertexArray(vacio); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.colorMask(true, true, true, true); gl.uniform1i(u.u_una, 0); gl.bindVertexArray(null); gl.deleteFramebuffer(f); gl.deleteTexture(t);
    }
    gl.bindTexture(gl.TEXTURE_2D, nueva); gl.generateMipmap(gl.TEXTURE_2D);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, filtro);
    return nueva;
  }
  function ponerLuz(nueva) {
    if (luz) gl.deleteTexture(luz);
    luz = nueva;
    for (const j of juegos) j.guardado = false;         // lo guardado tenía la luz de antes
    anterior.fill(0);
  }
  /* la misma luz con más detalle: se arma aparte, de a poco y cuando hay lugar (turno). Devuelve cómo ponerla, de una sola vez */
  async function relevo(archivos, turno) {
    const w = new Worker(ayuda), a = abrirLuz(w, archivos);
    Promise.allSettled(Object.values(a)).then(() => w.terminate());
    const nueva = await traerLuz(a, 4, turno);
    return () => ponerLuz(nueva);
  }
  ponerLuz(await traerLuz(mapas, movil ? 2 : 4, respiro));

  const buf = (obj, d) => { const b = gl.createBuffer(); gl.bindBuffer(obj, b); gl.bufferData(obj, d, gl.STATIC_DRAW); return b; };
  const malla = (vb, ib, at, paso) => {
    const a = gl.createVertexArray();
    gl.bindVertexArray(a);
    const v = buf(gl.ARRAY_BUFFER, vb);
    for (const [l, n, t, norm, o, ent] of at) { gl.enableVertexAttribArray(l); ent ? gl.vertexAttribIPointer(l, n, t, paso, o) : gl.vertexAttribPointer(l, n, t, norm, paso, o); }
    const i = buf(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bindVertexArray(null);
    return { a, v, i, n: ib.length };
  };
  const { SHORT, UNSIGNED_BYTE: UB, BYTE, UNSIGNED_SHORT: US } = gl;
  // la misma malla, pero sólo con la posición: para el contorno alcanza
  const contorno = (o, paso) => {
    o.z = gl.createVertexArray();
    gl.bindVertexArray(o.z); gl.bindBuffer(gl.ARRAY_BUFFER, o.v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, SHORT, false, paso, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.i); gl.bindVertexArray(null);
    return o;
  };
  const FORMA = {                                       // cada atributo: lugar, cuántos, tipo, si va de 0 a 1, desde qué byte y si es entero; y los bytes por vértice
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
    const chica = textura(1, 8, 8, gl.LINEAR), bordes = [suelto(gl.RGBA8), suelto(gl.DEPTH_COMPONENT24)];
    const escena = blanco(null, [[gl.COLOR_ATTACHMENT0, bordes[0]], [gl.DEPTH_ATTACHMENT, bordes[1]]]), paso = blanco(chica, []);
    const trazos = gl.createVertexArray(); gl.bindVertexArray(trazos); buf(gl.ARRAY_BUFFER, new Float32Array(10));
    [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(l, 1); });
    const molde = (k) => malla(new ArrayBuffer(FORMA[k][1] * 3), new Uint32Array(3), ...FORMA[k]), mL = contorno(molde('L'), 20), mV = contorno(molde('V'), 16);
    const pieza = () => gl.drawElements(gl.TRIANGLES, 3, gl.UNSIGNED_INT, 0), tira = () => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1), lleno = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    const vidrio = [gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE], tinta = [gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA], promedio = [gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA];
    for (const [k, donde, a, dibuja, mezcla] of [['L', escena, mL.a, pieza], ['V', escena, mV.a, pieza], ['H', escena, molde('H').a, pieza], ['Z', escena, mL.z, pieza], ['Z', escena, mV.z, pieza], ['Q', escena, vacio, lleno], ['Q', paso, vacio, lleno, promedio],
      ['G', escena, molde('G').a, pieza, vidrio], ['U', escena, vacio, tira, vidrio], ['R', escena, trazos, tira, tinta], ['brillo', paso, vacio, lleno], ['blur', paso, vacio, lleno], ['fin', null, vacio, lleno]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, donde); gl.viewport(0, 0, 8, 8); gl.useProgram(prog[k].p); gl.bindVertexArray(a);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, luz);
      donde === escena && k !== 'Q' ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); gl.depthMask(!mezcla); gl.colorMask(k !== 'Z', k !== 'Z', k !== 'Z', k !== 'Z');
      if (mezcla) { gl.enable(gl.BLEND); gl.blendFuncSeparate(...mezcla); } else gl.disable(gl.BLEND);
      dibuja(); gl.bindVertexArray(null); gl.colorMask(true, true, true, true);
      await respiro();
    }
    gl.deleteFramebuffer(escena); gl.deleteFramebuffer(paso); gl.deleteTexture(chica); bordes.forEach((r) => gl.deleteRenderbuffer(r));
  }

  const D = await datos, M = {}; await respiro();
  M.L = contorno(malla(D.L, D.Li, ...FORMA.L), 20); await respiro();
  M.V = contorno(malla(D.V, D.Vi, ...FORMA.V), 16); await respiro();
  M.H = malla(D.H, D.Hi, ...FORMA.H); await respiro();
  M.G = malla(D.G, D.Gi, ...FORMA.G);
  for (const k of ['L', 'Li', 'V', 'Vi', 'H', 'Hi', 'G', 'Gi']) D[k] = null;   // ya están en la placa

  const colores = new Float32Array(72);
  for (const k in D.info.colores) colores.set(lin(D.info.colores[k]), k * 3);
  for (const k of ['L', 'V']) { gl.useProgram(prog[k].p); gl.uniform3fv(prog[k].u.u_mat, colores); }
  gl.useProgram(prog.L.p); gl.uniform1i(prog.L.u.u_luz, 0); const uCalle = gl.getUniformLocation(prog.L.p, 'u_e[11]');
  const alFinal = (P) => { gl.useProgram(P.p); gl.uniform1i(P.u.u_c, 0); gl.uniform1i(P.u.u_b, 1); };
  alFinal(prog.fin);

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
  let T = null, elegida = null;
  const maxS = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const lienzoDe = (a, b) => {
    const t = textura(1, a, b, gl.LINEAR), f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w: a, h: b };
  };
  const revisar = () => { if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE || gl.getError() !== gl.NO_ERROR) throw new Error('sin memoria de video'); };
  /* w y h, la escena completa; y0, desde qué renglón se ve. En el teléfono la maqueta ocupa una franja y se reserva sólo eso (redondeado, para no andar pidiendo memoria).
     Un juego de superficies son 40 bytes por píxel, y a un teléfono que pide de más le cierran la página: ahí hay uno solo, y si el cuadro es más chico usa una parte.
     Con la cámara un rato quieta se lo cambia por uno justo (ver dibujar). La computadora guarda dos: el de moverse y el de quedarse quieta */
  const soltar = (x) => {
    for (const l of [x.color, x.fijo, x.b1, x.b2]) if (l) { gl.deleteTexture(l.t); gl.deleteFramebuffer(l.f); }
    gl.deleteFramebuffer(x.ms); x.rb.forEach((r) => gl.deleteRenderbuffer(r));
  };
  const alcanza = () => { try { revisar(); } catch (e) { juegos.splice(juegos.indexOf(T), 1); soltar(T); T = null; throw e; } };      // si no hay lugar no queda nada a medio hacer
  function superficie(w, h, y0, justa) {
    const paso = Math.ceil(h / (movil ? 32 : 8)); y0 = Math.floor(y0 / paso) * paso;
    if (T && T.w === w && T.h === h && T.y0 === y0 && !justa) return;
    const hb = h - y0, i = juegos.findIndex((j) => (movil ? !justa && j.W >= w && j.H >= hb : j.w === w && j.h === h && j.y0 === y0));
    if (i >= 0) { T = juegos[i]; juegos.push(juegos.splice(i, 1)[0]); if (movil) medir(w, h, y0, hb); return; }
    while (juegos.length > (movil ? 0 : 1)) soltar(juegos.shift());                   // se va la que hace más que no se usa
    const qw = Math.max(2, w >> 2), qh = Math.max(2, hb >> 2);
    const R = (fmt, donde) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, maxS, fmt, w, hb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, donde, gl.RENDERBUFFER, r); return r; };
    const ms = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    const rb = [R(gl.RGBA8, gl.COLOR_ATTACHMENT0), R(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT)];
    T = {
      W: w, H: hb, ms, rb, color: null, b1: null, b2: null, fijo: null,
      estado: new Float32Array(ESTADO), on: new Float32Array(LUCES), otras: new Uint8Array(LUCES), caja: new Float64Array(4), gente: new Float64Array(4),
    };
    juegos.push(T);
    alcanza(); T.color = lienzoDe(w, hb); T.b1 = lienzoDe(qw, qh); T.b2 = lienzoDe(qw, qh); alcanza();
    medir(w, h, y0, hb);
  }
  function medir(w, h, y0, hb) {                        // qué parte se usa. Lo que había guardado ya no sirve
    T.w = w; T.h = h; T.y0 = y0; T.hb = hb; T.qw = Math.max(2, w >> 2); T.qh = Math.max(2, hb >> 2);
    T.guardado = T.entero = false;                      // si ya está guardado lo quieto, y si el color tiene toda la escena
    T.cuenta = T.pasadas = 0; T.otras.fill(0); nada(T.gente); elegida = null;
  }

  // ------------------------------------------------ cámara de fotografía de arquitectura: horizontal, con lente descentrada
  const m = new Float32Array(16);
  const ojo = [0, 0, 0], eje = [0, 0, 0];
  let camW = 1, camH = 1;
  function camara(c, W, H) {
    const az = (c.az * Math.PI) / 180, el = (c.el * Math.PI) / 180;
    const dh = c.d * Math.cos(el);
    ojo[0] = c.x + Math.cos(az) * dh; ojo[1] = c.y + Math.sin(az) * dh; ojo[2] = c.z + c.d * Math.sin(el);
    eje[0] = -Math.cos(az); eje[1] = -Math.sin(az);
    const kx = (2 * c.px * dh) / W, ky = (2 * c.px * dh) / H;
    const ox = (2 * c.cx) / W - 1, oy = 1 - (2 * c.cy) / H - (ky * (c.z - ojo[2])) / dh;
    const n = Math.max(4, dh - 46), f = dh + 85;
    const A = (f + n) / (f - n), B = (-2 * f * n) / (f - n);
    fila(0, kx * eje[1] + ox * eje[0], -kx * eje[0] + ox * eje[1], 0, 0);
    fila(1, oy * eje[0], oy * eje[1], ky, 0);
    fila(2, A * eje[0], A * eje[1], 0, B);
    fila(3, eje[0], eje[1], 0, 0);
    camW = W; camH = H;
  }
  function fila(i, a, b, c, mas) { m[i] = a; m[4 + i] = b; m[8 + i] = c; m[12 + i] = -(a * ojo[0] + b * ojo[1] + c * ojo[2]) + mas; }
  const proyectar = (p) => {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * 0.5 + 0.5) * camW, (0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * 0.5) * camH];
  };

  const on = new Float32Array(LUCES), vida = { a: new Float32Array(GRUPOS * 4), b: new Float32Array(GRUPOS * 4), gente: new Float32Array(GENTE * 3), viento: [0, 0], arbol: new Float32Array(28) };

  // ------------------------------------------------ rectángulos en la pantalla: [x0, y0, x1, y1] en píxeles de la superficie, desde abajo
  const nada = (r) => { r[0] = r[1] = 1e9; r[2] = r[3] = -1e9; };
  function punto(r, x, y, z) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < 1) { r[0] = r[1] = -1e9; r[2] = r[3] = 1e9; return; }                        // detrás de la cámara: puede estar en cualquier lado
    const a = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * T.w, b = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5 + 0.5) * T.h - T.y0;
    if (a < r[0]) r[0] = a; if (a > r[2]) r[2] = a; if (b < r[1]) r[1] = b; if (b > r[3]) r[3] = b;
  }
  const caja = (r, x0, y0, z0, x1, y1, z1) => { for (let i = 0; i < 8; i++) punto(r, i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0); };
  const juntar = (r, q) => { r[0] = Math.min(r[0], q[0]); r[1] = Math.min(r[1], q[1]); r[2] = Math.max(r[2], q[2]); r[3] = Math.max(r[3], q[3]); };
  const seVe = (r) => r[2] > 0 && r[0] < T.w && r[3] > 0 && r[1] < T.hb;
  const recortar = (r) => {                             // a píxeles enteros, con un poco de aire, y sin salirse
    r[0] = Math.max(0, Math.floor(r[0]) - 2); r[1] = Math.max(0, Math.floor(r[1]) - 2); r[2] = Math.min(T.w, Math.ceil(r[2]) + 2); r[3] = Math.min(T.hb, Math.ceil(r[3]) + 2);
    return r[2] > r[0] && r[3] > r[1];
  };
  const tijera = (r) => gl.scissor(r[0], r[1], r[2] - r[0], r[3] - r[1]);

  /* ------------------------------------------------ trozos: qué parte de cada malla entra en el cuadro
     Los que se ven y están seguidos salen en una sola llamada; un hueco chico no justifica otra */
  const r8 = new Float64Array(4);
  for (const k of ['L', 'V', 'H']) {
    // cuánto se corre de su lugar cada cosa: copas, persianas que suben, postigos que giran. La gente va por toda la cuadra
    for (const t of D.trozos[k]) {
      const c = t[0], aire = k === 'H' || (c > 63 && c < 71) ? [1.2, 0.4, 0.4] : c > 71 && c < 79 ? [0.95, 0.1, 1.6] : [0, 0, 0];
      if (c === 71) { t[3] = t[4] = -6.5; t[6] = t[7] = 24; t[8] = 2.2; }
      t[3] -= aire[0]; t[4] -= aire[0]; t[5] -= aire[1]; t[6] += aire[0]; t[7] += aire[0]; t[8] += aire[2];
    }
    const q = D.trozos[k].filter((t) => k !== 'H' && t[0] < 64), v = D.trozos[k].filter((t) => k === 'H' || (t[0] > 63 && t[0] < 79)), f = D.trozos[k].filter((t) => k !== 'H' && t[0] > 78);
    M[k].firme = { t: f, d: new Int32Array(f.length * 2), n: 0 }; M[k].quieto = { t: q, d: new Int32Array(q.length * 2), n: 0 }; M[k].vivo = { t: v, d: new Int32Array(v.length * 2), n: 0 };
    M[k].luz = {}; for (const t of q) if (t[0] > 8) M[k].luz[t[0] - 8] = t;
  }
  function elegir(o) {
    const { t, d } = o; let n = 0;
    for (let i = 0; i < t.length; i++) {
      const x = t[i];
      nada(r8); caja(r8, x[3], x[4], x[5], x[6], x[7], x[8]);
      if (!seVe(r8)) continue;
      if (n && x[1] - d[n * 2 - 2] - d[n * 2 - 1] < 1800) d[n * 2 - 1] = x[1] + x[2] - d[n * 2 - 2];
      else { d[n * 2] = x[1]; d[n * 2 + 1] = x[2]; n++; }
    }
    o.n = n;
  }
  const pintar = (o) => { for (let i = 0; i < o.n; i++) gl.drawElements(gl.TRIANGLES, o.d[i * 2 + 1], gl.UNSIGNED_INT, o.d[i * 2] * 4); };

  /* ------------------------------------------------ lo que cambia en cada cuadro */
  const copas = vida.arbol.subarray(4);
  const uE = new Float32Array(CUADRO * 4), uG = new Float32Array(GRUPOS * 8), SOL = D.info.sol, largoSol = Math.hypot(SOL[0], SOL[1]), hx = SOL[0] / largoSol, hy = SOL[1] / largoSol, sube = SOL[2] / largoSol;
  uE.set(D.info.k, 44); uE[52] = hx; uE[53] = hy; uE[54] = sube; uE.set(colores.subarray(36, 39), 104);
  function anotar(e) {
    uE.set(m); uE.set(ojo, 16); uE[19] = e.nivel; uE.set(eje, 20); uE[23] = e.linea;
    uE.set(e.sol, 24); uE.set(e.cie, 26); uE.set(e.cS, 28); uE[31] = e.exp;
    uE.set(e.cA, 32); uE[35] = e.cam.d * Math.cos((e.cam.el * Math.PI) / 180) + e.foco[0]; uE.set(e.cW, 36); uE[39] = e.foco[1];
    uE.set(e.fondo, 40); uE.set(e.mesa, 48); uE.set(vida.viento, 50);
    for (let i = 0; i < GENTE; i++) { uE[56 + i * 4] = vida.gente[i * 3]; uE[57 + i * 4] = vida.gente[i * 3 + 1]; uE[58 + i * 4] = vida.gente[i * 3 + 2]; }
    uE.set(copas, 80); uE[107] = on[0];
    uG.set(vida.a); uG.set(vida.b, GRUPOS * 4);
  }
  let prendidas = on, puestos = 0;                      // las ventanas con que se dibuja, y qué programas ya recibieron lo de este cuadro
  const CUAL = { L: 1, V: 2, H: 4, G: 8, U: 16, Z: 32 };
  function usar(k) {
    const { p, u } = prog[k];
    gl.useProgram(p);
    if (puestos & CUAL[k]) return u;
    puestos |= CUAL[k];
    gl.uniform4fv(u.u_e, uE);
    if (u.u_on) gl.uniform1fv(u.u_on, prendidas);
    if (u.u_g) gl.uniform4fv(u.u_g, uG);
    return u;
  }

  /* ------------------------------------------------ ¿cambió algo más que la vida?
     Cuánto se corrió la escena en la pantalla y cuánto cambió la luz entre dos cuadros. Hasta 1 no se llega a ver */
  const ahora = new Float32Array(ESTADO), MOJONES = [-7.7, -7.7, -1.5, -7.7, 24.7, 0, 24.7, -7.7, 0, 4.4, 4.4, 29.4, 0, 0, 12, 18, 18, 20, 45, 45, -1.5];
  function distancia(a, b) {
    let d = 0;
    // los colores se comparan en proporción: un 0,4 % es menos de medio escalón de los 256
    for (let i = 16; i < ESTADO; i++) { const x = Math.abs(a[i] - b[i]) / (i < 19 ? 2e-3 : i < 23 ? 4e-3 : i < 36 ? 4e-3 * Math.max(Math.abs(a[i]), 2e-3) : 2e-3); if (x > d) d = x; }
    if (d > 1) return d;
    for (let i = 0; i < MOJONES.length; i += 3) {
      const x = MOJONES[i], y = MOJONES[i + 1], z = MOJONES[i + 2], u = a[3] * x + a[7] * y + a[11] * z + a[15], v = b[3] * x + b[7] * y + b[11] * z + b[15];
      const dx = ((a[0] * x + a[4] * y + a[8] * z + a[12]) / u - (b[0] * x + b[4] * y + b[8] * z + b[12]) / v) * T.w * 0.5, dy = ((a[1] * x + a[5] * y + a[9] * z + a[13]) / u - (b[1] * x + b[5] * y + b[9] * z + b[13]) / v) * T.h * 0.5;
      const q = Math.max(Math.abs(dx), Math.abs(dy)) / 0.04; if (!(q <= d)) d = q;
    }
    return d;
  }
  function retratar(a, e) {
    a.set(m); a[16] = e.nivel; a[17] = e.linea; a[18] = on[0]; a.set(e.sol, 19); a.set(e.cie, 21); a.set(e.cS, 23); a.set(e.cA, 26); a.set(e.cW, 29); a.set(e.fondo, 32); a[35] = e.exp; a[36] = e.foco[0]; a[37] = e.foco[1]; a.set(e.mesa, 38);
  }

  // ------------------------------------------------ pasadas
  const PROFUNDIDAD = [gl.DEPTH_ATTACHMENT], COLOR = [gl.COLOR_ATTACHMENT0];
  let F = [0, 0, 0];
  function abrir(e) {                                   // empieza a dibujar en la superficie de cuatro muestras
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, -T.y0, T.w, T.h);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE);
    gl.clearColor(F[0], F[1], F[2], 0.5 + 0.5 * Math.min(1, e.foco[1])); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  function cerrar(dst, r) {                             // funde las muestras; r, sólo ese rectángulo
    gl.disable(gl.SCISSOR_TEST);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, PROFUNDIDAD);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.f);
    if (r) gl.blitFramebuffer(r[0], r[1], r[2], r[3], r[0], r[1], r[2], r[3], gl.COLOR_BUFFER_BIT, gl.NEAREST);
    else { gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, COLOR); gl.blitFramebuffer(0, 0, T.w, T.hb, 0, 0, T.w, T.hb, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, COLOR);
  }

  /* dónde puede llegar la sombra de cada persona (y su cuerpo). Las que van juntas, en un solo rectángulo */
  const pisadas = Array.from({ length: GENTE }, () => new Float64Array(4));
  let nPisadas = 0;
  function pisar(e) {
    nPisadas = 0;
    const haySol = e.cS[0] * Math.max(e.sol[0], e.sol[1]) > 1e-3;
    for (let i = 0; i < GENTE; i++) {
      const x = vida.gente[i * 3], y = vida.gente[i * 3 + 1], alto = vida.gente[i * 3 + 2], r = pisadas[nPisadas];
      if (alto < 0.1 || Math.abs(x) > 60) continue;
      nada(r); caja(r, x - 0.65, y - 0.65, -0.25, x + 0.65, y + 0.65, alto + 0.12);
      if (haySol) { const l = (alto + 0.22) / sube, a = 0.15 * alto + 0.08; for (let k = -1; k < 2; k += 2) { punto(r, x - hx * l - hy * a * k, y - hy * l + hx * a * k, -0.25); punto(r, x - hx * l - hy * a * k, y - hy * l + hx * a * k, 0.05); } }
      if (!recortar(r)) continue;
      let j = 0; for (; j < nPisadas; j++) { const q = pisadas[j]; if (q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]) { juntar(q, r); break; } }
      if (j === nPisadas) nPisadas++;
    }
  }
  function sombras() {                                  // con el piso ya pintado sin sombras, se repasa sólo donde cae alguna
    if (!nPisadas) return;
    usar('L');
    gl.bindVertexArray(M.L.a); gl.uniform4f(uCalle, uE[44], uE[45], uE[46], 1);
    gl.enable(gl.SCISSOR_TEST); gl.depthFunc(gl.LEQUAL);
    for (let i = 0; i < nPisadas; i++) { tijera(pisadas[i]); gl.drawElements(gl.TRIANGLES, D.trozos.piso[1], gl.UNSIGNED_INT, D.trozos.piso[0] * 4); }
    gl.depthFunc(gl.LESS); gl.disable(gl.SCISSOR_TEST);
    gl.uniform4f(uCalle, uE[44], uE[45], uE[46], 0);
  }
  function encima(e, escala) {                          // vidrios, humo y líneas: transparentes, siempre al final
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    usar('G'); gl.bindVertexArray(M.G.a); gl.drawElements(gl.TRIANGLES, M.G.n, gl.UNSIGNED_INT, 0);
    if (vida.viento[1] > 0) { usar('U'); gl.bindVertexArray(vacio); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, HUMO); }
    if (nLineas && e.lineas > 0.001) {
      const { p, u } = prog.R; gl.useProgram(p);
      gl.uniformMatrix4fv(u.u_vp, false, m); gl.uniform2f(u.u_px, 2 / T.w, 2 / T.h); gl.uniform1f(u.u_g, escala * 1.15); gl.uniform1f(u.u_alfa, e.lineas);
      gl.uniform1fv(u.u_t, e.trazo); gl.uniform3fv(u.u_c, e.tinta);
      gl.blendColor(0, 0, 0, 0.5); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(vaoR);
      gl.uniform1f(u.u_oculta, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nLineas);
      gl.depthFunc(gl.GREATER); gl.uniform1f(u.u_oculta, 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nLineas); gl.depthFunc(gl.LESS);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
  }
  const atar = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };

  /* la escena entera, de adelante hacia atrás: las copas tapan media fachada */
  function entera(e, escala) {
    abrir(e); atar(0, luz);
    usar('H'); gl.bindVertexArray(M.H.a); pintar(M.H.vivo);
    usar('L'); gl.bindVertexArray(M.L.a); pintar(M.L.quieto); pintar(M.L.vivo);
    usar('V'); gl.bindVertexArray(M.V.a); pintar(M.V.quieto); pintar(M.V.firme); pintar(M.V.vivo);
    sombras(); encima(e, escala);
    cerrar(T.color, null);
    T.entero = true;
  }
  function loQuieto(e, dst) {                           // sin vidrios ni líneas
    abrir(e); atar(0, luz);
    usar('L'); gl.bindVertexArray(M.L.a); pintar(M.L.quieto);
    usar('V'); gl.bindVertexArray(M.V.a); pintar(M.V.quieto);
    cerrar(dst, null);
  }
  function guardar(e) {
    if (!T.fijo) { T.fijo = lienzoDe(T.W, T.H); alcanza(); }
    loQuieto(e, T.fijo); T.pasadas = 1;
    T.estado.set(ahora); T.on.set(on); T.otras.fill(0); T.guardado = true; T.entero = false; T.cuenta = 0;
    // hasta dónde puede llegar lo que se mueve
    const r = T.caja; nada(r);
    for (const o of [M.L.vivo, M.V.vivo, M.V.firme, M.H.vivo]) for (const t of o.t) if (t[0] !== 71) caja(r, t[3], t[4], t[5], t[6], t[7], t[8]);
    for (const [x, y] of CHIMENEAS) caja(r, x - 1.3, y - 3.9, 22.7, x + 3.9, y + 1.3, 29);
  }
  /* Lo guardado se afina en los tres cuadros siguientes: se vuelve a dibujar corrido una fracción de píxel y se promedia.
     Con 16 muestras en vez de 4, las rejas y las molduras finas quedan enteras y sin escalones, y no cuesta nada mientras la cámara siga quieta */
  const CORRIDAS = [0, 0, -2, -3, -1, 4, 4, 0];         // en dieciseisavos de píxel
  function afinar(e) {
    const n = T.pasadas++, x = CORRIDAS[n * 2] / 8 / T.w, y = CORRIDAS[n * 2 + 1] / 8 / T.h;
    for (let i = 0; i < 16; i += 4) { uE[i] = m[i] + x * m[i + 3]; uE[i + 1] = m[i + 1] + y * m[i + 3]; }
    puestos = 0; prendidas = T.on; loQuieto(e, T.color); T.entero = false;
    for (let i = 0; i < 16; i++) uE[i] = m[i];
    puestos = 0; prendidas = on;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fijo.f); gl.viewport(0, 0, T.w, T.hb); gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 / (n + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    atar(0, T.color.t); gl.useProgram(prog.Q.p); gl.bindVertexArray(vacio); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }
  /* un cuadro de vida: lo guardado, el contorno de lo quieto y encima lo que se mueve. Afuera de `r` no cambia nada */
  const rv = new Float64Array(4), LV = [M.L, M.V];
  function deVida(e, escala, todo) {
    const r = rv; r.set(T.caja); juntar(r, T.gente);     // donde estaban recién y donde están ahora
    nada(T.gente); for (let i = 0; i < nPisadas; i++) juntar(T.gente, pisadas[i]);
    juntar(r, T.gente);
    for (let i = 1; i < LUCES; i++) {                   // las ventanas que no están como cuando se guardó, y las que recién vuelven a estarlo
      const cambio = Math.abs(on[i] - T.on[i]) > 2e-3;
      if (cambio || T.otras[i]) for (let j = 0; j < 2; j++) { const t = LV[j].luz[i]; if (t) caja(r, t[3], t[4], t[5], t[6], t[7], t[8]); }
      T.otras[i] = cambio ? 1 : 0;
    }
    if (!recortar(r)) { if (T.entero && !todo) return; r[0] = r[1] = 0; r[2] = T.w; r[3] = T.hb; }
    todo ||= !T.entero || (r[2] - r[0]) * (r[3] - r[1]) > 0.8 * T.w * T.hb;
    abrir(e);
    if (!todo) { gl.enable(gl.SCISSOR_TEST); tijera(r); }
    gl.disable(gl.DEPTH_TEST); atar(0, T.fijo.t);
    gl.useProgram(prog.Q.p); gl.bindVertexArray(vacio); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    // todo lo quieto, un pelo más atrás de donde está (y siempre lo mismo, así entre dos caras pegadas gana la de siempre): lo que se mueve no se pelea con él
    gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0, 16);
    usar('Z'); gl.bindVertexArray(M.L.z); pintar(M.L.quieto); gl.bindVertexArray(M.V.z); pintar(M.V.quieto);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); atar(0, luz);
    usar('H'); gl.bindVertexArray(M.H.a); pintar(M.H.vivo);
    usar('L'); gl.bindVertexArray(M.L.a); pintar(M.L.vivo); ventanas(M.L);
    usar('V'); gl.bindVertexArray(M.V.a); pintar(M.V.vivo); ventanas(M.V);
    gl.enable(gl.POLYGON_OFFSET_FILL); pintar(M.V.firme);
    sombras(); gl.disable(gl.POLYGON_OFFSET_FILL);
    if (!todo) { gl.enable(gl.SCISSOR_TEST); tijera(r); }
    encima(e, escala);
    cerrar(T.color, todo ? null : r);
    T.entero = true;
  }
  function ventanas(o) {                                // las de números seguidos están seguidas en la malla
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.depthFunc(gl.LEQUAL);
    for (let i = 1; i < LUCES; i++) {
      if (!T.otras[i] || !o.luz[i]) continue;
      const de = o.luz[i][1]; let a = de + o.luz[i][2];
      while (i + 1 < LUCES && T.otras[i + 1] && o.luz[i + 1] && o.luz[i + 1][1] === a) a += o.luz[++i][2];
      gl.drawElements(gl.TRIANGLES, a - de, gl.UNSIGNED_INT, de * 4);
    }
    gl.depthFunc(gl.LESS); gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  function pasada(P, dst, de, x, y) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.invalidateFramebuffer(gl.FRAMEBUFFER, COLOR);
    const a = de === T.color ? T.w : T.qw, b = de === T.color ? T.hb : T.qh;
    gl.useProgram(P.p); gl.bindTexture(gl.TEXTURE_2D, de.t); gl.uniform2f(P.u.u_px, x / de.w, y / de.h); gl.uniform4f(P.u.u_de, a / de.w, b / de.h, (a - 0.5) / de.w, (b - 0.5) / de.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function resplandor() {                               // la luz que se derrama alrededor de lo más claro
    const { b1, b2 } = T;
    gl.viewport(0, 0, T.qw, T.qh); gl.activeTexture(gl.TEXTURE0);
    pasada(prog.brillo, b1, T.color, 1, 1);
    pasada(prog.blur, b2, b1, 1, 0); pasada(prog.blur, b1, b2, 0, 1);
    pasada(prog.blur, b2, b1, 2.2, 0); pasada(prog.blur, b1, b2, 0, 2.2);
  }

  /* W,H en píxeles CSS; escala = píxeles reales por píxel CSS de la escena.
     Si la cámara y la luz son las del cuadro pasado alcanza con un cuadro de vida. Por eso con la cámara quieta conviene pedir la escala más fina: cuesta casi lo mismo */
  const previas = new Float32Array(LUCES), trazo = new Float32Array(9), de = [NaN, 0, 0, 0];
  function dibujar(e, W, H, escala, quieta = true) {
    const w = Math.max(2, Math.round(W * escala)), h = Math.max(2, Math.round(H * escala)), alto = e.recorte === undefined ? 1 : e.recorte;
    superficie(w, h, Math.floor(h * (1 - alto)));
    camara(e.cam, W, H);
    if (de[0] !== e.fondo[0] || de[1] !== e.fondo[1] || de[2] !== e.fondo[2] || de[3] !== e.exp) { F = agx(e.fondo.map((x) => x * e.exp)); for (let i = 0; i < 3; i++) de[i] = e.fondo[i]; de[3] = e.exp; }
    anotar(e); puestos = 0; pisar(e);
    retratar(ahora, e);

    let rayas = e.lineas !== trazo[8], brillo = false, fijas = 0;
    for (let i = 0; i < 8; i++) { if (e.trazo[i] !== trazo[i]) rayas = true; trazo[i] = e.trazo[i]; }
    trazo[8] = e.lineas;
    for (let i = 1; i < LUCES; i++) {
      if (on[i] !== previas[i]) brillo = true;
      else if (Math.abs(on[i] - T.on[i]) > 2e-3) fijas++;
      previas[i] = on[i];
    }
    const corrida = distancia(ahora, anterior); let sirve = T.guardado && distancia(ahora, T.estado) <= 1;
    if (movil && sirve && T.cuenta === 15 && T.w * T.hb < 0.4 * T.W * T.H) { superficie(w, h, T.y0, true); sirve = false; }     // hace medio segundo que está quieta y le sobra mucho lugar (por menos no vale: pedir memoria de video corta el movimiento, y al salir de los pasos habría que pedirla de nuevo)
    if (corrida > 0 || elegida !== T) { elegir(M.L.quieto); elegir(M.L.vivo); elegir(M.V.quieto); elegir(M.V.vivo); elegir(M.V.firme); elegir(M.H.vivo); }
    if (elegida !== T) { elegida = T; T.entero = false; }   // en ésta quedó un cuadro viejo
    if (!sirve && corrida > 0.15) { T.guardado = false; T.cuenta = 0; entera(e, escala); }
    else {
      if (!sirve || (fijas > 5 && T.cuenta > 90)) guardar(e);     // la primera vez, o cuando ya son muchas las ventanas que quedaron distintas
      else if (T.pasadas < 4) afinar(e);
      deVida(e, escala, rayas);
    }
    anterior.set(ahora);
    // el resplandor es muy difuso: si no cambió ninguna ventana, con rehacerlo cada tanto alcanza
    if (e.brillo > 1e-3 && (T.cuenta < 2 || T.cuenta % 4 === 0 || (brillo && T.cuenta % 2 === 0))) resplandor();
    T.cuenta++;

    const cw = canvas.width, ch = canvas.height, R = e.desenfoque * escala * (Math.min(W, H * 1.4) / 1000), N = movil ? 14 : 28;
    // con estos focos el desenfoque no llega al medio píxel y no se hace; queda para las fotos de cerca
    const borroso = 1.5 * R * Math.min(1, e.foco[1]) > Math.max(0.6, Math.sqrt(0.5 / N) * R - 0.6);
    if (borroso && !prog.finD) { compilar('finD', [V_P, F_FIN(N)]); enlazar('finD'); alFinal(prog.finD); }
    const { p, u } = borroso ? prog.finD : prog.fin;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor(ch * (1 - alto)), cw, Math.ceil(ch * alto));
    gl.useProgram(p); gl.bindVertexArray(vacio);
    atar(1, T.b1.t); atar(0, T.color.t);
    if (borroso) gl.uniform2f(u.u_px, R, 0);
    gl.uniform4f(u.u_franja, T.w / T.W, T.h / T.H, 0, -T.y0 / T.H); gl.uniform4f(u.u_tope, (T.w - 0.5) / T.W, (T.hb - 0.5) / T.H, (T.qw - 0.5) / T.b1.w, (T.qh - 0.5) / T.b1.h);
    gl.uniform2f(u.u_medida, (T.qw * T.W) / (T.w * T.b1.w), (T.qh * T.H) / (T.hb * T.b1.h)); gl.uniform3f(u.u_final, e.brillo > 1e-3 ? e.brillo : 0, e.grano, e.vin);
    gl.uniform4f(u.u_vista, e.cam.cx / W, 1 - e.cam.cy / H, (2 * W) / Math.max(W, H), (2 * H) / Math.max(W, H));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { gl, info: D.info, on, vida, dibujar, proyectar, lineas, relevo, camara, lin, respiro };
}
