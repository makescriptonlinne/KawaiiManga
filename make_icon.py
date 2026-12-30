from PIL import Image, ImageDraw, ImageFilter
import os

W = 1024
c1 = (255, 107, 168)
c2 = (176, 107, 255)
c3 = (90, 107, 255)

base = Image.new("RGB", (W, W))
px = base.load()
for y in range(W):
    for x in range(W):
        t = (x / W) * 0.55 + (y / W) * 0.45
        if t < 0.5:
            k = t / 0.5
            r = int(c1[0] + (c2[0] - c1[0]) * k)
            g = int(c1[1] + (c2[1] - c1[1]) * k)
            b = int(c1[2] + (c2[2] - c1[2]) * k)
        else:
            k = (t - 0.5) / 0.5
            r = int(c2[0] + (c3[0] - c2[0]) * k)
            g = int(c2[1] + (c3[1] - c2[1]) * k)
            b = int(c2[2] + (c3[2] - c2[2]) * k)
        px[x, y] = (r, g, b)

# suavizado del degradado
base = base.filter(ImageFilter.GaussianBlur(1))

layer = Image.new("RGBA", (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(layer)

# brillo superior
glow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse((-200, -420, W + 200, 420), fill=(255, 255, 255, 46))
glow = glow.filter(ImageFilter.GaussianBlur(90))
layer = Image.alpha_composite(layer, glow)

# libro
bx, by, bw, bh = 236, 262, 552, 500
shadow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
sd.rounded_rectangle((bx - 6, by + 22, bx + bw + 6, by + bh + 30), radius=76, fill=(40, 10, 60, 120))
shadow = shadow.filter(ImageFilter.GaussianBlur(34))
layer = Image.alpha_composite(layer, shadow)

d = ImageDraw.Draw(layer)
d.rounded_rectangle((bx, by, bx + bw, by + bh), radius=72, fill=(255, 255, 255, 255))
# lomo
d.rounded_rectangle((bx, by, bx + 96, by + bh), radius=72, fill=(255, 107, 168, 255))
d.rectangle((bx + 60, by, bx + 96, by + bh), fill=(255, 107, 168, 255))
# líneas
for i, wdt in enumerate([330, 330, 240]):
    y = by + 150 + i * 96
    d.rounded_rectangle((bx + 168, y, bx + 168 + wdt, y + 26), radius=13, fill=(198, 186, 222, 255))

# destellos
def spark(cx, cy, s, alpha=255):
    d.polygon([(cx, cy - s), (cx + s * 0.28, cy - s * 0.28), (cx + s, cy),
               (cx + s * 0.28, cy + s * 0.28), (cx, cy + s),
               (cx - s * 0.28, cy + s * 0.28), (cx - s, cy),
               (cx - s * 0.28, cy - s * 0.28)], fill=(255, 255, 255, alpha))

spark(796, 300, 74, 235)
spark(880, 402, 34, 190)
spark(716, 218, 30, 170)
d.ellipse((196, 828, 232, 864), fill=(255, 255, 255, 130))

# máscara redondeada
mask = Image.new("L", (W, W), 0)
md = ImageDraw.Draw(mask)
md.rounded_rectangle((0, 0, W, W), radius=232, fill=255)

out = Image.new("RGBA", (W, W), (0, 0, 0, 0))
out.paste(base, (0, 0), mask)
out = Image.alpha_composite(out, Image.composite(layer, Image.new("RGBA", (W, W), (0, 0, 0, 0)), mask))

os.makedirs("/home/ubuntu/manga_app/app/assets/img", exist_ok=True)
out.resize((512, 512), Image.LANCZOS).save("/home/ubuntu/manga_app/app/assets/img/logo.png", "PNG")

dens = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for name, size in dens.items():
    folder = "/home/ubuntu/manga_app/app/res/mipmap-" + name
    os.makedirs(folder, exist_ok=True)
    icon = out.resize((size, size), Image.LANCZOS)
    icon.save(os.path.join(folder, "ic_launcher.png"), "PNG")
    icon.save(os.path.join(folder, "ic_launcher_round.png"), "PNG")

# icono de notificación / genérico
os.makedirs("/home/ubuntu/manga_app/app/res/drawable-nodpi", exist_ok=True)
out.resize((512, 512), Image.LANCZOS).save("/home/ubuntu/manga_app/app/res/drawable-nodpi/logo_big.png", "PNG")
print("ok")
