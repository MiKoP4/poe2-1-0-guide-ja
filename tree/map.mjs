import {label, radiusScale} from './model.mjs';

export class TreeMap {
  constructor(canvas, planner, pick) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.plan=planner;
    this.pick=pick;
    this.x=0; this.y=0; this.scale=.12;
    this.sprite=new Image();
    this.sprite.onload=()=>this.invalidate();
    this.sprite.src='skills.webp';
    this.rings=[]; this.matches=new Set();
    this.layout();
    new ResizeObserver(()=>this.invalidate()).observe(canvas);
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      this.zoom(Math.exp(-Math.sign(e.deltaY)*.2),e.offsetX,e.offsetY);
    },{passive:false});
    canvas.addEventListener('contextmenu',e=>{
      e.preventDefault();
      const n=this.hit(e.offsetX,e.offsetY);
      if(n)pick(n,false);
    });
    canvas.addEventListener('pointerdown',e=>{
      if (this.drag || e.button!==0) return;
      canvas.setPointerCapture(e.pointerId);
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:this.x,oy:this.y,moved:false};
    });
    canvas.addEventListener('pointermove',e=>{
      const tip=document.querySelector('#hover');
      if (this.drag && this.drag.id===e.pointerId) {
        const dx=e.clientX-this.drag.x, dy=e.clientY-this.drag.y;
        if (Math.hypot(dx,dy)>4) this.drag.moved=true;
        if (this.drag.moved) { this.x=this.drag.ox-dx/this.scale; this.y=this.drag.oy-dy/this.scale; this.invalidate(); }
        tip.hidden=true;
      } else if (!this.drag) {
        const n=this.hit(e.offsetX,e.offsetY);
        tip.hidden=!n;
        if (n) {
          tip.textContent=label(n);
          tip.style.left=Math.max(4,Math.min(canvas.clientWidth-tip.offsetWidth-4,e.offsetX+12))+'px';
          tip.style.top=Math.max(2,Math.min(canvas.clientHeight-tip.offsetHeight-2,e.offsetY+12))+'px';
        }
      }
    });
    canvas.addEventListener('pointerup',e=>{
      if (this.drag?.id!==e.pointerId) return;
      const click=!this.drag.moved; this.drag=null;
      if (click) { const n=this.hit(e.offsetX,e.offsetY); if(n) pick(n,true); }
    });
    canvas.addEventListener('lostpointercapture',()=>{this.drag=null});
    canvas.addEventListener('pointerleave',()=>{document.querySelector('#hover').hidden=true});
  }

  layout() {
    const asc=[...this.plan.nodes.values()].filter(n=>n.asc);
    const xs=asc.map(n=>n.x), ys=asc.map(n=>n.y);
    this.ax=(Math.min(...xs)+Math.max(...xs))/2;
    this.ay=(Math.min(...ys)+Math.max(...ys))/2;
    this.as=asc.length ? Math.min(.8,980/Math.max(1,...asc.map(n=>Math.hypot(n.x-this.ax,n.y-this.ay)))) : 1;
    for(const n of this.plan.nodes.values()){
      n.px=n.asc?(n.x-this.ax)*this.as:n.x;
      n.py=n.asc?(n.y-this.ay)*this.as:n.y;
    }
    this.invalidate();
  }

  invalidate(){
    if(!this.frame) this.frame=requestAnimationFrame(()=>{this.frame=0;this.draw()});
  }

  focus(n,scale=this.scale) {
    this.x=n?.px||0;this.y=n?.py||0;this.scale=scale;this.invalidate();
  }

  zoom(factor,x=this.canvas.clientWidth/2,y=this.canvas.clientHeight/2){
    const old=this.scale;
    this.scale=Math.min(1.5,Math.max(.009,old*factor));
    this.x+=(x-this.canvas.clientWidth/2)*(1/old-1/this.scale);
    this.y+=(y-this.canvas.clientHeight/2)*(1/old-1/this.scale);
    this.invalidate();
  }

  radius(n){
    const world=n.classStartIndex||n.isAscendancyStart?75:n.isKeystone?62:n.isNotable||n.isJewelSocket?44:28;
    return Math.max(1.5,world*this.scale*(n.asc?this.as:1));
  }

  hit(x,y){
    let best, distance=Infinity;
    for(const n of this.plan.nodes.values()){
      const dx=(n.px-this.x)*this.scale+this.canvas.clientWidth/2-x;
      const dy=(n.py-this.y)*this.scale+this.canvas.clientHeight/2-y;
      const d=Math.hypot(dx,dy);
      if(d<distance && d<Math.max(6,this.radius(n)+3)){best=n;distance=d}
    }
    return best;
  }

  draw(){
    const c=this.canvas, ctx=this.ctx, w=c.clientWidth,h=c.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(devicePixelRatio||1,2);
    if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){
      c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
    }
    this.onViewportChange?.();
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    const sx=x=>(x-this.x)*this.scale+w/2, sy=y=>(y-this.y)*this.scale+h/2;
    const active=new Set([...this.plan.allocated,...this.plan.roots(this.plan.allocated)]);
    const circle=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)};
    for(const [u,v,cx,cy] of this.plan.edges){
      const a=this.plan.nodes.get(u),b=this.plan.nodes.get(v),x=sx(a.px),y=sy(a.py),ex=sx(b.px),ey=sy(b.py);
      if(Math.max(x,ex)<-100||Math.max(y,ey)<-100||Math.min(x,ex)>w+100||Math.min(y,ey)>h+100)continue;
      const lit=active.has(u)&&active.has(v);
      ctx.strokeStyle=lit?'#eac57e':a.asc?'#725947':'#494c4b';ctx.lineWidth=lit?2.6:1.1;
      ctx.beginPath();ctx.moveTo(x,y);
      if(cx!==undefined){
        const ox=sx(a.asc?(cx-this.ax)*this.as:cx),oy=sy(a.asc?(cy-this.ay)*this.as:cy);
        const start=Math.atan2(y-oy,x-ox),end=Math.atan2(ey-oy,ex-ox);
        ctx.arc(ox,oy,Math.hypot(x-ox,y-oy),start,end,Math.sin(end-start)<0);
      }else ctx.lineTo(ex,ey);
      ctx.stroke();
    }
    for(const [key,r,color] of this.rings){
      const n=this.plan.nodes.get(key);if(!n)continue;
      circle(sx(n.px),sy(n.py),r*radiusScale*this.scale);
      ctx.strokeStyle=color;ctx.lineWidth=1.6;ctx.stroke();
    }
    for(const n of this.plan.nodes.values()){
      const x=sx(n.px),y=sy(n.py),r=this.radius(n);
      if(x < -r || y < -r || x>w+r || y>h+r)continue;
      const lit=active.has(n.key),jewel=this.plan.jewels.has(n.key);
      if(this.matches.has(n.key)||this.selected===n.key){
        circle(x,y,r+3);ctx.lineWidth=2;ctx.strokeStyle=this.selected===n.key?'#fff2bd':'#4de0d8';ctx.stroke();
      }
      circle(x,y,r);ctx.fillStyle=jewel?'#62d6bd':lit?'#bc9a59':n.isJewelSocket?'#2b666e':n.isKeystone?'#915a4a':n.isNotable?'#716447':'#323739';ctx.fill();
      const rect=this.plan.data.icons[n.icon];
      if(!jewel && rect && r>=3.5 && this.sprite.naturalWidth){
        ctx.save();ctx.clip();ctx.globalAlpha=lit?1:.77;ctx.drawImage(this.sprite,...rect,x-r,y-r,2*r,2*r);ctx.restore();
      }
      ctx.lineWidth=lit?2:1;ctx.strokeStyle=lit?'#ffe1a2':n.isJewelSocket?'#83d1ce':n.asc?'#c99875':'#93836a';ctx.stroke();
      if(n.classStartIndex || n.isAscendancyStart || ((n.isKeystone||n.isNotable)&&r>17)){
        const txt=n.classStartIndex&&!lit?this.plan.data.classes.filter((_,i)=>n.classStartIndex.includes(i)&&this.plan.data.classes[i].asc.length).map(c=>c.ja||c.en).join('・'):n.ja||n.en;
        ctx.font='11px "Yu Gothic", sans-serif';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#101518';ctx.strokeText(txt,x,y+r+12);ctx.fillStyle=lit?'#ffe2ae':'#c9c0ac';ctx.fillText(txt,x,y+r+12);
      }
    }
  }
}
