import { DURATION,wrap } from './motion.js';

// A single clock for the camera cut and the exact 45-second music loop.
// The automatic tour uses the visual clock until the visitor enables sound.
export class Score {
    constructor(changed) {
        this.changed=changed;
        this.userMuted=false;
        this.awaitingGesture=false;
        this.playing=false;
        this.epoch=0;
        this.generation=0;
    }
    preload(){
        if(!this.download){
            this.download=fetch('./assets/thames-reach.mp3')
                .then(r=>{if(!r.ok)throw Error('Music unavailable');return r.arrayBuffer();})
                .catch(()=>{this.download=null;return null;});
        }
        return this.download;
    }
    get seconds(){
        if(this.frozen!==undefined)return this.frozen;
        if(this.playing && this.source && this.context.state==='running')
            return Math.max(0,this.context.currentTime-this.offset);
        return (performance.now()-this.epoch)/1000;
    }
    get muted(){return this.awaitingGesture || this.userMuted;}
    start(autoplay=false){
        if(this.playing)this.stop();
        this.playing=true;
        this.awaitingGesture=autoplay;
        this.epoch=performance.now();
        this.frozen=document.hidden?0:undefined;
        if(!this.muted && !document.hidden)this.connect();
    }
    async connect(){
        const id=++this.generation;
        try{
            const ctx=this.context??=new AudioContext();
            const running=ctx.resume();
            const bytes=this.buffer?null:await this.preload();
            if(!bytes && !this.buffer)throw Error('Music unavailable');
            if(!this.buffer)this.buffer=await ctx.decodeAudioData(bytes.slice(0));
            await running;
            if(id!==this.generation || !this.playing || this.frozen!==undefined)return;
            const now=ctx.currentTime;
            const duration=this.buffer.duration;
            const elapsed=this.seconds;
            this.offset=now-elapsed;
            const gain=this.gain=ctx.createGain();
            const node=this.source=ctx.createBufferSource();
            node.buffer=this.buffer;
            node.loop=true;
            // Honour gapless decoding and compensate for hardware resampling.
            node.loopStart=0;
            node.loopEnd=duration;
            node.playbackRate.value=duration/DURATION;
            gain.gain.setValueAtTime(0,now);
            gain.gain.linearRampToValueAtTime(this.muted?0:.802,now+.11);
            node.connect(gain).connect(ctx.destination);
            node.start(now,wrap(elapsed,DURATION)*duration/DURATION);
            this.changed();
        }catch{
            if(this.playing&&id===this.generation){
                this.userMuted=true;
                this.changed('Music unavailable. The tour will continue silently.');
            }
        }
    }
    toggle(){
        this.userMuted=!this.muted;
        this.awaitingGesture=false;
        if(this.gain)this.gain.gain.setTargetAtTime(this.muted?0:.802,this.context.currentTime,.023);
        else if(!this.muted && this.playing)this.connect();
        this.changed();
    }
    hidden(value){
        if(!this.playing)return;
        if(value && this.frozen===undefined) {
            this.frozen=this.seconds;
            this.disconnect(.03);
        }else if(!value && this.frozen!==undefined) {
            this.epoch=performance.now()-1000*this.frozen;
            this.frozen=undefined;
            if(!this.muted)this.connect();
        }
    }
    disconnect(fade) {
        this.generation++;
        const source=this.source,gain=this.gain;
        this.source=null;
        this.gain=null;
        if(!source)return;
        const now=this.context.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value,now);
        gain.gain.linearRampToValueAtTime(0,now+fade);
        source.onended=()=>{source.disconnect();gain.disconnect();};
        source.stop(now+fade+.01);
    }
    stop(){
        this.playing=false;
        this.frozen=undefined;
        this.disconnect(.18);
    }
}
