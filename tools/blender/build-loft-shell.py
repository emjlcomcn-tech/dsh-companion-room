"""Build the Cozy Loft shell and export lib/r3d/loft-shell.glb.

Run headless:
    blender.exe -b -P tools/blender/build-loft-shell.py

The whole model is generated from code; nothing is done by hand.

Geometry lives in the three.js frame of the room (src/room.js):
    x 0..15.6 (west -> east), y 0..5.65 (up), z 0..10 (north -> south).
Blender is Z-up, so room (x, y, z) is stored as blender (x, -z, y); the glTF
exporter converts that back to the room frame, and every exported node keeps
an identity transform.

Wall bands are centred on the footprint lines (0.2 m thick), exactly like the
previous cozy shell: north z[-0.1,0.1], west x[-0.1,0.1], east x[15.5,15.7],
south z[9.9,10.1].
"""

import os
import sys
import tempfile

import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(SCRIPT_DIR, os.pardir, os.pardir))
R3D = os.path.join(REPO, "lib", "r3d")
OUT_GLB = os.path.join(R3D, "loft-shell.glb")
OUT_PNG = os.path.join(SCRIPT_DIR, "loft-shell-preview.png")
STONE_JPG = os.path.join(SCRIPT_DIR, "tex-stone.jpg")

# ---------------------------------------------------------------- room frame
W = 15.6          # room width  (x)
D = 10.0          # room depth  (z)
WH = 5.65         # wall height (y)
T = 0.2           # wall thickness
TERRACE_X = 11.84 # south wall stops here, terrace opens to the east
TERRACE_Z = 6.19  # east wall stops here

NORTH_BAND = (-T / 2, T / 2)
WEST_BAND = (-T / 2, T / 2)
EAST_BAND = (W - T / 2, W + T / 2)
SOUTH_BAND = (D - T / 2, D + T / 2)

# Real room openings (src/room.js): west [z0,z1,y0,y1], north [x0,x1,y0,y1]
WEST_OPENINGS = [(1.15, 2.35, 0.45, 4.6), (3.3, 9.3, 3.0, 4.7), (6.35, 7.15, 1.45, 2.25)]
NORTH_OPENINGS = [(1.4, 5.4, 3.0, 4.7), (6.15, W - 0.05, 0.04, WH - 0.14)]
EAST_OPENING = (0.02, 5.99, 0.04, WH - 0.14)
SOUTH_OPENINGS = [(7.15, 8.55, 0.0, 2.75), (8.95, 11.25, 0.95, 2.75)]

# Mullion positions of the real curtain walls (src/room.js)
NORTH_MULLIONS = [7.69, 9.27, 10.85, 12.42, 13.99]
NORTH_TRANSOM = 2.6
EAST_MULLIONS = [1.53, 3.03, 4.53]
EAST_TRANSOM = 2.6
WEST_MULLIONS_H = [1.6, 2.6, 3.6]      # window 1, horizontal bars
WEST_MULLIONS_V = [4.8, 6.3, 7.8]      # window 2, vertical bars

# Texture tile size in metres per material
UV_SCALE = {"Plaster": 2.6, "WoodSlat": 1.6, "WoodWarm": 1.2, "Stone": 2.0, "BeamDark": 1.6, "DoorWalnut": 1.2}

ROOF_Y0, ROOF_Y1 = 5.45, 5.65
BEAM_Y0, BEAM_Y1 = 5.21, ROOF_Y0


def to_blender(p):
    """Room (x east, y up, z south) -> blender (x, -z, y)."""
    return Vector((p[0], -p[2], p[1]))


class Part:
    """One glTF node: vertices, faces and per-face material + uvs."""

    def __init__(self, name):
        self.name = name
        self.verts = []
        self.faces = []
        self.mats = []

    def box(self, xr, yr, zr, mat, scale=None):
        """Axis aligned box in room coordinates."""
        x0, x1 = xr
        y0, y1 = yr
        z0, z1 = zr
        if x1 <= x0 or y1 <= y0 or z1 <= z0:
            return
        s = UV_SCALE.get(mat, 1.0) if scale is None else scale
        base = len(self.verts)
        c = [
            (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
            (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)
        ]
        for (px, py, pz) in c:
            self.verts.append((px, -pz, py))      # room -> blender (rotate +90 about x)
        quads = [
            ((0, 3, 2, 1), "z"),   # -z
            ((4, 5, 6, 7), "z"),   # +z
            ((0, 4, 7, 3), "x"),   # -x
            ((1, 2, 6, 5), "x"),   # +x
            ((0, 1, 5, 4), "y"),   # -y
            ((3, 7, 6, 2), "y"),   # +y
        ]
        for (idx, axis) in quads:
            uvs = []
            for k in idx:
                px, py, pz = c[k]
                if axis == "z":
                    u, v = px, py
                elif axis == "x":
                    u, v = pz, py
                else:
                    u, v = px, pz
                uvs.append((u / s, v / s))
            self.faces.append((tuple(base + k for k in idx), mat, uvs))
            if mat not in self.mats:
                self.mats.append(mat)


def wall_rects(u0, u1, v0, v1, holes):
    """Split a wall rectangle into solid pieces around the openings."""
    cuts = sorted(set([u0, u1] + [h[0] for h in holes] + [h[1] for h in holes]))
    out = []
    for i in range(len(cuts) - 1):
        a, b = cuts[i], cuts[i + 1]
        if b - a < 1e-6:
            continue
        mid = (a + b) / 2.0
        spans = []
        for h in holes:
            if h[0] - 1e-9 <= mid <= h[1] + 1e-9:
                spans.append((max(h[2], v0), min(h[3], v1)))
        spans.sort()
        free = []
        cur = v0
        for (ya, yb) in spans:
            if ya > cur + 1e-6:
                free.append((cur, min(ya, v1)))
            cur = max(cur, yb)
        if cur < v1 - 1e-6:
            free.append((cur, v1))
        for (ya, yb) in free:
            if yb - ya > 1e-6:
                out.append((a, b, ya, yb))
    return out


def frame(part, xr, yr, zr, side, mat="BeamDark", w=0.07, d=0.12):
    """Frame members set into the reveal of an opening (never outside it)."""
    x0, x1 = xr
    y0, y1 = yr
    z0, z1 = zr
    cz = (z0 + z1) / 2.0
    cx = (x0 + x1) / 2.0
    hd = d / 2.0
    if side in ("n", "s"):        # opening in a wall that runs along x
        part.box((x0, x0 + w), (y0, y1), (cz - hd, cz + hd), mat)
        part.box((x1 - w, x1), (y0, y1), (cz - hd, cz + hd), mat)
        part.box((x0 + w, x1 - w), (y0, y0 + w), (cz - hd, cz + hd), mat)
        part.box((x0 + w, x1 - w), (y1 - w, y1), (cz - hd, cz + hd), mat)
    else:                        # opening in a wall that runs along z
        part.box((cx - hd, cx + hd), (y0, y1), (z0, z0 + w), mat)
        part.box((cx - hd, cx + hd), (y0, y1), (z1 - w, z1), mat)
        part.box((cx - hd, cx + hd), (y0, y0 + w), (z0 + w, z1 - w), mat)
        part.box((cx - hd, cx + hd), (y1 - w, y1), (z0 + w, z1 - w), mat)


def build_north(part):
    band = NORTH_BAND
    for (a, b, y0, y1) in wall_rects(0, W, 0, WH, NORTH_OPENINGS):
        part.box((a, b), (y0, y1), band, "Plaster")

    # small window (x 1.4..5.4, y 3.0..4.7)
    part.box((1.4, 5.4), (3.0, 4.7), (-0.01, 0.01), "Glass")
    frame(part, (1.4, 5.4), (3.0, 4.7), band, "n")
    for x in (2.4, 3.4, 4.4):
        part.box((x - 0.025, x + 0.025), (3.0, 4.7), (-0.05, 0.05), "BeamDark")

    # curtain wall (x 6.15..15.55, y 0.04..5.51)
    cx0, cx1, cy0, cy1 = 6.15, 15.55, 0.04, 5.51
    frame(part, (cx0, cx1), (cy0, cy1), band, "n", w=0.07, d=0.12)
    for x in NORTH_MULLIONS:
        part.box((x - 0.035, x + 0.035), (cy0, cy1), (-0.06, 0.06), "BeamDark")
    part.box((cx0, cx1), (NORTH_TRANSOM - 0.035, NORTH_TRANSOM + 0.035), (-0.06, 0.06), "BeamDark")
    stops = [cx0] + NORTH_MULLIONS + [cx1]
    for i in range(len(stops) - 1):
        part.box((stops[i] + 0.035, stops[i + 1] - 0.035), (cy0, cy1), (-0.012, 0.012), "Glass")

    # wood slats on the solid pier between the two openings
    for i in range(7):
        x = 5.46 + i * 0.09
        part.box((x, x + 0.062), (0.06, 5.6), (0.1, 0.15), "WoodSlat")

    # muted oak shelf above the wardrobe
    part.box((0.15, 1.35), (2.2, 2.28), (0.1, 0.28), "WoodWarm")


def build_west(part):
    band = WEST_BAND
    for (a, b, y0, y1) in wall_rects(0, D, 0, WH, WEST_OPENINGS):
        part.box(band, (y0, y1), (a, b), "Plaster")

    # window 1 (z 1.15..2.35, y 0.45..4.6) with horizontal bars
    part.box(band, (0.45, 4.6), (1.15, 2.35), "Glass")
    frame(part, band, (0.45, 4.6), (1.15, 2.35), "e")
    for y in WEST_MULLIONS_H:
        part.box((-0.05, 0.05), (y - 0.025, y + 0.025), (1.15, 2.35), "BeamDark")

    # window 2 (z 3.3..9.3, y 3.0..4.7) with vertical bars
    part.box(band, (3.0, 4.7), (3.3, 9.3), "Glass")
    frame(part, band, (3.0, 4.7), (3.3, 9.3), "e")
    for z in WEST_MULLIONS_V:
        part.box((-0.05, 0.05), (3.0, 4.7), (z - 0.025, z + 0.025), "BeamDark")

    # window 3 (z 6.35..7.15, y 1.45..2.25)
    part.box(band, (1.45, 2.25), (6.35, 7.15), "Glass")
    frame(part, band, (1.45, 2.25), (6.35, 7.15), "e")


def build_east(part):
    band = EAST_BAND
    z0, z1, y0, y1 = EAST_OPENING
    for (a, b, ya, yb) in wall_rects(0, TERRACE_Z, 0, WH, [(z0, z1, y0, y1)]):
        part.box(band, (ya, yb), (a, b), "Plaster")

    frame(part, band, (y0, y1), (z0, z1), "e", w=0.07, d=0.12)
    for z in EAST_MULLIONS:
        part.box((15.54, 15.66), (y0, y1), (z - 0.035, z + 0.035), "BeamDark")
    part.box((15.54, 15.66), (EAST_TRANSOM - 0.035, EAST_TRANSOM + 0.035), (z0, z1), "BeamDark")
    stops = [z0] + EAST_MULLIONS + [z1]
    for i in range(len(stops) - 1):
        part.box((15.59, 15.61), (y0, y1), (stops[i] + 0.035, stops[i + 1] - 0.035), "Glass")


def build_south(part):
    band = SOUTH_BAND
    for (a, b, ya, yb) in wall_rects(0, TERRACE_X, 0, WH, SOUTH_OPENINGS):
        part.box((a, b), (ya, yb), band, "Plaster")

    # front entry door + east sidelight + fixed transom
    # (x 7.15..8.55, y 0.0..2.75), centered on the exterior walkway x 7.11..8.61
    fz = (9.94, 10.06)
    part.box((7.15, 7.21), (0.0, 2.75), fz, "BeamDark")
    part.box((8.49, 8.55), (0.0, 2.75), fz, "BeamDark")
    part.box((7.21, 8.49), (2.69, 2.75), fz, "BeamDark")
    part.box((7.21, 8.49), (0.0, 0.03), fz, "BeamDark")
    part.box((7.21, 8.49), (2.32, 2.38), fz, "BeamDark")
    part.box((8.15, 8.21), (0.03, 2.32), fz, "BeamDark")
    part.box((7.21, 8.15), (0.03, 2.32), (9.97, 10.03), "DoorWalnut")
    part.box((8.03, 8.11), (0.98, 1.06), (9.94, 9.97), "BeamDark")
    part.box((8.03, 8.11), (0.98, 1.06), (10.03, 10.06), "BeamDark")
    part.box((8.21, 8.49), (0.03, 2.32), (9.99, 10.01), "Glass")
    part.box((7.21, 8.49), (2.38, 2.69), (9.99, 10.01), "Glass")

    # dining landscape window (x 8.95..11.25, y 0.95..2.75)
    frame(part, (8.95, 11.25), (0.95, 2.75), band, "s", w=0.06, d=0.12)
    part.box((10.075, 10.125), (1.01, 2.69), (9.95, 10.05), "BeamDark")
    part.box((9.01, 10.075), (1.01, 2.69), (9.99, 10.01), "Glass")
    part.box((10.125, 11.19), (1.01, 2.69), (9.99, 10.01), "Glass")

    # stone courses above the openings; bounds are explicit, not derived from an opening
    for (ya, yb, dep) in ((2.95, 3.85, 0.06), (3.87, 4.77, 0.05), (4.79, 5.6, 0.06)):
        part.box((1.25, 9.75), (ya, yb), (9.9 - dep, 9.9), "Stone")


def build_roof(part):
    # white roof deck over the L shaped interior only
    part.box((-0.1, 15.7), (ROOF_Y0, ROOF_Y1), (-0.1, TERRACE_Z), "White")
    part.box((-0.1, TERRACE_X), (ROOF_Y0, ROOF_Y1), (TERRACE_Z, 10.1), "White")

    # exposed beams below the deck
    for x in (0.45, 2.55, 4.65, 6.75, 8.85, 10.95):
        part.box((x - 0.09, x + 0.09), (BEAM_Y0, BEAM_Y1), (-0.1, 10.1), "BeamDark")
    for x in (12.55, 14.35):
        part.box((x - 0.09, x + 0.09), (BEAM_Y0, BEAM_Y1), (-0.1, TERRACE_Z), "BeamDark")

    # dark trim along the open edge above the terrace
    part.box((TERRACE_X, 15.7), (BEAM_Y0, BEAM_Y1), (TERRACE_Z - 0.12, TERRACE_Z), "BeamDark")
    part.box((TERRACE_X - 0.12, TERRACE_X), (BEAM_Y0, BEAM_Y1), (TERRACE_Z, 10.1), "BeamDark")


def to_jpeg(src, dst, quality=90):
    """Re-encode a webp as jpeg so the glTF exporter embeds it as image/jpeg."""
    bpy.context.scene.render.image_settings.quality = quality
    img = bpy.data.images.load(src, check_existing=False)
    try:
        img.pixels[0]          # force the decoder to fill the pixel buffer
    except Exception:
        pass
    img.file_format = "JPEG"
    img.filepath_raw = dst
    img.save()
    name = os.path.splitext(os.path.basename(dst))[0]
    bpy.data.images.remove(img)
    out = bpy.data.images.load(dst, check_existing=False)
    out.name = name
    return out


def make_material(name, color, roughness, image=None, alpha=1.0):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if image is not None:
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.extension = "REPEAT"
        tex.interpolation = "Linear"
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        for attr, value in (("surface_render_method", "BLENDED"), ("blend_method", "BLEND")):
            if hasattr(mat, attr):
                try:
                    setattr(mat, attr, value)
                except Exception:
                    pass
    mat.use_backface_culling = False
    return mat


def build_materials(tmp):
    wall_jpg = os.path.join(tmp, "tex-wall.jpg")
    desk_jpg = os.path.join(tmp, "tex-desk.jpg")
    img_wall = to_jpeg(os.path.join(R3D, "tex-wall.webp"), wall_jpg)
    img_desk = to_jpeg(os.path.join(R3D, "tex-desk.webp"), desk_jpg)
    img_stone = bpy.data.images.load(STONE_JPG, check_existing=False)
    img_stone.name = "tex-stone"
    return {
        "Plaster": make_material("Plaster", (1.0, 0.98, 0.94), 0.92, img_wall),
        "WoodSlat": make_material("WoodSlat", (0.92, 0.86, 0.78), 0.62, img_desk),
        "WoodWarm": make_material("WoodWarm", (1.0, 0.94, 0.82), 0.55, img_desk),
        "Stone": make_material("Stone", (0.86, 0.85, 0.82), 0.85, img_stone),
        "BeamDark": make_material("BeamDark", (0.40, 0.30, 0.22), 0.72, img_desk),
        "DoorWalnut": make_material("DoorWalnut", (0.62, 0.45, 0.32), 0.55, img_desk),
        "White": make_material("White", (0.93, 0.92, 0.89), 0.82),
        "Glass": make_material("Glass", (0.82, 0.90, 0.92), 0.06, None, 0.18),
    }


def make_object(part, materials):
    mesh = bpy.data.meshes.new(part.name)
    mesh.from_pydata(part.verts, [], [f[0] for f in part.faces])
    mesh.validate()
    mesh.update()
    layer = mesh.uv_layers.new(name="UVMap")
    for mat in part.mats:
        mesh.materials.append(materials[mat])
    slot = dict((mat, i) for i, mat in enumerate(part.mats))
    for poly, (indices, mat, uvs) in zip(mesh.polygons, part.faces):
        poly.material_index = slot[mat]
        for loop_index, uv in zip(poly.loop_indices, uvs):
            layer.data[loop_index].uv = uv
    obj = bpy.data.objects.new(part.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def export_glb(path):
    props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    wanted = {
        "filepath": path,
        "export_format": "GLB",
        "use_selection": False,
        "export_apply": False,
        "export_texcoords": True,
        "export_normals": True,
        "export_materials": "EXPORT",
        "export_cameras": False,
        "export_lights": False,
        "export_yup": True,
        "export_extras": True,
        "export_animations": False,
        "export_image_format": "AUTO",
    }
    kwargs = dict((k, v) for k, v in wanted.items() if k in props)
    bpy.ops.export_scene.gltf(**kwargs)


def render_preview(path):
    scene = bpy.context.scene
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = path
    scene.render.film_transparent = False

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.55, 0.68, 0.82, 1.0)
    bg.inputs[1].default_value = 1.1

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 38
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = to_blender((26.0, 14.0, 19.0))     # room frame: east/south/up
    target = to_blender((7.8, 2.4, 5.0))
    cam.rotation_euler = (target - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    sun_data = bpy.data.lights.new("PreviewSun", type="SUN")
    sun_data.energy = 4.0
    sun_data.angle = 0.25
    sun = bpy.data.objects.new("PreviewSun", sun_data)
    scene.collection.objects.link(sun)
    sun.location = to_blender((6.0, 14.0, 6.0))
    sun.rotation_euler = Vector((0.35, 0.45, -0.95)).to_track_quat("-Z", "Y").to_euler()

    errors = []
    for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"):
        try:
            scene.render.engine = engine
        except Exception as exc:
            errors.append("%s: %s" % (engine, exc))
            continue
        if engine == "CYCLES":
            scene.cycles.samples = 24
            scene.cycles.device = "CPU"
        try:
            bpy.ops.render.render(write_still=True)
            return True, engine, errors
        except Exception as exc:
            errors.append("%s: %s" % (engine, exc))
    return False, None, errors


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tmp = tempfile.mkdtemp(prefix="loft-shell-")
    materials = build_materials(tmp)

    parts = []
    north = Part("Cozy_N")
    build_north(north)
    parts.append(north)
    south = Part("Cozy_S")
    build_south(south)
    parts.append(south)
    east = Part("Cozy_E")
    build_east(east)
    parts.append(east)
    west = Part("Cozy_W")
    build_west(west)
    parts.append(west)
    roof = Part("Cozy_Roof")
    build_roof(roof)
    parts.append(roof)

    cutaway = {"Cozy_N": "north", "Cozy_S": "south", "Cozy_E": "east", "Cozy_W": "west", "Cozy_Roof": "roof"}
    for part in parts:
        obj = make_object(part, materials)
        obj["taCutaway"] = cutaway[part.name]

    export_glb(OUT_GLB)
    tris = sum(len(p.faces) * 2 for p in parts)
    print("[loft] exported %s (%d boxes, %d triangles)" % (OUT_GLB, sum(len(p.faces) for p in parts), tris))

    ok, engine, errors = render_preview(OUT_PNG)
    if ok:
        print("[loft] preview rendered with %s -> %s" % (engine, OUT_PNG))
    else:
        print("[loft] preview skipped: %s" % errors)


if __name__ == "__main__":
    main()
