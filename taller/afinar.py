"""Aliviana la luz que viaja en maqueta.bin.

La luz de cada vértice y de cada hoja trae ruido en las últimas cifras, y el ruido no se comprime: era casi todo lo que pesaba el archivo.
Redondeada de a 4 (piezas) y de a 8 (hojas) sobre 255 se ve igual y pesa un cuarto menos. exportar.py ya lo aplica;
para un archivo ya exportado:   python afinar.py viejo.bin nuevo.bin   (y subir VERSION en assets/js/historia.js)
"""
import gzip, json, struct, sys
import numpy as np

PIEZAS, HOJAS = 4, 8
LARGO = dict(u8=1, i8=1, u16=2, i16=2, u32=4)


def fino(a, paso):
    a = np.asarray(a)
    return np.minimum(255 // paso * paso, (a.astype(int) + paso // 2) // paso * paso).astype(np.uint8)


def main(viejo, nuevo):
    crudo = bytearray(gzip.decompress(open(viejo, 'rb').read()))
    n, = struct.unpack('<I', crudo[:4])
    cab = json.loads(crudo[4:4 + n])
    o = 4 + n
    for nombre in cab['orden']:
        m = cab['planos'][nombre]
        for _ in range(m['c']):
            fin = o + m['n'] * LARGO[m['t']]
            if nombre == 'Vl' or nombre[0] == 'h':
                b = np.frombuffer(bytes(crudo[o:fin]), np.uint8)
                if m['d']:                          # diferencias en zigzag: ver Planos.agregar
                    z = b.astype(int)
                    v = fino(np.cumsum(np.where(z & 1, -(z >> 1) - 1, z >> 1)) & 255, PIEZAS)
                    d = np.diff(v.astype(int), prepend=0).astype(np.int8).astype(int)
                    b = np.where(d < 0, -2 * d - 1, 2 * d).astype(np.uint8)
                else:
                    b = fino(b, HOJAS)
                crudo[o:fin] = b.tobytes()
            o = fin
    z = gzip.compress(bytes(crudo), 9, mtime=0)
    open(nuevo, 'wb').write(z)
    print('%s %.0f KB' % (nuevo, len(z) / 1024))


if __name__ == '__main__':
    main(*sys.argv[1:3])
