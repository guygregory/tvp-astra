// Run with "node --test tests/site.mjs". Uses the public artefacts directly.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {DURATION,filmFrame,traffic,pose,angle} from '../docs/motion.js';
import {atmosphere,sunshine,Weather} from '../docs/weather.js';

const path=name=>new URL('../docs/'+name,import.meta.url);
const text=name=>readFileSync(path(name),'utf8');
const project=JSON.parse(text('assets/campus.json'));
const data={};
const geometry=[];
for(const [name,bytes] of Object.entries(project.bundles)) {
    const b=readFileSync(path('assets/'+name+'.bin'));
    assert.equal(bytes,b.length);
    const raw=gunzipSync(b);
    const begin=raw.readUInt32LE(0)+4;
    const records=JSON.parse(raw.subarray(4,begin).toString());
    for(const d of records) {
        if(d.rows===undefined){
            const palette=raw.subarray(begin+d.mat,begin+d.mat+d.faces);
            geometry.push({...d,palette,raw,begin});
            continue;
        }
        const values=new Float32Array(d.rows*d.width);
        for(let k=0;k<d.width;k++){
            let x=0;
            for(let j=0;j<d.rows;j++){
                x+=raw.readInt32LE(begin+d.data+(k*d.rows+j)*4);
                values[j*d.width+k]=x/d.unit;
            }
        }
        data[d.name]={...d,values};
    }
}
const day=atmosphere('day'),night=atmosphere('night');
const closeto=(v,w,t=1e-4)=>assert.ok(Math.abs(v-w)<=t,`${v} differs from ${w}`);
test('six views, secondary gate cameras and five complete office meshes',()=>{
    assert.deepEqual(project.views.map(x=>x[0]),['Entrance',...Array.from({length:5},(_,i)=>'Building '+(i+1))]);
    assert.equal(project.gate.length,3);
    assert.equal(project.buildings.length,5);
    assert.equal(project.booms.length,2);
    assert.equal(project.overview.length,3);
    assert.equal(project.materials.length<=256,true);
    for(let i=1;i<=5;i++){
        const building=geometry.find(m=>m.name==='office'+i);
        assert.ok(building.faces>(i===1||i===5?70000:40000));
        assert.ok(statSync(path('assets/view'+i+'.webp')).size>70000);
    }
    for(let i=1;i<=6;i++){
        assert.ok(statSync(path('assets/thumb'+i+'.webp')).size>3000);
        assert.ok(statSync(path('assets/view'+i+'.webp')).size>70000);
    }
    for(const m of geometry){
        assert.equal(m.sizes[2],m.faces);
        assert.ok(m.coarse<=m.sizes[0] && m.sizes[0]<=m.sizes[1] && m.sizes[1]<=m.sizes[2]);
        assert.equal(m.palette.length,m.faces);
        assert.ok(m.palette.every(i=>i<project.materials.length));
    }
});
test('roundabout sign has a single 6.03 m facing sheet on each side',()=>{
    const d=geometry.find(m=>m.name==='gateway');
    const panel=project.materials.findIndex(a=>a[0]==='Monument panel');
    const indices=[];
    d.palette.forEach((m,i)=>{if(m===panel)indices.push(i);});
    assert.equal(indices.length,12);
    function column(start,n,column){
        let total=0;
        const q=j=>d.raw[d.begin+start+n*(column*4+j)+i];
        let i=0,values=[];
        for(;i<n;i++){
            const v=q(0)|(q(1)<<8)|(q(2)<<16)|(q(3)<<24);
            total+=(v>>>1)^-(v&1);
            values.push(total);
        }
        return values;
    }
    const coords=[0,1,2].map(k=>column(d.xyz,d.vertices,k));
    const index=column(d.index,d.faces*3,0);
    const length=(a,b)=>Math.hypot(...coords.map(q=>(q[a]-q[b])/d.unit));
    const faces=indices.map(i=>index.slice(3*i,3*i+3));
    const edges=faces.flatMap(v=>v.map((a,j)=>length(a,v[(j+1)%3])));
    const widths=edges.filter(v=>Math.abs(v-6.03)<.003);
    assert.equal(widths.length,8);
    assert.equal(new Set(faces.flat()).size,8);
});
test('45-second tour closes exactly, including traffic, with no repeated final frame',()=>{
    assert.equal(project.film.length,9);
    assert.equal(project.film[0][0],0);
    assert.equal(project.film.at(-1)[1],DURATION);
    assert.deepEqual(project.film.at(-1)[5],project.film[0][3]);
    assert.deepEqual(filmFrame(project.film,DURATION),filmFrame(project.film,0));
    for(let frame=0;frame<24*DURATION;frame++) {
        const sec=frame/24;
        const [eye,aim,lens]=filmFrame(project.film,sec);
        assert.ok([...eye,...aim,lens].every(Number.isFinite));
        assert.ok(lens>15 && lens<100);
        if(frame%9)continue;
        const a=traffic(data,sec,'film',day),b=traffic(data,sec+DURATION,'film',day);
        for(let k=0;k<2;k++){
            closeto(a.arms[k],b.arms[k]);
            for(let c=0;c<8;c++)closeto(a.vehicles[k][c],b.vehicles[1-k][c]);
        }
    }
});
test('cars stop, wait, pass under a raised arm and clear the rear bumper before closing',()=>{
    const range=0.05;
    for(const table of [data.gateLive,data.gateFilm]){
        const duration=table.rows/20;
        for(let i=0;i<2;i++){
            const boom=project.booms[i];
            const [x,y]=boom.pivot;
            let stopped=-1,opening=-1,raised=-1,leaving=-1,clear=-1,closing=-1,down=-1;
            let crossed=0;
            for(let sample=0;sample<table.rows;sample++){
                const t=sample/20;
                const p=pose(table,t);
                const a=p[8+i];
                const u=(p[0]-x)*Math.cos(boom.heading)+(p[1]-y)*Math.sin(boom.heading);
                const v=-(p[0]-x)*Math.sin(boom.heading)+(p[1]-y)*Math.cos(boom.heading);
                // The 90 s camera loop and 126 s real-time lap have different timings.
                assert.ok(p[6]>=0 && p[6]<(table===data.gateFilm?9.25:7.16));
                assert.ok(a>=0 && a<=1);
                if(p[6]<.03 && u<0 && u> -7 && v>.3 && v<3.9 && stopped<0)stopped=t;
                if(a>.001 && opening<0)opening=t;
                if(a>.999 && raised<0)raised=t;
                if(raised>0 && p[6]>.03 && leaving<0)leaving=t;
                if(Math.abs(u)<=2.34 && v>.32 && v<3.79){
                    assert.ok(a>=.999);
                    crossed++;
                }
                if(leaving>0 && u>3.35 && clear<0)clear=t;
                if(raised>0 && a<.999 && closing<0)closing=t;
                if(closing>0 && a<.001 && down<0)down=t;
            }
            assert.ok(crossed>4);
            assert.ok(stopped>0 && opening>stopped+.65 && opening<stopped+1.1);
            assert.ok(raised>opening+1.44 && leaving>=raised);
            assert.ok(clear>leaving && closing>=clear+.39 && down>closing+1.8 && down<duration);
            const p=pose(table,stopped+range);
            for(let t=stopped+range;t<raised;t+=range){
                const sample=pose(table,t);
                closeto(sample[0],p[0],.02);
                closeto(sample[1],p[1],.02);
            }
        }
    }
});
test('sparse traffic by day and closed, empty lanes after sunset',()=>{
    for(let i=0;i<252;i++){
        const t=i*.5;
        for(const second of [false,true]){
            const moving=traffic(data,t,'explore',day,second);
            assert.equal(moving.vehicles.length,second?2:1);
            assert.deepEqual(traffic(data,t,'explore',night,second),{arms:[0,0],vehicles:[]});
        }
    }
    assert.ok(day.lamps===0 && night.lamps===1);
    for(const key of ['mist','rain','snow','sunset'])assert.ok(atmosphere(key).headlights>.1);
    assert.equal(atmosphere('mist').crown,0);
    assert.equal(atmosphere('day').crown,1);
});
test('clock, foliage, sunrise and daylight follow Reading, including BST',()=>{
    const summer=sunshine(new Date('2026-06-21T12:00:00Z'));
    const winter=sunshine(new Date('2026-12-21T12:00:00Z'));
    assert.equal(summer.local,'13:00');
    assert.equal(winter.local,'12:00');
    assert.ok(summer.altitude>61 && winter.altitude<16);
    assert.ok(summer.crown>.99 && winter.crown<.01);
    assert.ok(summer.sunrise<'05:00' && summer.sunset>'21:00');
    assert.ok(winter.sunrise>'08:00' && winter.sunset<'16:00');
    const drizzle={temperature_2m:7.6,precipitation:.2,weather_code:51,cloud_cover:93};
    const wet=atmosphere('live',drizzle,new Date('2026-12-21T09:30:00Z'));
    assert.ok(wet.rain>0 && wet.headlights>0 && wet.traffic);
    const dark=atmosphere('live',drizzle,new Date('2026-12-21T18:00:00Z'));
    assert.equal(dark.traffic,false);
    assert.equal(dark.lamps,1);
    assert.equal(dark.temperature,8);
});
test('weather caching rejects stale feeds and survives service or storage failures',async()=>{
    const fetch=globalThis.fetch;
    let n=0;
    const provider=hours=>async()=>{
        n++;
        return {ok:true,json:async()=>({utc_offset_seconds:0,current:{time:new Date(Date.now()-hours*3600000).toISOString().slice(0,16),
            temperature_2m:9,weather_code:0,cloud_cover:12,precipitation:0}})};
    };
    try{
        globalThis.fetch=provider(0);
        const w=new Weather(()=>{});
        await w.refresh();
        await w.refresh();
        assert.equal(n,1);
        assert.equal(w.status,'Live');
        globalThis.fetch=provider(4);
        await w.refresh(true);
        assert.equal(w.status,'Cached');
        globalThis.fetch=async()=>{throw Error('Disconnected');};
        const offline=new Weather(()=>{});
        await offline.refresh();
        assert.equal(offline.status,'Weather offline');
        assert.equal(offline.current,null);
    }finally{globalThis.fetch=fetch;}
});
test('route direction stays continuous at the end of each lap',()=>{
    for(const t of [data.route,data.gateFilm,data.gateLive]){
        const a=pose(t,t.rows/20-.001),b=pose(t,0);
        assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<.015);
        assert.ok(Math.abs(angle(a[5]-b[5]))<.01);
    }
});
test('the software renderer is self-contained',async()=>{
    const wasm=await WebAssembly.compile(readFileSync(path('portable.wasm')));
    assert.deepEqual(WebAssembly.Module.imports(wasm),[]);
    assert.ok(WebAssembly.Module.exports(wasm).some(x=>x.name==='present'));
});
