// One engine cycle spans two crankshaft revolutions. Generate each exhaust
// event in time, so the period varies with rpm but the exhaust pipe does not.
const TAU=2*Math.PI;
const voices={
  // [pipe resonances in Hz, decay in seconds, timbre, strength of each firing]
  gt:    {pipe:[79,156,335,710], decay:.009, edge:.29, order:[1,.90,1.03,.94,1,.89]},
  ae86:  {pipe:[126,267,615,1190], decay:.0065, edge:.64, order:[1,.94,.91,1.02]},
  cb350: {pipe:[88,183,412,850], decay:.014, edge:.36, order:[1]},
  bmw_r50_2:{pipe:[89,196,378,758], decay:.012, edge:.29, order:[1,.96]},
  ninja400:{pipe:[155,308,713,1430], decay:.0062, edge:.71, order:[1,.93], intervals:[.5,1.5]},
  mt07:  {pipe:[101,199,475,959], decay:.011, edge:.55, order:[1,.98], intervals:[.75,1.25]},
  vespa150:{pipe:[134,242,484,1035], decay:.0084, edge:.28, order:[1]},
  drgbt: {pipe:[142,269,588,1165], decay:.007, edge:.46, order:[1]},
  bmw_r90s:{pipe:[89,196,378,758], decay:.012, edge:.29, order:[1,.96]},
  super_cub_c125:{pipe:[134,242,484,1035], decay:.0084, edge:.28, order:[1]},
  benelli:{order:[1], response:imperialeImpulse}
};

// The Imperiale has a short, rounded midrange attack, then the pipe rings
// on its own. Prepare the responses once, in seconds at the device rate.
function imperialeImpulse(rate){
  const n=Math.ceil(rate*.09);
  const body=new Float32Array(n),drum=new Float32Array(n),crack=new Float32Array(n);
  const ring=(t,hz,decay,rise)=>t<=0 ? 0 : Math.sin(TAU*hz*t)*Math.exp(-t/decay)*(1-Math.exp(-t/rise));
  for(let i=0;i<n;i++){
    const t=i/rate;
    body[i]=ring(t,111,.017,.0045)+.34*ring(t,52,.012,.003);
    drum[i]=.78*ring(t,88,.011,.0018)+.2*ring(t,48,.009,.002);
    crack[i]=1.1*ring(t-.0004,410,.0031,.0018)+.69*ring(t-.0011,248,.005,.002)
      +.33*ring(t,565,.004,.002)+.09*ring(t,1180,.003,.001);
  }
  return {body,drum,crack};
}

// Two pressure responses per pipe. A short, bright crack at the valve,
// followed by the lower tail and a delayed reflection from the outlet.
function impulse(rate,voice){
  const n=Math.ceil(rate*.09),body=new Float32Array(n),crack=new Float32Array(n);
  const {pipe:[a,b,c,d],decay,edge}=voice;
  const wave=(t,hz,span)=>Math.sin(TAU*hz*t)*Math.exp(-t/span);
  for(let i=0;i<n;i++){
    const t=i/rate,echo=t-1.05/a;
    body[i]=wave(t,a,decay)+.48*wave(t,b,.64*decay)
      -(echo>0?.26*wave(echo,a*1.34,decay*.7):0);
    crack[i]=edge*(.86*wave(t,c,.0038)+.5*wave(t,d,.0019)+.27*wave(t,d*2.34,.0011));
  }
  return {body,crack};
}

export class Exhaust {
  constructor(rate){
    this.rate=rate;
    this.responses={};
    for(const id in voices){
      const voice=voices[id];
      this.responses[id]=voice.response ? voice.response(rate) : impulse(rate,voice);
    }
    const LP=hz=>1-Math.exp(-TAU*hz/rate);
    this.bass=LP(420);this.mid=LP(1640);this.upper=LP(3700);this.highPass=LP(24);
    this.buffer=new Float32Array(Math.ceil(rate*.09));
    this.read=0;
    this.phase=0;
    this.fire=0;
    this.clock=0;
    this.noiseLow=this.noiseMid=this.noiseHigh=this.breath=0;
    this.seed=1337;
    this.freq=this.load=this.cut=this.rain=this.road=this.overrun=0;
    this.dc=0;
  }
  // Add one exhaust pulse, preserving the decaying tails from earlier
  // events. Cylinder balance and small cycle variation keep the sound alive.
  ignite(level,opening){
    const {body,crack}=this.responses[this.id],dst=this.buffer;
    let p=this.read;
    for(let i=0;i<dst.length;i++){
      dst[p]+=level*(body[i]+opening*crack[i]);
      if(++p===dst.length)p=0;
    }
    this.breath=level*opening;
  }
  igniteImperiale(rev,variation,lift,burble){
    const g=this.load;
    // A stationary blip has a brighter edge and less low-end load.
    // Fade it out over the first 2 m/s of take-off (road = speed / 32).
    const flare=g*Math.max(0,1-16*this.road);
    const edge=1.24+.17*g+.67*flare+.23*this.overrun+.55*burble-.8*g*(1-g);
    const opening=edge*(1+(variation-1)*1.5);
    const pressure=.3+.15*g-.08*rev*(1-g)-.11*flare;
    const level=pressure*variation*(1-.64*this.cut)*(1+lift*.6);
    const {body,drum,crack}=this.responses.benelli,dst=this.buffer;
    let p=this.read;
    for(let i=0;i<dst.length;i++){
      dst[p]+=level*((1-rev)*body[i]+rev*drum[i]+opening*crack[i]);
      if(++p===dst.length)p=0;
    }
    this.breath=level*opening;
  }
  render(out,state){
    if(!state?.enabled){
      if(this.id){
        this.id=null;this.buffer.fill(0);
        this.dc=this.rain=this.road=this.breath=0;
      }
      out.fill(0);
      return;
    }
    const {id,load,rpm,cut,rain,road,overrun}=state;
    const voice=voices[id],imperiale=id==='benelli',single=voice.order.length===1,sports=id==='ae86'||id==='ninja400';
    const order=voice.order,n=order.length,dt=1/this.rate,target=rpm*n/120;
    if(id!==this.id){
      this.id=id;
      this.fire=0;this.phase=.97;
      this.freq=target;this.load=load;this.cut=cut;this.overrun=0;
    }
    const smooth=dt*40,airLoss=Math.exp(-dt/(single ? .009 : .004));
    const {bass,mid,upper,highPass}=this;
    const idleWander=rpm<1450 ? (imperiale ? .018 : .005) : .0018;
    const wobble=1+idleWander*(Math.sin(7*this.clock)+.4*Math.sin(22*this.clock));
    for(let i=0;i<out.length;i++){
      this.freq+=(target*wobble-this.freq)*smooth;
      this.load+=(load-this.load)*smooth;
      this.cut+=(cut-this.cut)*dt*95;
      this.overrun+=(overrun-this.overrun)*smooth;
      this.rain+=(rain-this.rain)*dt*8;
      this.road+=(road-this.road)*dt*8;
      this.phase+=this.freq*dt;
      const g=this.load,off=this.overrun;
      // Crossfade pipe modes as the single climbs from 3120 to 4920 RPM.
      const rev=imperiale ? Math.min(1,Math.max(0,(this.freq-26)/15)) : 0;
      // Parallel twins with uneven crank spacing alternate short and long
      // pulse intervals. Keep the mean firing frequency tied to engine rpm.
      const interval=voice.intervals?.[this.fire]??1;
      if(this.phase>=interval){
        this.phase-=interval;
        const variation=.95+.1*Math.random();
        // Intermittent combustion on the overrun. Occasionally leave a
        // stronger, sharper pulse among the quiet ones after throttle lift.
        const burble=off>0&&Math.random()<4/target ? off : 0;
        const lift=off*(Math.random()-.79)+burble;
        if(imperiale){
          this.igniteImperiale(rev,variation,lift,burble);
        }else{
          const opening=.42+1.24*g+.45*off+burble;
          const gain=(single ? .31 : sports ? .16 : .137)+g*(single ? .34 : sports ? .21 : .17);
          this.ignite(gain*order[this.fire]*variation*(1-.81*this.cut)*(1+lift*.87),opening);
        }
        this.fire=(this.fire+1)%n;
      }
      // Noise through the valve, tyre hiss and rain share a broadband source.
      this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
      const white=this.seed/2147483648-1;
      this.noiseLow+=(white-this.noiseLow)*bass;
      this.noiseMid+=(white-this.noiseMid)*mid;
      this.noiseHigh+=(white-this.noiseHigh)*upper;
      const air=imperiale ? (this.noiseMid-this.noiseLow)*this.breath*.36+.078*this.noiseLow :
        (this.noiseHigh-this.noiseLow)*this.breath*(sports ? .87 : .60);
      this.breath*=airLoss;
      // Crank-order vibration & intake resonances. Keep the thumper's
      // inter-pulse gaps clear, especially when waiting at the lights.
      const p=TAU*(this.phase+(voice.intervals&&this.fire?voice.intervals[0]:0));
      let tone;
      if(imperiale){
        // Under load the second and sixth orders dominate. On lift-off,
        // leave a quieter fundamental and a more audible fourth order.
        const pull=.025*Math.sin(2*p)+rev*(.09*Math.sin(2*p+1.45)
          +.057*Math.sin(3*p-2.4)+.064*Math.sin(6*p-1.4));
        const coast=rev*(.041*Math.sin(p+1)+.036*Math.sin(4*p-1.1));
        tone=((.15+g)*pull+(1-g)*coast)*(1-.64*this.cut);
      }else{
        const intake=single ? .018*Math.sin(4*p)+.014*this.noiseMid : (sports?
          .072*Math.sin(p)+.036*Math.sin(2*p+.5)+.033*Math.sin(4*p+.9):
          .081*Math.sin(p)+.038*Math.sin(2*p+.35)+.017*Math.sin(3*p));
        tone=intake*(.15+g)*(1-.88*this.cut);
      }
      const raw=this.buffer[this.read]+air+tone;
      this.buffer[this.read]=0;
      if(++this.read===this.buffer.length)this.read=0;
      this.dc+=(raw-this.dc)*highPass;
      const environment=this.noiseMid*this.rain*.176+this.noiseLow*this.road*.105;
      out[i]=.91*Math.tanh(1.22*(raw-this.dc)+environment);
    }
    this.clock+=out.length*dt;
  }
}

if(typeof AudioWorkletProcessor!=='undefined'){
  class ExhaustProcessor extends AudioWorkletProcessor{
    constructor(){
      super();
      this.engine=new Exhaust(sampleRate);
      this.port.onmessage=e=>{this.state=e.data};
    }
    process(inputs,outputs){
      this.engine.render(outputs[0][0],this.state);
      return true;
    }
  }
  registerProcessor('mountain-exhaust',ExhaustProcessor);
}
