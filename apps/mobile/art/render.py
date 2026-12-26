"""Renders the 3D pieces, boards and scenes in assets/3d.

Needs Python 3.11 with: pip install "bpy==4.5.*" scipy scikit-image pillow --extra-index-url https://download.blender.org/pypi/
  python art/render.py pieces | shadows | boards | scenes | icon | test
"""
import json
import math
import sys
import tempfile
from pathlib import Path
import bpy
from mathutils import Vector
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from pieces import PIECES, mesh_object  # noqa: E402

OUT = Path(__file__).parent.parent / 'assets' / '3d'
TMP = Path(tempfile.gettempdir()) / 'chess-render'
ELEVATION = math.radians(55)
# What a piece image covers, in squares, and where the middle of the piece's base is in it.
SPRITE = {'width': 0.86, 'height': 1.27, 'below': 0.34}
SHADOW = {'width': 2.6, 'height': 1.8, 'below': 0.72}
PIXELS = 200


def srgb(code):
    c = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1,)


def fresh(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.adaptive_threshold = 0.03
    s.cycles.max_bounces = 6
    s.render.film_transparent = True
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.threads_mode = 'FIXED'
    s.render.threads = 6
    return s


def area(at, to, size, power, color='#FFFFFF', shape=None, glare=True):
    light = bpy.data.lights.new('light', 'AREA')
    light.energy, light.size, light.color = power, size, srgb(color)[:3]
    if shape:
        light.shape, light.size_y = 'RECTANGLE', shape
    o = bpy.data.objects.new('light', light)
    # Without glare a light brightens things but isn't mirrored in them.
    o.visible_glossy = glare
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def lights(scale=1.0, world=0.5, glare=True):
    """A warm lamp high on the left, a cool window on the right, and a strip behind for bright edges."""
    k = scale * scale
    area((-4.2 * scale, 2.6 * scale, 6 * scale), (0, 0, 0.4), 2.6 * scale, 560 * k, '#FFE9CC', glare=glare)
    area((5 * scale, -2.5 * scale, 3.6 * scale), (0, 0, 0.4), 3.2 * scale, 130 * k, '#D8E6FF', glare=glare)
    area((1.5 * scale, 6 * scale, 2.6 * scale), (0, 0, 0.6), 4 * scale, 230 * k, '#FFF3E0', 0.8 * scale, glare)
    w = bpy.data.worlds.new('room')
    bpy.context.scene.world = w
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    ramp, grad, coord = n.new('ShaderNodeValToRGB'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeTexCoord')
    l.new(coord.outputs['Generated'], grad.inputs[0])
    l.new(grad.outputs['Z'], ramp.inputs[0])
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = srgb('#2A2521'), srgb('#F2E8DA')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.05, 0.9
    l.new(ramp.outputs[0], n['Background'].inputs[0])
    n['Background'].inputs[1].default_value = world


def camera(at, to, lens=None, ortho=None):
    cam = bpy.data.cameras.new('camera')
    if ortho:
        cam.type, cam.ortho_scale = 'ORTHO', ortho
    else:
        cam.lens = lens
    o = bpy.data.objects.new('camera', cam)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


# ---------------------------------------------------------------- materials
def material(name, rough=0.3, metal=0.0, coat=0.0, color=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.12
    if color:
        b.inputs['Base Color'].default_value = srgb(color)
    return m, b


def wood(name, dark, light, grain=(1, 1, 0.12), scale=7.0, rough=0.34, coat=0.5, offset=(0, 0, 0)):
    m, b = material(name, rough, 0, coat)
    n, l = m.node_tree.nodes, m.node_tree.links
    coord, place = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping')
    place.inputs['Scale'].default_value, place.inputs['Location'].default_value = grain, offset
    big, fine, ramp, mix = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeTexNoise'), n.new('ShaderNodeValToRGB'), n.new('ShaderNodeMath')
    big.inputs['Scale'].default_value, big.inputs['Detail'].default_value, big.inputs['Distortion'].default_value = scale, 5, 1.1
    fine.inputs['Scale'].default_value, fine.inputs['Detail'].default_value = scale * 9, 3
    l.new(coord.outputs['Object'], place.inputs[0])
    for t in (big, fine):
        l.new(place.outputs[0], t.inputs['Vector'])
    mix.operation = 'MULTIPLY_ADD'
    l.new(fine.outputs[0], mix.inputs[0])
    mix.inputs[1].default_value = 0.3
    l.new(big.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[1].position, e[0].color, e[1].color = 0.44, 0.86, srgb(dark), srgb(light)
    l.new(ramp.outputs[0], b.inputs['Base Color'])
    return m


def marble(name, base, vein, scale=1.6, rough=0.12, offset=(0, 0, 0)):
    m, b = material(name, rough, 0, 0.4)
    n, l = m.node_tree.nodes, m.node_tree.links
    coord, place, noise, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping'), n.new('ShaderNodeTexNoise'), n.new('ShaderNodeValToRGB')
    place.inputs['Location'].default_value = offset
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value, noise.inputs['Distortion'].default_value = scale, 9, 1.8
    l.new(coord.outputs['Object'], place.inputs[0])
    l.new(place.outputs[0], noise.inputs['Vector'])
    l.new(noise.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = 0.44, srgb(base), 0.56, srgb(base)
    mid = e.new(0.5)
    mid.color = srgb(vein)
    l.new(ramp.outputs[0], b.inputs['Base Color'])
    return m


def piece_materials(theme):
    if theme == 'boxwood':
        return {'w': wood('box', '#C98F4B', '#F0CC8D', scale=5), 'b': wood('rose', '#2A0D07', '#74301B', scale=5, rough=0.28)}
    if theme == 'classic':
        return {'w': material('ivory', 0.24, 0, 0.5, '#EFE4CC')[0], 'b': material('ebony', 0.26, 0, 0.6, '#17130F')[0]}
    return {'w': material('brass', 0.2, 1, 0, '#E2B25C')[0], 'b': material('steel', 0.24, 1, 0, '#4A5262')[0]}


def stand(kind, look, at=(0, 0), turn=0.0):
    parts = PIECES[kind]()
    for o in parts:
        o.data.materials.clear()
        o.data.materials.append(look)
        o.location.x += at[0]
        o.location.y += at[1]
        o.rotation_euler.z += turn
    return parts


# ---------------------------------------------------------------- pictures
def save(path, width, quality=88, crop=None, mode='RGBA'):
    TMP.mkdir(exist_ok=True)
    raw = TMP / 'frame.png'
    bpy.context.scene.render.filepath = str(raw)
    bpy.ops.render.render(write_still=True)
    im = Image.open(raw).convert(mode)
    if crop:
        im = im.crop(crop)
    if im.width != width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, quality=quality, method=6)
    print(path.name, im.size, f'{path.stat().st_size / 1024:.0f} KB', flush=True)


def sprite_camera(frame):
    """Looks at a square exactly as the board camera does, with the base centre a fixed height above the edge."""
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = round(frame['width'] * PIXELS), round(frame['height'] * PIXELS)
    up = Vector((0, math.sin(ELEVATION), math.cos(ELEVATION)))
    back = Vector((0, -math.cos(ELEVATION), math.sin(ELEVATION)))
    middle = up * (frame['height'] / 2 - frame['below'])
    camera(middle + back * 12, middle, ortho=max(frame['width'], frame['height']))


def pieces(themes=('boxwood', 'classic', 'royal'), kinds='pnbrqk', samples=72):
    for theme in themes:
        for kind in kinds:
            for color in 'wb':
                fresh(samples)
                lights()
                sprite_camera(SPRITE)
                stand(kind, piece_materials(theme)[color])
                # The board is there to bounce light and darken the foot, but isn't drawn.
                bpy.ops.mesh.primitive_plane_add(size=12)
                floor = bpy.context.object
                floor.data.materials.append(material('floor', 0.6, 0, 0, '#A9825A')[0])
                floor.visible_camera = False
                save(OUT / 'pieces' / f'{theme}-{color}{kind}.webp', round(SPRITE['width'] * PIXELS))


def shadows():
    for kind in PIECES:
        fresh(96)
        lights(world=0.35)
        sprite_camera(SHADOW)
        for o in stand(kind, material('grey', 0.6, 0, 0, '#777777')[0]):
            o.visible_camera = False
        bpy.ops.mesh.primitive_plane_add(size=12)
        bpy.context.object.is_shadow_catcher = True
        path = OUT / 'pieces' / f'shadow-{kind}.webp'
        save(path, round(SHADOW['width'] * PIXELS / 2), 80)
        # Fades out before the edge of the picture, so no straight edge can show.
        im = Image.open(path).convert('RGBA')
        w, h = im.size
        cx, cy = w / 2, h * (1 - SHADOW['below'] / SHADOW['height'])
        alpha = im.getchannel('A')
        px = alpha.load()
        for y in range(h):
            for x in range(w):
                far = math.hypot((x - cx) / (w / 2), (y - cy) / (h - cy if y > cy else cy))
                px[x, y] = round(px[x, y] * min(1, max(0, (1 - far) / 0.45)))
        black = Image.new('RGBA', im.size, (12, 6, 3, 0))
        black.putalpha(alpha)
        black.save(path, quality=80, method=6)


BOARDS = {
    'walnut': lambda i: (wood(f'l{i}', '#C79A62', '#EBCB98', (0.1, 1, 1), 6, 0.3, 0.55, (i * 3.7, i * 1.9, 0)), wood(f'd{i}', '#532E19', '#8C5733', (0.1, 1, 1), 6, 0.3, 0.55, (i * 2.3, i * 4.1, 0))),
    'tournament': lambda i: (wood(f'l{i}', '#D9CBA4', '#F1E8CC', (0.1, 1, 1), 5, 0.36, 0.4, (i * 3.7, i, 0)), wood(f'd{i}', '#1E4A36', '#38735A', (0.1, 1, 1), 5, 0.36, 0.5, (i * 2.3, i, 0))),
    'ocean': lambda i: (marble(f'l{i}', '#D9E3E8', '#C2D0D9', 0.8, 0.14, (i * 5.1, i * 2.2, 0)), marble(f'd{i}', '#24506F', '#3A6A8B', 0.8, 0.14, (i * 3.3, i * 7.2, 0))),
    'slate': lambda i: (marble(f'l{i}', '#E4E1DB', '#CBC6BE', 0.8, 0.12, (i * 5.1, i * 2.2, 0)), marble(f'd{i}', '#3A3C43', '#585B63', 0.8, 0.12, (i * 3.3, i * 7.2, 0))),
}
FRAMES = {'walnut': ('#2A120A', '#5B2E1A'), 'tournament': ('#2A140B', '#5A301C'), 'ocean': ('#10161C', '#26323C'), 'slate': ('#101114', '#26282D')}


def block(x0, x1, y0, y1, z0, z1, look, bevel):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.scale = (x1 - x0, y1 - y0, z1 - z0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(look)
    m = o.modifiers.new('bevel', 'BEVEL')
    m.width, m.segments = bevel, 4
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    o.modifiers.new('normals', 'WEIGHTED_NORMAL')
    return o


EDGE = 0.32


def build_board(theme, n, edge=EDGE, thick=0.34):
    half = n / 2
    looks = [BOARDS[theme](i) for i in range(4)]
    for f in range(n):
        for r in range(n):
            pair = looks[(f * 7 + r * 5 + f * r) % 4]
            block(f - half, f - half + 1, r - half, r - half + 1, -0.12, 0, pair[(f + r + 1) % 2], 0.008)
    trim = wood('frame', *FRAMES[theme], (0.12, 1, 1), 5, 0.26, 0.8)
    trim2 = wood('frame2', *FRAMES[theme], (1, 0.12, 1), 5, 0.26, 0.8)
    o, line = half + edge, 0.035
    block(-o, o, -o, -half - line, -thick, 0.035, trim, 0.04)
    block(-o, o, half + line, o, -thick, 0.035, trim, 0.04)
    block(-o, -half - line, -half - line, half + line, -thick, 0.035, trim2, 0.03)
    block(half + line, o, -half - line, half + line, -thick, 0.035, trim2, 0.03)
    inlay = material('inlay', 0.22, 1, 0, '#D9A955' if theme in ('walnut', 'tournament') else '#B9C0C8')[0]
    for x0, x1, y0, y1 in [(-half - line, half + line, -half - line, -half), (-half - line, half + line, half, half + line), (-half - line, -half, -half, half), (half, half + line, -half, half)]:
        block(x0, x1, y0, y1, -0.1, 0.012, inlay, 0.006)


def board_camera(n):
    """Far enough away that the far side is only a little smaller than the near side."""
    k = n / 8
    # Pixels are square, so the image is as tall as the board looks, plus room for tall pieces at the back.
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = 1280, 1120
    back = Vector((0, -math.cos(ELEVATION), math.sin(ELEVATION)))
    return camera(back * 27 * k, (0, 0, 0), lens=36 * 27 / 9.95)


def boards(sizes=(8, 5), themes=tuple(BOARDS), samples=28):
    from bpy_extras.object_utils import world_to_camera_view
    data = {}
    for n in sizes:
        for theme in themes:
            s = fresh(samples)
            k = n / 8
            lights(1.55 * k, 0.55, False)
            # Lights the front face of the frame.
            area((0, -14 * k, 2.5 * k), (0, 0, 0), 6 * k, 420 * k * k, '#FFE2C0', glare=False)
            build_board(theme, n)
            cam = board_camera(n)
            bpy.context.view_layer.update()
            half = n / 2
            w, h = s.render.resolution_x, s.render.resolution_y
            see = lambda x, y, z=0: (lambda v: (v.x * w, (1 - v.y) * h))(world_to_camera_view(s, cam, Vector((x, y, z))))
            # Keep only the board and its front face, so nothing is wasted on a small screen.
            o = half + EDGE
            left, bottom = see(-o, -o, 0.035)[0], see(-o, -o, -0.34)[1]
            top = see(-o, o, 0.035)[1]
            crop = (math.floor(left) - 2, math.floor(top) - 2, w - math.floor(left) + 2, math.ceil(bottom) + 2)
            cw, ch = crop[2] - crop[0], crop[3] - crop[1]
            corners = [see(x, y) for x, y in [(-half, half), (half, half), (half, -half), (-half, -half)]]
            data[str(n)] = {'aspect': round(ch / cw, 5), 'corners': [[round((x - crop[0]) / cw, 5), round((y - crop[1]) / cw, 5)] for x, y in corners]}
            save(OUT / 'boards' / f'{theme}-{n}.webp', cw, 86, crop)
    if set(sizes) == {5, 8}:
        info = {'boards': data, 'sprite': SPRITE, 'shadow': SHADOW}
        (OUT / 'layout.json').write_text(json.dumps(info, indent=2) + '\n')
        print(json.dumps(data))


def scene(name, size, placed, cam, to, lens, focus, blur, samples=48, board=('walnut', 8), backdrop='#0C1512'):
    s = fresh(samples)
    s.render.resolution_x, s.render.resolution_y = size
    build_board(*board)
    for kind, color, theme, x, y, turn in placed:
        stand(kind, piece_materials(theme)[color], (x, y), math.radians(turn))
    k = 1.0
    area((-5, 3, 5.5), (0, 0, 0.5), 2.4, 1000 * k, '#FFE6C6')
    area((5.5, 2, 3), (0, 0, 0.6), 2.5, 380 * k, '#B9D3EC')
    area((0.5, -8, 3), (0, 0, 0.6), 4, 230 * k, '#FFEEDA')
    w = bpy.data.worlds.new('dark')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = srgb(backdrop)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    c = camera(cam, to, lens=lens)
    c.data.dof.use_dof = True
    c.data.dof.focus_distance = (Vector(focus) - Vector(cam)).length
    c.data.dof.aperture_fstop = blur
    save(OUT / 'scenes' / f'{name}.webp', size[0], 84)


def scenes(only=None, samples=48, shrink=1):
    W, B = ('w', 'boxwood'), ('b', 'boxwood')
    p = lambda kind, side, x, y, turn=0: (kind, side[0], side[1], x, y, turn)
    row = [p(k, B, i - 3.5, 3.5) for i, k in enumerate('rnbqkbnr')] + [p('p', B, i - 3.5, 2.5) for i in (0, 1, 2, 5, 6, 7)]
    all_scenes = {
        'hero': ((1080, 1080), row + [p('p', B, -0.5, 0.5), p('p', B, 0.5, 1.5), p('n', W, -0.5, -1.5, -20), p('k', W, 0.5, -2.5), p('p', W, 1.5, -1.5), p('p', W, 0.5, -0.5), p('b', W, -1.5, -2.5), p('q', W, 2.5, -2.5)],
                 (-1.3, -7.6, 2.3), (0.15, -0.6, 1.02), 50, (-0.3, -1.7, 0.8), 0.16),
        'computer': ((640, 480), [p('n', B, 0.5, 0.5, 0), p('p', W, -0.5, -0.5), p('q', B, 1.5, 1.5), p('p', B, -1.5, 1.5)], (-0.8, -4.6, 1.75), (0.15, 0, 0.62), 50, (0.4, 0.3, 0.7), 0.12),
        'online': ((640, 480), [p('k', W, -0.5, -0.5), p('k', B, 0.5, 0.5), p('p', B, 2.5, 2.5), p('p', W, -2.5, 1.5)], (-0.2, -4.7, 1.8), (0, 0, 0.72), 50, (-0.1, -0.2, 0.8), 0.12),
        'local': ((640, 480), [p('p', W, -0.5, -0.5), p('p', B, 0.5, 0.5), p('r', B, 2.5, 2.5), p('b', W, -1.5, 0.5)], (-0.3, -4.0, 1.6), (0, 0, 0.45), 50, (0, -0.1, 0.5), 0.12),
        'mini': ((640, 480), [p(k, W, i - 2, -2) for i, k in enumerate('rnbqk')] + [p('p', W, i - 2, -1) for i in range(5)] + [p(k, B, i - 2, 2) for i, k in enumerate('rnbqk')] + [p('p', B, i - 2, 1) for i in range(5)],
                 (-3.4, -8.6, 6.0), (0, -0.1, 0.1), 52, (0, -1, 0.4), 1.2, ('tournament', 5)),
    }
    for name, (size, placed, *rest) in all_scenes.items():
        if only and name not in only:
            continue
        cam, to, lens, focus, blur, *extra = rest
        scene(name, (size[0] // shrink, size[1] // shrink), placed, cam, to, lens, focus, blur, samples, *extra)


def icon():
    """The knight on the app icon and start-up screen."""
    s = fresh(96)
    s.render.resolution_x = s.render.resolution_y = 1024
    lights(1.0, 0.6)
    stand('n', piece_materials('boxwood')['w'], turn=math.radians(-8))
    bpy.ops.mesh.primitive_plane_add(size=6)
    bpy.context.object.data.materials.append(material('floor', 0.6, 0, 0, '#5C4630')[0])
    bpy.context.object.visible_camera = False
    camera((0.0, -7, 1.9), (-0.02, 0, 0.57), lens=170)
    TMP.mkdir(exist_ok=True)
    s.render.filepath = str(TMP / 'knight.png')
    bpy.ops.render.render(write_still=True)


def test():
    fresh(40)
    lights(1.3)
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = 1200, 560
    look = piece_materials('boxwood')
    for i, k in enumerate('pnbrqk'):
        stand(k, look['w'], (i - 2.5, 0))
    for i, k in enumerate('kqrbnp'):
        stand(k, look['b'], (i - 2.5, 1.25))
    build_board('walnut', 8)
    camera((0, -9.5, 5.6), (0, 0.4, 0.55), lens=52)
    save(TMP / 'test.png', 1200, mode='RGBA')


if __name__ == '__main__':
    for job in sys.argv[1:] or ['pieces', 'shadows', 'boards', 'scenes', 'icon']:
        globals()[job]()
