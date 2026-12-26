"""Open the packed .blend, check the cut and render stills in one Cycles session.

Use --frames with positive film frames, or -1 through -6 for bookmarks.
"""
import sys,math,argparse
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from views import CUTS,PRESETS,shot

p=argparse.ArgumentParser()
p.add_argument('--file',type=Path,default=HERE.parent/'Thames_Valley_Park.blend')
p.add_argument('--winter',action='store_true')
p.add_argument('--width',type=int,default=1920)
p.add_argument('--samples',type=int,default=32)
p.add_argument('--frames',nargs='+',type=int)
p.add_argument('--dest',type=Path,default=HERE.parent/'Renders')
p.add_argument('--gate',type=int,choices=(1,2,3))
p.add_argument('--study',type=int)
p.add_argument('--motion',action='store_true')
p.add_argument('--quick',action='store_true')
p.add_argument('--skip',action='store_true')
args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
bpy.ops.wm.open_mainfile(filepath=str(args.file.resolve()),load_ui=False)
scene=bpy.context.scene
if args.winter:scene['Summer foliage']=0.
meta=[*bpy.data.sounds,*(im for im in bpy.data.images if im.source=='FILE')]
for f in meta:
    print(f.name,'packed',f.packed_file.size if f.packed_file else 0,flush=True)
    assert f.packed_file and f.filepath.startswith('//')
assert scene.render.fps==24 and scene.frame_end==1080 and scene.frame_start==1
assert len(scene.timeline_markers)==len(CUTS)
assert len(scene.sequence_editor.strips)==1
assert sum(1 for ob in scene.objects if ob.get('Driving'))==2
bookmarks=sorted([ob for ob in scene.objects if 'Bookmark' in ob],key=lambda o:o['Bookmark'])
assert len(bookmarks)==6
# The 6.03 m gateway face is a single, uninterrupted quad on each side.
casing=next(o for o in scene.objects if o.get('section')=='SG-1 / Black casing')
skin=[f for f in casing.data.polygons if casing.data.materials[f.material_index].name=='Monument panel']
assert len(skin)==6 and len([f for f in skin if f.area>9.9])==2
assert all(len(f.vertices)==4 for f in skin)
for k in range(len(CUTS)):
    for j in [0,20,60,109,119]:
        f=k*120+1+j
        scene.frame_set(f)
        ob=scene.camera
        eye,target,lens=shot(CUTS[k],j/120)
        assert (ob.location-Vector(eye)).length<.018,(f,ob.name,ob.location,eye)
        expected=(Vector(target)-Vector(eye)).normalized()
        direction=ob.rotation_euler.to_matrix()@Vector((0.,0.,-1.))
        assert expected.dot(direction)>.99999
        assert abs(ob.data.lens-lens)<.002,(f,ob.name,ob.data.lens,lens)
for i,name in enumerate(('Arrival','Departure')):
    ob=next(o for o in scene.objects if o.get('Drive')==name)
    for f,low,high in [(1,0,.001),(103,0,.001),(139,.46,1.4935),(164,1.465,1.5),(210,1.49,1.5),(291,0,.002),(1080,0,.001)]:
        scene.frame_set(f)
        assert low-1e-6<=ob.rotation_euler.x<=high,(f,name,ob.rotation_euler.x)
print(f'Checked {len(scene.objects)} objects. All bookmarks, camera positions, shots and packed files passed.',flush=True)
if args.frames:
    bookmarks.append(bpy.data.objects['Campus overview'])
    args.dest.mkdir(exist_ok=True,parents=True)
    scene.render.resolution_x=args.width;scene.render.resolution_y=round(args.width*9/16)
    scene.render.resolution_percentage=100
    if args.frames==[-1]:
        # Match the 4:3 field of view of the supplied entrance photograph.
        scene.render.resolution_y=round(args.width*3/4)
    scene.render.use_persistent_data=True
    scene.render.threads_mode='FIXED'
    scene.render.threads=4
    scene.cycles.samples=args.samples
    if args.motion:
        scene.render.use_motion_blur=True
        scene.render.motion_blur_shutter=.42
    if args.quick:
        scene.cycles.max_bounces=3
        scene.cycles.diffuse_bounces=1
        scene.cycles.adaptive_threshold=.087
        if not args.gate and not args.winter:
            scene.cycles.transparent_max_bounces=26
    first=min(scene.timeline_markers,key=lambda a:a.frame)
    opening=first.camera
    if args.study:
        from views import TEST
        eye,aim,lens=TEST[args.study]
        camera=first.camera.copy()
        camera.data=first.camera.data.copy()
        camera.animation_data_clear()
        camera.data.animation_data_clear()
        scene.collection.objects.link(camera)
        camera.location=eye
        camera.rotation_euler=(Vector(aim)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
        camera.data.lens=lens
        for marker in scene.timeline_markers:marker.camera=camera
        opening=camera
    if args.gate:
        for marker in scene.timeline_markers:
            marker.camera=bpy.data.objects[f'Gate test {args.gate}']
        opening=first.camera
    for f in args.frames:
        file=args.dest/('view%d.png'%(-f) if f<0 else 'take%04d.png'%f)
        if args.skip and file.is_file() and file.stat().st_size>512:
            with file.open('rb') as image:
                header=image.read(24)
                image.seek(-8,2)
                if (image.read(4)==b'IEND' and int.from_bytes(header[16:20],'big')==args.width
                    and int.from_bytes(header[20:24],'big')==scene.render.resolution_y):continue
        # Render re-evaluates the camera markers when a frame is requested.
        first.camera=bookmarks[-f-1] if f<0 else opening
        scene.frame_set(1 if f<0 else f)
        if f<0:scene.camera=bookmarks[-f-1]
        scene.render.filepath=str(file.resolve())
        print('Render',scene.camera.name,file,flush=True)
        bpy.ops.render.render(write_still=True)
