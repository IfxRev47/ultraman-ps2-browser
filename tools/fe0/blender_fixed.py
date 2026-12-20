"""Build a Blender library (.blend) and per-asset GLB files from the exported web JSON."""
import bpy, json, math, os, sys, time
from mathutils import Matrix, Quaternion, Vector
ROOT = os.environ.get('FE0', os.getcwd())
DATA = os.path.join(ROOT, 'web', 'data')
OUTDIR = os.path.join(ROOT, 'blender-fixed')
GLBDIR = os.path.join(OUTDIR, 'glb')
os.makedirs(GLBDIR, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
DO_GLB = 'glb' in ARGS or 'glbrest' in ARGS; GLB_ANIM = 'glb' in ARGS
LIMIT = None
for a in ARGS:
    if a.startswith('limit='): LIMIT = int(a.split('=')[1])

def log(*a):
    print('[blender]', *a); sys.stdout.flush()

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def tex_path(rel):
    return os.path.join(ROOT, *rel.split('/'))

def make_image(rel, cache={}):
    if rel in cache: return cache[rel]
    path = tex_path(rel)
    img = bpy.data.images.load(path, check_existing=True)
    cache[rel] = img
    return img

def xyzw(v):
    return Quaternion((v[3],v[0],v[1],v[2])).normalized()

def build_armature(data):
    arm = bpy.data.armatures.new(data['key']+'_arm')
    ob = bpy.data.objects.new(data['key']+'_rig', arm)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bones = data['bones']
    rest_world = []
    ebs = []
    for i, b in enumerate(bones):
        pos = Vector(b['pos']); q = xyzw(b['rot'])
        M = Matrix.Translation(pos) @ q.to_matrix().to_4x4() @ Matrix.Diagonal(Vector(b['scale']).to_4d())
        W = M if b['parent'] < 0 else rest_world[b['parent']] @ M
        rest_world.append(W)
        eb = arm.edit_bones.new('b%03d' % i)
        eb.head = W.to_translation()
        length = 2.0
        for c in bones:
            if c['parent'] == i:
                length = max(length, (Vector(c['pos'])).length * 0.8)
        eb.tail = eb.head + (W.to_quaternion() @ Vector((0, 1, 0))) * length
        eb.align_roll(W.to_quaternion() @ Vector((0, 0, 1)))
        eb.use_connect = False
        ebs.append(eb)
    for i, b in enumerate(bones):
        if b['parent'] >= 0: ebs[i].parent = ebs[b['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.rotation_euler.x = math.pi/2
    ob.show_in_front=False
    ob.data.display_type='STICK'
    return ob

def build_mesh(data, arm_ob, mat_cache):
    coll = bpy.context.collection
    objs = []
    for g in data['materials']:
        n = len(g['pos']) // 3
        if not n or not g['tri']: continue
        me = bpy.data.meshes.new('%s_m%d' % (data['key'], g['materialId']))
        me.from_pydata([tuple(g['pos'][i*3:i*3+3]) for i in range(n)], [], [tuple(g['tri'][i:i+3]) for i in range(0, len(g['tri']), 3)])
        me.validate()
        if g.get('uv') and len(g['uv']) == n*2:
            uvl = me.uv_layers.new(name='UVMap')
            uvsrc = g['uv']
            flat = []
            for li in me.loops:
                vi = li.vertex_index
                flat += [uvsrc[vi*2], uvsrc[vi*2+1]]
            uvl.data.foreach_set('uv', flat)
        if g.get('col') and len(g['col']) == n and any(c[3] < 255 for c in g['col']):
            attr = me.color_attributes.new(name='Col', type='BYTE_COLOR', domain='CORNER')
            cols = []
            for li in me.loops:
                vi = li.vertex_index
                c = g['col'][vi]; cols += [c[0]/255, c[1]/255, c[2]/255, c[3]/255]
            attr.data.foreach_set('color', cols)
        me.shade_smooth() if False else None
        ob = bpy.data.objects.new(me.name, me)
        coll.objects.link(ob)
        # vertex groups
        vgs = {}
        ib, wt = g.get('ib') or [], g.get('wt') or []
        if ib:
            for i in range(n):
                for k in range(4):
                    w = wt[i][k]
                    if w <= 0: continue
                    bi = ib[i][k]
                    if bi not in vgs: vgs[bi] = ob.vertex_groups.new(name='b%03d' % bi)
                    vgs[bi].add([i], w, 'REPLACE')
        mod = ob.modifiers.new('Armature', 'ARMATURE'); mod.object = arm_ob
        ob.parent = arm_ob
        # material
        key = g.get('texture')
        if key not in mat_cache:
            mat = bpy.data.materials.new('%s_%d_%s' % (data['key'], g['materialId'], (g.get('tex') or {}).get('pom', 'flat')))
            mat.use_nodes = True
            nt = mat.node_tree; bsdf = nt.nodes.get('Principled BSDF')
            bsdf.inputs['Roughness'].default_value = 0.65
            bsdf.inputs['Metallic'].default_value = 0.0
            if key:
                img = make_image(key)
                tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; tn.interpolation = 'Linear'
                tn.location = (-420, 220)
                nt.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
                if any(c[3] < 255 for c in (g.get('col') or [])) and False: pass
                if g.get('type') in (0, 4, 9):
                    try: nt.links.new(tn.outputs['Alpha'], bsdf.inputs['Alpha'])
                    except Exception: pass
                    mat.blend_method = 'HASHED'
            else:
                c = g.get('color') or [200, 200, 200]
                bsdf.inputs['Base Color'].default_value = (c[0]/255, c[1]/255, c[2]/255, 1)
                mat.blend_method = 'OPAQUE'
            if g.get('col') and len(g['col']) == n:
                vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; vc.location = (-420, -60)
                mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1.0; mix.location = (-180, 120)
                if key:
                    nt.links.new(tn.outputs['Color'], mix.inputs[6])
                else:
                    mix.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
                nt.links.new(vc.outputs['Color'], mix.inputs[7])
                nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
            mat_cache[key] = mat
        ob.data.materials.append(mat_cache[key])
        if data['key']=='LEO' and g['materialId']==8:
            ob.name='LEO_nunchaku'
            ob.hide_viewport=True
            ob.hide_render=True
        if data['kind']=='stage' and max(map(abs,g['pos']))>18000:
            ob.hide_viewport=True
            ob.hide_render=True
        objs.append(ob)
    return objs

def build_actions(data, arm_ob):
    bones = data['bones']; nb = len(bones)
    # rest local matrices
    rest_local = []
    for b in bones:
        M = Matrix.Translation(Vector(b['pos'])) @ xyzw(b['rot']).to_matrix().to_4x4() @ Matrix.Diagonal(Vector(b['scale']).to_4d())
        rest_local.append(M)
    rest_inv = [m.inverted() for m in rest_local]
    arm_ob.animation_data_create()
    made = 0
    for clip in data.get('animations') or []:
        act = bpy.data.actions.new('%s_%s' % (data['key'], clip['name']))
        act.use_fake_user = True
        slot = act.slots.new(id_type='OBJECT', name=arm_ob.name)
        arm_ob.animation_data.action = act
        arm_ob.animation_data.action_slot = slot
        for tr in clip['tracks']:
            bi = tr['id']
            if bi >= nb: continue
            times = sorted({k[0] for k in tr['rot']} | {k[0] for k in tr['pos']} | {k[0] for k in tr['scl']})
            if not times: continue
            loc = []; rot = []; scl = []
            for t in times:
                L = rest_local[bi].copy()
                # evaluate channels at t
                q = xyzw(sample_q(tr['rot'], t) or bones[bi]['rot'])
                p = Vector(sample_v(tr['pos'], t) or bones[bi]['pos'])
                s = Vector(sample_v(tr['scl'], t) or bones[bi]['scale'])
                L = Matrix.Translation(p) @ q.to_matrix().to_4x4() @ Matrix.Diagonal(s.to_4d())
                B = rest_inv[bi] @ L
                l, r, sc = B.decompose()
                if rot and r.dot(rot[-1][1])<0:r.negate()
                loc.append((t, l)); rot.append((t, r)); scl.append((t, sc))
            base = 'pose.bones["b%03d"]' % bi
            for path, arr, idx in [('location', loc, 3), ('rotation_quaternion', rot, 4), ('scale', scl, 3)]:
                for k in range(idx):
                    fc = act.fcurve_ensure_for_datablock(arm_ob, base + '.' + path, index=k)
                    fc.keyframe_points.add(len(arr))
                    co = []
                    for (t, v) in arr: co += [t, v[k]]
                    fc.keyframe_points.foreach_set('co', co)
                    for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
                    fc.update()
        made += 1
    arm_ob.animation_data.action = None
    return made

def sample_q(keys, t):
    if not keys: return None
    if t <= keys[0][0]: return keys[0][1:5]
    if t >= keys[-1][0]: return keys[-1][1:5]
    for a, b in zip(keys, keys[1:]):
        if a[0] <= t <= b[0]:
            f = (t-a[0])/((b[0]-a[0]) or 1)
            qa = xyzw(a[1:5]); qb = xyzw(b[1:5])
            q = qa.slerp(qb, f)
            return q.x,q.y,q.z,q.w
    return keys[-1][1:5]

def sample_v(keys, t):
    if not keys: return None
    if t <= keys[0][0]: return keys[0][1:4]
    if t >= keys[-1][0]: return keys[-1][1:4]
    for a, b in zip(keys, keys[1:]):
        if a[0] <= t <= b[0]:
            f = (t-a[0])/((b[0]-a[0]) or 1)
            return tuple(a[i]+(b[i]-a[i])*f for i in (1, 2, 3))
    return keys[-1][1:4]


def add_audio(index):
    import glob
    se = bpy.context.scene.sequence_editor_create()
    strips = se.strips
    if strips is None:
        log('no sequencer API'); return
    frame = 1
    files = sorted(glob.glob(os.path.join(ROOT, 'extracted', 'audio', 'wav', '*.wav')))
    files += sorted(glob.glob(os.path.join(ROOT, 'extracted', 'audio', 'vab', '*.wav')))
    made = 0
    for f in files:
        try:
            st = strips.new_sound(os.path.basename(f), f, 1, frame)
            frame += int(st.frame_final_duration) + 8
            made += 1
        except Exception as ex:
            log('sound skip', f, ex); break
    log('audio strips', made)
def main():
    clear_scene()
    bpy.context.scene.render.fps=60
    bpy.context.scene.frame_start=0
    index = json.load(open(os.path.join(DATA, 'index.json'), encoding='utf-8'))
    mat_cache = {}
    total_actions = 0
    actors = index['actors'][:LIMIT] if LIMIT else index['actors']
    for ai, a in enumerate(actors):
        t0 = time.time()
        data = json.load(open(os.path.join(DATA, *a['data'].split('/')[1:]), encoding='utf-8'))
        arm_ob = build_armature(data)
        objs = build_mesh(data, arm_ob, mat_cache)
        n = build_actions(data, arm_ob)
        total_actions += n
        log('actor', a['key'], 'bones', len(data['bones']), 'meshes', len(objs), 'actions', n, 'in', round(time.time()-t0, 1), 's')
        if DO_GLB:  # export at origin
            for ob in bpy.context.selected_objects: ob.select_set(False)
            arm_ob.select_set(True)
            for o in objs:
                if not o.hide_viewport:o.select_set(True)
            bpy.context.view_layer.objects.active = arm_ob
            bpy.ops.export_scene.gltf(filepath=os.path.join(GLBDIR, a['key']+'.glb'), export_format='GLB', use_selection=True, export_animation_mode='ACTIONS', export_animations=GLB_ANIM, export_skins=True, export_yup=True, export_apply=False)
            log('glb', a['key'], os.path.getsize(os.path.join(GLBDIR, a['key']+'.glb')))
        arm_ob.location = ((ai%5)*275,(ai//5)*350,0)
    for si, s in enumerate(index['stages']):
        data = json.load(open(os.path.join(DATA, *s['data'].split('/')[1:]), encoding='utf-8'))
        arm_ob = build_armature(data)
        objs = build_mesh(data, arm_ob, mat_cache)
        log('stage', s['key'], 'meshes', len(objs))
        if DO_GLB:  # export at origin
            for ob in bpy.context.selected_objects: ob.select_set(False)
            for o in objs:
                if not o.hide_viewport:o.select_set(True)
            arm_ob.select_set(True)
            bpy.context.view_layer.objects.active = arm_ob
            bpy.ops.export_scene.gltf(filepath=os.path.join(GLBDIR, s['key']+'.glb'), export_format='GLB', use_selection=True, export_animations=False, export_yup=True)
        arm_ob.location = ((si%5)*140000,160000+(si//5)*140000,0)
    log('actions total', total_actions)
    try:
        add_audio(index)
    except Exception as ex:
        log('audio failed', ex)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.clip_end=2000000
            v.region_3d.view_location=(540,0,95)
            v.region_3d.view_distance=1120
            v.region_3d.view_rotation=Quaternion((1,0,0),math.radians(78))
            v.overlay.show_overlays=False
            v.shading.color_type='TEXTURE'
    for img in bpy.data.images:
        if img.source=='FILE' and img.has_data: img.pack()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUTDIR, 'ultraman_fe0.blend'))
    log('saved blend', os.path.getsize(os.path.join(OUTDIR, 'ultraman_fe0.blend')))

main()
