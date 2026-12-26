"""Builds the app icons and start-up picture from the rendered knight.
Run after `render.py icon`: python art/make-icons.py path/to/knight.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).parent.parent / 'assets'
knight = Image.open(sys.argv[1]).convert('RGBA')
knight = knight.crop(knight.getchannel('A').getbbox())


def green(size):
    """Dark green, lit from the upper middle."""
    base = Image.new('RGB', (size, size), '#10231B')
    light = Image.new('L', (size, size), 0)
    ImageDraw.Draw(light).ellipse((size * 0.08, -size * 0.12, size * 0.92, size * 0.8), fill=255)
    base.paste(Image.new('RGB', (size, size), '#2F6B50'), mask=light.filter(ImageFilter.GaussianBlur(size * 0.17)))
    return base


def place(canvas, height, shadow=True):
    size = canvas.width
    k = knight.resize((round(knight.width * height * size / knight.height), round(height * size)), Image.LANCZOS)
    x, y = (size - k.width) // 2, (size - k.height) // 2
    if shadow:
        under = Image.new('RGBA', canvas.size)
        ImageDraw.Draw(under).ellipse((x - k.width * 0.02, y + k.height * 0.84, x + k.width * 1.12, y + k.height * 1.04), fill=(0, 0, 0, 170))
        canvas.alpha_composite(under.filter(ImageFilter.GaussianBlur(size * 0.025)))
    canvas.alpha_composite(k, (x, y))
    return canvas


icon = place(green(1024).convert('RGBA'), 0.74).convert('RGB')
icon.save(OUT / 'icon.png')
icon.resize((48, 48), Image.LANCZOS).save(OUT / 'favicon.png')
green(1024).save(OUT / 'android-icon-background.png')
# Android crops this to a circle or a rounded square, so the knight stays in the middle 60%.
place(Image.new('RGBA', (1024, 1024)), 0.54).save(OUT / 'android-icon-foreground.png')
place(Image.new('RGBA', (512, 512)), 0.92, shadow=False).save(OUT / 'splash.png')
