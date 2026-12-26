"""Material library for the Cycles project. Scalar colour entries use sRGB.
Only materials in use are created. All image paths are relative to the file
after assembly. The light rig is intentionally independent from live weather.
"""
from pathlib import Path
from math import radians,sin,cos,pi
import bpy
from mathutils import Vector
from palette import finishes
ASSETS=Path(__file__).resolve().parent.parent/'Assets'
SUN_AZ=300.
SUN_EL=32.
def sun_dir(az,el):
    a=radians(az);e=radians(el)
    return Vector((sin(a)*cos(e),cos(a)*cos(e),sin(e)))
def to_linear(hex_):
    return tuple((c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for c in bytes.fromhex(hex_) for c in (c/255.,))+(1.,)
class Graph:
    def __init__(self,owner):
        owner.use_nodes=True
        self.tree=owner.node_tree
        self.tree.nodes.clear()
    def node(self,ty,x,y,label='',**kw):
        n=self.tree.nodes.new('ShaderNode'+ty)
        n.location=(x,y)
        if label:n.label=label
        for k,v in kw.items():setattr(n,k,v)
        return n
    def link(self,a,b,o=0,i=0):
        self.tree.links.new(a.outputs[o],b.inputs[i])
        return b
    def img(self,x,y,filename,raw=False,env=False,label=''):
        im=bpy.data.images.load(str(filename),check_existing=True)
        if raw:im.colorspace_settings.name='Non-Color'
        return self.node('TexEnvironment' if env else 'TexImage',x,y,label,image=im)
def rig(scene,col,az=SUN_AZ,el=SUN_EL):
    world=bpy.data.worlds.new('Thames Valley   /   summer sky')
    scene.world=world
    g=Graph(world)
    tex=g.node('TexCoord',-1200,120)
    mapping=g.node('Mapping',-990,120,'Sky azimuth')
    mapping.inputs['Rotation'].default_value[2]=radians(az-90.-34.19)
    sky=g.img(-710,120,ASSETS/'Environment'/'kloofendal_48d_partly_cloudy_puresky_4k.hdr',env=True,label='Kloofendal')
    trim=g.node('VectorMath',-380,120,'Soft sky only',operation='MINIMUM')
    trim.inputs[1].default_value=(5.,5.,5.)
    bg=g.node('Background',-130,120,'Skylight')
    bg.inputs['Strength'].default_value=.97
    out=g.node('OutputWorld',100,120)
    g.link(tex,mapping,'Generated')
    g.link(mapping,sky);g.link(sky,trim);g.link(trim,bg);g.link(bg,out)
    sun=bpy.data.lights.new('Summer sun',type='SUN')
    sun.energy=3.3;sun.angle=radians(1.15);sun.color=(1.,.908,.785)
    ob=bpy.data.objects.new(sun.name,sun);col.objects.link(ob)
    direction=sun_dir(az,el)
    ob.location=direction*182
    ob.rotation_euler=(-direction).to_track_quat('-Z','Y').to_euler()
    return ob

def generate(name):
    a=finishes[name];kind=a['kind'];color=to_linear(a['color'])
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=color
    mat.metallic=a['metal'];mat.roughness=a['rough']
    mat['Finish']=kind
    g=Graph(mat)
    out=g.node('OutputMaterial',560,240)
    p=g.node('BsdfPrincipled',-60,240,name)
    settings={'Base Color':color,'Metallic':a['metal'],'Roughness':a['rough']}
    shader=p
    if a['texture']:
        # Object-independent box projection. Pavers meet on adjacent meshes.
        d=a['texture']
        coord=g.node('NewGeometry',-1530,280)
        mapping=g.node('VectorMath',-1320,280,'Repeats per metre',operation='SCALE')
        mapping.inputs['Scale'].default_value=1/a['scale']
        g.link(coord,mapping,'Position')
        tex=g.img(-1080,310,ASSETS/'Surfaces'/(d+'_diff_2k.jpg'))
        tex.projection='BOX';tex.projection_blend=.16
        g.link(mapping,tex)
        ref={'leafy_grass':'978359','grass_ground':'6d603d','granite_tile_04':'706455',
          'pavement_03':'7e6d5d','concrete_pavers_02':'715f4f','gravel_floor_02':'aaa69b',
          'asphalt_02':'5a5954','brushed_concrete_03':'6a5d4c','tree_bark_03':'8e8665'}
        corrected=g.node('VectorMath',-790,300,'Albedo tint',operation='MULTIPLY')
        corrected.inputs[1].default_value=tuple(c/r for c,r in zip(color[:3],to_linear(ref[d])))
        g.link(tex,corrected)
        mix=g.node('MixRGB',-545,300,'Finish strength')
        mix.inputs[0].default_value=.86 if kind=='grass' else .76
        mix.inputs[1].default_value=color
        g.link(corrected,mix,0,2)
        if kind=='grass':
            cloud=g.node('TexNoise',-950,655,'Ground colour mottling')
            cloud.inputs['Scale'].default_value=.065
            cloud.inputs['Detail'].default_value=5.
            g.link(coord,cloud,'Position')
            ramp=g.node('ValToRGB',-680,650,'Dry to moist')
            ramp.color_ramp.elements[0].position=.22
            ramp.color_ramp.elements[0].color=(.44,.58,.47,1.)
            ramp.color_ramp.elements[1].position=.77
            ramp.color_ramp.elements[1].color=(1.42,1.18,.92,1.)
            g.link(cloud,ramp)
            tint=g.node('MixRGB',-305,415,'Pasture',blend_type='MULTIPLY')
            tint.inputs[0].default_value=1
            g.link(mix,tint,0,1);g.link(ramp,tint,0,2)
            mix=tint
        g.link(mix,p,0,'Base Color')
        norm=g.img(-1090,-30,ASSETS/'Surfaces'/(d+'_nor_gl_1k.jpg'),True)
        norm.projection='BOX';norm.projection_blend=.16
        g.link(mapping,norm)
        # Explicit reconstruction needs no authored UVs on civil geometry.
        split=g.node('SeparateXYZ',-773,-90,'Relief')
        g.link(norm,split)
        bump=g.node('Bump',-388,-100,'Surface relief')
        bump.inputs['Strength'].default_value=.33
        bump.inputs['Distance'].default_value=.016 if kind=='grass' else .0055
        g.link(split,bump,'Z','Height');g.link(bump,p,'Normal','Normal')
    if kind in ('glass','clear','spandrel','windscreen'):
        # Cool, reflective insulated units with slightly uneven outer panes.
        # A low transmission contribution suggests depth behind the facade.
        if kind!='spandrel':
            settings.update({'Base Color':(.35,.51,.64,1.) if kind=='glass' else (.36,.54,.56,1.) if kind=='clear' else (.10,.16,.215,1.),
               'Metallic':.92,'Coat Weight':.21,'Coat Roughness':.035})
        if name=='Atrium':settings['Base Color']=(.237,.39,.49,1.)
        if name.startswith('Vision'):
            lum=1+.038*(int(name[-1])-2.5)
            settings['Base Color']=tuple(c*lum for c in (.244,.358,.47))+(1.,)
        if kind in ('glass','clear'):
            pos=g.node('NewGeometry',-1090,-81)
            noise=g.node('TexNoise',-846,-86,'Heat-treated glass')
            noise.inputs['Scale'].default_value=.72
            noise.inputs['Detail'].default_value=1.18
            noise.inputs['Roughness'].default_value=.32
            g.link(pos,noise,'Position')
            bump=g.node('Bump',-325,-125)
            bump.inputs['Strength'].default_value=.26
            bump.inputs['Distance'].default_value=.024
            g.link(noise,bump,0,'Height');g.link(bump,p,'Normal','Normal')
            through=g.node('BsdfTransparent',38,455)
            through.inputs[0].default_value=(.74,.83,.89,1.)
            mix=g.node('MixShader',335,420,'Outer glass')
            mix.inputs[0].default_value=(.64 if name=='Balustrade' else .52 if kind=='clear' else .359 if name=='Atrium' else .286)
            g.link(p,mix,0,1);g.link(through,mix,0,2)
            shader=mix
    if kind in ('paint','sign'):
        settings.update({'Coat Weight':.43,'Coat Roughness':.16})
    if kind=='water':
        settings.update({'Metallic':.43,'IOR':1.333,'Coat Weight':.68,'Coat Roughness':.063})
        pos=g.node('NewGeometry',-1430,120)
        stretch=g.node('VectorMath',-1220,120,'Wind',operation='MULTIPLY')
        stretch.inputs[1].default_value=(.65,1.5,1.)
        g.link(pos,stretch,'Position')
        bumps=[]
        for i,(scale,height) in enumerate([(1.22,.035),(8.72,.0055)]):
            tex=g.node('TexNoise',-950,277-i*366,'Cross ripples',noise_dimensions='4D')
            tex.inputs['Scale'].default_value=scale
            tex.inputs['Detail'].default_value=2.28
            tex.inputs['Roughness'].default_value=.54
            tex.inputs['Distortion'].default_value=.19
            tex.inputs['W'].default_value=i+.2
            g.link(stretch,tex)
            b=g.node('Bump',-692+i*237,240-i*264)
            b.inputs['Strength'].default_value=.56;b.inputs['Distance'].default_value=height
            g.link(tex,b,0,'Height')
            if bumps:g.link(bumps[-1],b,'Normal','Normal')
            bumps.append(b)
        g.link(bumps[-1],p,'Normal','Normal')
        g.link(bumps[-1],p,'Normal','Coat Normal')
    if kind=='spray':
        settings['Alpha']=.43
        settings['Emission Color']=color;settings['Emission Strength']=.18
    if kind in ('leaf','shrub','copse'):
        settings['Specular IOR Level']=.26
        back=g.node('BsdfTranslucent',30,485,'Backlight')
        back.inputs['Color'].default_value=tuple(1.92*z for z in color[:3])+(1.,)
        mix=g.node('MixShader',301,395)
        mix.inputs[0].default_value=.22 if kind=='leaf' else .113
        g.link(p,mix,0,1);g.link(back,mix,0,2)
        shader=mix
        if kind=='leaf' and (ASSETS/'Surfaces'/'canopy.png').is_file():
            tex=g.img(-1070,490,ASSETS/'Surfaces'/'canopy.png',label='Summer foliage')
            tint=g.node('VectorMath',-680,435,operation='MULTIPLY')
            tint.inputs[1].default_value=tuple(c*2.2 for c in color[:3])
            g.link(tex,tint)
            g.link(tint,p,0,'Base Color');g.link(tint,back,0,'Color')
            mask=g.node('Math',-677,203,'Leaf mask',operation='GREATER_THAN')
            mask.inputs[1].default_value=.38
            g.link(tex,mask,'Alpha');g.link(mask,p,0,'Alpha')
            # Alpha must mask the translucent component too.
            trans=g.node('BsdfTransparent',315,692)
            cut=g.node('MixShader',556,498)
            out.location=(796,340)
            g.link(mask,cut);g.link(trans,cut,0,1);g.link(mix,cut,0,2)
            shader=cut
    if a['emission']:
        settings['Emission Color']=color;settings['Emission Strength']=a['emission']*(.12 if kind=='lamp' else .68)
    for k,v in settings.items():p.inputs[k].default_value=v
    g.link(shader,out)
    return mat
