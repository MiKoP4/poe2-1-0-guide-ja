import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Planner,summary,baseRadii,ringBands,radiusScale} from '../tree/model.mjs';

const data=JSON.parse(fs.readFileSync(new URL('../tree/snapshot.json',import.meta.url)));
function checkJapanese(en,ja){
  if(en) assert.match(ja,/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,en);
}
for(const c of data.classes){
  for(const entry of [c,...c.asc]) checkJapanese(entry.en,entry.ja);
}
for(const n of [...Object.values(data.nodes),...Object.values(data.overrides)]){
  if(n.newIn10) assert.ok(n.isNotable || n.isKeystone,n.en);
  checkJapanese(n.en,n.ja);
  for(const lines of [n.stats,...(n.variants??[]).map(v=>v.stats)]){
    for(const [en,ja] of lines) checkJapanese(en,ja);
  }
}
const p=new Planner(data);
const hiddenNodes=Object.entries(data.nodes).filter(([,n])=>n.isBlighted);
assert.ok(hiddenNodes.some(([key,n])=>key==='39568' && n.en==='Magnum Opus'));
assert.ok(data.nodes[33420].newIn10,'Trarthan Ingenuity');
assert.ok(data.nodes[10694].newIn10,'Loyal Pack replaced an old passive in the same slot');
assert.ok(data.nodes[1155].newIn10 && !data.nodes[48006].newIn10,'only the new Devastation');
assert.ok(!data.nodes[64591].newIn10,'Ruzhan’s Gambit is a rename');
function allocate(id){assert.ok(p.toggle(id),'expected a path to '+id);assert.ok(p.allocated.has(id))}
for(const [i,c] of data.classes.entries()){
  if(!c.asc.length)continue;
  p.setClass(i);
  for(const a of c.asc){
    p.setAsc(a.id);
    for(const [key,n] of hiddenNodes){
      if(n.ascendancyId) continue;
      assert.equal(p.nodes.get(Number(key))?.ja,n.ja);
      assert.deepEqual(p.path(Number(key)),[]);
    }
    const pairs={...c.pairs,...a.pairs};
    for(const n of p.nodes.values()){
      const source=data.overrides[pairs[n.key]] ?? data.nodes[n.key];
      assert.equal(n.newIn10,source.newIn10,n.en);
    }
    const start=[...p.nodes.values()].find(n=>n.isAscendancyStart);
    assert.ok(start?.links.length,a.en);
    const end=[...p.nodes.values()].find(n=>n.asc&&n.isNotable&&p.path(n.key).length>1);
    assert.ok(end,a.en);
    allocate(end.key);
    assert.equal(p.points().passive,0);
    p.allocated.clear();
  }
}
// Expected distances in exported tree coordinates, including the 1.2 unit conversion.
assert.deepEqual(baseRadii.map(r=>r*radiusScale),[840,966,1092,1260]);
assert.deepEqual(ringBands.map(b=>b.map(r=>r*radiusScale)),[
  [546,798],[672,924],[798,1050],[924,1176],[1050,1302],[1176,1428],[1386,1638],[1512,1764]
]);
p.setClass(1);
const socket=[...p.nodes.values()].find(n=>n.isJewelSocket&&p.path(n.key).length>2);
const route=p.path(socket.key);
allocate(socket.key);
assert.equal(p.points().passive,route.length);
assert.deepEqual(new Set(route),p.allocated);
const keystone=[...p.nodes.values()].find(n=>n.isKeystone&&p.path(n.key).length>6);
p.jewels.set(socket.key,{kind:'void',target:keystone.key});
const remote=[...p.nodes.values()].find(n=>p.remote(n,p.allocated)&&!p.allocated.has(n.key));
assert.ok(remote);
const probe=(origin,dx)=>({x:origin.x+dx,y:origin.y});
assert.ok(p.remote(probe(keystone,839),p.allocated));
assert.ok(!p.remote(probe(keystone,841),p.allocated));
assert.ok(p.inRange(probe(socket,1259),socket.key,0,baseRadii[3]));
assert.ok(!p.inRange(probe(socket,1261),socket.key,0,baseRadii[3]));
assert.deepEqual(p.path(remote.key),[remote.key]);
assert.notDeepEqual(p.path(keystone.key),[keystone.key]);
allocate(remote.key);
p.jewels.clear();p.prune();
assert.ok(!p.allocated.has(remote.key));
p.jewels.set(socket.key,{kind:'meta',band:4});
for(const [distance,expected] of [[1049,false],[1051,true],[1301,true],[1303,false]]){
  assert.equal(p.remote(probe(socket,distance),p.allocated),expected);
}
assert.ok([...p.nodes.values()].some(n=>p.remote(n,p.allocated)));
const otherStart=[...p.nodes.values()].find(n=>n.classStartIndex&&n.key!==p.start);
p.jewels.set(socket.key,{kind:'split',target:otherStart.key});
assert.ok(otherStart.links.some(id=>p.path(id).length===1));
const beforeRefund=p.snapshot();
p.jewels.get(socket.key).target=p.start;
p.toggle(route[0]);
assert.equal(p.allocated.size,0);
assert.equal(p.jewels.size,0);
p.restore(beforeRefund);
assert.deepEqual(p.allocated,new Set(route));
assert.equal(p.jewels.get(socket.key).target,otherStart.key);
assert.deepEqual(summary([{stats:[['10% increased Fire Damage','火ダメージが10%増加する'],['5% increased Fire Damage','火ダメージが5%増加する']]}]),['火ダメージが15%増加する / 15% increased Fire Damage']);
console.log('Verified ascendancy layouts, allocation, point accounting, jewel paths, refunds and bilingual summary.');
const duelist=data.classes.findIndex(c=>c.en==='Duelist');
p.setClass(duelist);
p.setAsc(data.classes[duelist].asc.find(a=>a.en==='Master at Arms').id);
const lessons=[...p.nodes.values()].find(n=>n.en==='Lessons in War');
const molten=[...p.nodes.values()].find(n=>n.en==='Molten Offering');
allocate(lessons.key);
assert.deepEqual(p.path(molten.key),[]);
const [fire,ice]=lessons.variants;
p.choose(lessons.key,fire.effect);
allocate(molten.key);
const fireBuild=p.snapshot();
p.choose(lessons.key,ice.effect);
assert.ok(!p.allocated.has(molten.key));
assert.deepEqual(p.path(molten.key),[]);
p.restore(fireBuild);
assert.ok(p.allocated.has(molten.key));
assert.ok(p.effects(lessons).some(([en])=>en.includes('Forge of the Molten One')));

p.setClass(data.classes.findIndex(c=>c.en==='Druid'));
p.setAsc('Druid1');
const unseenPath=5571, hiddenForms=479;
assert.ok(p.visible(p.nodes.get(hiddenForms)));
assert.deepEqual(p.path(hiddenForms),[]);
allocate(unseenPath);
p.showUnseenPath=false;
assert.ok(p.visible(p.nodes.get(unseenPath)) && p.visible(p.nodes.get(39568)));
assert.ok(!p.visible(p.nodes.get(hiddenForms)));
assert.deepEqual(p.path(hiddenForms),[]);
p.showUnseenPath=true;
allocate(hiddenForms);
const oracleBuild=p.snapshot();
p.showUnseenPath=false;
p.prune();
assert.deepEqual(p.snapshot(),oracleBuild);
