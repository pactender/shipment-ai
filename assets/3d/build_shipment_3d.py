"""
Shipment AI — Procedural 3D Asset Pipeline (Blender 5.3+)
Models original sculptural naval / glass-box instruments inspired by Swiss
precision drafting tools and high-contrast studio motion design.
Strictly follows brand palette:
  ink #171426, paper #f6f3ea, navy #24235a, blue #3f7ee8,
  purple #8a3db8, teal #3bb0c4. Zero amber. Zero characters/trademarks.

Outputs:
  - assets/3d/shipment-vessel.blend
  - assets/3d/token-monolith.blend
  - web/public/models/shipment-vessel.glb
  - web/public/models/token-monolith.glb
  - web/public/assets/vessel-hero-dark.png   (Cycles studio render, transparent RGBA)
  - web/public/assets/vessel-hero-light.png  (Cycles studio render, transparent RGBA)
  - web/public/assets/token-hero-dark.png    (Cycles studio render, transparent RGBA)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_BLEND = os.path.join(REPO, "assets", "3d")
OUT_GLB = os.path.join(REPO, "web", "public", "models")
OUT_IMG = os.path.join(REPO, "web", "public", "assets")
os.makedirs(OUT_BLEND, exist_ok=True)
os.makedirs(OUT_GLB, exist_ok=True)
os.makedirs(OUT_IMG, exist_ok=True)


def hex_to_linear(h: str, a: float = 1.0):
    h = h.lstrip("#")
    r, g, b = [int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]

    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (s2l(r), s2l(g), s2l(b), a)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    return scene


def make_mat(name, base_hex, metallic=0.0, roughness=0.35, emission_hex=None, emission_strength=0.0, alpha=1.0, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_to_linear(base_hex)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.65
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission_hex and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_group(name, parent=None):
    empty = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(empty)
    if parent:
        empty.parent = parent
    return empty


def link_obj(name, mesh, mat, parent=None, smooth=False):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    return obj


def add_bevel(obj, width=0.015, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(28)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def create_hull(parent, mat_navy, mat_ink, mat_chrome):
    """Sculptural faceted research catamaran/monohull with stepped deck & prow blade."""
    bm = bmesh.new()
    # Profile cross-sections along Y (stern = -2.2, bow = +2.3)
    sections = [
        # (y, half_beam_bottom, half_beam_chine, half_beam_deck, z_keel, z_chine, z_deck)
        (-2.05, 0.24, 0.48, 0.44, -0.24, 0.04, 0.24),
        (-1.25, 0.34, 0.66, 0.60, -0.32, 0.02, 0.29),
        (-0.20, 0.38, 0.72, 0.66, -0.36, 0.01, 0.32),
        (0.95,  0.26, 0.56, 0.50, -0.31, 0.06, 0.36),
        (1.80,  0.10, 0.25, 0.20, -0.20, 0.14, 0.43),
        (2.38,  0.012, 0.025, 0.018, 0.02, 0.28, 0.50),
    ]
    rings = []
    for y, bb, bc, bd, zk, zc, zd in sections:
        pts = [
            Vector((0.0, y, zk)),
            Vector((bb, y, zk + 0.08)),
            Vector((bc, y, zc)),
            Vector((bd, y, zd)),
            Vector((-bd, y, zd)),
            Vector((-bc, y, zc)),
            Vector((-bb, y, zk + 0.08)),
        ]
        rings.append([bm.verts.new(p) for p in pts])

    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new([r0[j], r1[j], r1[k], r0[k]])

    # Close stern and bow
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Hull_Body_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    hull = link_obj("Hull_Body", mesh, mat_navy, parent)
    add_bevel(hull, width=0.016, segments=2)

    # Recessed machined side strakes (port & starboard)
    for side in (-1, 1):
        bm_s = bmesh.new()
        bmesh.ops.create_cube(bm_s, size=1.0)
        m = Matrix.Translation((side * 0.58, -0.08, 0.19)) @ Matrix.Diagonal((0.045, 2.55, 0.055, 1.0))
        bmesh.ops.transform(bm_s, matrix=m, verts=bm_s.verts)
        ms = bpy.data.meshes.new(f"Strake_{side}")
        bm_s.to_mesh(ms)
        bm_s.free()
        st = link_obj(f"Hull_Strake_{'R' if side > 0 else 'L'}", ms, mat_chrome, parent)
        add_bevel(st, width=0.008, segments=2)

    # Lower hydrodynamic keel fin
    bm_k = bmesh.new()
    verts_k = [
        bm_k.verts.new((-0.032, -1.55, -0.26)),
        bm_k.verts.new((0.032, -1.55, -0.26)),
        bm_k.verts.new((0.032, 0.65, -0.28)),
        bm_k.verts.new((-0.032, 0.65, -0.28)),
        bm_k.verts.new((-0.018, -1.20, -0.78)),
        bm_k.verts.new((0.018, -1.20, -0.78)),
        bm_k.verts.new((0.018, 0.25, -0.68)),
        bm_k.verts.new((-0.018, 0.25, -0.68)),
    ]
    faces_k = [
        (0, 1, 2, 3), (7, 6, 5, 4),
        (0, 4, 5, 1), (1, 5, 6, 2),
        (2, 6, 7, 3), (3, 7, 4, 0),
    ]
    for f in faces_k:
        bm_k.faces.new([verts_k[i] for i in f])
    bmesh.ops.recalc_face_normals(bm_k, faces=bm_k.faces)
    mk = bpy.data.meshes.new("Keel_Fin_Mesh")
    bm_k.to_mesh(mk)
    bm_k.free()
    keel = link_obj("Hull_Keel", mk, mat_ink, parent)
    add_bevel(keel, width=0.008, segments=2)

    # Raised aft bridge housing block
    bm_b = bmesh.new()
    bmesh.ops.create_cube(bm_b, size=1.0)
    bmesh.ops.transform(
        bm_b,
        matrix=Matrix.Translation((0.0, -1.18, 0.41)) @ Matrix.Diagonal((0.76, 0.92, 0.22, 1.0)),
        verts=bm_b.verts,
    )
    mb = bpy.data.meshes.new("Bridge_Mesh")
    bm_b.to_mesh(mb)
    bm_b.free()
    bridge = link_obj("Deck_Bridge", mb, mat_ink, parent)
    add_bevel(bridge, width=0.018, segments=2)

    # Bow datum spear (subtle architectural needle extending forward)
    bm_p = bmesh.new()
    bmesh.ops.create_cone(
        bm_p,
        cap_ends=True,
        cap_tris=False,
        segments=6,
        radius1=0.026,
        radius2=0.004,
        depth=1.05,
        matrix=Matrix.Translation((0.0, 2.75, 0.50)) @ Matrix.Rotation(math.radians(-90), 4, "X"),
    )
    mp = bpy.data.meshes.new("Bowsprit_Mesh")
    bm_p.to_mesh(mp)
    bm_p.free()
    link_obj("Hull_Bowsprit", mp, mat_chrome, parent)


def create_extruded_sail(name, pts_2d, thickness, x_offset, mat, parent, rot_z_deg=0.0):
    """Create a crisp tapered beveled wing sail standing in YZ plane."""
    bm = bmesh.new()
    front = [bm.verts.new((thickness / 2, y, z)) for (y, z) in pts_2d]
    back = [bm.verts.new((-thickness / 2, y, z)) for (y, z) in pts_2d]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(pts_2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([front[i], back[i], back[j], front[j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = link_obj(name, mesh, mat, parent)
    obj.location = (x_offset, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
    add_bevel(obj, width=0.009, segments=2)
    return obj


def create_sails_and_core(parent, mat_navy, mat_ink, mat_chrome, mat_teal, mat_purple, mat_glass, mat_teal_emit, mat_purple_emit):
    # Central machined mast spine
    bm_m = bmesh.new()
    bmesh.ops.create_cube(bm_m, size=1.0)
    bmesh.ops.transform(
        bm_m,
        matrix=Matrix.Translation((0.0, 0.06, 1.56)) @ Matrix.Diagonal((0.075, 0.11, 2.52, 1.0)),
        verts=bm_m.verts,
    )
    mm = bpy.data.meshes.new("Mast_Mesh")
    bm_m.to_mesh(mm)
    bm_m.free()
    mast = link_obj("Mast_Spine", mm, mat_ink, parent)
    add_bevel(mast, width=0.01, segments=2)

    # Masthead precision beacon & cross-spar
    bm_s = bmesh.new()
    bmesh.ops.create_cube(bm_s, size=1.0)
    bmesh.ops.transform(
        bm_s,
        matrix=Matrix.Translation((0.0, 0.06, 2.26)) @ Matrix.Diagonal((0.92, 0.04, 0.04, 1.0)),
        verts=bm_s.verts,
    )
    ms = bpy.data.meshes.new("Spar_Mesh")
    bm_s.to_mesh(ms)
    bm_s.free()
    spar = link_obj("Mast_Spar", ms, mat_chrome, parent)
    add_bevel(spar, width=0.006, segments=2)

    bm_bc = bmesh.new()
    bmesh.ops.create_icosphere(bm_bc, subdivisions=2, radius=0.075, matrix=Matrix.Translation((0.0, 0.06, 2.86)))
    mbc = bpy.data.meshes.new("Beacon_Mesh")
    bm_bc.to_mesh(mbc)
    bm_bc.free()
    link_obj("Mast_Beacon", mbc, mat_teal_emit, parent, smooth=True)

    # Primary swept TEAL fore sail (echoing Shipment AI crest silhouette)
    teal_pts = [
        (0.16, 0.56),
        (1.62, 0.62),
        (0.76, 1.72),
        (0.16, 2.66),
    ]
    create_extruded_sail("Sail_Teal", teal_pts, 0.048, -0.09, mat_teal, parent, rot_z_deg=6.0)

    # Horizontal precision sail louver ribs (catching crisp rim highlights)
    for idx, z in enumerate([0.92, 1.24, 1.56, 1.88]):
        len_y = 1.22 - idx * 0.24
        y_center = 0.22 + len_y * 0.48
        bm_r = bmesh.new()
        bmesh.ops.create_cube(bm_r, size=1.0)
        bmesh.ops.transform(
            bm_r,
            matrix=Matrix.Translation((-0.095, y_center, z)) @ Matrix.Diagonal((0.088, len_y, 0.022, 1.0)),
            verts=bm_r.verts,
        )
        mr = bpy.data.meshes.new(f"Sail_Rib_{idx}")
        bm_r.to_mesh(mr)
        bm_r.free()
        rib = link_obj(f"Sail_Teal_Rib_{idx}", mr, mat_chrome, parent)
        rib.rotation_euler = (0.0, 0.0, math.radians(6.0))

    # Secondary swept PURPLE aft sail (counter-angled architectural blade)
    purple_pts = [
        (-0.08, 0.58),
        (-0.08, 2.26),
        (-0.98, 1.38),
        (-1.26, 0.58),
    ]
    create_extruded_sail("Sail_Purple", purple_pts, 0.046, 0.11, mat_purple, parent, rot_z_deg=-7.0)

    # Subtle glowing edge spine along purple sail leading edge
    bm_pe = bmesh.new()
    bmesh.ops.create_cube(bm_pe, size=1.0)
    bmesh.ops.transform(
        bm_pe,
        matrix=Matrix.Translation((0.11, -0.08, 1.42)) @ Matrix.Diagonal((0.02, 0.02, 1.62, 1.0)),
        verts=bm_pe.verts,
    )
    mpe = bpy.data.meshes.new("Purple_Edge_Mesh")
    bm_pe.to_mesh(mpe)
    bm_pe.free()
    link_obj("Sail_Purple_Spine", mpe, mat_purple_emit, parent)

    # Translucent smoked glass dorsal blade
    glass_pts = [
        (0.02, 0.62),
        (1.04, 0.68),
        (0.32, 2.02),
    ]
    create_extruded_sail("Sail_Glass", glass_pts, 0.024, 0.24, mat_glass, parent, rot_z_deg=-10.0)

    # Exposed midships "Glass Box" Probability Core
    core_grp = make_group("Core_Group", parent)
    core_grp.location = (0.0, 0.36, 0.58)
    # Hollow corner frame bars around core
    s = 0.24
    r = 0.014
    for sx in (-s, s):
        for sy in (-s, s):
            bm_f = bmesh.new()
            bmesh.ops.create_cube(bm_f, size=1.0)
            bmesh.ops.transform(
                bm_f,
                matrix=Matrix.Translation((sx, sy, 0.0)) @ Matrix.Diagonal((r * 2, r * 2, s * 2 + r * 2, 1.0)),
                verts=bm_f.verts,
            )
            mf = bpy.data.meshes.new("CoreBarZ")
            bm_f.to_mesh(mf)
            bm_f.free()
            link_obj("Core_Frame_Z", mf, mat_chrome, core_grp)
    for sx in (-s, s):
        for sz in (-s, s):
            bm_f = bmesh.new()
            bmesh.ops.create_cube(bm_f, size=1.0)
            bmesh.ops.transform(
                bm_f,
                matrix=Matrix.Translation((sx, 0.0, sz)) @ Matrix.Diagonal((r * 2, s * 2 + r * 2, r * 2, 1.0)),
                verts=bm_f.verts,
            )
            mf = bpy.data.meshes.new("CoreBarY")
            bm_f.to_mesh(mf)
            bm_f.free()
            link_obj("Core_Frame_Y", mf, mat_chrome, core_grp)
    for sy in (-s, s):
        for sz in (-s, s):
            bm_f = bmesh.new()
            bmesh.ops.create_cube(bm_f, size=1.0)
            bmesh.ops.transform(
                bm_f,
                matrix=Matrix.Translation((0.0, sy, sz)) @ Matrix.Diagonal((s * 2 + r * 2, r * 2, r * 2, 1.0)),
                verts=bm_f.verts,
            )
            mf = bpy.data.meshes.new("CoreBarX")
            bm_f.to_mesh(mf)
            bm_f.free()
            link_obj("Core_Frame_X", mf, mat_chrome, core_grp)

    # Faceted emissive octahedron kernel inside the Glass Box
    bm_oct = bmesh.new()
    bmesh.ops.create_cone(bm_oct, cap_ends=True, cap_tris=True, segments=4, radius1=0.145, radius2=0.0, depth=0.17, matrix=Matrix.Translation((0, 0, 0.085)))
    bm_oct2 = bmesh.new()
    bmesh.ops.create_cone(bm_oct2, cap_ends=True, cap_tris=True, segments=4, radius1=0.145, radius2=0.0, depth=0.17, matrix=Matrix.Translation((0, 0, -0.085)) @ Matrix.Rotation(math.pi, 4, "X"))
    for v in bm_oct2.verts:
        pass
    mo1 = bpy.data.meshes.new("Kernel_Top")
    bm_oct.to_mesh(mo1)
    bm_oct.free()
    link_obj("Core_Kernel_Top", mo1, mat_teal_emit, core_grp)
    mo2 = bpy.data.meshes.new("Kernel_Bot")
    bm_oct2.to_mesh(mo2)
    bm_oct2.free()
    link_obj("Core_Kernel_Bot", mo2, mat_purple_emit, core_grp)


def create_calibrated_ring(name, radius, width, thickness, num_ticks, mat_ring, mat_tick, mat_accent, parent, arc_frac=1.0):
    """Precision 3D technical ruler ring with raised radial graduation ticks."""
    grp = make_group(name, parent)
    segs = max(24, int(96 * arc_frac))
    bm = bmesh.new()
    max_ang = math.pi * 2 * arc_frac
    rings_v = []
    for i in range(segs + (0 if arc_frac >= 0.999 else 1)):
        ang = (i / segs) * max_ang
        ca, sa = math.cos(ang), math.sin(ang)
        r_in = radius - width / 2
        r_out = radius + width / 2
        hz = thickness / 2
        rings_v.append([
            bm.verts.new((r_in * ca, r_in * sa, -hz)),
            bm.verts.new((r_out * ca, r_out * sa, -hz)),
            bm.verts.new((r_out * ca, r_out * sa, hz)),
            bm.verts.new((r_in * ca, r_in * sa, hz)),
        ])
    count = len(rings_v)
    loop_n = count if arc_frac >= 0.999 else count - 1
    for i in range(loop_n):
        a = rings_v[i]
        b = rings_v[(i + 1) % count]
        for j in range(4):
            k = (j + 1) % 4
            bm.faces.new([a[j], b[j], b[k], a[k]])
    if arc_frac < 0.999:
        bm.faces.new(list(reversed(rings_v[0])))
        bm.faces.new(rings_v[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Band")
    bm.to_mesh(mesh)
    bm.free()
    link_obj(name + "_Band", mesh, mat_ring, grp)

    # Raised radial graduation ticks (inspired by technical drafting scales)
    bm_t = bmesh.new()
    bm_a = bmesh.new()
    for t in range(num_ticks + (0 if arc_frac >= 0.999 else 1)):
        ang = (t / num_ticks) * max_ang
        is_major = t % 12 == 0
        is_med = t % 4 == 0
        tick_len = 0.19 if is_major else (0.11 if is_med else 0.06)
        tick_w = 0.022 if is_major else 0.012
        r_pos = radius + width / 2 + tick_len / 2 - 0.005
        mat_xform = (
            Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((r_pos, 0.0, thickness * 0.55))
            @ Matrix.Diagonal((tick_len, tick_w, thickness * 1.1, 1.0))
        )
        target = bm_a if is_major else bm_t
        res = bmesh.ops.create_cube(target, size=1.0)
        bmesh.ops.transform(target, matrix=mat_xform, verts=res["verts"])

    mt = bpy.data.meshes.new(name + "_Ticks")
    bm_t.to_mesh(mt)
    bm_t.free()
    link_obj(name + "_Ticks", mt, mat_tick, grp)

    ma = bpy.data.meshes.new(name + "_MajorTicks")
    bm_a.to_mesh(ma)
    bm_a.free()
    link_obj(name + "_MajorTicks", ma, mat_accent, grp)
    return grp


def create_node_cube(name, pos, size, rot_deg, mat_frame, mat_emit, parent):
    """Beveled hollow dark-metal token node cube with recessed glowing inner core."""
    grp = make_group(name, parent)
    grp.location = pos
    grp.rotation_euler = tuple(math.radians(a) for a in rot_deg)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=size)
    m = bpy.data.meshes.new(name + "_Outer")
    bm.to_mesh(m)
    bm.free()
    outer = link_obj(name + "_Outer", m, mat_frame, grp)
    add_bevel(outer, width=size * 0.14, segments=2)

    # Inset glowing core faces protruding cleanly on all 3 axes (hollow node-cube look)
    for diag in ((1.03, 0.54, 0.54, 1.0), (0.54, 1.03, 0.54, 1.0), (0.54, 0.54, 1.03, 1.0)):
        bm2 = bmesh.new()
        bmesh.ops.create_cube(bm2, size=size)
        bmesh.ops.transform(bm2, matrix=Matrix.Diagonal(diag), verts=bm2.verts)
        m2 = bpy.data.meshes.new(name + "_Inner")
        bm2.to_mesh(m2)
        bm2.free()
        link_obj(name + "_Inner", m2, mat_emit, grp)
    return grp


def create_spline_branch(name, pts, radius, mat_cable, mat_frame, mat_emit, parent):
    """Smooth 3D probability trajectory curve studded with beveled node cubes."""
    curve_data = bpy.data.curves.new(name=name + "_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 5
    spline = curve_data.splines.new(type="NURBS")
    spline.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        spline.points[i].co = (p[0], p[1], p[2], 1.0)
    spline.use_endpoint_u = True
    spline.resolution_u = 20
    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_cable)
    obj.parent = parent

    # Place beveled node cubes at key branch knots
    for idx, p in enumerate(pts[1:], start=1):
        sz = 0.15 if idx == len(pts) - 1 else 0.105
        create_node_cube(
            f"{name}_Node_{idx}",
            p,
            sz,
            (18 * idx, 32 * idx, 14 * idx),
            mat_frame,
            mat_emit,
            parent,
        )


def build_vessel_scene():
    scene = reset_scene()

    # Strict Shipment AI brand palette (zero amber!)
    mat_navy = make_mat("Anodized_Navy", "#1d1b49", metallic=0.84, roughness=0.28, coat=0.35)
    mat_ink = make_mat("Obsidian_Ink", "#141122", metallic=0.72, roughness=0.32, coat=0.25)
    mat_chrome = make_mat("Brushed_PaperMetal", "#d9d4e3", metallic=0.94, roughness=0.20)
    mat_teal = make_mat("Satin_Teal", "#2aa5ba", metallic=0.66, roughness=0.24, coat=0.4)
    mat_purple = make_mat("Satin_Purple", "#7d35ab", metallic=0.70, roughness=0.23, coat=0.4)
    mat_blue = make_mat("Signal_Blue", "#3f7ee8", metallic=0.55, roughness=0.25)
    mat_glass = make_mat("Smoked_Acrylic", "#4a5375", metallic=0.05, roughness=0.12, alpha=0.38)
    mat_teal_emit = make_mat("Emit_Teal", "#3bb0c4", metallic=0.0, roughness=0.18, emission_hex="#3bb0c4", emission_strength=3.6)
    mat_purple_emit = make_mat("Emit_Purple", "#a65be0", metallic=0.0, roughness=0.18, emission_hex="#b67ce0", emission_strength=3.2)
    mat_blue_emit = make_mat("Emit_Blue", "#3f7ee8", metallic=0.0, roughness=0.18, emission_hex="#6fa3f2", emission_strength=3.0)

    root = make_group("ShipmentVessel_Root")
    vessel = make_group("Vessel_Body", root)
    create_hull(vessel, mat_navy, mat_ink, mat_chrome)
    create_sails_and_core(vessel, mat_navy, mat_ink, mat_chrome, mat_teal, mat_purple, mat_glass, mat_teal_emit, mat_purple_emit)

    # Slight heroic nautical pitch/roll
    vessel.rotation_euler = (math.radians(5), math.radians(-8), math.radians(18))

    # Precision calibrated ruler rings around the vessel
    gimbal_outer = create_calibrated_ring(
        "Gimbal_Outer", radius=2.72, width=0.10, thickness=0.028, num_ticks=48,
        mat_ring=mat_ink, mat_tick=mat_chrome, mat_accent=mat_teal_emit, parent=root, arc_frac=1.0,
    )
    gimbal_outer.location = (0.0, 0.1, 0.85)
    gimbal_outer.rotation_euler = (math.radians(74), math.radians(18), math.radians(-14))

    gimbal_inner = create_calibrated_ring(
        "Gimbal_Inner", radius=1.98, width=0.065, thickness=0.024, num_ticks=32,
        mat_ring=mat_navy, mat_tick=mat_teal, mat_accent=mat_purple_emit, parent=root, arc_frac=0.72,
    )
    gimbal_inner.location = (0.0, 0.1, 0.85)
    gimbal_inner.rotation_euler = (math.radians(-62), math.radians(-26), math.radians(32))

    # Floating branching probability spline cables & beveled token node cubes
    splines = make_group("Spline_Network", root)
    create_spline_branch(
        "Branch_Teal",
        [(0.0, 0.06, 2.86), (-0.82, 0.85, 2.48), (-1.78, 1.48, 1.88), (-2.38, 0.85, 1.15)],
        0.02, mat_teal, mat_ink, mat_teal_emit, splines,
    )
    create_spline_branch(
        "Branch_Purple",
        [(0.12, -0.08, 1.88), (0.98, -0.78, 1.82), (1.88, -1.25, 1.38), (2.36, -0.35, 0.62)],
        0.02, mat_purple, mat_ink, mat_purple_emit, splines,
    )
    create_spline_branch(
        "Branch_Blue",
        [(0.0, 0.36, 0.58), (1.08, 1.24, 0.25), (1.96, 1.62, -0.14), (2.68, 1.12, 0.28)],
        0.017, mat_blue, mat_ink, mat_blue_emit, splines,
    )

    # Subtle kinetic wake shards (clean faceted architectural plates)
    shards = make_group("Wake_Shards", root)
    shard_specs = [
        ((-1.25, -2.1, 0.42), (0.42, 0.018, 0.14), (16, -24, 34), mat_chrome),
        ((-1.62, -2.45, 0.12), (0.28, 0.015, 0.10), (-12, 18, 42), mat_teal),
        ((1.32, -2.05, 0.82), (0.36, 0.016, 0.12), (22, 14, -28), mat_purple),
        ((1.72, -1.8, -0.18), (0.24, 0.015, 0.09), (-18, -12, -36), mat_chrome),
        ((-0.55, -2.65, 0.96), (0.22, 0.014, 0.08), (14, 32, 12), mat_navy),
    ]
    for idx, (loc, scale, rot, mat) in enumerate(shard_specs):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.transform(bm, matrix=Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0)), verts=bm.verts)
        ms = bpy.data.meshes.new(f"Shard_{idx}")
        bm.to_mesh(ms)
        bm.free()
        sh = link_obj(f"Wake_Shard_{idx}", ms, mat, shards)
        sh.location = loc
        sh.rotation_euler = tuple(math.radians(a) for a in rot)

    # Save editable .blend (ready for Substance 3D Painter or further Blender editing)
    blend_path = os.path.join(OUT_BLEND, "shipment-vessel.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # Export clean GLB for real-time Three.js WebGL stage
    bpy.ops.object.select_all(action="SELECT")
    glb_path = os.path.join(OUT_GLB, "shipment-vessel.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {glb_path} ({os.path.getsize(glb_path)} bytes)")

    # Setup crisp macro rim-lit studio camera & lighting for Cycles fallback stills
    setup_studio_and_render(scene, os.path.join(OUT_IMG, "vessel-hero-dark.png"), target=Vector((0.0, 0.05, 0.92)), dist=9.8, dark_mode=True)
    setup_studio_and_render(scene, os.path.join(OUT_IMG, "vessel-hero-light.png"), target=Vector((0.0, 0.05, 0.92)), dist=9.8, dark_mode=False)


def build_monolith_scene():
    """Companion asset: Exploded 3x3 Glass-Box Token Lattice + calibrated axis ruler."""
    scene = reset_scene()
    mat_ink = make_mat("Mono_Ink", "#171426", metallic=0.80, roughness=0.25, coat=0.35)
    mat_navy = make_mat("Mono_Navy", "#24235a", metallic=0.82, roughness=0.28, coat=0.3)
    mat_chrome = make_mat("Mono_Chrome", "#dad6e4", metallic=0.95, roughness=0.18)
    mat_teal_emit = make_mat("Mono_Teal", "#3bb0c4", emission_hex="#3bb0c4", emission_strength=3.6)
    mat_purple_emit = make_mat("Mono_Purple", "#a65be0", emission_hex="#b67ce0", emission_strength=3.2)
    mat_blue_emit = make_mat("Mono_Blue", "#3f7ee8", emission_hex="#6fa3f2", emission_strength=3.0)

    root = make_group("TokenLattice_Root")
    for ix in (-1, 0, 1):
        for iz in (-1, 0, 1):
            spread = 0.56 if (ix != 0 or iz != 0) else 0.0
            y_off = (ix * 0.18 - iz * 0.14) * 1.4
            emit = mat_teal_emit if (ix + iz) % 3 == 0 else (mat_purple_emit if (ix + iz) % 3 == 1 else mat_blue_emit)
            frame = mat_ink if (ix + iz) % 2 == 0 else mat_navy
            create_node_cube(
                f"Token_{ix}_{iz}",
                (ix * spread, y_off, iz * spread),
                0.38 if (ix == 0 and iz == 0) else 0.30,
                (14 * ix, 22 * iz, 10 * (ix - iz)),
                frame,
                emit,
                root,
            )

    # Vertical calibration ruler passing behind lattice
    bm_r = bmesh.new()
    bmesh.ops.create_cube(bm_r, size=1.0)
    bmesh.ops.transform(bm_r, matrix=Matrix.Translation((0.95, 0.0, 0.0)) @ Matrix.Diagonal((0.05, 0.025, 2.35, 1.0)), verts=bm_r.verts)
    mr = bpy.data.meshes.new("Ruler_Bar")
    bm_r.to_mesh(mr)
    bm_r.free()
    link_obj("Calibration_Ruler", mr, mat_chrome, root)
    for k in range(17):
        z = -1.04 + k * 0.13
        len_x = 0.18 if k % 4 == 0 else 0.09
        bm_t = bmesh.new()
        bmesh.ops.create_cube(bm_t, size=1.0)
        bmesh.ops.transform(bm_t, matrix=Matrix.Translation((0.95 - len_x / 2, 0.0, z)) @ Matrix.Diagonal((len_x, 0.032, 0.015, 1.0)), verts=bm_t.verts)
        mt = bpy.data.meshes.new(f"Tick_{k}")
        bm_t.to_mesh(mt)
        bm_t.free()
        link_obj(f"Ruler_Tick_{k}", mt, mat_teal_emit if k % 8 == 0 else mat_chrome, root)

    blend_path = os.path.join(OUT_BLEND, "token-monolith.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.object.select_all(action="SELECT")
    glb_path = os.path.join(OUT_GLB, "token-monolith.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {glb_path} ({os.path.getsize(glb_path)} bytes)")
    setup_studio_and_render(scene, os.path.join(OUT_IMG, "token-hero-dark.png"), target=Vector((0.12, 0.0, 0.0)), dist=5.4, dark_mode=True, res=(1000, 1000))


def setup_studio_and_render(scene, filepath, target, dist, dark_mode=True, res=(1280, 960)):
    # Remove prior lights/cameras
    for obj in list(bpy.data.objects):
        if obj.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(obj, do_unlink=True)

    # Camera framed heroically at 3/4 nautical angle with generous breathing room
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 40
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = target + Vector((dist * 0.74, -dist * 0.64, dist * 0.28))
    cam_obj.location = cam_pos
    direction = target - cam_pos
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    # 3-point macro rim lighting (teal key rim, purple kicker, crisp cool fill)
    def add_area(name, loc, energy, size, hex_col):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = hex_to_linear(hex_col)[:3]
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (target - lo.location).to_track_quat("-Z", "Y").to_euler()

    if dark_mode:
        add_area("Rim_Teal", target + Vector((-4.6, 2.8, 3.4)), 420, 2.4, "#4fd4e8")
        add_area("Rim_Purple", target + Vector((4.8, 2.2, 2.2)), 360, 2.6, "#b67ce0")
        add_area("Key_Paper", target + Vector((2.6, -4.8, 4.2)), 260, 3.5, "#f6f3ea")
        add_area("Fill_Blue", target + Vector((-3.2, -3.6, -1.2)), 110, 4.0, "#6fa3f2")
    else:
        add_area("Key_Paper", target + Vector((3.4, -4.8, 4.6)), 480, 4.2, "#ffffff")
        add_area("Rim_Teal", target + Vector((-4.6, 2.8, 3.4)), 280, 3.0, "#3bb0c4")
        add_area("Rim_Purple", target + Vector((4.8, 2.2, 2.4)), 220, 3.0, "#9b59d0")
        add_area("Fill_Paper", target + Vector((-2.6, -4.0, -0.8)), 220, 5.0, "#f6f3ea")

    # World ambient
    world = bpy.data.worlds.new("StudioWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear("#171426" if dark_mode else "#f6f3ea")
        bg.inputs["Strength"].default_value = 0.28 if dark_mode else 0.72
    scene.world = world

    # Render fast crisp transparent studio PNG with EEVEE
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = filepath
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.15
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {filepath}")


if __name__ == "__main__":
    build_vessel_scene()
    build_monolith_scene()
