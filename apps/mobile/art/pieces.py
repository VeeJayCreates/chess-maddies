"""Staunton chess pieces as Blender meshes. One unit is one square; every piece stands on z = 0."""
import math
import bpy
import numpy as np
from scipy import ndimage
from skimage import measure

SEGMENTS = 128


def mesh_object(name, verts, faces, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    mesh.update()
    if smooth:
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def soften(points, rounds=3):
    """Rounds the corners of a profile the way a lathe tool does (Chaikin's method)."""
    p = np.array(points, float)
    for _ in range(rounds):
        a, b = p[:-1], p[1:]
        q = np.empty((2 * len(a), 2))
        q[0::2], q[1::2] = a * 0.75 + b * 0.25, a * 0.25 + b * 0.75
        p = np.vstack([p[:1], q, p[-1:]])
    return p


def ball(radius, height, start=-60, end=90, n=26):
    return [(radius * math.cos(math.radians(a)), height + radius * math.sin(math.radians(a))) for a in np.linspace(start, end, n)]


def lathe(name, profile, shape=None):
    """Spins a profile of (radius, height). `shape(radius, height, angle)` may carve the result."""
    angles = np.linspace(0, 2 * math.pi, SEGMENTS, endpoint=False)
    verts, n = [], len(profile)
    for r, z in profile:
        for a in angles:
            rr, zz = shape(r, z, a) if shape else (r, z)
            verts.append((rr * math.cos(a), rr * math.sin(a), zz))
    faces = []
    for i in range(n - 1):
        for j in range(SEGMENTS):
            k = (j + 1) % SEGMENTS
            faces.append((i * SEGMENTS + j, i * SEGMENTS + k, (i + 1) * SEGMENTS + k, (i + 1) * SEGMENTS + j))
    faces.append(tuple(reversed(range(SEGMENTS))))
    return mesh_object(name, verts, faces)


def foot(r):
    """The base all pieces share: a felted disc, a rounded plinth, a groove and a step."""
    return [(r * 0.97, 0), (r, 0.012), (r, 0.075), (r * 0.955, 0.108), (r * 0.86, 0.122), (r * 0.85, 0.14), (r * 0.87, 0.155), (r * 0.83, 0.185)]


def collar(r, z, h=0.045):
    return [(r * 0.72, z - 0.004), (r, z + h * 0.18), (r * 1.02, z + h * 0.5), (r, z + h * 0.82), (r * 0.7, z + h)]


def pawn():
    p = foot(0.315) + [(0.185, 0.25), (0.13, 0.34), (0.105, 0.44), (0.1, 0.485)] + collar(0.178, 0.49)
    return [lathe('pawn', np.vstack([soften(p + [(0.085, 0.545)]), ball(0.142, 0.655, -52)]))]


def rook():
    p = foot(0.345) + [(0.235, 0.24), (0.2, 0.34), (0.182, 0.5), (0.18, 0.62)] + collar(0.225, 0.63, 0.04) + [(0.2, 0.69), (0.245, 0.745), (0.252, 0.79)]
    body = soften(p)
    top = [(0.252, 0.93), (0.246, 0.938), (0.182, 0.938), (0.176, 0.93), (0.176, 0.825), (0.168, 0.818), (0.0, 0.818)]

    def notch(r, z, a):
        if z > 0.83:
            # Five gaps in the battlements, with slightly sloped sides.
            phase = (a * 5 / (2 * math.pi)) % 1
            edge = min(phase, 1 - phase)
            z = 0.83 + (z - 0.83) * min(1, max(0, (edge - 0.1) / 0.035))
        return r, z

    return [lathe('rook', np.vstack([body, top]), notch)]


def bishop():
    p = foot(0.34) + [(0.2, 0.26), (0.142, 0.38), (0.115, 0.52), (0.108, 0.62)] + collar(0.195, 0.625, 0.05) + collar(0.148, 0.69, 0.035)
    p += [(0.1, 0.735), (0.13, 0.775), (0.158, 0.84), (0.158, 0.9), (0.132, 0.98), (0.085, 1.055), (0.042, 1.098)]
    obj = lathe('bishop', np.vstack([soften(p), ball(0.046, 1.13, -45)]))
    # The slot across the mitre.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.13, 0, 0.985), rotation=(0, math.radians(-52), 0))
    cut = bpy.context.object
    cut.scale = (0.3, 0.6, 0.026)
    mod = obj.modifiers.new('slot', 'BOOLEAN')
    mod.object, mod.operation, mod.solver = cut, 'DIFFERENCE', 'EXACT'
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier='slot')
    bpy.data.objects.remove(cut)
    obj.data.set_sharp_from_angle(angle=math.radians(35))
    obj.rotation_euler = (0, 0, math.radians(-62))
    return [obj]


def queen():
    p = foot(0.37) + [(0.235, 0.27), (0.165, 0.41), (0.13, 0.57), (0.12, 0.72)] + collar(0.215, 0.725, 0.055) + collar(0.162, 0.8, 0.036)
    p += [(0.118, 0.85), (0.128, 0.93), (0.16, 1.03), (0.212, 1.12)]
    crown = [(0.214, 1.135), (0.204, 1.142), (0.186, 1.132), (0.165, 1.105), (0.14, 1.1), (0.115, 1.13), (0.065, 1.165), (0.04, 1.175)]

    def points(r, z, a):
        if z > 1.05 and r > 0.15:
            wave = (0.5 + 0.5 * math.cos(9 * a)) ** 0.7
            lift = min(1, (z - 1.05) / 0.08) * min(1, (r - 0.15) / 0.035)
            return r + 0.014 * wave * lift, z + (0.052 * wave - 0.012) * lift
        return r, z

    return [lathe('queen', np.vstack([soften(p), crown, ball(0.05, 1.212, -50)]), points)]


def king():
    p = foot(0.385) + [(0.245, 0.28), (0.178, 0.43), (0.142, 0.6), (0.132, 0.77)] + collar(0.225, 0.775, 0.058) + collar(0.17, 0.855, 0.038)
    p += [(0.125, 0.91), (0.14, 1.0), (0.178, 1.12), (0.198, 1.19), (0.19, 1.215), (0.14, 1.248), (0.07, 1.272), (0.045, 1.285), (0.0, 1.29)]
    parts = [lathe('king', soften(p))]
    # A cross with flared arms, cut from one outline.
    w, f, s = 0.021, 0.047, 0.09
    c = 1.4
    outline = [(-w, 1.275), (w, 1.275), (w, c - w), (s, c - f), (s, c + f), (w, c + w), (f, c + s), (-f, c + s), (-w, c + w), (-s, c + f), (-s, c - f), (-w, c - w)]
    n, d = len(outline), 0.026
    verts = [(x, -d, z) for x, z in outline] + [(x, d, z) for x, z in outline]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    cross = mesh_object('cross', verts, faces, smooth=False)
    bevel = cross.modifiers.new('bevel', 'BEVEL')
    bevel.width, bevel.segments = 0.007, 3
    cross.rotation_euler = (0, 0, math.radians(12))
    return parts + [cross]


# The knight's outline, facing left: front of the chest, throat, jaw, muzzle, forehead, ear, then down the mane.
HORSE = [(-0.185, 0.17), (-0.222, 0.27), (-0.215, 0.37), (-0.165, 0.47), (-0.105, 0.555), (-0.082, 0.62), (-0.115, 0.645), (-0.18, 0.62),
         (-0.245, 0.572), (-0.3, 0.548), (-0.345, 0.565), (-0.372, 0.61), (-0.372, 0.668), (-0.335, 0.735), (-0.275, 0.82), (-0.222, 0.9),
         (-0.188, 0.965), (-0.182, 1.03), (-0.178, 1.1), (-0.13, 1.062), (-0.085, 1.022), (-0.02, 1.012), (0.06, 0.97), (0.135, 0.895),
         (0.192, 0.79), (0.225, 0.665), (0.236, 0.53), (0.226, 0.39), (0.205, 0.27), (0.2, 0.17)]


def closed_curve(points, per=14):
    p, out = np.array(points, float), []
    n = len(p)
    for i in range(n):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % n], p[(i + 2) % n]
        for t in np.linspace(0, 1, per, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - 3 * c + d - a) * t**3))
    return np.array(out)


def knight():
    step = 0.0036
    xs, zs = np.arange(-0.44, 0.32, step), np.arange(0.1, 1.18, step)
    curve = closed_curve(HORSE)
    X, Z = np.meshgrid(xs, zs, indexing='ij')
    inside = measure.points_in_poly(np.column_stack([X.ravel(), Z.ravel()]), curve).reshape(X.shape)
    # Exact distance to the outline, positive inside.
    d = np.full(X.shape, np.inf)
    for i in range(0, len(curve), 40):
        c = curve[i:i + 40]
        d = np.minimum(d, np.sqrt((X[..., None] - c[:, 0]) ** 2 + (Z[..., None] - c[:, 1]) ** 2).min(-1))
    d = np.where(inside, d, -d)

    near = lambda x, z, sx, sz=None: np.exp(-(((X - x) / sx) ** 2 + ((Z - z) / (sz or sx)) ** 2))
    step_up = lambda v: 1 / (1 + np.exp(-v))
    # How fat the body is: full at the base, slimmer at the head, slimmest at the muzzle.
    fat = 0.108 + 0.092 * step_up((0.5 - Z) / 0.075)
    fat -= 0.026 * step_up((-0.24 - X) / 0.03)
    fat *= 1 - 0.55 * step_up((Z - 1.02) / 0.016)
    reach = 0.6 * fat + 0.045
    t = np.clip(d / reach, 0, 1)
    h = fat * np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))

    # Cheek, brow and the hollow of the throat.
    h += 0.026 * near(-0.125, 0.735, 0.075, 0.07) + 0.014 * near(-0.2, 0.9, 0.04, 0.032)
    h -= 0.02 * near(-0.06, 0.6, 0.045, 0.07) + 0.016 * near(-0.265, 0.725, 0.035, 0.05)
    # The mane: locks combed back from a raised line down the neck.
    back = closed_curve(HORSE)[14 * 19:14 * 28]
    along = np.zeros(X.shape)
    dist = np.full(X.shape, np.inf)
    length = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(back, axis=0).T))])
    for i, (bx, bz) in enumerate(back):
        q = np.hypot(X - bx, Z - bz)
        closer = q < dist
        dist[closer], along[closer] = q[closer], length[i]
    mane = step_up((0.118 - dist) / 0.006) * (Z > 0.3)
    locks = np.abs(np.sin((along * 1.0 + dist * 0.75) * math.pi / 0.082))
    h += mane * (0.016 + 0.017 * (locks ** 0.6 - 0.6))
    # Eye, nostril and mouth.
    h -= 0.03 * near(-0.206, 0.852, 0.027, 0.021)
    h += 0.036 * near(-0.206, 0.85, 0.0145, 0.0125)
    h -= 0.034 * near(-0.338, 0.648, 0.013, 0.017)
    mouth = np.exp(-((Z - 0.598 - (X + 0.36) * 0.28) / 0.0075) ** 2) * step_up((-0.262 - X) / 0.012)
    h -= 0.02 * mouth
    h = ndimage.gaussian_filter(h, 1.1)

    ys = np.arange(-0.26, 0.26, step)
    field = np.where(d[:, None, :] > 0, h[:, None, :] - np.abs(ys)[None, :, None], d[:, None, :] - np.abs(ys)[None, :, None] * 0.6)
    field = ndimage.gaussian_filter(field, 1.0)
    verts, faces, _, _ = measure.marching_cubes(field, 0.0, spacing=(step, step, step))
    verts += (xs[0], ys[0], zs[0])
    horse = mesh_object('horse', verts, faces[:, ::-1])
    base = lathe('knight-base', np.vstack([soften(foot(0.35) + [(0.27, 0.215), (0.255, 0.235), (0.0, 0.24)])]))
    for o in (horse, base):
        o.rotation_euler = (0, 0, math.radians(24))
    return [horse, base]


PIECES = {'p': pawn, 'n': knight, 'b': bishop, 'r': rook, 'q': queen, 'k': king}
