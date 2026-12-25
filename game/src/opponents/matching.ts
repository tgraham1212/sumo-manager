// Pairs people up so that everyone has an opponent and the pairs suit each other as well as they
// can. This is Edmonds' "blossom" method, in the form that works on a table of weights:
// https://en.wikipedia.org/wiki/Blossom_algorithm
//
// Everyone holds a price. A pair is "tight" when their two prices just pay for it. The method keeps
// changing prices until enough pairs are tight, and re-pairs along chains of tight pairs. A ring
// with an odd number of people is treated as one person, called a ring below, until it is opened.

/** How badly two people suit each other, by their places in a list. Infinity means never. */
export type Cost = (a: number, b: number) => number;

/** Costs are compared in thousandths, because the method needs whole numbers. */
const STEPS = 1000;

/** The opponent of each person in the list. It fails only if no way to pair them all exists. */
export function pairUp(count: number, cost: Cost): number[] {
  const costs: number[] = [];
  let high = 0;
  for (let a = 0; a < count; a++) {
    for (let b = a + 1; b < count; b++) {
      const value = Math.round(cost(a, b) * STEPS);
      costs.push(value);
      if (value < Infinity) high = Math.max(high, value);
    }
  }
  // From costs to weights: even numbers above 0, and 0 for pairs that are never made.
  const weights = costs.map((value) => (value < Infinity ? 2 * (high - value) + 2 : 0));
  const partner = heaviest(count, weights);
  if (!partner) throw new Error(`These ${count} wrestlers cannot all be paired`);
  return partner;
}

const FREE = -1; // not reached yet
const OUTER = 0; // can take a new opponent
const INNER = 1; // must keep the present one for now

/**
 * The way to pair everyone that has the highest total weight, or undefined if there is no way.
 * The weights are listed as (0,1), (0,2)... (1,2)...
 */
function heaviest(count: number, weights: readonly number[]): number[] | undefined {
  // People are 1 to count, and rings are the numbers above. 0 means nobody.
  const size = count + (count >> 1) + 2;
  // The best real pair between any two people or rings, and its weight (0 if there is none).
  const one = new Int32Array(size * size);
  const two = new Int32Array(size * size);
  const weight = new Float64Array(size * size);
  const inside = new Int32Array(size * size); // which part of a ring holds a person
  const price = new Float64Array(size);
  const partner = new Int32Array(size);
  const slack = new Int32Array(size); // the outer person nearest to a tight pair with this one
  const whole = new Int32Array(size); // the outermost ring that someone is in, or themselves
  const parent = new Int32Array(size);
  const state = new Int8Array(size);
  const passed = new Int32Array(size);
  const parts: number[][] = Array.from({ length: size }, () => []);
  let top = count; // the highest number in use
  let pass = 0;
  let queue: number[] = [];

  const at = (a: number, b: number): number => a * size + b;
  const spare = (pair: number): number =>
    price[one[pair]] + price[two[pair]] - 2 * weight[at(one[pair], two[pair])];

  function compareSlack(a: number, x: number): void {
    if (slack[x] === 0 || spare(at(a, x)) < spare(at(slack[x], x))) slack[x] = a;
  }
  function findSlack(x: number): void {
    slack[x] = 0;
    for (let a = 1; a <= count; a++) {
      if (weight[at(a, x)] > 0 && whole[a] !== x && state[whole[a]] === OUTER) compareSlack(a, x);
    }
  }
  function enqueue(x: number): void {
    if (x <= count) queue.push(x);
    else parts[x].forEach(enqueue);
  }
  function setWhole(x: number, ring: number): void {
    whole[x] = ring;
    if (x > count) for (const part of parts[x]) setWhole(part, ring);
  }
  /** The place of a part, after turning the ring so that an even number of parts comes before. */
  function evenPlace(ring: number, part: number): number {
    const place = parts[ring].indexOf(part);
    if (place % 2 === 0) return place;
    parts[ring] = [parts[ring][0], ...parts[ring].slice(1).reverse()];
    return parts[ring].length - place;
  }
  function setPartner(a: number, b: number): void {
    const pair = at(a, b);
    partner[a] = two[pair];
    if (a <= count) return;
    const part = inside[at(a, one[pair])];
    const place = evenPlace(a, part);
    for (let i = 0; i < place; i++) setPartner(parts[a][i], parts[a][i ^ 1]);
    setPartner(part, b);
    parts[a] = [...parts[a].slice(place), ...parts[a].slice(0, place)];
  }
  function rePair(from: number, to: number): void {
    for (let a = from, b = to; ; ) {
      const left = whole[partner[a]];
      setPartner(a, b);
      if (left === 0) return;
      setPartner(left, whole[parent[left]]);
      a = whole[parent[left]];
      b = left;
    }
  }
  /** Where the chains back from two outer people meet, or 0. */
  function meeting(from: number, to: number): number {
    pass++;
    for (let a = from, b = to; a !== 0 || b !== 0; [a, b] = [b, a]) {
      if (a === 0) continue;
      if (passed[a] === pass) return a;
      passed[a] = pass;
      a = whole[partner[a]];
      if (a !== 0) a = whole[parent[a]];
    }
    return 0;
  }
  function closeRing(a: number, start: number, b: number): void {
    let ring = count + 1;
    while (ring <= top && whole[ring] !== 0) ring++;
    top = Math.max(top, ring);
    const chain = (end: number): number[] => {
      const found: number[] = [];
      for (let x = end; x !== start; ) {
        const next = whole[partner[x]];
        found.push(x, next);
        enqueue(next);
        x = whole[parent[next]];
      }
      return found;
    };
    price[ring] = 0;
    state[ring] = OUTER;
    partner[ring] = partner[start];
    parts[ring] = [start, ...chain(a).reverse(), ...chain(b)];
    setWhole(ring, ring);
    for (let x = 1; x <= top; x++) weight[at(ring, x)] = weight[at(x, ring)] = 0;
    for (let x = 1; x <= count; x++) inside[at(ring, x)] = 0;
    for (const part of parts[ring]) {
      for (let x = 1; x <= top; x++) {
        if (weight[at(part, x)] === 0) continue;
        if (weight[at(ring, x)] === 0 || spare(at(part, x)) < spare(at(ring, x))) {
          copyPair(at(part, x), at(ring, x));
          copyPair(at(x, part), at(x, ring));
        }
      }
      for (let x = 1; x <= count; x++) if (inside[at(part, x)] !== 0) inside[at(ring, x)] = part;
    }
    findSlack(ring);
  }
  function copyPair(from: number, to: number): void {
    one[to] = one[from];
    two[to] = two[from];
    weight[to] = weight[from];
  }
  function openRing(ring: number): void {
    for (const part of parts[ring]) setWhole(part, part);
    const entry = inside[at(ring, one[at(ring, parent[ring])])];
    const place = evenPlace(ring, entry);
    for (let i = 0; i < place; i += 2) {
      const [inner, outer] = [parts[ring][i], parts[ring][i + 1]];
      parent[inner] = one[at(outer, inner)];
      state[inner] = INNER;
      state[outer] = OUTER;
      slack[inner] = 0;
      findSlack(outer);
      enqueue(outer);
    }
    state[entry] = INNER;
    parent[entry] = parent[ring];
    for (const part of parts[ring].slice(place + 1)) {
      state[part] = FREE;
      findSlack(part);
    }
    whole[ring] = 0;
  }
  /** Follows a tight pair. True if it led to one more pair. */
  function follow(pair: number): boolean {
    const a = whole[one[pair]];
    const b = whole[two[pair]];
    if (state[b] === FREE) {
      parent[b] = one[pair];
      state[b] = INNER;
      const next = whole[partner[b]];
      slack[b] = slack[next] = 0;
      state[next] = OUTER;
      enqueue(next);
    } else if (state[b] === OUTER) {
      const start = meeting(a, b);
      if (start === 0) {
        rePair(a, b);
        rePair(b, a);
        return true;
      }
      closeRing(a, start, b);
    }
    return false;
  }
  /** Finds one more pair, re-pairing others where needed. False if that cannot be done. */
  function addPair(): boolean {
    state.fill(FREE);
    slack.fill(0);
    queue = [];
    for (let x = 1; x <= top; x++) {
      if (whole[x] !== x || partner[x] !== 0) continue;
      parent[x] = 0;
      state[x] = OUTER;
      enqueue(x);
    }
    for (;;) {
      for (const a of queue) {
        if (state[whole[a]] === INNER) continue;
        for (let b = 1; b <= count; b++) {
          const pair = at(a, b);
          if (weight[pair] === 0 || whole[a] === whole[b]) continue;
          if (spare(pair) > 0) compareSlack(a, whole[b]);
          else if (follow(pair)) return true;
        }
      }
      if (!changePrices()) return false;
      queue = [];
      for (let x = 1; x <= top; x++) {
        if (whole[x] !== x || slack[x] === 0 || whole[slack[x]] === x) continue;
        const pair = at(slack[x], x);
        if (spare(pair) === 0 && follow(pair)) return true;
      }
      for (let x = count + 1; x <= top; x++) {
        if (whole[x] === x && state[x] === INNER && price[x] === 0) openRing(x);
      }
    }
  }
  /** Changes prices until one more pair is tight or a ring opens. False if neither can happen. */
  function changePrices(): boolean {
    let change = Infinity;
    for (let x = 1; x <= top; x++) {
      if (whole[x] !== x) continue;
      if (x > count && state[x] === INNER) change = Math.min(change, price[x] / 2);
      if (slack[x] === 0 || state[x] === INNER) continue;
      const left = spare(at(slack[x], x));
      change = Math.min(change, state[x] === FREE ? left : left / 2);
    }
    if (change === Infinity) return false;
    for (let x = 1; x <= top; x++) {
      const now = state[whole[x]];
      if (now === FREE || (x > count && whole[x] !== x)) continue;
      const step = x > count ? -2 * change : change;
      price[x] += now === OUTER ? -step : step;
    }
    return true;
  }

  let next = 0;
  for (let a = 1; a <= count; a++) {
    whole[a] = a;
    inside[at(a, a)] = a;
    for (let b = 1; b <= count; b++) {
      one[at(a, b)] = a;
      two[at(a, b)] = b;
    }
    for (let b = a + 1; b <= count; b++) {
      weight[at(a, b)] = weight[at(b, a)] = weights[next++];
      price[a] = Math.max(price[a], weight[at(a, b)]);
      price[b] = Math.max(price[b], weight[at(a, b)]);
    }
  }
  // A quick start: lower each price until it is just enough, and join those who are tight.
  let paired = 0;
  for (let a = 1; a <= count; a++) {
    let best = 0;
    for (let b = 1; b <= count; b++) {
      if (weight[at(a, b)] > 0 && (best === 0 || spare(at(a, b)) < spare(at(a, best)))) best = b;
    }
    if (best === 0) return undefined;
    price[a] -= spare(at(a, best));
    if (partner[a] !== 0 || partner[best] !== 0) continue;
    partner[a] = best;
    partner[best] = a;
    paired += 2;
  }
  for (; paired < count; paired += 2) if (!addPair()) return undefined;
  return Array.from(partner.subarray(1, count + 1), (b) => b - 1);
}
