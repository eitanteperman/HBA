# La maqueta

La esquina que acompaña la página se modela con código, se ilumina con Cycles (Blender) y se exporta ya iluminada.
En la web no se calcula ninguna luz: el visor (`assets/js/visor.js`) solo suma las tres capas calculadas acá.

| Archivo | Qué hace |
| --- | --- |
| `geo.py`, `edificio.py` | Geometría en metros: manzana, edificio, rejas, árboles, faroles, figuras. |
| `escena.py` | Materiales, sol bajo de la tarde, cielo y lámparas de cada ventana. |
| `hornear.py` | Calcula la luz en tres capas: S sol, A cielo, W ventanas. Es lo lento: unos 45 minutos con 4 núcleos. Al comienzo del archivo se explica cómo recalcular solo una parte. |
| `limpiar.py`, `exportar.py` | Quitan ruido y empaquetan todo en `assets/maqueta/`. |
| `afinar.py` | Redondea la luz de cada vértice para que `maqueta.bin` pese un cuarto menos. `exportar.py` ya lo usa; sirve también para un archivo ya exportado. |
| `podar.js` | Saca de `maqueta.bin` lo que ninguna toma llega a mostrar. |
| `plano.py`, `entintar.py` | El alzado en tinta de «Ventajas», con la misma cámara que la toma `frente`. |
| `portal.py` | El portal en tinta de «Preguntas»: el mismo dibujo, más cerca y sin árboles. |
| `tinta.py` | Pasa esos dibujos a tinta sobre transparente, de día y de noche, y a los formatos de la página. |
| `billete.py` | El billete del sitio: un grabado propio con aire de dólar y la cúpula de la esquina por retrato; y la variante con el centro limpio, donde la calculadora escribe el monto. No copia ningún billete real: sin próceres, firmas, sellos ni textos oficiales. |
| `dinero.py` | La foto de «Requisitos»: la maqueta al atardecer con unos fajos de esos billetes a los costados, con su faja mostaza. |
| `viva.py`, `viva.js` | Las capas con que se mueven las fotos de «Requisitos» y de la guía: `assets/img/viva-*`. |
| `vivo.py` | Las medidas de lo que se mueve en esos dos dibujos (ramas de los árboles, persianas), para `assets/js/dibujo-vivo.js`. |
| `fotos.js`, `fotos.json` | Las fotos fijas del sitio y la imagen para compartir, sacadas con el visor de la página. |

## Rehacerla

```sh
SIN_GENTE=1 python hornear.py /tmp/luz 2048 128 384 SAW LV
python exportar.py /tmp/luz ../assets/maqueta 2048 1024
node podar.js                                   # saca lo que nunca se ve: menos trabajo para el teléfono, unos 3 minutos
QUIETO=1 python plano.py /tmp/plano /tmp/plano.png 88
python -c "import entintar; entintar.entintar('/tmp/plano', '/tmp/guia.png', 88, 2992)"      # el mismo dibujo, grande, para la guía
python portal.py /tmp/portal /tmp/portal.png
python tinta.py /tmp/plano.png /tmp/guia.png /tmp/portal.png    # assets/img/plano-*, guia-plano, portal* y puerta-viva: tinta sobre transparente
python billete.py /tmp/cupula /tmp/billete.png  # la primera vez calcula las pasadas de la cúpula, un minuto
python billete.py /tmp/cupula /tmp/monto.png monto        # assets/img/billete.*, a 1200 px de ancho (AVIF 52, WebP 70)
python dinero.py /tmp/billete.png               # assets/img/dinero*, unos 10 minutos
python -m http.server 8000 -d ..                # en otra terminal
node fotos.js http://localhost:8000/            # necesita playwright y sharp
```

Lo que se mueve en el sitio (persianas, postigos y gente) se marca en `edificio.py` con `g.mueve(...)` y se anima en `animar()`, en `assets/js/historia.js`.
Por eso la luz se calcula sin la gente (`SIN_GENTE=1`): su sombra la agrega el visor donde esté cada uno.
El viento también es del visor: rachas que cruzan la cuadra y mueven árboles, toldos y cortinas. Los toldos (`TOLDOS`) y la madera de cada árbol se reconocen por su lugar en `assets/js/maqueta-datos.js`: si cambian de sitio acá, hay que cambiarlo ahí.
El humo de las dos chimeneas lo dibuja el visor, sin modelo. Las ventanas que se prenden y se apagan solas salen del mismo reloj, en `animar()`.
Con la cámara quieta, el visor guarda lo que no se mueve y en cada cuadro dibuja solo copas, gente, persianas, cortinas, toldos, humo y las ventanas que cambiaron.
`podar.js` prueba con cámaras de azimut 206° a 243°, elevación −1° a 45° y 45 a 420 m: si una toma nueva (`TOMAS`, en `historia.js`) se sale de ahí, hay que ampliar ese abanico y volver a exportar y podar.
Mientras la maqueta esté a la vista nunca queda quieta: si el equipo no llega, o si nadie toca la página en unos minutos, baja de 30 a 20 y a 12 cuadros por segundo (`MARCHAS`). Solo se detiene con la pestaña oculta o fuera de la vista; con «reducir movimiento» se ven las fotos.
La nitidez la decide lo que el equipo puede (`calidad()` y `afinar()`, en `historia.js`): con la cámara quieta, un píxel de dibujo por píxel de la pantalla hasta un tope de memoria; mientras se mueve, lo que la placa haga en 10 ms, que se cronometra al empezar.
El teléfono arranca con la luz de 1024 y, si la conexión anduvo bien, pide la de 2048 cuando la maqueta ya está a la vista (`mejorar()`).
Con `?banco=vivo` se la ve moverse aunque no haya placa de video, y con `?banco`, `HBA.vivir(41)` dibuja el segundo 41.

En los dibujos en tinta pasa lo mismo: `plano.py` con `QUIETO=1` y `portal.py` dejan afuera la gente, los árboles y las persianas,
y `assets/js/dibujo-vivo.js` los dibuja encima, en metros del alzado, en cada lugar donde aparece la imagen (también el humo, las palomas y la puerta; en el dibujo de noche, además, ventanas que se prenden).
El viento son recortes que mueve el compositor del navegador con un lazo de 36 segundos; la gente, el humo y las persianas se dibujan en franjas.
Los dibujos no se mezclan ni se filtran con CSS: si hace falta otro color, se saca otro archivo con `tinta.py`.
Se engancha solo por el nombre del archivo (`plano-…`, `portal.…`), y arma lo suyo al acercarse y lo suelta al alejarse. Si cambia el edificio, los árboles o la cámara, corré `python vivo.py` y pegá sus dos listas en el módulo.

Después de exportar, subí el número de `VERSION` en `assets/js/historia.js`: el navegador guarda los archivos de `assets/maqueta/` durante un año.
Las fotos y los dibujos de `assets/img/` se guardan una semana: si reemplazás uno con el mismo nombre, subí también el `?v=` con que lo piden las páginas.

## Las fotos que se mueven

`assets/js/foto-viva.js` pone un lienzo transparente encima de cada foto y la redibuja solo donde algo se mueve: viento en las copas, gente que camina, luces que se prenden y se apagan, persianas.
Comparte el reloj con los dibujos (`latido`, copiado igual en los dos módulos) y suelta la placa de video cuando la foto queda a más de dos pantallas.
La foto de la página es la textura; las capas traen lo que en ella no se ve: el fondo detrás de las copas y de la gente, la silueta de las hojas y las ventanas al revés.

```sh
python viva.py capas dinero /tmp/billete.png /tmp/viva                                     # con Blender, unos 7 minutos
CAPAS=limpia,copas,ventanas python viva.py capas dinero-ancha /tmp/billete.png /tmp/viva    # las figuras se miden una sola vez
node viva.js http://localhost:8000/ /tmp/viva                                              # las de la guía, con el visor
for f in dinero dinero-ancha guia-noche guia-esquina guia-esquina-telefono; do python viva.py armar $f /tmp/viva; done
```

Al final, `python hojas.py`: anota en cada `.json` en qué rectángulos hay hojas, para recorrer solo esos (menos de la mitad de la franja). Si cambian esos datos, subir `DATOS` en `foto-viva.js`.

Si cambia la cámara, la luz o el edificio de una foto, hay que rehacer sus capas (primero la foto, después las capas) y subir `VERSION` en `foto-viva.js`. Si solo cambian los billetes, no.
Con `?banco` el reloj queda detenido y `VIVAS.forEach((v) => v.poner(12))` muestra el segundo 12; con `?banco=vivo` corre.

La dirección con `?banco` dibuja la maqueta aunque la computadora no tenga placa de video y deja a mano las tomas en `window.HBA`; así trabaja `fotos.js`.
Sin eso, una máquina sin placa muestra las fotos fijas.

Python necesita `bpy` (Blender como módulo), `numpy`, `scipy`, `pillow` y, para el billete, `fonttools` con `brotli`.
Las medidas del edificio también están en `assets/js/historia.js` (altura, pisos, ejes): si cambian acá, cambian allá.
