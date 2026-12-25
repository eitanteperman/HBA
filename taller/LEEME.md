# La maqueta

La esquina que acompaña la página se modela con código, se ilumina con Cycles (Blender) y se exporta ya iluminada.
En la web no se calcula ninguna luz: el visor (`assets/js/visor.js`) solo suma las tres capas calculadas acá.

| Archivo | Qué hace |
| --- | --- |
| `geo.py`, `edificio.py` | Geometría en metros: manzana, edificio, rejas, árboles, faroles, figuras. |
| `escena.py` | Materiales, sol bajo de la tarde, cielo y lámparas de cada ventana. |
| `hornear.py` | Calcula la luz en tres capas: S sol, A cielo, W ventanas. Es lo lento: unos 45 minutos con 4 núcleos. |
| `limpiar.py`, `exportar.py` | Quitan ruido y empaquetan todo en `assets/maqueta/`. |
| `plano.py`, `entintar.py` | El alzado en tinta de «Ventajas», con la misma cámara que la toma `frente`. |
| `croquis.py` | El croquis de la manzana de «Requisitos». |
| `fotos.js`, `fotos.json` | Las fotos fijas del sitio y la imagen para compartir, sacadas con el visor de la página. |

## Rehacerla

```sh
python hornear.py /tmp/luz 2048 128 384 SAW LV
python exportar.py /tmp/luz ../assets/maqueta 2048 1024
python plano.py /tmp/plano /tmp/plano.png 88
# el alzado grande de la guía, assets/img/guia-plano.avif, es ese mismo dibujo a 88 px por metro (AVIF, calidad 38)
python croquis.py /tmp/croquis.svg              # va incrustado en index.html
python -m http.server 8000 -d ..                # en otra terminal
node fotos.js http://localhost:8000/            # necesita playwright y sharp
```

Después de exportar, subí el número de `VERSION` en `assets/js/visor.js`: el navegador guarda los archivos de `assets/maqueta/` durante un año.

La dirección con `?banco` dibuja la maqueta aunque la computadora no tenga placa de video y deja a mano las tomas en `window.HBA`; así trabaja `fotos.js`.
Sin eso, una máquina sin placa muestra las fotos fijas.

Python necesita `bpy` (Blender como módulo), `numpy` y `pillow`.
Las medidas del edificio también están en `assets/js/historia.js` (altura, pisos, ejes): si cambian acá, cambian allá.
