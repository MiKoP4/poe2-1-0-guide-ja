import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Planner,summary,baseRadii,ringBands,radiusScale} from '../tree/model.mjs';

const data=JSON.parse(fs.readFileSync(new URL('../tree/snapshot.json',import.meta.url)));
const p=new Planner(data);
function allocate(id){assert.ok(p.toggle(id),'expected a path to '+id);assert.ok(p.allocated.has(id))}
for(const [i,c] of data.classes.entries()){
  if(!c.asc.length)continue;
  p.setClass(i);
  for(const a of c.asc){
    p.setAsc(a.id);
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
assert.deepEqual(baseRadii.map(r=>r*radiusScale),[1200,1380,1560,1800]);
assert.deepEqual(ringBands.map(b=>b.map(r=>r*radiusScale)),[
  [780,1140],[960,1320],[1140,1500],[1320,1680],[1500,1860],[1680,2040],[1980,2340],[2160,2520]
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
assert.ok(p.remote(probe(keystone,1199),p.allocated));
assert.ok(!p.remote(probe(keystone,1201),p.allocated));
assert.ok(p.inRange(probe(socket,1799),socket.key,0,baseRadii[3]));
assert.ok(!p.inRange(probe(socket,1801),socket.key,0,baseRadii[3]));
assert.deepEqual(p.path(remote.key),[remote.key]);
assert.notDeepEqual(p.path(keystone.key),[keystone.key]);
allocate(remote.key);
p.jewels.clear();p.prune();
assert.ok(!p.allocated.has(remote.key));
p.jewels.set(socket.key,{kind:'meta',band:4});
for(const [distance,expected] of [[1499,false],[1501,true],[1859,true],[1861,false]]){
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
