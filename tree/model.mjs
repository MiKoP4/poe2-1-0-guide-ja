export const radiusScale = 1.2;
export const baseRadii = [700, 805, 910, 1050];
export const ringBands = [[455,665],[560,770],[665,875],[770,980],[875,1085],[980,1190],[1155,1365],[1260,1470]];
export const label = n => [n.ja, n.en].filter(Boolean).join(' / ');

export class Planner {
  constructor(data) {
    this.data = data;
    this.showUnseenPath = true;
    this.allocated = new Set();
    this.jewels = new Map();
    this.choices = new Map();
    this.setClass(data.classes.findIndex(c => c.asc.length));
  }

  snapshot() {
    return {asc:this.ascId, points:new Set(this.allocated), jewels:structuredClone(this.jewels), choices:new Map(this.choices)};
  }

  restore(state) {
    if(this.ascId!==state.asc)this.setAsc(state.asc);
    this.allocated=state.points;
    this.jewels=state.jewels;
    this.choices=new Map(state.choices);
  }

  setClass(index) {
    this.classIndex = index;
    this.allocated.clear();
    this.jewels.clear();
    this.choices.clear();
    this.setAsc('');
  }

  setAsc(id) {
    const cls = this.data.classes[this.classIndex];
    const asc = cls.asc.find(a => a.id === id);
    const pairs = {...cls.pairs, ...asc?.pairs};
    const originals = this.data.nodes;
    // Alternate ascendancies share the geometry of the nodes they override.
    const parent = Object.keys(asc?.pairs || {}).map(k => originals[k]?.ascendancyId).find(Boolean);
    const branch = Object.values(originals).some(n => n.isAscendancyStart && n.ascendancyId === id) ? id : parent;
    this.nodes = new Map();
    this.ascId = id;
    for (const [key, base] of Object.entries(originals)) {
      if (base.ascendancyId && base.ascendancyId !== branch) continue;
      if (base.isMastery) continue;
      const override = this.data.overrides[pairs[key]];
      const n = {...base, ...override, newIn10:(override ?? base).newIn10, key: Number(key), asc: !!base.ascendancyId, links: []};
      if (n.classStartIndex?.includes(this.classIndex)) {
        this.start = n.key;
        Object.assign(n, {ja: cls.ja, en: cls.en});
      }
      if (n.isAscendancyStart && asc) Object.assign(n, {ja: asc.ja, en: asc.en});
      this.nodes.set(n.key, n);
    }
    this.edges = this.data.edges.filter(([u,v]) => {
      const a = this.nodes.get(u), b = this.nodes.get(v);
      if (!a || !b || a.asc !== b.asc) return false;
      a.links.push(v);
      b.links.push(u);
      return true;
    });
    this.prune();
  }

  roots(reached) {
    const roots = [this.start];
    for (const n of this.nodes.values()) if (n.isAscendancyStart) roots.push(n.key);
    for (const [socket, jewel] of this.jewels) {
      if (reached.has(socket) && jewel.kind === 'split') roots.push(jewel.target);
    }
    return new Set(roots);
  }

  visible(n) {
    return this.showUnseenPath || !n.unlockConstraint?.nodes.includes(5571);
  }

  unlocked(n, reached) {
    const rule = n.unlockConstraint;
    return !rule || ((!rule.ascendancy || rule.ascendancy === this.ascId) && rule.nodes.every(id => reached.has(id) || [...this.choices].some(([key,effect]) => effect === id && reached.has(key))));
  }

  remote(n, reached) {
    if (n.asc || n.classStartIndex || n.isJewelSocket || n.isBlighted) return false;
    for (const [socket, j] of this.jewels) {
      if (!reached.has(socket)) continue;
      if (j.kind === 'void' && j.target !== n.key && this.inRange(n, j.target, 0, baseRadii[0])) return true;
      if (j.kind === 'meta' && this.inRange(n, socket, ...ringBands[j.band])) return true;
    }
    return false;
  }

  inRange(n, center, inner, outer) {
    const c = this.nodes.get(center);
    if (!c || n.asc) return false;
    const r = Math.hypot(n.x - c.x, n.y - c.y) / radiusScale;
    return r >= inner && r <= outer;
  }

  // Only nodes connected to a real start may extend a path outside a jewel's radius.
  connected(reached) {
    const roots = this.roots(reached);
    const queue = [...roots];
    const visited = new Set(queue);
    for (let i=0; i<queue.length; i++) {
      for (const key of this.nodes.get(queue[i])?.links || []) {
        if (visited.has(key) || !this.allocated.has(key)) continue;
        const n = this.nodes.get(key);
        if (n.classStartIndex || !this.unlocked(n, reached)) continue;
        visited.add(key);
        queue.push(key);
      }
    }
    return visited;
  }

  prune() {
    let reached = new Set();
    for (;;) {
      const next = this.connected(reached);
      for (const key of this.allocated) {
        const n = this.nodes.get(key);
        if (n && this.unlocked(n, reached) && this.remote(n, reached)) next.add(key);
      }
      if (next.size === reached.size) break;
      reached = next;
    }
    this.allocated = new Set([...this.allocated].filter(k => reached.has(k) && this.nodes.has(k)));
    for (const key of this.choices.keys()) if (!this.allocated.has(key)) this.choices.delete(key);
    for (const key of this.jewels.keys()) if (!this.allocated.has(key)) this.jewels.delete(key);
  }

  path(key) {
    const target = this.nodes.get(key);
    if (!target || !this.visible(target) || target.classStartIndex || target.isAscendancyStart || !this.unlocked(target,this.allocated)) return [];
    if (this.remote(target,this.allocated)) return [key];
    const queue = [...this.connected(this.allocated)];
    const prev = new Map(queue.map(k => [k,null]));
    for (let i=0; i<queue.length; i++) {
      const n = this.nodes.get(queue[i]);
      if (n.asc !== target.asc) continue;
      for (const k of n.links) {
        const m = this.nodes.get(k);
        if (prev.has(k) || m.classStartIndex || !this.visible(m) || !this.unlocked(m,this.allocated)) continue;
        prev.set(k,n.key);
        if (k === key) {
          const route = [];
          for (let p=k; prev.get(p) != null; p=prev.get(p)) route.push(p);
          return route.reverse();
        }
        queue.push(k);
      }
    }
    return [];
  }

  toggle(key) {
    if (this.allocated.delete(key)) {
      this.prune();
      return true;
    }
    const route = this.path(key);
    for (const id of route) {
      const parent = this.nodes.get(id).multipleChoiceParent;
      if (parent) for (const old of this.allocated) {
        if (this.nodes.get(old).multipleChoiceParent === parent) this.allocated.delete(old);
      }
      this.allocated.add(id);
    }
    return !!route.length;
  }

  choose(key,effect) {
    const n=this.nodes.get(key);
    if (!this.allocated.has(key) || !n?.variants?.some(v=>v.effect===effect)) return;
    this.choices.set(key,effect);
    this.prune();
  }

  effects(n) {
    const variant=n.variants?.find(v=>v.effect===this.choices.get(n.key));
    return variant ? [...n.stats,...variant.stats] : n.stats;
  }

  points() {
    let passive = 0, asc = 0;
    for (const k of this.allocated) {
      const n = this.nodes.get(k);
      if (n.isFree || n.multipleChoiceParent) continue;
      if (n.asc) asc++;
      else passive++;
    }
    return {passive, asc};
  }
}

// Sum only simple additive modifiers. Conditional, multiplicative and compound
// lines retain their original wording and a count of occurrences.
export function summary(nodes) {
  const rows = new Map();
  for (const n of nodes) for (const [en,ja] of n.stats) {
    const numbers = en.match(/\d+(?:\.\d+)?/g) || [];
    const simple = numbers.length === 1 && /^(?:\+\d|\d+(?:\.\d+)?% (?:increased|reduced) )/.test(en)
      && !/\b(?:per|while|if|for each|when|instead)\b/i.test(en)
      && (ja.match(/\d+(?:\.\d+)?/g) || []).length === 1;
    const value = numbers[0];
    const e = simple ? en.replace(value,'□') : en;
    const j = simple ? ja.replace(/\d+(?:\.\d+)?/,'□') : ja;
    const key = e+'\n'+j;
    const row = rows.get(key) || {e,j,count:0,total:0,simple};
    row.count++;
    if (simple) row.total += Number(value);
    rows.set(key,row);
  }
  return [...rows.values()].map(r => r.simple
    ? label({ja:r.j.replace('□',Number(r.total.toFixed(3))),en:r.e.replace('□',Number(r.total.toFixed(3)))})
    : label({ja:r.j,en:r.e}) + (r.count>1 ? ' ×'+r.count : ''));
}
