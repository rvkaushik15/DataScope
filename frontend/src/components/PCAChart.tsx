import { useEffect, useRef, useState } from "react";
import type { PCAResult, PCAPoint } from "../types/analysis";

type Dot = {point:PCAPoint, x:number, y:number};
export default function PCAChart({ data, compact=false }: { data:PCAResult, compact?:boolean }) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const dots=useRef<Dot[]>([]);
  const [hover,setHover]=useState<Dot|null>(null);
  const [flagged,onlyFlagged]=useState(false);
  const [position,move]=useState(0);
  const [inspecting,inspect]=useState(false);
  const visible=flagged ? data.points.filter(p=>p.is_anomaly) : data.points;
  const active=hover?.point || visible[position];
  const selectedRow=inspecting ? visible[position]?.row : undefined;

  useEffect(()=>{
    const el=canvas.current!;
    const ctx=el.getContext("2d")!;
    function draw(){
      const {clientWidth:w,clientHeight:h}=el;
      const ratio=Math.min(2,window.devicePixelRatio||1);
      el.width=w*ratio; el.height=h*ratio; ctx.scale(ratio,ratio);
      const left=compact?9:42, top=12, width=w-left-14, height=h-top-(compact?10:30);
      if(width<=1 || height<=1)return;
      const xs=data.points.map(p=>p.x), ys=data.points.map(p=>p.y);
      const x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys);
      function project(value:number,a:number,b:number) { return b-a<.00001 ? .5 : (value-a)/(b-a); }
      ctx.lineWidth=1;
      ctx.font="11px ui-monospace, monospace";
      ctx.fillStyle="#536765";
      for(let j=0;j<2;j++){
        const n=compact?(j?5:9):w<450?4:6;
        for(let i=0;i<=n;i++){
          const x=left+width*i/n,y=top+height*i/n;
          ctx.strokeStyle=compact?"#ffffff16":"#e3ebe9";
          ctx.beginPath();
          if(j){ctx.moveTo(left,y);ctx.lineTo(left+width,y);}
          else {ctx.moveTo(x,top);ctx.lineTo(x,top+height);}
          ctx.stroke();
          if(!compact) {
            ctx.textAlign=j?"right":"center";
            const tick=(j?y1-(y1-y0)*i/n:x0+(x1-x0)*i/n).toFixed(1);
            ctx.fillText(tick==="-0.0"?"0.0":tick,j?left-8:x,j?y+4:top+height+19);
          }
        }
      }
      dots.current=[];
      for(const flag of [false,true]) {
        if(flagged && !flag)continue;
        ctx.fillStyle=flag?(compact?"#f8bb74":"#af4507"):(compact?"#91edcd":"#007562");
        ctx.globalAlpha=flag?1:compact?.65:.58;
        for(const point of data.points) {
          if(point.is_anomaly!==flag)continue;
          const x=left+width*project(point.x,x0,x1),y=top+height*(1-project(point.y,y0,y1));
          dots.current.push({point,x,y});
          ctx.beginPath();
          if(flag){
            const r=compact?3.6:5;
            ctx.moveTo(x-r,y);ctx.lineTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.closePath();
          }else ctx.arc(x,y,compact?2:3,0,2*Math.PI);
          ctx.fill();
        }
      }
      ctx.globalAlpha=1;
      if(selectedRow && !compact) {
        const selected=dots.current.find(dot=>dot.point.row===selectedRow);
        if(selected){
          ctx.beginPath();ctx.arc(selected.x,selected.y,8,0,2*Math.PI);
          ctx.lineWidth=2;ctx.strokeStyle="#112e2b";ctx.stroke();
        }
      }
    }
    const observer=new ResizeObserver(draw);
    observer.observe(el);
    draw();
    return ()=>observer.disconnect();
  },[data,flagged,compact,selectedRow]);

  return <figure className={compact?"scatter small":"scatter"}>
    <div className="plot">
      <canvas ref={canvas} aria-label={"PCA projection of "+visible.length+" observations"} role="img"
        onPointerLeave={()=>setHover(null)} onPointerMove={event=>{
          const rect=event.currentTarget.getBoundingClientRect();
          let min=15, selected:Dot|null=null;
          for(const dot of dots.current) {
            const distance=Math.hypot(dot.x-event.clientX+rect.left,dot.y-event.clientY+rect.top);
            if(distance<min) {min=distance;selected=dot;}
          }
          setHover(selected);
        }}/>
      {hover && <span className="hover" style={{left:"clamp(0px, "+hover.x+"px, 100% - 148px)",top:"clamp(0px, "+hover.y+"px, 100% - 32px)"}}>
        Row {hover.point.row} · {hover.point.score.toFixed(4)}
      </span>}
    </div>
    <figcaption><span className="normal">Typical</span><span className="flag">Flagged</span>
      <span>{data.total_explained_variance.toFixed(1)}% variance</span></figcaption>
    {!compact && <>
      <p className="caption">Horizontal PC1 ({data.explained_variance[0]}%) · Vertical PC2 ({data.explained_variance[1]}%)</p>
      <div className="point-tools">
        <label className="check"><input type="checkbox" checked={flagged} disabled={!data.points.some(p=>p.is_anomaly)}
          onChange={e=>{onlyFlagged(e.target.checked);move(0);setHover(null);}}/>Flagged only</label>
        <input type="range" min="0" max={Math.max(0,visible.length-1)} value={position}
          aria-label="Inspect projected rows" onFocus={()=>inspect(true)} onBlur={()=>inspect(false)}
          onChange={e=>{move(+e.target.value);setHover(null);}}/>
      </div>
      {active && <output className="point-readout">Row {active.row} · {active.is_anomaly?"Flagged":"Typical"} · score {active.score.toFixed(4)} · ({active.x}, {active.y})</output>}
    </>}
  </figure>;
}
