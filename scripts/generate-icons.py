"""Gera os ícones PWA da AyshaCine (192 e 512) de forma programática.

Desenho: fundo em gradiente diagonal preto -> azul-marinho -> azul ->
castanho/caramelo, triângulo de 'play' branco ao centro e uma estrela de
quatro pontas castanho-clara.
Sem texto, para ficar nítido em qualquer tamanho.
"""
from PIL import Image, ImageDraw

SIZE = 512
STOPS = [(2, 3, 4), (8, 17, 29), (18, 49, 94), (37, 99, 235), (146, 64, 14), (217, 160, 91)]


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size):
    img = Image.new("RGB", (size, size))
    px = img.load()
    n = len(STOPS) - 1
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))  # diagonal
            seg = min(int(t * n), n - 1)
            local = t * n - seg
            px[x, y] = lerp(STOPS[seg], STOPS[seg + 1], local)
    return img


def star4(draw, cx, cy, r, fill):
    """Estrela de quatro pontas (sparkle)."""
    inner = r * 0.22
    pts = []
    for i in range(8):
        ang = -90 + i * 45
        import math
        rad = r if i % 2 == 0 else inner
        pts.append((cx + rad * math.cos(math.radians(ang)),
                    cy + rad * math.sin(math.radians(ang))))
    draw.polygon(pts, fill=fill)


def make(size):
    img = gradient(SIZE).convert("RGBA")
    draw = ImageDraw.Draw(img)
    s = SIZE
    # Triângulo de play, ligeiramente deslocado para a direita.
    cx, cy = s * 0.52, s * 0.50
    w, h = s * 0.34, s * 0.44
    draw.polygon([(cx - w / 2, cy - h / 2), (cx - w / 2, cy + h / 2),
                  (cx + w / 2, cy)], fill=(255, 255, 255, 255))
    # Estrela castanho-clara no canto superior direito.
    star4(draw, s * 0.78, s * 0.24, s * 0.075, (240, 199, 141, 255))
    star4(draw, s * 0.20, s * 0.80, s * 0.045, (219, 234, 254, 200))
    if size != SIZE:
        img = img.resize((size, size), Image.LANCZOS)
    return img


if __name__ == "__main__":
    make(512).save("assets/icons/icon-512.png", optimize=True)
    make(192).save("assets/icons/icon-192.png", optimize=True)
    print("ícones gerados")
