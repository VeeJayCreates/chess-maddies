"""Builds the app icons and start-up picture from the logo: python art/make-icons.py

The lettering can't be read at icon size, so the icons show only the king and knight.
android-icon-monochrome.png, for themed icons, is the plain knight and isn't made here."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
OUT = HERE.parent / 'assets'
logo = Image.open(HERE / 'logo.webp').convert('RGB')
W = logo.width
DARK = '#03201A'
# The middle of the two pieces, and where they fade out above the lettering.
CX, CY = 680, 345
FADE = (520, 612)


def pieces(size):
    """A square of the logo around the pieces, going on in dark green past its edges."""
    half = size // 2
    left, top = CX - half, CY - half
    out = Image.new('RGB', (size, size), DARK)
    mask = Image.new('L', (W, W), 0)
    px = Image.new('L', (1, W), 0)
    for y in range(W):
        px.putpixel((0, y), max(0, min(255, round(255 * (FADE[1] - y) / (FADE[1] - FADE[0])))))
    mask.paste(px.resize((W, W)))
    soft = Image.new('L', (W, W), 0)
    # The cross nearly touches the top, so only the last few rows there fade.
    ImageDraw.Draw(soft).rectangle((60, 14, W - 60, W), fill=255)
    soft = soft.filter(ImageFilter.GaussianBlur(12))
    mask = Image.composite(mask, Image.new('L', (W, W), 0), soft)
    out.paste(logo, (-left, -top), mask)
    return out


icon = pieces(840).resize((1024, 1024), Image.LANCZOS)
icon.save(OUT / 'icon.png')
icon.resize((48, 48), Image.LANCZOS).save(OUT / 'favicon.png')
# Android shows only the middle two thirds of these, in a shape of its choosing.
pieces(1230).resize((1024, 1024), Image.LANCZOS).save(OUT / 'android-icon-foreground.png')
Image.new('RGB', (1024, 1024), DARK).save(OUT / 'android-icon-background.png')

# The whole logo, fading into the start-up screen's plain colour.
edge = Image.new('L', logo.size, 0)
ImageDraw.Draw(edge).rounded_rectangle((26, 22, W - 26, W - 22), 330, fill=255)
splash = logo.convert('RGBA')
splash.putalpha(edge.filter(ImageFilter.GaussianBlur(11)))
splash.resize((720, 720), Image.LANCZOS).save(OUT / 'splash.png')
