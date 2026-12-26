// The film and road trajectories are the same as in the Blender master.
// Keep these functions independent from rendering and the browser clock.
export const DURATION = 45;
export const TAU = 2*Math.PI;
export const clamp = (v,lo=0,hi=1) => Math.min(hi,Math.max(lo,v));
export const wrap = (t,n) => t-Math.floor(t/n)*n;
export const angle = delta => wrap(delta+Math.PI,TAU)-Math.PI;
export const ease = t => (t=clamp(t),t*t*(3-2*t));
export const blend = (a,b,t) => a+(b-a)*t;
export const toWeb = v => [v[0],v[2],-v[1]];

export function filmFrame(cuts, seconds) {
    const t=wrap(seconds,DURATION);
    const [start,end,,a,b,c]=cuts.find(s=>t>=s[0] && t<s[1]) || cuts[0];
    const u=(t-start)/(end-start),v=1-u;
    const q=(x,y,z)=>v*v*x+2*u*v*y+u*u*z;
    const p=i=>a[i].map((x,k)=>q(x,b[i][k],c[i][k]));
    return [p(0),p(1),q(a[2],b[2],c[2])];
}

// 20 Hz positions, rotations, speed, brake and (on the gate route) the two
// actuator positions. Unwrap yaw as we cross the end of either route.
export function pose(table,seconds) {
    const {width,values,rows}=table;
    const t=wrap(seconds*20,rows);
    const i=Math.floor(t),a=width*i,b=width*((i+1)%rows);
    const out=[];
    for(let k=0;k<width;k++){
        const d=values[b+k]-values[a+k];
        out[k]=values[a+k]+(t-i)*(k===5?angle(d):d);
    }
    return out;
}
export function traffic(data,t,mode,environment,secondCar=true) {
    if(!environment.traffic)return {vehicles:[],arms:[0,0]};
    const paired=mode==='film'||mode==='gate';
    // Both saloons return to each other's exact pose after 45 seconds.
    // In the short gate study cars enter again from beyond the frame.
    const clock=mode==='gate'?wrap(t,17.5)-1.45:t;
    const trace=paired ? data.gateFilm : data.gateLive;
    const a=pose(trace,clock);
    const b=paired ? pose(trace,clock+45) : secondCar ? pose(data.route,(t+94.25)*90/126) : null;
    return {vehicles:b?[a,b]:[a],arms:[8,9].map(k=>Math.max(a[k],b?.[k]||0))};
}
export function fountain(name,seconds) {
    const k=Number(name.at(-1))||0;
    const phase=TAU*wrap(seconds,DURATION)/DURATION;
    const ripple=name==='Ripples';
    const turns=k?[0,-7,6,-4][k]:ripple?-3:0;
    const displacement=.035*Math.sin((18+4*k)*phase)+.019*Math.sin(37*phase+2*k);
    const scale=ripple ? 1+.057*Math.sin(28*phase) : 1-.27*displacement;
    return [phase*turns,scale,ripple?1:1+displacement];
}

// Grid samples in east / north order. Clamp the camera to the surveyed
// surface, interpolating the four nearest 1 m elevations under its footprint.
export function terrain(grid,east,north) {
    if(!grid)return -5;
    const {width,rows,values}=grid;
    const x=east+305,y=north+260;
    if(x<0 || y<0 || x>=width-1 || y>=rows-1)return 0;
    const i=Math.floor(x),j=Math.floor(y),a=j*width+i,b=a+width;
    return blend(blend(values[a],values[a+1],x-i),blend(values[b],values[b+1],x-i),y-j);
}

// Minimum horizontal distance to a footprint. Negative values indicate the
// eye is inside the shell. Use a short, smooth clearance band around roofs.
export function edgeDistance(poly,x,y) {
    let min=Infinity,inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const [a,b]=poly[i],[c,d]=poly[j],dx=c-a,dy=d-b;
        if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
        const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1));
        const u=x-a-t*dx,v=y-b-t*dy;
        min=Math.min(min,u*u+v*v);
    }
    return Math.sqrt(min)*(inside?-1:1);
}
