"""Draw Pausa? winter backdrops and transparent celestial sprites at 1×."""

from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

WIDTH, HEIGHT = 480, 200
OUTPUT = Path(__file__).resolve().parents[1] / "pausa/assets/christmas"

PALETTES = {
    "light": {
        "sky_top": (155, 201, 218), "sky_bottom": (226, 239, 230),
        "glow": (246, 232, 188), "celestial": (255, 242, 201),
        "mountain": (168, 193, 199), "snowcap": (222, 235, 231),
        "distant": (131, 167, 165), "distant_snow": (180, 203, 198),
        "trees": (94, 139, 137), "tree_snow": (172, 201, 197),
        "hill": (181, 207, 204), "snow": (235, 241, 231),
        "drift": (209, 226, 224), "bank": (172, 200, 201),
        "ice": (194, 216, 217), "glint": (253, 250, 231),
    },
    "dark": {
        "sky_top": (22, 38, 66), "sky_bottom": (77, 111, 143),
        "glow": (77, 104, 132), "celestial": (236, 229, 198),
        "mountain": (74, 106, 136), "snowcap": (113, 147, 167),
        "distant": (64, 95, 120), "distant_snow": (112, 145, 165),
        "trees": (44, 75, 96), "tree_snow": (110, 150, 170),
        "hill": (85, 118, 143), "snow": (168, 195, 205),
        "drift": (136, 171, 190), "bank": (69, 108, 136),
        "ice": (98, 137, 163), "glint": (206, 220, 218),
    },
}


def pine(draw, x, base, height, branches, snow):
    draw.rectangle((x, base - height // 3, x + 1, base), fill=branches)
    for index in range(3):
        top = base - height + index * (height // 5)
        skirt = top + height // 2
        reach = max(2, height * (3 + index) // 12)
        draw.polygon(((x, top), (x - reach, skirt), (x + reach, skirt)), fill=branches)
        draw.polygon(((x, top), (x - reach // 2, top + height // 4),
                      (x, top + height // 5), (x + reach // 3, top + height // 4)), fill=snow)


def scene(appearance, palette):
    image = Image.new("RGB", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(image)
    for y in range(0, HEIGHT, 5):
        mix = min(y, 145) / 145
        color = tuple(round(top + (bottom - top) * mix)
                      for top, bottom in zip(palette["sky_top"], palette["sky_bottom"]))
        draw.rectangle((0, y, WIDTH - 1, y + 4), fill=color)

    if appearance == "dark":
        stars = Random(87)
        for index in range(35):
            x, y = stars.randrange(12, 468), stars.randrange(10, 87)
            if (x - 408) ** 2 + (y - 43) ** 2 < 26 ** 2:
                continue
            draw.point((x, y), fill=palette["snowcap"] if index % 4 else palette["glint"])
            if index % 9 == 0:
                draw.point((x - 1, y), fill=palette["snowcap"])

    draw.polygon(((0, 144), (53, 113), (78, 123), (115, 98), (167, 132), (221, 110),
                  (273, 139), (334, 115), (370, 130), (425, 105), (480, 138), (480, 176), (0, 176)),
                 fill=palette["mountain"])
    for cap in [((39, 121), (53, 113), (71, 120), (59, 120), (52, 124)),
                ((91, 114), (115, 98), (143, 116), (126, 111), (116, 116), (109, 110)),
                ((203, 118), (221, 110), (244, 123), (221, 117), (214, 121)),
                ((397, 118), (425, 105), (448, 119), (429, 115), (416, 120))]:
        draw.polygon(cap, fill=palette["snowcap"])

    draw.polygon(((0, 153), (78, 149), (153, 156), (239, 150), (330, 155), (416, 146),
                  (480, 150), (480, 178), (0, 178)), fill=palette["hill"])
    for x, ground, height in [(13, 157, 21), (33, 158, 16), (51, 155, 24), (72, 157, 19), (90, 158, 13),
                              (160, 160, 17), (178, 160, 24), (193, 161, 17), (231, 160, 13),
                              (292, 159, 19), (312, 158, 27), (335, 159, 21), (354, 160, 16),
                              (418, 155, 17), (444, 154, 26), (471, 157, 21)]:
        pine(draw, x, ground, height, palette["distant"], palette["distant_snow"])
    for x, ground, height in [(5, 177, 41), (32, 174, 28), (75, 166, 25), (157, 173, 25),
                              (185, 172, 33), (318, 173, 32), (349, 177, 39), (454, 173, 35), (478, 176, 46)]:
        pine(draw, x, ground, height, palette["trees"], palette["tree_snow"])

    draw.polygon(((0, 171), (35, 169), (76, 171), (130, 180), (181, 174), (230, 172),
                  (300, 179), (351, 173), (413, 166), (454, 168), (480, 171), (480, 200), (0, 200)),
                 fill=palette["snow"])
    for x, y, extent in [(23, 178, 35), (106, 188, 45), (155, 183, 34), (242, 180, 43),
                         (279, 188, 38), (358, 181, 36), (405, 175, 39), (451, 183, 25)]:
        draw.polygon(((x, y), (x + extent // 2, y - 2), (x + extent, y + 1),
                      (x + extent // 3, y + 2)), fill=palette["drift"])
    draw.rectangle((0, 191, 479, 199), fill=palette["bank"])
    draw.rectangle((0, 191, 479, 192), fill=palette["glint"])
    for x, y, width in [(12, 196, 16), (61, 194, 12), (91, 197, 27), (153, 196, 15), (202, 195, 28),
                        (259, 197, 20), (299, 195, 14), (345, 196, 25), (408, 194, 24), (459, 197, 9)]:
        draw.rectangle((x, y, x + width, y), fill=palette["ice"])
    return image


def celestial_sprite(appearance, palette):
    dark = appearance == "dark"
    size = 35 if dark else 41
    image = Image.new("RGBA", (size, size))
    draw = ImageDraw.Draw(image)
    draw.ellipse((0, 0, size - 1, size - 1), fill=palette["glow"])
    inset = 4 if dark else 7
    draw.ellipse((inset, inset, size - 1 - inset, size - 1 - inset), fill=palette["celestial"])
    if dark:
        draw.rectangle((20, 11, 22, 12), fill=palette["glint"])
        draw.rectangle((10, 20, 13, 21), fill=palette["glint"])
    return image


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, colors in PALETTES.items():
        scene(name, colors).save(OUTPUT / f"winter-{name}.png", optimize=True)
        sprite_name = "moon" if name == "dark" else "sun"
        celestial_sprite(name, colors).save(OUTPUT / f"{sprite_name}.png", optimize=True)
