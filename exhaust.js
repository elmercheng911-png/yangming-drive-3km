import {Exhaust} from './exhaust-processor.js';

// Effective RPM per m/s includes final drive and tyre circumference.
// Shift points, clutch slip and engine response are tuned for game speeds.
const engines={
  gt:    {idle:840, launch:1930, drive:[415,272,198,154,126,108], up:5900, red:6600, delay:.23},
  ae86:  {idle:900, launch:2450, drive:[507,315,214,164,133], up:7050, red:7650, delay:.17},
  cb350: {idle:1050,launch:2140, drive:[495,310,230,182,146], up:5200, red:5700, delay:.20},
  bmw_r50_2:{idle:930, launch:1950, drive:[485,313,215,154], up:5250, red:5900, delay:.26},
  ninja400:{idle:1370, launch:4100, drive:[784,562,440,358,302,259], up:9950, red:12000, delay:.13},
  mt07:  {idle:1240, launch:3170, drive:[640,452,351,282,245,220], up:8120, red:9700, delay:.15},
  vespa150:{idle:1620, launch:6200, drive:[248], up:7250, red:8400, delay:.2, cvt:true},
  drgbt: {idle:1770, launch:7290, drive:[275], up:8250, red:9520, delay:.2, cvt:true},
  // Scale sound RPM and the shift point together to retain the shift speeds.
  bmw_r90s:{idle:950, launch:1980, drive:[470,305,210,150], up:5300, red:6000, delay:.26},
  super_cub_c125:{idle:1500, launch:5200, drive:[260], up:7600, red:8200, delay:.2, cvt:true},
  benelli:{idle:1392,launch:3460, drive:[426,277,206,164,136].map(r=>r*1.28), up:4700*1.28, red:6500, delay:.29}
};

async function connect(context,output,read){
  // On HTTP origins without AudioWorklet (e.g. a phone on the LAN), reuse
  // the same sample generator in the older Web Audio callback.
  if(context.audioWorklet && window.AudioWorkletNode){
    try{
      await context.audioWorklet.addModule(new URL('./exhaust-processor.js',import.meta.url));
      const node=new AudioWorkletNode(context,'mountain-exhaust',{
        numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1]
      });
      node.connect(output);
      const send=()=>node.port.postMessage(read());
      send();
      return send;
    }catch(err){console.warn('無法啟用 AudioWorklet，改用相容模式',err.name)}
  }
  const engine=new Exhaust(context.sampleRate);
  const node=context.createScriptProcessor(2048,0,1);
  node.onaudioprocess=event=>engine.render(event.outputBuffer.getChannelData(0),read());
  node.connect(output);
  return ()=>{};
}

export function audio(){
  let context,output,send,lastID,enabled=false,muteTimer;
  let gear=0,rpm=0,shift=0,blip=0,gasLast=0,overrun=0;
  let data={enabled:false};
  function sound(on,id,speed,gas,rain,dt=1/60){
    if(on&&!context){
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)return;
      sound.context=context=new Context();
      sound.output=output=context.createGain();
      output.gain.value=0;
      output.connect(context.destination);
      sound.ready=connect(context,output,()=>data).then(fn=>{send=fn});
    }
    if(on!==enabled){
      enabled=on;
      clearTimeout(muteTimer);
      if(on){
        context.resume().catch(()=>{});
      }else{
        muteTimer=setTimeout(()=>{data={enabled:false};send?.()},150);
      }
      output.gain.setTargetAtTime(on?1:0,context.currentTime,.014);
    }
    // Keep instruments and the gearbox in sync even with the output muted.
    const {idle,launch,drive,up,red,delay,cvt}=engines[id];
    const v=Math.abs(speed),h=Math.min(.12,Math.max(.001,dt));
    // Keep the current gear on lift-off for engine braking.
    const shiftUp=gas>.01?up*(.55+.45*gas):up;
    if(lastID!==id){
      lastID=id;
      gear=0;shift=blip=overrun=0;
      gasLast=gas;
      while(gear<drive.length-1&&v*drive[gear]>shiftUp)gear++;
      rpm=Math.max(idle,Math.min(red,v*drive[gear]));
    }
    shift=Math.max(0,shift-h);
    blip*=Math.exp(-h*11);
    overrun=Math.max(overrun*Math.exp(-h*3.6),v>2?gasLast-gas:0);
    gasLast=gas;
    if(v<.3)gear=0;
    else if(!shift){
      // Separate up/down thresholds prevent hunting when cruising on a slope.
      if(gear<drive.length-1&&v*drive[gear]>shiftUp){
        gear++;shift=delay;
      }else if(gear>0&&v*drive[gear]<up*(.20+.24*gas)){
        gear--;shift=delay;
        blip=.65;
      }
    }
    const clutch=idle+(launch-idle)*gas*(.72+.28*Math.min(1,v*drive[0]/launch));
    const target=Math.min(red,Math.max(clutch,v*drive[gear])+blip*580);
    rpm+=(target-rpm)*(1-Math.exp(-h*(shift?17:target>rpm?10:5.8)));
    sound.rpm=rpm;
    sound.redline=red;
    sound.gear=cvt?'D':gear+1;
    if(!on)return;
    data={enabled:true,id,rpm,load:Math.max(gas,blip),rain,road:Math.min(1,v/32),
      cut:Math.min(1,shift/(delay*.58)),overrun};
    send?.();
  }
  return sound;
}
