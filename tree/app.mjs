import {Planner, label, summary, baseRadii, ringBands} from './model.mjs';
import {TreeMap} from './map.mjs';

const $=id=>document.getElementById(id);
const windowToggle=$('windowToggle');
function setWindowView(expanded){
  document.documentElement.classList.toggle('tree-window',expanded);
  window.frameElement?.classList.toggle('tree-window',expanded);
  windowToggle.setAttribute('aria-pressed',String(expanded));
  windowToggle.textContent=expanded?'元の表示に戻す':'ウィンドウ全体に表示';
}
windowToggle.onclick=()=>setWindowView(windowToggle.getAttribute('aria-pressed')==='false');
window.addEventListener('keydown',event=>{
  if(event.key==='Escape' && windowToggle.getAttribute('aria-pressed')==='true'){
    setWindowView(false);
    windowToggle.focus();
  }
});
const option=(text,value)=>new Option(text,value);
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const colors=['#79d6e3','#9bcb91','#e9ba75','#d698cd'];
const sizes=['小','中','大','特大'];
const bands=['極小','小','中小','中','中大','大','特大','巨大'];
const bandColors=['#55d8ff','#ff9854','#c59aff','#a4e854','#ff78ab','#ffe066','#779fff','#62e3b1'];
const jewels=[
  ['','空きソケット'],['split','分裂した人格 / Split Personality'],
  ['void','虚空より来たる / From Nothing'],['meta','制御された変質 / Controlled Metamorphosis']
];

async function init(){
  const response=await fetch('./snapshot.json');
  if(!response.ok)throw Error('HTTP '+response.status);
  const data=await response.json();
  const plan=new Planner(data);
  plan.showUnseenPath=$('showUnseenPath').checked;
  const previews=new Set();
  const builds=new Map();
  let undoStack=[];

  let selected=plan.start;
  const popup=$('jewelPanel');
  const tip=$('nodeTip');
  let tipNode=null, pinned=false;
  const map=new TreeMap($('map'),plan,(n,allocate)=>{
    if(!n){closeTip();return}
    const socket=n.isJewelSocket&&!n.asc;
    select(n.key,allocate && !(socket && plan.allocated.has(n.key)));
    showTip(n,true);
  },n=>{
    if(pinned)return;
    if(n)showTip(n,false);
    else closeTip();
  });
  map.onViewportChange=positionTip;
  $('englishText').addEventListener('toggle',positionTip);
  $('version').textContent='GGG export · '+data.version+(data.preview?' preview':'')+' · '+data.commit.slice(0,7);
  $('version').href='https://github.com/grindinggear/poe2-skilltree-export/tree/'+data.commit;
  data.classes.forEach((c,i)=>{if(c.asc.length)$('class').add(option(label(c),i))});
  $('class').value=plan.classIndex;
  for(const [v,t] of jewels)$('jewel').add(option(t,v));

  function ascOptions(){
    $('asc').replaceChildren(option('選択なし',''));
    for(const a of data.classes[plan.classIndex].asc)$('asc').add(option(label(a),a.id));
    $('asc').value=plan.ascId;
  }
  function home(){
    map.focus({px:0,py:0},Math.max(.055,Math.min(.19,map.canvas.clientHeight/5900,map.canvas.clientWidth/6500)));
  }
  function sidebar(open){
    $('sidebar').hidden=!open;
    const button=$('panelToggle'), action=open?'詳細欄を閉じる':'詳細欄を開く';
    button.textContent=open?'▶':'◀';
    button.setAttribute('aria-expanded',String(open));
    button.setAttribute('aria-label',action);
    button.title=action;
  }
  function positionTip(){
    if(tip.hidden)return;
    const n=tipNode, canvas=map.canvas;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const x=(n.px-map.x)*map.scale+w/2, y=(n.py-map.y)*map.scale+h/2;
    if(x<0||y<0||x>w||y>h){closeTip();return}
    const gap=Math.max(10,map.radius(n)+5);
    const width=tip.offsetWidth,height=tip.offsetHeight;
    let left=x+gap,top=y-16;
    if(left+width>w-8){
      left=x-gap-width;
      if(left<8){
        left=x-width/2;
        top=y+gap+height<=h-8?y+gap:y-gap-height;
      }
    }
    tip.style.left=Math.max(8,Math.min(left,w-width-8))+'px';
    tip.style.top=Math.max(8,Math.min(top,h-height-8))+'px';
  }
  function closeTip(){
    tip.hidden=true;
    popup.hidden=true;
    tipNode=null;
    pinned=false;
  }
  const markers=n=>(n.newIn10?'【新規】':'')+(n.isBlighted?'【隠しノード】':'');
  function showTip(n,pin){
    if(tipNode!==n){
      $('name').textContent=n.ja||n.en;
      $('english').textContent=n.en;
      $('stats').replaceChildren();
      $('englishStats').replaceChildren();
      for(const [en,ja] of plan.effects(n)){
        const jp=document.createElement('p'),eng=document.createElement('p');
        jp.textContent=ja||en;eng.textContent=en;
        $('stats').append(jp);$('englishStats').append(eng);
      }
      const prefix=markers(n);
      if(prefix) ($('stats').firstElementChild ?? $('stats')).prepend(prefix);
      $('englishText').open=false;
      tip.scrollTop=0;
    }
    $('variantLabel').hidden=!pin||!n.variants;
    if(pin&&n.variants){
      const picker=$('variant');
      picker.replaceChildren(option('選択してください',''));
      picker.options[0].disabled=true;
      for(const v of n.variants)picker.add(option(v.stats.map(([en,ja])=>ja||en).join(' / '),v.effect));
      picker.value=plan.choices.get(n.key)??'';
      picker.disabled=!plan.allocated.has(n.key);
    }
    tipNode=n;
    pinned=pin;
    tip.classList.toggle('pinned',pin);
    tip.hidden=false;
    popup.hidden=!(pin&&n.isJewelSocket&&!n.asc&&!n.isBlighted);
    positionTip();
  }
  function find(){
    const terms=normalize($('query').value).trim().split(/\s+/).filter(Boolean);
    map.matches.clear();
    const list=document.createDocumentFragment();
    if(terms.length)for(const n of map.visibleNodes){
      const hay=normalize([markers(n),label(n),...n.stats.flat()].join(' '));
      if(terms.every(t=>hay.includes(t))){
        map.matches.add(n.key);list.append(option(label(n)+' · '+n.key,n.key));
      }
    }
    $('results').replaceChildren(list);
    $('results').selectedIndex=-1;
    $('count').textContent='表示中のツリーで '+map.matches.size+' 件';
    $('resultsPanel').hidden=!terms.length;
    map.invalidate();
  }
  function select(key,allocate=false){
    closeTip();
    let msg='';
    if(allocate && !plan.nodes.get(key)?.isBlighted){
      const before=plan.allocated.size,removing=plan.allocated.has(key);
      const previous=historyState();
      const success=plan.toggle(key);
      if(success)undoStack.push(previous);
      msg=success?(Math.abs(plan.allocated.size-before)+' ノードを'+(removing?'解除':'取得')):'このノードへの割り振り条件を満たしていません';
    }
    selected=key;
    $('status').textContent=msg;
    render();
  }
  function historyState(){return {...plan.snapshot(),selected}}
  function jewelControls(n){
    const socket=n?.isJewelSocket&&!n.asc&&!n.isBlighted;
    $('editJewel').hidden=!socket;
    if(!socket){popup.hidden=true;return}
    $('socketAction').textContent=plan.allocated.has(n.key)?'ソケットの割り振りを解除':'最短経路でソケットを取得';
    const j=plan.jewels.get(n.key)||{kind:''};
    $('jewel').value=j.kind;
    $('jewel').disabled=!plan.allocated.has(n.key);
    $('paramLabel').hidden=!['void','split','meta'].includes(j.kind);
    $('param').replaceChildren();
    if(j.kind==='void'){
      $('paramName').textContent='対象キーストーン（1個）';
      for(const k of keys())$('param').add(option(label(k),k.key));
      $('param').value=j.target;
    }else if(j.kind==='split'){
      $('paramName').textContent='追加の開始地点';
      for(const k of starts())$('param').add(option(startLabel(k),k.key));
      $('param').value=j.target;
    }else if(j.kind==='meta'){
      $('paramName').textContent='有効な環帯';
      ringBands.forEach(([inner,outer],i)=>$('param').add(option(bands[i]+' ('+inner+'–'+outer+')',i)));
      $('param').value=j.band;
    }
    $('jewelNote').textContent=!plan.allocated.has(n.key)?'ソケットを割り振ると装着できます。':({
      void:'指定キーストーンの小半径内で個別に取得できます。',
      split:'選んだ開始地点からもパッシブの経路を伸ばせます。',
      meta:'環帯内のパッシブを個別に取得できます。耐性のロールは集計対象外です。'
    }[j.kind]||'装着するジュエルを選択してください。');
  }
  function starts(){return [...plan.nodes.values()].filter(n=>n.classStartIndex)}
  function startLabel(n){return n.classStartIndex.map(i=>label(data.classes[i])).join('・')}
  function keys(){return [...plan.nodes.values()].filter(n=>n.isKeystone&&!n.asc).sort((a,b)=>a.ja.localeCompare(b.ja,'ja'))}
  function addLegend(title, labels, palette){
    const group=document.createElement('div');
    group.textContent=title;
    const items=document.createElement('div');
    items.className='legend-items';
    labels.forEach((label,i)=>{
      const item=document.createElement('span');
      item.style.color=palette[i];
      item.textContent='○ '+label;
      items.append(item);
    });
    group.append(items);
    $('legend').append(group);
  }
  function render(){
    const n=plan.nodes.get(selected);
    map.selected=selected;
    $('radiusPanel').hidden=!n||!(n.isJewelSocket||n.isKeystone)||n.asc||n.isBlighted;
    $('ringLabel').textContent=n?.isKeystone?'小半径を表示':'すべての半径を表示';
    $('rings').checked=previews.has(selected);
    $('legend').replaceChildren();
    if(n && previews.has(selected)){
      addLegend('通常半径',n.isKeystone?sizes.slice(0,1):sizes,colors);
      if(!n.isKeystone) addLegend('制御された変質',bands,bandColors);
    }
    jewelControls(n);
    map.rings=[];
    const showAllKeystones=$('allKeystoneRings').checked;
    const keystoneRings=new Map();
    if(showAllKeystones){
      for(const k of plan.nodes.values())if(k.isKeystone)keystoneRings.set(k.key,colors[0]);
    }
    for(const k of previews){
      const p=plan.nodes.get(k);if(!p)continue;
      if(p.isKeystone){keystoneRings.set(k,colors[0]);continue}
      baseRadii.forEach((r,i)=>map.rings.push([k,r,colors[i]]));
      const drawn=new Set(baseRadii);
      ringBands.forEach((pair,i)=>{
        for(const r of pair){
          // A dashed second colour leaves both bands visible on a shared boundary.
          map.rings.push([k,r,bandColors[i],drawn.has(r)?'dashed':undefined]);
          drawn.add(r);
        }
      });
    }
    for(const [k,j] of plan.jewels){
      if(j.kind==='void')keystoneRings.set(j.target,'#72e6d5');
      if(j.kind==='meta'&&!previews.has(k))for(const r of ringBands[j.band])map.rings.push([k,r,bandColors[j.band]]);
    }
    for(const [key,color] of keystoneRings)map.rings.push([key,baseRadii[0],color,showAllKeystones?'dotted':undefined]);
    $('undo').disabled=!undoStack.length;
    $('reset').disabled=!plan.allocated.size&&!previews.size;
    const points=plan.points();
    $('points').textContent=points.passive+points.asc;
    $('breakdown').textContent='通常 '+points.passive+' / 昇格 '+points.asc;
    const rows=summary([...plan.allocated].map(k=>({stats:plan.effects(plan.nodes.get(k))})));
    $('summary').replaceChildren(...rows.map(s=>{const li=document.createElement('li');li.textContent=s;return li}));
    $('sumNote').textContent=rows.length?'同種の加算値を合計。条件付き効果は原文単位で表示。':'取得したノードの効果がここに表示されます。';
    map.invalidate();
  }
  $('class').onchange=()=>{
    builds.set(plan.classIndex,{...plan.snapshot(),undoStack});
    plan.setClass(Number($('class').value));
    const saved=builds.get(plan.classIndex);
    undoStack=saved?.undoStack??[];
    if(saved)plan.restore(saved);
    else plan.setAsc(data.classes[plan.classIndex].asc[0]?.id||'');
    previews.clear();selected=plan.start;ascOptions();map.layout();home();find();select(selected);
  };
  $('asc').onchange=()=>{
    undoStack.push(historyState());
    plan.setAsc($('asc').value);map.layout();home();find();select(plan.start);
  };
  $('reset').onclick=()=>{
    undoStack.push({...historyState(),previews:new Set(previews)});
    plan.allocated.clear();plan.jewels.clear();plan.choices.clear();previews.clear();
    select(plan.start);
  };
  $('undo').onclick=()=>{
    const previous=undoStack.pop();
    if(!previous)return;
    const changedAsc=plan.ascId!==previous.asc;
    plan.restore(previous);
    if(previous.previews){
      previews.clear();
      for(const key of previous.previews)previews.add(key);
    }
    if(changedAsc){ascOptions();map.layout();find()}
    select(plan.nodes.has(previous.selected)?previous.selected:plan.start);
    $('status').textContent='1手戻しました';
  };
  $('panelToggle').onclick=()=>sidebar($('sidebar').hidden);
  $('query').oninput=()=>{if($('query').value.trim())sidebar(true);find()};
  $('results').onchange=()=>{
    const n=plan.nodes.get(Number($('results').value));
    if(n){map.focus(n,.3);select(n.key);showTip(n,true)}
  };
  $('results').onkeydown=e=>{
    if(e.key!=='Enter'||!$('results').value)return;
    e.preventDefault();
    const n=plan.nodes.get(Number($('results').value));
    select(n.key,!(n.isJewelSocket&&plan.allocated.has(n.key)));
    showTip(n,true);
  };
  $('variant').onchange=()=>{
    const n=tipNode;
    undoStack.push(historyState());
    plan.choose(n.key,Number($('variant').value));
    tipNode=null;
    showTip(n,true);
    render();
  };
  $('editJewel').onclick=()=>{
    map.focus(plan.nodes.get(selected));
    showTip(plan.nodes.get(selected),true);
    popup.scrollIntoView({block:'nearest'});
    $('closeJewel').focus({preventScroll:true});
  };
  $('socketAction').onclick=()=>{select(selected,true);showTip(plan.nodes.get(selected),true)};
  $('closeJewel').onclick=()=>{
    closeTip();
    ($('sidebar').hidden?$('panelToggle'):$('editJewel')).focus({preventScroll:true});
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!tip.hidden){
      if(!popup.hidden)$('closeJewel').click();
      else closeTip();
    }
  });
  $('rings').onchange=()=>{if($('rings').checked)previews.add(selected);else previews.delete(selected);render()};
  $('allKeystoneRings').onchange=render;
  $('showUnseenPath').onchange=()=>{
    plan.showUnseenPath=$('showUnseenPath').checked;
    if(tipNode&&!plan.visible(tipNode))closeTip();
    map.layout();
    find();
  };
  $('jewel').onchange=()=>{
    undoStack.push(historyState());
    const kind=$('jewel').value;
    if(kind){
      const jewel={kind};
      if(kind==='void')jewel.target=keys()[0].key;
      if(kind==='split')jewel.target=starts().find(k=>k.key!==plan.start).key;
      if(kind==='meta')jewel.band=0;
      plan.jewels.set(selected,jewel);
    }
    else plan.jewels.delete(selected);
    plan.prune();render();
  };
  $('param').onchange=()=>{
    undoStack.push(historyState());
    const j=plan.jewels.get(selected);
    if(j.kind==='meta')j.band=Number($('param').value);
    else j.target=Number($('param').value);
    plan.prune();render();
  };
  $('zoomIn').onclick=()=>map.zoom(1.5);$('zoomOut').onclick=()=>map.zoom(1/1.5);$('center').onclick=home;
  $('fit').onclick=()=>{
    const nodes=map.visibleNodes,xs=nodes.map(n=>n.px),ys=nodes.map(n=>n.py);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    map.focus({px:(left+right)/2,py:(top+bottom)/2},Math.min(map.canvas.clientWidth/(right-left),map.canvas.clientHeight/(bottom-top))*.95);
  };
  plan.setAsc(data.classes[plan.classIndex].asc[0].id);ascOptions();map.layout();home();render();
}
init().catch(e=>{$('version').textContent='データを読み込めませんでした。ページを再読み込みしてください。';console.error(e)});
