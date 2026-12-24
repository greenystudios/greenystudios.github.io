"""Render Greeny hugging the parasite from Project Parasite as a transparent PNG or WebP.

blender -b --factory-startup <copy of Greeny_rig.blend, next to tex_face.png> -P render_parasite_hug.py -- <out.png or out.webp> [size] [samples]
The parasite follows the proportions of the game's Worm.fbx, with a bigger head, softer teeth and a blush.
The .blend is never saved.
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT, *REST = sys.argv[sys.argv.index("--") + 1:]
SIZE = int(REST[0]) if REST else 600
SAMPLES = int(REST[1]) if len(REST) > 1 else 32
GREEN = (0.205, 0.540, 0.175, 1)  # same green as render_peeks.py
CREAM = (0.66, 0.64, 0.36, 1)     # the game's parasite color, a little warmer
INK = (0.004, 0.004, 0.005, 1)

scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
bones = rig.pose.bones

for o in list(scene.objects):
    if o.name not in {"Armature", "Body_geo", "Head_geo", "Feet_geo"}:
        bpy.data.objects.remove(o)


# ---------- materials ----------
def clay(mat, color, roughness=0.5, subsurface=0.12):
    mat.use_nodes = True
    nt = mat.node_tree
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = 0.35
    bsdf.inputs["Subsurface Weight"].default_value = subsurface
    bsdf.inputs["Subsurface Radius"].default_value = (0.2, 0.4, 0.2)
    bsdf.inputs["Subsurface Scale"].default_value = 0.05
    nt.links.new(bsdf.outputs[0], out.inputs["Surface"])
    return nt, bsdf


for name in ("Body_geo", "Head_geo", "Feet_geo"):
    for poly in bpy.data.objects[name].data.polygons:
        poly.use_smooth = True
clay(bpy.data.materials["Body_mat"], GREEN)
nt, bsdf = clay(bpy.data.materials["Face_mat"], GREEN)
bw, ramp = nt.nodes.new("ShaderNodeRGBToBW"), nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.08, INK
ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.20, GREEN
nt.links.new(nt.nodes["Image Texture"].outputs["Color"], bw.inputs[0])
nt.links.new(bw.outputs[0], ramp.inputs[0])
nt.links.new(ramp.outputs[0], bsdf.inputs["Base Color"])

# ---------- Greeny's pose ----------
rig.animation_data_clear()
for b in bones:
    b.matrix_basis = Matrix()
bones["CTRL_Main"]["ik_arm_L"] = bones["CTRL_Main"]["ik_arm_R"] = 1.0


def place(name, target):
    """Put a control at a spot in armature space."""
    bpy.context.view_layer.update()
    m = bones[name].matrix.copy()
    m.translation = Vector(target)
    bones[name].matrix = m


bones["CTRL_Head"].rotation_euler = [math.radians(a) for a in (4, 8, -9)]
for a in ("L", "R"):  # arms that can reach around
    bones["MCH_IK_LowerArm_" + a].constraints[0].use_stretch = True
    for b in ("MCH_IK_UpperArm_", "MCH_IK_LowerArm_"):
        bones[b + a].ik_stretch = 0.4
place("POLE_Arm_L", (0.70, -0.10, 0.36))
place("POLE_Arm_R", (-0.70, -0.10, 0.36))
place("IK_Hand_L", (0.12, -0.42, 0.35))
place("IK_Hand_R", (0.03, -0.44, 0.45))
relax = bpy.data.objects["Body_geo"].modifiers.new("Relax", "CORRECTIVE_SMOOTH")  # no creases in the shoulders
relax.iterations, relax.smooth_type = 25, "LENGTH_WEIGHTED"
bpy.context.view_layer.update()

# ---------- the parasite: a tube bent along a path, measured after the game's mesh ----------
def smooth(u):
    u = min(max(u, 0), 1)
    return u * u * (3 - 2 * u)


HEAD_Y, TAIL_Y = -0.0907, 1.2637                       # length of the game's mesh
# From the front of the mouth to the tip of the tail
PATH = [(0.47, -0.56, 0.79), (0.48, -0.44, 0.79), (0.47, -0.33, 0.76), (0.38, -0.27, 0.65), (0.23, -0.27, 0.53),
        (0.09, -0.29, 0.41), (-0.02, -0.31, 0.27), (-0.16, -0.34, 0.14), (-0.36, -0.36, 0.08), (-0.54, -0.33, 0.12),
        (-0.62, -0.28, 0.24), (-0.55, -0.27, 0.34), (-0.46, -0.28, 0.31)]


def catmull(points, per=40):
    p = [Vector(q) for q in points]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for k in range(per):
            t = k / per
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


curve = catmull(PATH)
dist = [0.0]
for a, b in zip(curve, curve[1:]):
    dist.append(dist[-1] + (b - a).length)
frames = []
side = Vector((1, 0, 0))
for i in range(len(curve)):
    t = (curve[min(i + 1, len(curve) - 1)] - curve[max(i - 1, 0)]).normalized()
    side = (side - t * side.dot(t)).normalized()  # carried along the path, so the body never twists
    frames.append((side.copy(), side.cross(t), t))


def on_path(x, y, z):
    big = 1 + 0.85 * (1 - smooth((y - 0.03) / 0.24))   # a big head on a small body
    if y < 0.12:                                       # keep the head round: same scale lengthwise
        d = (y - HEAD_Y) * 1.6
    else:
        d0 = (0.12 - HEAD_Y) * 1.6
        d = d0 + (y - 0.12) / (TAIL_Y - 0.12) * (dist[-1] - d0)
    i = next((k for k in range(1, len(dist)) if dist[k] >= d), len(dist) - 1)
    f = min((d - dist[i - 1]) / (dist[i] - dist[i - 1]), 1)
    c = curve[i - 1].lerp(curve[i], f)
    r, u, _ = (frames[i - 1][k].lerp(frames[i][k], f) for k in range(3))
    head = 1 - smooth((y - 0.02) / 0.16)               # the head is wider than it is high, widest at the jaw
    x *= 1 + head * (0.10 - 0.09 * z / 0.099)
    z *= 1 - 0.06 * head
    return c + r * x * big + u * z * big


BLUNT = 2.7  # 2 is a round nose, higher is flatter


def thickness(y):
    if y < 0:
        return 0.099 * max(1 - (y / HEAD_Y) ** BLUNT, 0) ** (1 / BLUNT)
    tip = y / TAIL_Y
    return (0.099 - 0.017 * smooth(y / 0.2)) * max(1 - tip ** 2.4, 0) ** 0.8 + 0.0015 * smooth(tip)


SIDES = 96
steps = [HEAD_Y * math.cos(math.pi / 2 * i / 40) ** (2 / BLUNT) for i in range(1, 40)] + [TAIL_Y * i / 200 for i in range(201)]
mesh = bpy.data.meshes.new("Parasite")
bm = bmesh.new()
rings = [[bm.verts.new(on_path(thickness(y) * math.cos(a), y, thickness(y) * math.sin(a)))
          for a in (2 * math.pi * k / SIDES for k in range(SIDES))] for y in steps]
for a, b in zip(rings, rings[1:]):
    for k in range(SIDES):
        bm.faces.new((a[k], a[(k + 1) % SIDES], b[(k + 1) % SIDES], b[k]))
nose = bm.verts.new(on_path(0, HEAD_Y, 0))
for k in range(SIDES):
    bm.faces.new((nose, rings[0][(k + 1) % SIDES], rings[0][k]))
bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(mesh)
bm.free()
for poly in mesh.polygons:
    poly.use_smooth = True
worm = bpy.data.objects.new("Parasite", mesh)
scene.collection.objects.link(worm)

skin = bpy.data.materials.new("ParasiteSkin")
nt, bsdf = clay(skin, CREAM, 0.42, 0.2)
where = nt.nodes.new("ShaderNodeTexCoord")               # freckles like those in the game texture
dots = nt.nodes.new("ShaderNodeTexVoronoi")
dots.inputs["Scale"].default_value = 24
spots = nt.nodes.new("ShaderNodeValToRGB")
spots.color_ramp.elements[0].position, spots.color_ramp.elements[0].color = 0.09, (0.46, 0.40, 0.19, 1)
spots.color_ramp.elements[1].position, spots.color_ramp.elements[1].color = 0.16, CREAM
nt.links.new(where.outputs["Object"], dots.inputs["Vector"])
nt.links.new(dots.outputs["Distance"], spots.inputs[0])
nt.links.new(spots.outputs[0], bsdf.inputs["Base Color"])
gums = bpy.data.materials.new("ParasiteMouth")           # skin that gets dark towards the throat
nt, bsdf = clay(gums, CREAM, 0.42, 0.2)
where = nt.nodes.new("ShaderNodeTexCoord")
depth = nt.nodes.new("ShaderNodeVectorMath")
depth.operation = "DOT_PRODUCT"
depth.inputs[1].default_value = frames[0][2]
fade = nt.nodes.new("ShaderNodeMapRange")
fade.inputs["From Min"].default_value = curve[0].dot(frames[0][2]) + 0.08
fade.inputs["From Max"].default_value = curve[0].dot(frames[0][2]) + 0.19
dark = nt.nodes.new("ShaderNodeValToRGB")
dark.color_ramp.elements[0].color = (0.66, 0.56, 0.31, 1)
dark.color_ramp.elements[1].color = (0.030, 0.012, 0.008, 1)
nt.links.new(where.outputs["Object"], depth.inputs[0])
nt.links.new(depth.outputs["Value"], fade.inputs["Value"])
nt.links.new(fade.outputs[0], dark.inputs[0])
nt.links.new(dark.outputs[0], bsdf.inputs["Base Color"])
teeth = bpy.data.materials.new("ParasiteTeeth")
clay(teeth, (0.9, 0.87, 0.74, 1), 0.3)
mesh.materials.append(skin)


# ---------- its face: a blush, resting on the skin ----------
def ball(name, loc, scale, color, normal=None, roughness=0.12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, location=loc)
    o = bpy.context.object
    o.name, o.scale = name, scale
    if normal:
        o.rotation_euler = normal.to_track_quat("Z", "Y").to_euler()
    for poly in o.data.polygons:
        poly.use_smooth = True
    mat = bpy.data.materials.new(name)
    clay(mat, color, roughness, 0)
    o.data.materials.append(mat)
    return o


bpy.context.view_layer.update()
head = curve[next(k for k in range(len(dist)) if dist[k] > 0.12)]
r0, u0, t0 = frames[0]


def on_head(x, up):
    """Skin position and normal, seen from the front of the head."""
    origin = head - t0 * 0.6 + r0 * x + u0 * up
    hit, loc, normal, _ = worm.ray_cast(origin, t0)
    if not hit:
        raise SystemExit(f"no skin at {x}, {up}")
    return loc, normal


for sx in (-1, 1):
    loc, n = on_head(sx * 0.153, 0.042)
    ball("Blush", loc - n * 0.001, (0.017, 0.011, 0.003), (0.80, 0.30, 0.22, 1), n, 0.6)

# The mouth of the game's mesh: a low arch on top, a deep jaw below
MOUTH_W, MOUTH_UP, ARCH, JAW = 0.140, -0.018, 0.060, 0.128
bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64)
hollow = bpy.context.object
for v in hollow.data.vertices:
    v.co.y *= ARCH if v.co.y > 0 else JAW
hollow.matrix_world = Matrix.Translation(curve[0] + t0 * 0.03 + u0 * MOUTH_UP) @ Matrix((r0, u0, t0)).transposed().to_4x4() @ Matrix.Diagonal((MOUTH_W, 1, 0.19, 1))
hollow.data.materials.append(gums)
for poly in hollow.data.polygons:
    poly.use_smooth = True
hollow.hide_render = True


def fang(x, top, long, wide):
    """A tooth on the edge of the mouth, x from -1 (left corner) to 1."""
    edge = math.sqrt(1 - x * x)
    up = MOUTH_UP + (ARCH if top else -JAW) * edge
    root = on_head(x * MOUTH_W, up)[0] + t0 * (0.016 if top else 0.020)
    aim = (u0 * (-1 if top else 1) - r0 * x * (0.25 if top else 0.45) + t0 * 0.12).normalized()
    root += aim * (-0.010 if top else 0.004)           # no roots through the thin chin
    a = aim.orthogonal().normalized()
    b = aim.cross(a)
    bm = bmesh.new()
    rows = []
    for i in range(17):
        t = i / 16
        size = wide * ((1 - t) ** 1.15 * 0.86 + 0.14) * (1 if t < 0.9 else math.sqrt(max(1 - ((t - 0.9) / 0.1) ** 2, 0.0004)))
        rows.append([bm.verts.new(root + aim * (long + 0.010) * t + (a * math.cos(w) + b * math.sin(w)) * size)
                     for w in (2 * math.pi * k / 24 for k in range(24))])
    for one, two in zip(rows, rows[1:]):
        for k in range(24):
            bm.faces.new((one[k], one[(k + 1) % 24], two[(k + 1) % 24], two[k]))
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    data = bpy.data.meshes.new("Tooth")
    bm.to_mesh(data)
    bm.free()
    for poly in data.polygons:
        poly.use_smooth = True
    data.materials.append(teeth)
    scene.collection.objects.link(bpy.data.objects.new("Tooth", data))


for sx in (-1, 1):
    for x, long, wide in ((0.14, 0.058, 0.0165), (0.41, 0.049, 0.016), (0.67, 0.036, 0.014), (0.90, 0.018, 0.009)):
        fang(sx * x, True, long, wide)
    for x, long, wide in ((0.11, 0.030, 0.0105), (0.32, 0.029, 0.0105), (0.51, 0.026, 0.010), (0.68, 0.022, 0.010), (0.83, 0.017, 0.008)):
        fang(sx * x, False, long, wide)
bite = worm.modifiers.new("Mouth", "BOOLEAN")
bite.operation, bite.solver, bite.object, bite.material_mode = "DIFFERENCE", "EXACT", hollow, "TRANSFER"


# ---------- light, camera, render ----------
def area(loc, energy, size, color=(1, 1, 1)):
    data = bpy.data.lights.new("Area", "AREA")
    data.energy, data.size, data.color = energy, size, color
    o = bpy.data.objects.new("Area", data)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 0.7)) - o.location).to_track_quat("-Z", "Y").to_euler()


area((-1.6, -2.6, 3.0), 95, 2.2)
area((2.6, -2.4, 1.0), 32, 3.0)
area((0.6, 2.4, 2.4), 60, 1.5, (0.9, 1, 0.9))
world = bpy.data.worlds.new("Soft")
scene.world = world
world.use_nodes = True
bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
if bg:
    bg.inputs[0].default_value = (0.85, 1, 0.9, 1)
    bg.inputs[1].default_value = 0.45

cam_data = bpy.data.cameras.new("Hug")
cam_data.lens = 85
cam = bpy.data.objects.new("Hug", cam_data)
scene.collection.objects.link(cam)
cam.location = (0.45, -4.0, 1.05)
cam.rotation_euler = (Vector((0.0, -0.1, 0.665)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

r = scene.render
r.engine = "CYCLES"
scene.cycles.samples, scene.cycles.use_denoising = SAMPLES, True
r.resolution_x = r.resolution_y = SIZE
r.resolution_percentage = 100
r.film_transparent = True
r.use_compositing = r.use_sequencer = False
r.image_settings.media_type = "IMAGE"
r.image_settings.file_format, r.image_settings.color_mode = "WEBP" if OUT.endswith(".webp") else "PNG", "RGBA"
r.image_settings.quality = 88
scene.view_settings.view_transform, scene.view_settings.look = "Standard", "None"
r.filepath = OUT
bpy.ops.render.render(write_still=True)
print("DONE", OUT)
