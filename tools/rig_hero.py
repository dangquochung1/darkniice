"""Dựng xương trong Blender và xuất hero.glb.  python rig_hero.py asm.npz uv.npz texture.webp hero.glb"""
import sys, os, numpy as np, bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from mathutils import Vector; from hero_joints import skeleton
asm, uvf, tex, out = sys.argv[-4:]; a = np.load(asm); u = np.load(uvf); src = u['src']; v = a['v'][src]; f = u['f']; uv = u['uv']; J, W, names = a['joints'][src], a['weights'][src], [str(x) for x in a['names']]; nrm = a['nrm'][src] if 'nrm' in a else None; B = lambda p: Vector((float(p[0]), -float(p[2]), float(p[1])))
bpy.ops.wm.read_factory_settings(use_empty=True); arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm); bpy.context.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
for n, p, q, par in skeleton():
    e = arm.edit_bones.new(n); e.head = B(p); e.tail = B(q)
    if par: e.parent = arm.edit_bones[par]
bpy.ops.object.mode_set(mode='OBJECT')
def add_mesh(name, v, f, uv, J, W, nrm, mat, layer=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).astype(np.float32).ravel()); me.loops.add(len(f) * 3); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, len(f) * 3, 3)); me.update(calc_edges=True); ul = me.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv', uv[f.ravel()].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    if nrm is not None: me.normals_split_custom_set_from_vertices(np.stack([nrm[:, 0], -nrm[:, 2], nrm[:, 1]], 1).tolist())
    if layer is not None: me.attributes.new('_LAYER', 'FLOAT', 'POINT').data.foreach_set('value', layer)
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); me.materials.append(mat)
    for i, n in enumerate(names):
        m = J == i; idx = np.nonzero(m.any(1))[0]
        if len(idx) == 0: continue
        g = ob.vertex_groups.new(name=n); ww = (W * m).sum(1)
        for k in idx:
            if ww[k] > .002: g.add([int(k)], float(ww[k]), 'REPLACE')
    ob.parent = rig; md = ob.modifiers.new('a', 'ARMATURE'); md.object = rig; return ob
def material(name):      # texture để riêng (assets/tex/hero.webp, lids.webp), GLB chỉ chứa lưới và xương
    m = bpy.data.materials.new(name); m.use_nodes = True; return m
here = os.path.dirname(os.path.abspath(asm)); lp = os.path.join(here, 'layer.npy'); layer = np.load(lp) if os.path.exists(lp) else None; add_mesh('hero', v, f, uv, J, W, nrm, material('hero'), layer)
lid = os.path.join(here, 'lids.npz')
if os.path.exists(lid):
    l = np.load(lid); jj = np.zeros((len(l['v']), 4), int); jj[:, 0] = names.index('head'); ww = np.zeros((len(l['v']), 4)); ww[:, 0] = 1; add_mesh('lids', l['v'], l['f'], l['uv'], jj, ww, l['n'], material('lids'))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_skins=True, export_animations=False, export_influence_nb=4, export_attributes=True); print('xuất', out, os.path.getsize(out))

