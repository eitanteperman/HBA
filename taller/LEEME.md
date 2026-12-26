# La maqueta

La esquina que acompaña la página se modela con código, se ilumina con Cycles (Blender) y se exporta ya iluminada.
En la web no se calcula ninguna luz: el visor (`assets/js/visor.js`) solo suma las tres capas calculadas acá.

| Archivo | Qué hace |
| --- | --- |
| `geo.py`, `edificio.py` | Geometría en metros: manzana, edificio, rejas, árboles, faroles, figuras. |
| `escena.py` | Materiales, sol bajo de la tarde, cielo y lámparas de cada ventana. |
| `hornear.py` | Calcula la luz en tres capas: S sol, A cielo, W ventanas. Es lo lento: unos 45 minutos con 4 núcleos. Al comienzo del archivo se explica cómo recalcular solo una parte. |
| `limpiar.py`, `exportar.py` | Quitan ruido y empaquetan todo en `assets/maqueta/`. |
| `plano.py`, `entintar.py` | El alzado en tinta de «Ventajas», con la misma cámara que la toma `frente`. |
| `portal.py` | El portal en tinta de «Preguntas»: el mismo dibujo, más cerca y sin árboles. |
| `vivo.py` | Las medidas de lo que se mueve en esos dos dibujos (ramas de los árboles, persianas), para `assets/js/dibujo-vivo.js`. |
| `billete.py` | El billete del sitio, un grabado propio con el edificio; y el mismo en blanco, donde la calculadora escribe el monto. |
| `dinero.py` | La foto de «Requisitos»: la maqueta al atardecer con unos fajos de esos billetes a los costados. |
| `fotos.js`, `fotos.json` | Las fotos fijas del sitio y la imagen para compartir, sacadas con el visor de la página. |

## Rehacerla

```sh
SIN_GENTE=1 python hornear.py /tmp/luz 2048 128 384 SAW LV
python exportar.py /tmp/luz ../assets/maqueta 2048 1024
QUIETO=1 python plano.py /tmp/plano /tmp/plano.png 88   # assets/img/plano-1100.* y plano-1880.* (AVIF 46 y 44, WebP 70)
# el alzado grande de la guía, assets/img/guia-plano.avif, es ese mismo dibujo a 88 px por metro (AVIF, calidad 38)
python portal.py /tmp/portal /tmp/portal.png    # assets/img/portal.* (AVIF, calidad 46)
python plano.py /tmp/plano-lleno /tmp/plano-lleno.png 88   # con gente, árboles y persianas: para el billete
python billete.py /tmp/plano-lleno.png /tmp/billete.png
python billete.py vacio /tmp/vacio.png          # assets/img/billete.*, a 1200 px de ancho (AVIF 52, WebP 70)
python dinero.py /tmp/billete.png               # assets/img/dinero*, unos 10 minutos
python -m http.server 8000 -d ..                # en otra terminal
node fotos.js http://localhost:8000/            # necesita playwright y sharp
```

Lo que se mueve en el sitio (persianas, postigos y gente) se marca en `edificio.py` con `g.mueve(...)` y se anima en `animar()`, en `assets/js/historia.js`.
Por eso la luz se calcula sin la gente (`SIN_GENTE=1`): su sombra la agrega el visor donde esté cada uno. El viento de los árboles también es del visor.
Con `?banco=vivo` se la ve moverse aunque no haya placa de video.

En los dibujos en tinta pasa lo mismo: `plano.py` con `QUIETO=1` y `portal.py` dejan afuera la gente, los árboles y las persianas,
y `assets/js/dibujo-vivo.js` los dibuja encima, en metros del alzado, en cada lugar donde aparece la imagen (también el humo, las palomas y la puerta).
Se engancha solo por el nombre del archivo (`plano-…`, `portal.…`). Si cambia el edificio, los árboles o la cámara, corré `python vivo.py` y pegá sus dos listas en el módulo.

Después de exportar, subí el número de `VERSION` en `assets/js/historia.js`: el navegador guarda los archivos de `assets/maqueta/` durante un año.
Las fotos y los dibujos de `assets/img/` se guardan una semana: si reemplazás uno con el mismo nombre, subí también el `?v=` con que lo piden las páginas.

La dirección con `?banco` dibuja la maqueta aunque la computadora no tenga placa de video y deja a mano las tomas en `window.HBA`; así trabaja `fotos.js`.
Sin eso, una máquina sin placa muestra las fotos fijas.

Python necesita `bpy` (Blender como módulo), `numpy`, `scipy`, `pillow` y, para el billete, `fonttools` con `brotli`.
Las medidas del edificio también están en `assets/js/historia.js` (altura, pisos, ejes): si cambian acá, cambian allá.
