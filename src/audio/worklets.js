export const WORKLETS = `
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors(){ return [{name:'rpm',defaultValue:850,automationRate:'k-rate'},{name:'load',defaultValue:0,automationRate:'k-rate'},{name:'cyl',defaultValue:4,automationRate:'k-rate'}]; }
  constructor(){ super(); this.ph=0; this.env=0; this.n=0; this.lp=0; this.b1=0; this.b2=0; this.c1=0; this.c2=0; this.k=0; this.amp=1; this.r=850; }
  process(_, out, p){ const o=out[0][0]; const cyl=p.cyl[0], load=p.load[0]; for(let i=0;i<o.length;i++){ this.r+=(p.rpm[0]-this.r)*.0008; const f=this.r/60*cyl/2; this.ph+=f/sampleRate; if(this.ph>=1){ this.ph-=1; this.k=(this.k+1)%cyl; this.amp=.82+.3*Math.random()+((cyl===8&&(this.k===2||this.k===5))?.35:0)-(cyl===3&&this.k===0?.25:0); this.env=1; }
      this.env*=1-(f*3.2+26)/sampleRate*2.2; const nz=Math.random()*2-1; this.n+=(nz-this.n)*(.12+.3*load); const pulse=this.env*this.amp*(1-this.ph*.8)*(1+.6*this.n*(.4+load)); const x=pulse-.28;
      const w1=2*Math.PI*(92+this.r*.012)/sampleRate, w2=2*Math.PI*(260+this.r*.055)/sampleRate; this.b1+=w1*this.b2; this.b2+=w1*(x-this.b1-.55*this.b2); this.c1+=w2*this.c2; this.c2+=w2*(x-this.c1-.7*this.c2);
      const y=this.b1*.9+this.c1*(.35+.75*load)+this.n*.05*(.3+load)*(this.r/6000); this.lp+=(y-this.lp)*(.16+.5*load); o[i]=Math.tanh(this.lp*(1.1+1.3*load))*.6; }
    return true; } }
registerProcessor('phyce-engine',Engine);
class Pitch extends AudioWorkletProcessor {
  static get parameterDescriptors(){ return [{name:'ratio',defaultValue:1,automationRate:'k-rate'}]; }
  constructor(){ super(); this.N=16384; this.b=[new Float32Array(this.N),new Float32Array(this.N)]; this.w=0; this.p=0; }
  process(i,o,p){ const I=i[0],O=o[0]; const r=p.ratio[0],G=4096,N=this.N; const n=O[0].length; for(let s=0;s<n;s++){ for(let c=0;c<O.length;c++) this.b[c][this.w]=(I[c]||I[0]||[])[s]||0; this.p=(this.p+(1-r)/G+1)%1; const a=this.p,b=(this.p+.5)%1,ga=Math.sin(Math.PI*a),gb=Math.sin(Math.PI*b); for(let c=0;c<O.length;c++){ const rd=(d)=>{ let x=(this.w-d*G-1+N*2)%N; const k=x|0,f=x-k; return this.b[c][k]*(1-f)+this.b[c][(k+1)%N]*f; }; O[c][s]=rd(a)*ga*ga+rd(b)*gb*gb; } this.w=(this.w+1)%N; } return true; } }
registerProcessor('phyce-pitch',Pitch);
`;
