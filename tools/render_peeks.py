"""Render Greeny's transparent "peek" clips as PNG sequences.

blender -b --factory-startup <copy of Greeny_rig.blend> -P render_peeks.py -- <clip> <outdir> [frame,frame,...]
Clips: peek-up, peek-side, peek-jump. The .blend is never saved.
Copy tex_face.png along with the .blend, or he has no face.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

CLIP, OUT, *REST = sys.argv[sys.argv.index("--") + 1:]
ONLY = [int(f) for f in REST[0].split(",")] if REST else None
FPS, SIZE = 24, 540
GREEN = (0.205, 0.540, 0.175, 1)  # brand green in linear light, a touch warmer to match the still renders

scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
bones = rig.pose.bones
PROPS = ("location", "rotation_euler", "scale")
CTRL = [b for b in bones if b.name.startswith(("CTRL", "IK", "FK", "POLE"))]


# ---------- pose sampling: read an action, then drive the rig by hand ----------
def sample(action, frames):
    ad = rig.animation_data
    ad.use_nla = False
    ad.action = bpy.data.actions[action]
    ad.action_slot = ad.action.slots[0]
    poses = []
    for f in frames:
        scene.frame_set(int(f), subframe=f % 1)
        pose = {b.name: {p: tuple(getattr(b, p)) for p in PROPS} for b in CTRL}
        pose["ik"] = tuple(bones["CTRL_Main"][k] for k in ("ik_arm_L", "ik_arm_R"))
        poses.append(pose)
    ad.action = None
    return poses


def apply(pose, x=0.0, z=0.0, roll=0.0, yaw=0.0, pitch=0.0, tilt=0.0):
    for b in CTRL:
        for p in PROPS:
            setattr(b, p, pose[b.name][p])
    bones["CTRL_Main"]["ik_arm_L"], bones["CTRL_Main"]["ik_arm_R"] = pose["ik"]
    head = bones["CTRL_Head"].rotation_euler
    head.x += math.radians(pitch)
    head.y += math.radians(yaw)
    head.z += math.radians(tilt)
    # Move the camera and lights, not the rig: its feet have a location limit at the floor and would stay behind.
    stage.matrix_world = (Matrix.Translation((x, 0, z)) @ Matrix.Rotation(math.radians(roll), 4, "Y")).inverted()
    rig.update_tag()


def idle(n):
    """The idle loop. Frame 0 of every action is a T-pose, and frame 48 equals frame 1."""
    return sample("Idle", [1 + i % 47 for i in range(n)])


def track(t, keys):
    """Smoothstep interpolation through (time, value) keys."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, a), (t1, b) in zip(keys, keys[1:]):
        if t <= t1:
            u = (t - t0) / (t1 - t0)
            return a + (b - a) * u * u * (3 - 2 * u)
    return keys[-1][1]


# ---------- look: soft clay, no outlines ----------
def soften(mat, face):
    nt = mat.node_tree
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.5
    bsdf.inputs["Specular IOR Level"].default_value = 0.35
    bsdf.inputs["Subsurface Weight"].default_value = 0.12
    bsdf.inputs["Subsurface Radius"].default_value = (0.2, 0.4, 0.2)
    bsdf.inputs["Base Color"].default_value = GREEN
    if face:
        # The face texture is black on green: keep only the black, so head and body share one green.
        bw = nt.nodes.new("ShaderNodeRGBToBW")
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.08, (0.004, 0.004, 0.005, 1)
        ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.20, GREEN
        nt.links.new(nt.nodes["Image Texture"].outputs["Color"], bw.inputs[0])
        nt.links.new(bw.outputs[0], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs[0], out.inputs["Surface"])


KEEP = {"Armature", "Body_geo", "Head_geo", "Feet_geo"}
for o in list(scene.objects):
    if o.name not in KEEP:  # in memory only: hidden cloth/line art is still evaluated and very slow
        if o.type in {"LIGHT", "GREASEPENCIL"} or o.name in {"Blanky", "Cube"}:
            bpy.data.objects.remove(o)
        else:
            o.hide_render = True
for name in ("Body_geo", "Head_geo", "Feet_geo"):
    for poly in bpy.data.objects[name].data.polygons:
        poly.use_smooth = True
soften(bpy.data.materials["Body_mat"], False)
soften(bpy.data.materials["Face_mat"], True)


stage = bpy.data.objects.new("Stage", None)  # holds the camera and lights
scene.collection.objects.link(stage)


def area(name, loc, energy, size, color=(1, 1, 1)):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.size, data.color = energy, size, color
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 0.8)) - o.location).to_track_quat("-Z", "Y").to_euler()
    o.parent = stage


area("Key", (-1.6, -2.6, 3.0), 95, 2.2)
area("Fill", (2.6, -2.4, 1.0), 32, 3.0)
area("Rim", (0.6, 2.4, 2.4), 60, 1.5, (0.9, 1, 0.9))
world = bpy.data.worlds.new("Soft")
scene.world = world
world.use_nodes = True
bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
if bg:
    bg.inputs[0].default_value = (0.85, 1, 0.9, 1)
    bg.inputs[1].default_value = 0.45

cam_data = bpy.data.cameras.new("Peek")
SPAN = 1.25 if CLIP == "peek-up" else 1.5
cam_data.type, cam_data.ortho_scale = "ORTHO", SPAN
cam = bpy.data.objects.new("Peek", cam_data)
scene.collection.objects.link(cam)
cam.location, cam.rotation_euler = (0, -6, SPAN / 2), (math.pi / 2, 0, 0)  # frame spans z 0..SPAN
cam.parent = stage
scene.camera = cam

r = scene.render
r.engine = "BLENDER_EEVEE"
r.resolution_x = r.resolution_y = SIZE
r.resolution_percentage = 100
r.film_transparent = True
r.fps = FPS
r.use_compositing = r.use_sequencer = False
r.image_settings.media_type = "IMAGE"
r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
scene.view_settings.view_transform, scene.view_settings.look = "Standard", "None"
scene.eevee.taa_render_samples = 32

# ---------- clips: t in seconds -> rig arguments ----------
# Frame edges: bottom z=0, right x=SPAN/2. Head top is z=1.40 at rest.
# He may only touch the edge he comes from: bottom for "up" clips, right for "side" clips. Start and end fully hidden.
if CLIP == "peek-up":
    LENGTH = 3.0
    N = int(LENGTH * FPS)
    poses = idle(N)

    def motion(t):
        return dict(
            z=track(t, [(0, -1.45), (.45, -.72), (.9, -.72), (1.2, -.36), (2.4, -.36), (2.55, -.31), (2.85, -1.45)]),
            yaw=track(t, [(.45, 0), (.65, -24), (.95, -24), (1.35, 26), (1.7, 26), (1.95, 0)]),
            tilt=track(t, [(1.9, 0), (2.1, 12), (2.4, 12), (2.6, 0)]),
        )
elif CLIP == "peek-side":
    LENGTH = 2.8
    N = int(LENGTH * FPS)
    poses = idle(N)

    def motion(t):
        return dict(
            x=track(t, [(0, 2.1), (.6, 1.36), (1.0, 1.36), (1.3, 1.04), (2.15, 1.04), (2.3, 1.0), (2.7, 2.1)]),
            z=.22,
            roll=track(t, [(0, -36), (.6, -44), (1.0, -44), (1.3, -50), (2.15, -50), (2.7, -36)]),
            yaw=track(t, [(.6, 0), (1.0, -10), (1.35, 14), (1.7, 14), (2.0, 0)]),
        )
elif CLIP == "peek-jump":
    LENGTH = 2.0
    N = int(LENGTH * FPS)
    poses = sample("Jump", [1 + 32 * i / (N - 1) for i in range(N)])

    def motion(t):
        u = min(max((t - .15) / 1.7, 0), 1)
        return dict(z=-1.6 + 1.6 * 4 * u * (1 - u), roll=track(t, [(.2, -7), (1.8, 7)]))
else:
    raise SystemExit(f"unknown clip {CLIP}")

os.makedirs(OUT, exist_ok=True)
print("FACE VALUE", bpy.data.materials["Face_mat"].node_tree.nodes["Value"].outputs[0].default_value)
for i in ONLY or range(N):
    apply(poses[i], **motion(i / FPS))
    r.filepath = os.path.join(OUT, f"{i:04d}.png")
    bpy.ops.render.render(write_still=True)
print("DONE", CLIP, N)
