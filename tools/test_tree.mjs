import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Planner,summary} from '../tree/model.mjs';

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
assert.deepEqual(p.path(remote.key),[remote.key]);
assert.notDeepEqual(p.path(keystone.key),[keystone.key]);
allocate(remote.key);
p.jewels.clear();p.prune();
assert.ok(!p.allocated.has(remote.key));
p.jewels.set(socket.key,{kind:'meta',band:4});
assert.ok([...p.nodes.values()].some(n=>p.remote(n,p.allocated)));
const otherStart=[...p.nodes.values()].find(n=>n.classStartIndex&&n.key!==p.start);
p.jewels.set(socket.key,{kind:'split',target:otherStart.key});
assert.ok(otherStart.links.some(id=>p.path(id).length===1));
p.toggle(route[0]);
assert.equal(p.allocated.size,0);
assert.equal(p.jewels.size,0);
assert.deepEqual(summary([{stats:[['10% increased Fire Damage','火ダメージが10%増加する'],['5% increased Fire Damage','火ダメージが5%増加する']]}]),['火ダメージが15%増加する / 15% increased Fire Damage']);
console.log('Verified ascendancy layouts, allocation, point accounting, jewel paths, refunds and bilingual summary.');
