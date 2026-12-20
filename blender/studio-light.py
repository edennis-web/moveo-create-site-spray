import bpy, math, sys
out=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'; s.cycles.samples=256; s.cycles.use_denoising=True
s.render.resolution_x=s.render.resolution_y=512; s.render.film_transparent=False
s.view_settings.view_transform='Standard'
s.render.image_settings.file_format='PNG'
w=bpy.data.worlds.new('w'); s.world=w
try: w.use_nodes=True
except Exception: pass
w.node_tree.nodes['Background'].inputs[0].default_value=(0.16,0.165,0.18,1) if 'Background' in w.node_tree.nodes else None
bpy.ops.mesh.primitive_uv_sphere_add(segments=256,ring_count=128,radius=1); o=bpy.context.object; bpy.ops.object.shade_smooth()
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=2.0; c=bpy.data.objects.new('c',cam); c.location=(0,0,10); s.collection.objects.link(c); s.camera=c
from mathutils import Vector
def area(loc,sx,sy,e,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=e; l.color=col
    a=bpy.data.objects.new('a',l); a.location=loc; a.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat('-Z','Y').to_euler(); s.collection.objects.link(a); a.visible_camera=False
# the studio: one long softbox above-left, a narrow strip right, a low fill, brand-coloured kickers
area((-1.2,4.6,4.4),8.0,2.6,430)
area((-5.6,0.8,2.2),5.0,1.6,60,(0.80,0.86,1))
area((5.8,0.8,1.6),5.0,1.4,60,(0.86,0.80,1))
area((-4.6,-3.6,-0.2),4.0,3.0,150,(0.22,0.36,1))
area((0.4,-5.8,0.2),4.0,3.0,170,(0.62,0.30,1))
area((4.6,-3.8,-0.2),4.0,3.0,150,(1,0.30,0.58))
m=bpy.data.materials.new('m')
try: m.use_nodes=True
except Exception: pass
b=m.node_tree.nodes['Principled BSDF']; o.data.materials.append(m)
print('INPUTS',[i.name for i in b.inputs])
def setv(n,v):
    if n in b.inputs: b.inputs[n].default_value=v
    else: print('missing',n)
setv('Base Color',(0,0,0,1)); setv('Roughness',0.3); setv('IOR',1.6); setv('Thin Film Thickness',0)
s.render.filepath=out+'/spec.png'; bpy.ops.render.render(write_still=True)
setv('Base Color',(0.8,0.8,0.8,1)); setv('Roughness',1.0); setv('Thin Film Thickness',0); setv('Specular IOR Level',0)
w.node_tree.nodes['Background'].inputs[0].default_value=(0.5,0.5,0.52,1)

for l in bpy.data.lights: l.energy*=0.36
s.render.filepath=out+'/diff.png'; bpy.ops.render.render(write_still=True)
