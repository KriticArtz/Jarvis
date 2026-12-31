import bpy, math, random, sys, os
from mathutils import Vector, Matrix, Euler
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RES = float(argv[0]) if argv else 0.5
FR = argv[1] if len(argv) > 1 else None   # "a,b" frame range, or "s:f1,f2" stills
D = '/tmp/BL/'
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'BLENDER_EEVEE'
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = 1080, 1920, int(RES * 100)
S.render.fps = 30; S.frame_start = 0; S.frame_end = 149
E = S.eevee; E.taa_render_samples = 24; E.use_gtao = True; E.gtao_distance = 1.5; E.use_bloom = True; E.bloom_threshold = 1.2; E.bloom_intensity = 0.03; E.use_soft_shadows = True
E.shadow_cube_size = '1024'; E.shadow_cascade_size = '2048'; E.use_shadow_high_bitdepth = True
S.view_settings.view_transform = 'Filmic'
for lk in ('Filmic - Medium High Contrast', 'Medium High Contrast', 'Filmic - High Contrast', 'High Contrast'):
    try: S.view_settings.look = lk; break
    except Exception: pass
random.seed(4)
# ---------- world ----------
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; nt = W.node_tree; nt.nodes.clear()
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(D + 'sky.hdr')
mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value[2] = math.radians(200)
bg = nt.nodes.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = 0.55; out = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], env.inputs['Vector']); nt.links.new(env.outputs['Color'], bg.inputs['Color']); nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
# sun (warm, low, from behind-right so there is rim light and long shadows)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); S.collection.objects.link(sun)
sun.data.energy = 5.0; sun.data.color = (1.0, 0.78, 0.55); sun.data.angle = math.radians(1.5)
sun.rotation_euler = Euler((math.radians(68), 0, math.radians(150)))
fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'SUN')); S.collection.objects.link(fill)
fill.data.energy = 0.6; fill.data.color = (0.6, 0.72, 1.0); fill.rotation_euler = Euler((math.radians(50), 0, math.radians(-30))); fill.data.use_shadow = False

def mat(name, col, rough=0.6, em=None, ems=0, sss=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (0.4, 0.5, 0.8)
    if em: b.inputs['Emission Color'].default_value = (*em, 1); b.inputs['Emission Strength'].default_value = ems
    return m
SNOW = mat('snow', (0.86, 0.9, 0.97), 0.55, sss=0.15)
# ---------- ground ----------
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0)); g = bpy.context.object
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.subdivide(number_cuts=120); bpy.ops.object.mode_set(mode='OBJECT')
tex = bpy.data.textures.new('n', 'CLOUDS'); tex.noise_scale = 18
dm = g.modifiers.new('d', 'DISPLACE'); dm.texture = tex; dm.strength = 2.2; dm.mid_level = 0.5
for p in g.data.polygons: p.use_smooth = True
g.data.materials.append(SNOW)
# flatten near hero by a vertex weight trick: simple — lower displacement around origin via second plane of snow
bpy.ops.mesh.primitive_circle_add(vertices=64, radius=9, fill_type='TRIFAN', location=(0, 0, 0.02)); pad = bpy.context.object; pad.data.materials.append(SNOW)
# bump on snow
nt2 = SNOW.node_tree; bn = nt2.nodes.new('ShaderNodeBump'); nz = nt2.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 40; bn.inputs['Strength'].default_value = 0.15
nt2.links.new(nz.outputs['Fac'], bn.inputs['Height']); nt2.links.new(bn.outputs['Normal'], nt2.nodes['Principled BSDF'].inputs['Normal'])
# ---------- import helper ----------
def imp(f, loc, scale=1, rotz=0):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=D + f); new = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in new if o.parent is None]
    for r in roots: r.location = loc; r.scale = (scale, scale, scale); r.rotation_euler[2] = rotz
    return new, roots
# big mountain backdrop (procedural, so it can be huge and snowy)
from mathutils import noise
def peakmesh(name, cx, cy, R, H, res=70, seed=0):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=res, y_subdivisions=res, size=2 * R, location=(cx, cy, 0)); o = bpy.context.object; o.name = name
    for v in o.data.vertices:
        x, y = v.co.x, v.co.y; r = math.hypot(x, y) / R
        ridge = 1 - abs(noise.noise(Vector((x * 0.012 + seed, y * 0.012, 0)))) 
        h = H * max(0, 1 - r) ** 1.65 * (0.75 + 0.5 * ridge) + noise.noise(Vector((x * 0.05, y * 0.05, seed))) * 6 * (1 - r)
        v.co.z = h - 4
    for pl in o.data.polygons: pl.use_smooth = False
    return o
mt = peakmesh('main', 25, 520, 260, 300, 46)
MROCK = bpy.data.materials.new('mrock'); MROCK.use_nodes = True; mn = MROCK.node_tree.nodes; ml = MROCK.node_tree.links; pb = mn['Principled BSDF']
geo = mn.new('ShaderNodeNewGeometry'); tco = mn.new('ShaderNodeTexCoord'); sep = mn.new('ShaderNodeSeparateXYZ'); ramp = mn.new('ShaderNodeValToRGB'); nz2 = mn.new('ShaderNodeTexNoise'); add = mn.new('ShaderNodeMath')
nz2.inputs['Scale'].default_value = 0.08; add.operation = 'ADD'; ml.new(tco.outputs['Object'], nz2.inputs['Vector'])
ml.new(geo.outputs['Normal'], sep.inputs[0]); mul = mn.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 1.0; ml.new(sep.outputs['Z'], mul.inputs[0]); ml.new(mul.outputs[0], add.inputs[0]); ml.new(nz2.outputs['Fac'], add.inputs[1]); ml.new(add.outputs[0], ramp.inputs['Fac'])
ramp.color_ramp.elements[0].position = 0.88; ramp.color_ramp.elements[0].color = (0.22, 0.24, 0.3, 1); ramp.color_ramp.elements[1].position = 0.95; ramp.color_ramp.elements[1].color = (0.88, 0.92, 1.0, 1)
ml.new(ramp.outputs['Color'], pb.inputs['Base Color']); pb.inputs['Roughness'].default_value = 0.7
mt.data.materials.append(MROCK); mt.visible_shadow = False
for p in mt.data.polygons: p.use_smooth = False
# side mountains
for k, (x, y, r, h) in enumerate([(-230, 400, 170, 140), (260, 380, 180, 130), (-120, 650, 220, 190)]):
    o = peakmesh('side%d' % k, x, y, r, h, 40, k + 3); o.data.materials.append(MROCK); o.visible_shadow = False
PEAK = Vector((25, 520, 300 * 1.2 - 4))
# trees, rocks, tent
for i in range(46):
    a = random.uniform(0, 2 * math.pi); r = random.uniform(7, 60)
    x, y = math.cos(a) * r, math.sin(a) * r + 10
    if abs(x) < 4 and y < 14: continue
    if -6 < x < 6 and -30 < y < 0: continue  # keep the camera lane clear
    f = random.choice(['snowy-pine-tree.glb', 'tall-snowy-fir-tree.glb', 'snowy-fir-tree.glb'])
    imp(f, (x, y, 0), random.uniform(0.9, 1.6), random.uniform(0, 6.28))
for i in range(18):
    a = random.uniform(0, 6.28); r = random.uniform(3, 25); x, y = math.cos(a) * r, math.sin(a) * r + 4
    if -3 < x < 3 and y < 6: continue
    imp('snowy-rock.glb', (x, y, 0), random.uniform(1, 3), random.uniform(0, 6.28))
tn, _ = imp('survival-camping-tent.glb', (-3.2, 3.5, 0), 2.0, math.radians(30))
for o in tn:
    if o.type == 'MESH':
        for ms in o.material_slots:
            if ms.material and ms.material.use_nodes: ms.material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.95, 0.42, 0.08, 1)
# ---------- hero ----------
new, roots = imp('worker_male.glb', (0.6, 0, 0), 0.425, 0)
arm = [o for o in new if o.type == 'ARMATURE'][0]
COLS = {'Skin': (0.62, 0.38, 0.25), 'Hat': (0.75, 0.06, 0.05), 'Shirt': (0.06, 0.22, 0.65), 'Vest': (0.9, 0.38, 0.06), 'Pants': (0.05, 0.06, 0.09)}
for m in bpy.data.materials:
    if m.name in COLS and m.use_nodes: m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*COLS[m.name], 1)
acts = {a.name.split('|')[1].split('_')[0]: a for a in bpy.data.actions if '|' in a.name}
ad = arm.animation_data or arm.animation_data_create()
for tr in list(ad.nla_tracks): ad.nla_tracks.remove(tr)
ad.action = None
def strip(name, start, end=None, blend=6, scale=1.0, track=None):
    tr = ad.nla_tracks.new(); a = acts[name]; s = tr.strips.new(name, int(start), a); s.scale = scale
    if end: s.action_frame_end = min(a.frame_range[1], a.frame_range[0] + (end - start) / scale)
    s.blend_in = blend; s.extrapolation = 'HOLD_FORWARD'; s.use_animated_influence = False; s.influence = 1.0; return s
b0 = strip('Defeat', 0, blend=0); b0.action_frame_end = 1; b0.extrapolation = 'HOLD'
s0 = strip('Idle', 0, blend=0); s0.repeat = 2
strip('Defeat', 58, blend=5)
strip('Victory', 92, blend=6)
# ---------- goal sign that tips over ----------
WOOD = mat('wood', (0.42, 0.26, 0.14), 0.8); BOARD = mat('board', (0.93, 0.86, 0.7), 0.7); RED = mat('red', (0.75, 0.1, 0.08), 0.5)
bpy.ops.object.empty_add(location=(-1.3, 0.4, 0)); sign = bpy.context.object
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.75)); post = bpy.context.object; post.scale = (0.08, 0.08, 1.5); post.data.materials.append(WOOD); post.parent = sign
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.45)); bd = bpy.context.object; bd.scale = (1.25, 0.08, 0.62); bd.data.materials.append(BOARD); bd.parent = sign
bpy.ops.object.text_add(location=(0, -0.05, 1.47)); tx = bpy.context.object; tx.data.body = '2027\nGOAL'; tx.data.align_x = 'CENTER'; tx.data.align_y = 'CENTER'; tx.data.size = 0.27; tx.data.extrude = 0.01
tx.rotation_euler = (math.radians(90), 0, 0); tx.data.materials.append(RED); tx.parent = sign
try:
    tx.data.font = bpy.data.fonts.load('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf')
except Exception: pass
sign.rotation_euler = (0, 0, math.radians(18))
for f, rx in [(58, 0), (62, -8), (72, -88)]:
    sign.rotation_euler[0] = math.radians(rx); sign.keyframe_insert('rotation_euler', index=0, frame=f)
# ---------- route of glowing camps up the mountain ----------
GOLD = mat('gold', (1, 0.75, 0.3), 0.3, em=(1, 0.7, 0.25), ems=0)
pts = []
dg = bpy.context.evaluated_depsgraph_get()
for i in range(9):
    u = i / 8; rr = 0.7 * (1 - u) + 0.015; ang = math.radians(-90) + math.sin(u * 7) * 0.6
    x, y = 25 + math.cos(ang) * 260 * rr, 520 + math.sin(ang) * 260 * rr
    hit = S.ray_cast(dg, Vector((x, y, 500)), Vector((0, 0, -1)))
    z = hit[1].z if hit[0] else 10
    pts.append(Vector((x, y, z + 3)))
orbs = []
for i, p in enumerate(pts):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=4.5, location=p); o = bpy.context.object; m = GOLD.copy(); o.data.materials.append(m); orbs.append((o, m))
    b = m.node_tree.nodes['Principled BSDF']; f0 = 100 + i * 3
    b.inputs['Emission Strength'].default_value = 0; b.inputs['Emission Strength'].keyframe_insert('default_value', frame=f0)
    b.inputs['Emission Strength'].default_value = 40; b.inputs['Emission Strength'].keyframe_insert('default_value', frame=f0 + 3)
    o.scale = (0.01,) * 3; o.keyframe_insert('scale', frame=f0); o.scale = (1.3,) * 3; o.keyframe_insert('scale', frame=f0 + 3); o.scale = (1,) * 3; o.keyframe_insert('scale', frame=f0 + 6)
# ---------- snowfall ----------
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 4, 9)); em = bpy.context.object; em.hide_render = False
bpy.ops.mesh.primitive_ico_sphere_add(radius=0.025, subdivisions=1, location=(0, 0, -50)); flake = bpy.context.object; flake.data.materials.append(mat('fl', (1, 1, 1), 0.3, em=(1, 1, 1), ems=0.5))
ps = em.modifiers.new('p', 'PARTICLE_SYSTEM').particle_system.settings
ps.count = 2500; ps.frame_start = -200; ps.frame_end = 150; ps.lifetime = 400; ps.normal_factor = 0; ps.effector_weights.gravity = 0.04
ps.render_type = 'OBJECT'; ps.instance_object = flake; ps.particle_size = 1; ps.size_random = 0.6; ps.factor_random = 0.3
em.show_instancer_for_render = False
# ---------- camera (per-frame keys) ----------
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam
cam.data.sensor_width = 36; cam.data.dof.use_dof = True; cam.data.dof.aperture_fstop = 2.2
def sm(x): x = max(0, min(1, x)); return x * x * x * (x * (x * 6 - 15) + 10)
def lerp(a, b, u): return a + (b - a) * u
HERO = Vector((0.6, 0, 1.25))
def shot(f):
    t = f / 30
    if f < 58:   # A: slow dolly in on hero + sign
        u = sm(f / 57); pos = lerp(Vector((-0.6, -7.5, 1.7)), Vector((-0.2, -4.6, 1.45)), u); look = lerp(Vector((-0.2, 0, 1.3)), HERO, u); lens = 40; roll = 0; fd = (look - pos).length
    elif f < 92:  # B: hard cut, low dutch close-up while he slumps
        u = sm((f - 58) / 33); pos = lerp(Vector((-0.6, -2.0, 2.1)), Vector((-0.45, -1.75, 1.95)), u); look = lerp(Vector((0.55, 0, 0.8)), Vector((0.6, 0, 0.55)), u); lens = 28; roll = math.radians(-12); fd = (HERO - pos).length
    else:         # C: whip up from hero to the peak as the camps light up
        u = sm((f - 92) / 50); w = sm((f - 94) / 20)
        pos = lerp(Vector((1.6, -3.4, 0.7)), Vector((2.0, -4.6, 0.55)), u); up = (PEAK - HERO).normalized(); look = lerp(HERO + Vector((0, 0, 0.2)), pos + (up + Vector((0, 0, -0.42))).normalized() * 10, w); lens = lerp(30, 22, w); roll = math.radians(lerp(6, 0, u)); fd = (HERO - pos).length
    # kicks on the cut-ins
    for k0 in (58, 92):
        kf = f - k0
        if 0 <= kf < 7: pos = pos + Vector((0, 0, (1 if kf % 2 == 0 else -1) * 0.04 * (1 - kf / 7)))
    d = (look - pos).normalized(); q = d.to_track_quat('-Z', 'Y'); rq = Matrix.Rotation(roll, 4, 'Z')
    cam.matrix_world = Matrix.Translation(pos) @ q.to_matrix().to_4x4() @ rq
    cam.data.lens = lens; cam.data.dof.focus_distance = fd
for f in range(0, 150):
    S.frame_set(f); shot(f); cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_euler', frame=f)
    cam.data.keyframe_insert('lens', frame=f); cam.data.dof.keyframe_insert('focus_distance', frame=f)
# ---------- compositor grade: desaturate + cool on "dead", warm on the payoff ----------
S.use_nodes = True; ct = S.node_tree; ct.nodes.clear()
rl = ct.nodes.new('CompositorNodeRLayers'); hs = ct.nodes.new('CompositorNodeHueSat'); cb = ct.nodes.new('CompositorNodeColorBalance'); co = ct.nodes.new('CompositorNodeComposite')
lens = ct.nodes.new('CompositorNodeLensdist'); lens.inputs['Dispersion'].default_value = 0.008
ct.links.new(rl.outputs['Image'], hs.inputs['Image']); ct.links.new(hs.outputs['Image'], cb.inputs['Image']); bc = ct.nodes.new('CompositorNodeBrightContrast'); bc.inputs['Contrast'].default_value = 12; ct.links.new(cb.outputs['Image'], bc.inputs['Image']); ct.links.new(bc.outputs['Image'], lens.inputs['Image']); ct.links.new(lens.outputs['Image'], co.inputs['Image'])
cb.correction_method = 'LIFT_GAMMA_GAIN'
for f, sat, gain in [(0, 1.1, (1.04, 1.0, 0.95)), (57, 1.1, (1.04, 1.0, 0.95)), (58, 0.45, (0.9, 0.96, 1.08)), (91, 0.45, (0.9, 0.96, 1.08)), (92, 1.05, (1.0, 1.0, 1.0)), (104, 1.22, (1.08, 1.0, 0.9))]:
    hs.inputs['Saturation'].default_value = sat; hs.inputs['Saturation'].keyframe_insert('default_value', frame=f)
    cb.gain = gain; cb.keyframe_insert('gain', frame=f)
# constant interpolation at the hard cuts
for a in bpy.data.actions:
    for fc in a.fcurves:
        for kp in fc.keyframe_points:
            if a.name.startswith(('cam', 'Shader', 'Compositing', 'NodeTree')) or 'node_tree' in fc.data_path or 'nodes' in fc.data_path: pass
S.render.image_settings.file_format = 'JPEG'; S.render.image_settings.quality = 92
os.makedirs(D + 'fr', exist_ok=True)
if FR and FR.startswith('s:'):
    for f in [int(x) for x in FR[2:].split(',')]:
        S.frame_set(f); S.render.filepath = D + f'st_{f:03d}.jpg'; bpy.ops.render.render(write_still=True)
else:
    a, b = (int(x) for x in FR.split(',')) if FR else (0, 149)
    S.frame_start, S.frame_end = a, b; S.render.filepath = D + 'fr/'; bpy.ops.render.render(animation=True)
