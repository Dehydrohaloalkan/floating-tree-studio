import {tr,fmt} from './units.js';
import {inventory, types, mountHeight} from './inventory.js';

const round = n => Math.round(n * 10) / 10;
const turn = 2 * Math.PI;
const levelTolerance = 0.15;
const epsilon = 1e-7;
const no = item => '№' + String(item.id).padStart(2, '0');
export const initialSettings = {boardWidth:43, boardDepth:59, baseRadius:21.5, spread:65, flatBottom:false, ceilingGap:0, treeHeight:70, layoutSeed:20261126, layoutStyle:'rings', allowance:10, lines:true, grid:true};
const omitted = new Set(['pinkIcicle', 'silverIcicle', 'cobalt', 'champagne', 'laceStar']);
const activeInventory = inventory.filter(item => !omitted.has(item.type));
const topperId = 2;
const defaultTreeGap = 30;
const initialTiers = [
  [topperId], [18,5,16,37], [7,22,11,32,19,23], [15,24,13,25,27,33,9,21],
  [34,8,39,29,28,40,36,38,31,3], [1,4,20,43,42,45,44,12,46,41,47,35,48,10]
];
const standardCenters = [10,20,30,41,52,64];
const holeInset = 1.5;

// The visible body starts below both the wire eye and the metal crown.
export const bodyCenterOffset = item => (item.height + mountHeight(item)) / 2;
const bodyCenter = item => item.drop + bodyCenterOffset(item);
export const isTopStar = item => (item.photoId || item.batchId) ? item.pinned : item.id === topperId && item.type === 'facetedStar';

export function getBaseRadius(settings = initialSettings) {
  const positive = (value,fallback) => Number.isFinite(value) && value>0 ? value : fallback;
  const limit = Math.min(positive(settings.boardWidth,initialSettings.boardWidth),
    positive(settings.boardDepth,initialSettings.boardDepth)) / 2;
  return Math.min(positive(settings.baseRadius,limit),limit);
}

// Mulberry32 keeps the placement recipe stable while a slider changes its amplitude.
function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ state >>> 15,state | 1);
    mixed ^= mixed + Math.imul(mixed ^ mixed >>> 7,mixed | 61);
    return ((mixed ^ mixed >>> 14) >>> 0) / 4294967296;
  };
}

function shuffled(items,random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const ringCounts = initialTiers.map(tier => tier.length);

// The six positions on the third tier allow three side stars at 120°.
const sideStarTier = 2;
const isSideStar = item => !isTopStar(item) && (item.type === 'facetedStar' || item.type === 'ribbedStar');

function randomTiers(items, compact, counts, random) {
  const top = items.find(isTopStar);
  const stars = shuffled(items.filter(isSideStar),random);
  // Size remains the main ordering even when there is plenty of room. The
  // random component allows neighbouring sizes to trade places between tiers.
  const sorted = items.filter(item => item!==top && !isSideStar(item))
    .map(item => ({item,rank:item.width+random()*(compact ? 0.35 : 1.8)}))
    .sort((a,b) => a.rank-b.rank)
    .map(entry => entry.item);
  let start=0;
  return counts.map((count,k) => {
    if (!k) return [top];
    const n = k===sideStarTier ? count-stars.length : count;
    const ring = shuffled(sorted.slice(start,start+n),random);
    start+=n;
    if (k!==sideStarTier) return ring;
    return stars.flatMap((star,i) => [star,ring[i]]);
  });
}

const isBall = item => ['ball','ribbedBall'].includes(types[item.type].shape);

// The slots are fixed in space. Reassign ornaments to penalise both short 3D
// distances and identical nearest neighbours, including across adjacent rings.
function mixRingSlots(slots,clearance) {
  const n = slots.length, weights = new Float32Array(n*n);
  const groups = slots.map(slot => slot.item.type);
  for (let i=0; i<n; i++) {
    let nearest=-1, dMin=Infinity;
    for (let j=0; j<n; j++) {
      if (i===j) continue;
      const a=slots[i], b=slots[j];
      const d2=(a.x-b.x)**2+(a.z-b.z)**2+(a.center-b.center)**2;
      if (i<j) weights[i*n+j]=weights[j*n+i]=1/(1+(d2/115)**2);
      if (d2<dMin) {dMin=d2;nearest=j;}
    }
    weights[i*n+nearest]+=.32;
    weights[nearest*n+i]+=.32;
  }
  function fits(item,slot,other) {
    return slots.every(neighbour => neighbour===slot || neighbour===other || neighbour.tier!==slot.tier ||
      (neighbour.x-slot.x)**2+(neighbour.z-slot.z)**2 >= ((neighbour.item.width+item.width)/2+clearance)**2);
  }
  for (let pass=0; pass<3; pass++) {
    let changed=false;
    for (let i=1; i<n; i++) for (let j=i+1; j<n; j++) {
      const a=slots[i], b=slots[j], ga=groups[i], gb=groups[j];
      if (ga===gb || isSideStar(a.item) || isSideStar(b.item)) continue;
      if (a.tier!==b.tier && (a.item.width!==b.item.width || a.item.height!==b.item.height)) continue;
      let gain=0;
      for (let k=0; k<n; k++) {
        if (k===i || k===j) continue;
        const weight=weights[i*n+k]-weights[j*n+k];
        if (groups[k]===ga) gain+=weight;
        else if (groups[k]===gb) gain-=weight;
      }
      if (gain<=.0001 || !fits(a.item,b,a) || !fits(b.item,a,b)) continue;
      [a.item,b.item]=[b.item,a.item];
      [groups[i],groups[j]]=[gb,ga];
      changed=true;
    }
    if (!changed) break;
  }
}

function arrange(tiers, settings, random, clearance, preferred = null) {
  // All distances are centimetres. Leave enough margin for rounding both X/Z to millimetres.
  const rounding = 0.15;
  let precedingEdge = 0;
  let previousBottom = 0;
  const rings = tiers.map((members,k) => {
    const width = Math.max(...members.map(item => item.width));
    const rotation = random ? random() * turn : k * 0.71;
    const step = turn/members.length;
    const angles = members.map((item,i) => {
      if (preferred) return preferred[k].angles[i];
      const jitter = random && k && !isSideStar(item) ? (random()-.5)*.09 : 0;
      return rotation+(i+jitter)*step;
    });
    const center = Math.max(preferred?.[k].center ?? standardCenters[k], previousBottom + clearance + rounding + Math.max(...members.map(bodyCenterOffset)));
    previousBottom = center + Math.max(...members.map(item => item.height - bodyCenterOffset(item)));
    let radius = k ? precedingEdge + clearance + rounding : 0;
    for (let i = 1; i < members.length; i++) {
      for (let j = 0; j < i; j++) {
        const chord = 2 * Math.abs(Math.sin((angles[i] - angles[j]) / 2));
        const separation = (members[i].width + members[j].width) / 2 + clearance + rounding;
        radius = Math.max(radius, separation / chord);
      }
    }
    precedingEdge = radius + width / 2;
    return {members, angles, radius, center, width};
  });
  let spare = Infinity;
  for (let k = 1; k < rings.length; k++) {
    const {radius, width} = rings[k];
    const limit = getBaseRadius(settings) - holeInset - rounding;
    if (radius > limit) return null;
    const share = k / (rings.length - 1);
    spare = Math.min(spare, Math.max(0, limit - width/2 - radius) / share);
  }
  const last = rings.length-1;
  rings.forEach((ring,k) => {ring.radius+=spare*k/last;});
  if (!preferred) {
    const tip = rings[0];
    const tipDrop = round(tip.center-bodyCenterOffset(tip.members[0]));
    const bottomOffset = Math.max(...rings[last].members.map(item => item.height-bodyCenterOffset(item)));
    const height = settings.treeHeight ?? initialSettings.treeHeight;
    const end = tipDrop + height - bottomOffset;
    if (end<=tip.center) return null;
    for (let k=1; k<=last; k++) rings[k].center=tip.center+(end-tip.center)*k/last;
  }
  const slots = rings.flatMap(({members,angles,radius,center},tier) => {
    return members.map((item,i) => ({item,tier,center,x:round(radius*Math.cos(angles[i])),z:round(radius*Math.sin(angles[i]))}));
  });
  if (!preferred) mixRingSlots(slots,clearance);
  const positions=new Map(slots.map(({item,x,z,center}) =>
    [item.id,{x,z,drop:round(center-bodyCenterOffset(item))}]));
  return positions;
}

function fixedPositions(items, settings) {
  const byId = new Map(items.map(item => [item.id,item]));
  const original = initialTiers.map(tier => tier.map(id => byId.get(id)));
  const top = original[0][0];
  const sorted = items.filter(item => item!==top).sort((a,b) => a.width-b.width || a.id-b.id);
  let start=0;
  const compact = [[top],...ringCounts.slice(1).map(count => {
    const ring=sorted.slice(start,start+count);
    start+=count;
    return ring.map((_,i) => i%2 ? ring.at(-1-Math.floor(i/2)) : ring[i/2]);
  })];
  const candidates=[original,compact];
  // Retain the original starting tree and its size-ordered fallback, moving
  // only the three ornaments that must exchange places with side stars.
  for (const tiers of candidates) {
    const middle=tiers[sideStarTier];
    const move=[];
    tiers.forEach((ring,k) => ring.forEach((item,i) => {
      if (isSideStar(item) && (k!==sideStarTier || i%2!==0)) move.push({ring,i});
    }));
    for (let i=0;i<middle.length;i+=2) {
      if (isSideStar(middle[i])) continue;
      const source=move.pop();
      [source.ring[source.i],middle[i]]=[middle[i],source.ring[source.i]];
    }
  }
  for (const clearance of [0.8,0.65,0.5,0.25,0.04]) {
    for (const tiers of candidates) {
      const positions = arrange(tiers,settings,false,clearance);
      if (positions && !layoutIssues(items.map(item => ({...item,...positions.get(item.id)})),settings).length) return positions;
    }
  }
  return null;
}

export function initialItems() {
  const positions = fixedPositions(activeInventory,initialSettings);
  const shift = defaultTreeGap-positions.get(topperId).drop;
  return activeInventory.map(item => {
    const position = positions.get(item.id);
    return {...item,...position,drop:round(position.drop+shift)};
  });
}

// A single seed fixes the size ordering, star band and winding as the spread changes.
function scatterRecipe(items,random) {
  const top = items.find(isTopStar);
  const sideStars = shuffled(items.filter(isSideStar),random);
  const ranked = items.filter(item => item!==top && !sideStars.includes(item)).map(item => ({
    item, order:item.width+random()*2.4, jitter:random()-.5, azimuth:random()-.5,
    seed:Math.floor(random()*4294967296)
  })).sort((a,b) => a.order-b.order);
  return {
    top, sideStars, ranked, phase:random()*turn, starPhase:random()*turn, basePhase:random()*turn,
    starLevel:.49+.08*random(), winding:random()<.5 ? -1 : 1, twist:(random()-.5)*1.1
  };
}

function interleaveBase(entries) {
  const groups=new Map();
  for (const entry of entries) {
    const key=entry.item.type;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(entry);
  }
  const ordered=[...groups.values()].sort((a,b) => b.length-a.length).flat();
  const base=[];
  let index=0;
  for (const entry of ordered) {
    base[index]=entry;
    index+=2;
    if (index>=entries.length) index=1;
  }
  return base;
}

function scatterPositions(recipe,settings,clearance,attempt) {
  const radius=getBaseRadius(settings)-holeInset-.1;
  const {top,sideStars,ranked}=recipe;
  if (radius<=0 || sideStars.length!==3) return null;
  const spread=Math.max(0,Math.min(100,settings.spread ?? 65))/100;
  const bottomGroup=settings.flatBottom ? interleaveBase(ranked.filter(entry=>isBall(entry.item)).slice(-8)) : [];
  const loose=ranked.filter(entry=>!bottomGroup.includes(entry));
  const topPose={x:0,z:0,drop:defaultTreeGap};
  const tip={...top,...topPose}, apex=bodyCenter(tip);
  const height=settings.treeHeight ?? initialSettings.treeHeight;
  const bottom=tip.drop+height;
  const base=bottomGroup.map(({item})=>({...item,drop:round(bottom-item.height)}));
  if (height<top.height || base.some(item=>item.drop<tip.drop)) return null;

  // Cone area from the apex to a fraction t of its height is proportional to t².
  // Reserve three adjacent equal-area samples for a single triangular band of stars.
  const first=Math.max(.16,(top.width/2+clearance+.2)/radius);
  const last=base.length ? Math.sqrt(1-base.length/(ranked.length+sideStars.length)) : 1;
  if (first>=recipe.starLevel || recipe.starLevel>=last) return null;
  const count=loose.length+sideStars.length;
  const levelAt=i=>Math.sqrt(first*first+(last*last-first*first)*i/(count-1));
  const starIndex=Math.max(1,Math.min(count-2,Math.round((recipe.starLevel**2-first**2)/(last**2-first**2)*(count-1))));
  const levels=loose.map((entry,i)=>{
    const index=i<starIndex-1 ? i : i+sideStars.length;
    const jitter=index===0 || index===count-1 ? 0 : entry.jitter*.56*spread;
    return {fraction:levelAt(index+jitter),index};
  });
  const span=base.length ? Math.max(...base.map(bodyCenter))-apex :
    Math.min(...loose.map(({item},i)=>(bottom-apex-item.height+bodyCenterOffset(item))/levels[i].fraction));
  if (!(span>0)) return null;
  const shellRadius=center=>radius*(center-apex)/span;
  const positions=new Map([[top.id,topPose]]);
  const placed=[{item:tip,center:apex,parts:collisionParts(tip)}];
  function remember(item,x,z) {
    const posed={...item,x:round(x),z:round(z)};
    positions.set(item.id,{x:posed.x,z:posed.z,drop:item.drop});
    placed.push({item:posed,center:bodyCenter(item),parts:collisionParts(item)});
  }

  for (const [i,item] of base.entries()) {
    const angle=recipe.basePhase+i*turn/base.length+bottomGroup[i].azimuth*.17*spread;
    const r=shellRadius(bodyCenter(item));
    remember(item,r*Math.cos(angle),r*Math.sin(angle));
  }
  const starCenter=apex+span*recipe.starLevel;
  for (const [i,source] of sideStars.entries()) {
    const item={...source,drop:round(starCenter-bodyCenterOffset(source))};
    const angle=recipe.starPhase+i*turn/3;
    const r=radius*recipe.starLevel;
    if (item.drop<tip.drop || item.drop+item.height>bottom) return null;
    remember(item,r*Math.cos(angle),r*Math.sin(angle));
  }

  // The golden angle distributes successive samples around the full circumference.
  // Changes in spread perturb height within its own strip and angle along the
  // surface. A collision can only move an ornament around its circle of latitude.
  const spiralStep=recipe.winding*Math.PI*(3-Math.sqrt(5));
  const spacing=Math.sqrt(Math.PI*radius*Math.hypot(radius,span)/(ranked.length+sideStars.length));
  let previousCenter=apex;
  for (const [i,entry] of loose.entries()) {
    const {fraction,index}=levels[i];
    const item={...entry.item,drop:round(apex+span*fraction-bodyCenterOffset(entry.item))};
    const center=bodyCenter(item), r=shellRadius(center);
    if (item.drop<tip.drop || center-previousCenter<=levelTolerance || item.drop+item.height>bottom+.051) return null;
    previousCenter=center;
    const parts=collisionParts(item);
    const obstacles=placed.map(({item:other,center:otherCenter,parts:otherParts})=>{
      let required=Math.max(lineRadius(otherParts,item.drop),lineRadius(parts,other.drop));
      for (const a of otherParts) for (const b of parts) required=Math.max(required,overlapRadius(a,b));
      return {x:other.x,z:other.z,dy2:(center-otherCenter)**2,minimum2:(required+clearance+.1)**2,
        sameType:other.type===item.type};
    });
    const random=randomFrom(entry.seed+Math.imul(attempt,0x9e3779b9));
    const retryShift=attempt ? (random()-.5)*1.25 : 0;
    const preferred=recipe.phase+index*spiralStep+recipe.twist*fraction+retryShift+spread*entry.azimuth*2;
    const idealX=r*Math.cos(preferred), idealZ=r*Math.sin(preferred);
    const rotation=random()*turn;
    let best=null, bestCost=Infinity;
    for (let trial=0; trial<64; trial++) {
      const angle=trial ? rotation+trial*spiralStep : preferred;
      const x=round(r*Math.cos(angle)), z=round(r*Math.sin(angle));
      let cost=(.16+.15*spread)*((x-idealX)**2+(z-idealZ)**2);
      for (const o of obstacles) {
        const d2=(x-o.x)**2+(z-o.z)**2;
        if (d2<o.minimum2) {cost=Infinity;break;}
        const d=Math.sqrt(d2+o.dy2);
        // Keep local surface coverage even, favouring a different type when feasible.
        if (d<spacing) cost+=(1.3-.65*spread)*(spacing-d)**2;
        if (o.sameType && d<15) cost+=.55*(15-d)**2;
      }
      if (cost<bestCost) {bestCost=cost;best={x,z};}
      if (bestCost<.001) break;
    }
    if (!best) return null;
    remember(item,best.x,best.z);
  }
  return positions;
}

// Increasing ring populations leave each ornament a distinct hole on the base.
export function photoTiers(count) {
  const tiers = [];
  let remaining = count - 1;
  const levels = Math.max(1, Math.ceil((Math.sqrt(1 + 8 * remaining / 5) - 1) / 2));
  for (let k = 1; k <= levels && remaining; k++) {
    const capacity = Math.max(1, Math.round(remaining * 2 * k / ((levels-k+1)*(levels+k))));
    const take = Math.min(remaining, capacity);
    tiers.push(take);
    remaining -= take;
  }
  return tiers;
}

// On a fixed circle of latitude each pair's required horizontal clearance
// translates to a minimum angular separation by the cosine rule.
function spaceScatterAngles(poses,clearance,catalog) {
  const constraints=[];
  for(const [i,p] of poses.entries()){
    p.parts=collisionParts(p.item,catalog);
    const start=constraints.length;
    for(let j=0;j<i;j++){
      const q=poses[j];
      if(Math.abs(p.r-q.r)>(p.item.width+q.item.width)/2+clearance)continue;
      let limit=Math.max(lineRadius(p.parts,q.item.drop),lineRadius(q.parts,p.item.drop));
      for(const a of p.parts)for(const b of q.parts)limit=Math.max(limit,overlapRadius(a,b));
      limit+=clearance; // Includes rounding both holes to the nearest millimetre.
      if(limit<=Math.abs(p.r-q.r))continue;
      if(limit>=p.r+q.r)return false;
      const cosine=(p.r*p.r+q.r*q.r-limit*limit)/(2*p.r*q.r);
      constraints.push({p,q,angle:Math.acos(Math.min(1,Math.max(-1,cosine)))});
    }
    const neighbours=constraints.slice(start);
    const preferred=p.angle;
    let best=Infinity;
    for(let trial=0;trial<72;trial++){
      const offset=Math.ceil(trial/2)*(trial%2 ? 1 : -1)*turn/72;
      const angle=preferred+offset;
      let cost=0;
      for(const edge of neighbours){
        const diff=angle-edge.q.angle;
        const arc=Math.abs(diff-turn*Math.round(diff/turn));
        cost+=Math.max(0,edge.angle-arc)**2;
      }
      if(cost<best){best=cost;p.angle=angle;}
      if(!cost)break;
    }
  }
  for(let pass=0;pass<110;pass++){
    let worst=0;
    for(const {p,q,angle} of constraints){
      const difference=p.angle-q.angle;
      const arc=difference-turn*Math.round(difference/turn);
      const shortfall=angle-Math.abs(arc);
      if(shortfall<=0)continue;
      worst=Math.max(worst,shortfall);
      const shift=(shortfall+.0001)*Math.sign(arc||1)*.52;
      p.angle+=shift;q.angle-=shift;
    }
    if(worst<.0005)break;
  }
  for(const {item,r,angle} of poses){
    item.x=round(r*Math.cos(angle));item.z=round(r*Math.sin(angle));
  }
  return true;
}

function scatterCustomItems(rest,tip,settings,random,radius,height,clearance,catalog,compactness) {
  const count=rest.length;
  const spread=Math.max(0,Math.min(100,settings.spread ?? 65))/100;
  const flatCount=settings.flatBottom && count>=2 ? Math.max(2,Math.round(Math.sqrt(count))) : 1;
  const phase=random()*turn, step=Math.PI*(3-Math.sqrt(5))*(random()<.5 ? -1 : 1);
  const apex=bodyCenter(tip), bottom=tip.drop+height;
  if(compactness && !customRings(rest,tip,random,radius,height,clearance))return false;
  const tipClearance=(tip.width/2+clearance)/radius;
  const verticalGap=tipClearance*(height-tip.height);
  const inner=Math.min(.8,verticalGap>=rest[0].height ? tipClearance : tipClearance+rest[0].width/(2*radius));
  const poses=[{item:tip,r:0,angle:0}];
  for(const [i,item] of rest.entries()){
    const atBase=i>=count-flatCount;
    const t=(i+.5+(random()-.5)*.8*spread)/count;
    // Sample all the way up the cone. The blend keeps more stars and balls
    // above the middle than pure surface-area sampling on a short tree.
    const level=atBase ? 1 : inner+(1-inner)*(.55*t+.45*Math.sqrt(t));
    const offset=bodyCenterOffset(item);
    const center=apex+level*(bottom-item.height+offset-apex);
    const drop=Math.max(tip.drop+.2,center-offset);
    let angle=phase+i*step+(random()-.5)*turn*spread;
    if(compactness)angle=Math.atan2(item.z,item.x)+(random()-.5)*.24*spread;
    const ringRadius=compactness ? Math.hypot(item.x,item.z) : 0;
    item.drop=round(compactness && !atBase ? drop+(item.drop-drop)*compactness : drop);
    poses.push({item,r:bodyCenter(item)-apex,angle,ringRadius});
  }
  const depth=Math.max(...poses.map(p=>p.r));
  if(depth<=0)return false;
  for(const p of poses){
    p.r=radius*Math.max(0,p.r)/depth;
    if(compactness && p.item!==tip)p.r+=(p.ringRadius-p.r)*compactness;
  }
  return spaceScatterAngles(poses,clearance,catalog);
}

function customRings(rest,tip,random,radius,height,clearance) {
  const rings=[];
  const tiers=photoTiers(rest.length+1);
  let index=0,previousEdge=tip.width/2;
  for(const count of tiers){
    const members=rest.slice(index,index+count);
    const widest=Math.max(...members.map(item=>item.width));
    const chord=count>1 ? 2*Math.sin(Math.PI/count) : Infinity;
    const minRadius=Math.max(previousEdge+clearance,(widest+clearance)/chord);
    if(minRadius>radius)return false;
    rings.push({members,minRadius});
    previousEdge=minRadius+widest/2;
    index+=count;
  }
  const spare=radius-rings.at(-1).minRadius;
  const lastOffset=Math.max(...rings.at(-1).members.map(item=>item.height-bodyCenterOffset(item)));
  const apex=bodyCenter(tip);
  for(const [k,{members,minRadius}] of rings.entries()){
    const fraction=(k+1)/rings.length;
    const r=minRadius+fraction*spare,phase=random()*turn;
    const center=apex+fraction*(tip.drop+height-lastOffset-apex);
    for(const [i,item] of members.entries()){
      const angle=phase+i*turn/members.length;
      Object.assign(item,{x:round(r*Math.cos(angle)),z:round(r*Math.sin(angle)),drop:round(center-bodyCenterOffset(item))});
    }
  }
  return true;
}

function arrangePhotos(items,settings,style,seed,catalog) {
  const tip=items.find(isTopStar);
  if(!tip)return {error:tr('Выберите украшение для верхушки.')};
  const trial=items.map(item=>({...item}));
  const top=trial.find(isTopStar);
  Object.assign(top,{x:0,z:0,drop:Number.isFinite(tip.drop)?tip.drop:defaultTreeGap});
  const loose=trial.filter(item=>item!==top);
  const radius=getBaseRadius(settings)-.08;
  const height=settings.treeHeight ?? initialSettings.treeHeight;
  const next={...settings,layoutStyle:style,layoutSeed:seed};
  const random=randomFrom(seed);
  const attempts=items.length>300 ? 4 : 32;
  const compactStart=[0,0,.35,.65];
  for(let attempt=0;attempt<attempts;attempt++){
    const rest=shuffled(loose,random);
    if(attempt%2)rest.sort((a,b)=>a.width-b.width || a.height-b.height);
    const clearance=attempt<attempts/2 ? .4 : .16;
    // In a narrow footprint start with separated ring slots, then stagger
    // their heights and radii before solving the angular constraints.
    if(attempt===12)compactStart[3]=.82;
    const compactness=compactStart[attempt%4];
    if(rest.length){
      const placed=style==='scatter' ? scatterCustomItems(rest,top,next,random,radius,height,clearance,catalog,compactness)
        : customRings(rest,top,random,radius,height,clearance);
      if(!placed)continue;
    }
    if(trial.some(item=>item.drop<top.drop || item.drop>1000 || item.drop+item.height>top.drop+height+.051))continue;
    if(layoutIssues(trial,next,catalog).length)continue;
    for(const [i,{x,z,drop}] of trial.entries())Object.assign(items[i],{x,z,drop});
    Object.assign(settings,{layoutStyle:style,layoutSeed:seed});
    return null;
  }
  return {error:tr('Не удалось развести украшения и лески при радиусе ')+fmt(getBaseRadius(settings))+
    tr(' см и высоте ')+fmt(height)+tr(' см. Увеличьте основание или высоту ёлки.')};
}

export function shuffleTree(items,settings,style = settings.layoutStyle ?? 'rings',{seed,catalog=types} = {}) {
  if (style !== 'rings' && style !== 'scatter') return {error:tr('Выберите схему «Кольца» или «Россыпь».')};
  if (settings.customSet) return arrangePhotos(items,settings,style,seed ?? Math.floor(Math.random()*4294967296),catalog);
  if (items.length !== activeInventory.length || !items.some(isTopStar))
    return {error:tr('Для этой раскладки нужны 43 украшения и гранёная звезда №02.')};
  if (![settings.boardWidth, settings.boardDepth].every(v => Number.isFinite(v) && v > 0) || items.some(o => !(o.width > 0 && o.height > 0 && Number.isFinite(o.width) && Number.isFinite(o.height))))
    return {error:tr('Укажите положительные конечные размеры основы и украшений.')};
  const chosenSeed = Number.isInteger(seed) ? seed >>> 0 : Math.floor(Math.random()*4294967296);
  const random = randomFrom(chosenSeed);
  const recipe = style === 'scatter' ? scatterRecipe(items,random) : null;
  for (const clearance of [0.8, 0.55, 0.25, 0.04]) {
    for (let attempt = 0; attempt < 16; attempt++) {
      const positions = recipe ? scatterPositions(recipe,settings,clearance,attempt) :
        arrange(randomTiers(items, attempt >= 7, ringCounts, random), settings, random, clearance);
      if (!positions) continue;
      const candidate = items.map(item => ({...item, ...positions.get(item.id)}));
      if (layoutIssues(candidate,{...settings,layoutStyle:style}).length) continue;
      for (const item of items) Object.assign(item, positions.get(item.id));
      settings.layoutStyle = style;
      settings.layoutSeed = chosenSeed;
      return null;
    }
  }
  const radius = fmt(getBaseRadius(settings));
  return {error:tr('В круге радиусом ') + radius + tr(' см не удалось разместить все украшения с зазором. Проверьте размеры украшений или увеличьте радиус основания') +
    (recipe ? tr(' либо высоту ёлки.') : '.')};
}

// Ball silhouettes are ellipsoids. For sculpted shapes with no measured depth,
// check the outer cylinder from the inventory dimensions. The mount is much narrower.
function collisionParts(item,catalog=types) {
  const mount = mountHeight(item);
  const mid = item.drop + mount;
  const shape = catalog[item.type]?.shape;
  return [
    {lo:item.drop, hi:mid, radius:Math.max(item.width * 0.115, mount * 0.39), round:false},
    {lo:mid, hi:item.drop + item.height, radius:item.width / 2, round:shape === 'ball' || shape === 'ribbedBall'}
  ];
}

function radiusAt(p, depth) {
  if (!p.round) return p.radius;
  const fraction = (depth - p.lo) / (p.hi - p.lo);
  return 2 * p.radius * Math.sqrt(Math.max(0, fraction * (1 - fraction)));
}

// The relevant distance in plan is between a particular hole and an ornament
// under another hole. A short line only reaches the upper part of that silhouette.
function lineRadius(parts,drop) {
  let radius = 0;
  for (const p of parts) {
    if (p.lo > drop + epsilon) continue;
    radius = Math.max(radius,radiusAt(p,Math.min(drop,(p.lo+p.hi)/2)));
  }
  return radius;
}

function overlapRadius(a,b) {
  const lo = Math.max(a.lo,b.lo), hi = Math.min(a.hi,b.hi);
  if (lo > hi + epsilon) return -Infinity;
  if (!a.round && !b.round) return a.radius+b.radius;
  if (a.round !== b.round) {
    const ball = a.round ? a : b, other = a.round ? b : a;
    return other.radius+radiusAt(ball,Math.min(hi,Math.max(lo,(ball.lo+ball.hi)/2)));
  }
  const sum = h => radiusAt(a,h) + radiusAt(b,h);
  let low = lo, high = hi;
  for (let i=0; i<22; i++) {
    const left=(2*low+high)/3, right=(low+2*high)/3;
    if (sum(left)<sum(right)) low=left; else high=right;
  }
  return Math.max(sum(lo),sum(hi),sum((low+high)/2)) + 0.0001;
}

export function layoutIssues(items,settings,catalog=types) {
  const issues = [], ordered = [];
  for (const item of items) {
    if (![item.x,item.z,item.drop,item.width,item.height].every(Number.isFinite) || item.drop < 0 || item.width <= 0 || item.height <= 0) {
      issues.push(no(item) + tr(' — проверьте размеры, координаты и длину лески.'));
      continue;
    }
    const radius = Math.hypot(item.x,item.z);
    const edgeDistance = Math.min(settings.boardWidth/2 - Math.abs(item.x), settings.boardDepth/2 - Math.abs(item.z));
    if (radius > getBaseRadius(settings)+epsilon) issues.push(tr('Отверстие ') + no(item) + tr(' выходит за окружность основания.'));
    else if (edgeDistance < -epsilon) issues.push(tr('Отверстие ') + no(item) + tr(' выходит за край основания.'));
    ordered.push({item, center:bodyCenter(item), radius, edge:radius + item.width/2, parts:collisionParts(item,catalog)});
  }
  ordered.sort((a,b) => a.center-b.center);
  const top = ordered[0];
  if (!top) return issues;
  const wanted = settings.customSet ? tr('выбранное украшение №') + settings.topId : tr('гранёную звезду №02');
  if (!isTopStar(top.item)) issues.push(tr('На вершине ') + no(top.item) + tr('. Поднимите ') + wanted + tr(' выше остальных украшений.'));
  if (top.radius > epsilon) issues.push(tr('Отверстие верхнего украшения ') + no(top.item) + tr(' должно быть в центре основы (X = 0, Z = 0).'));
  for (let i = 1; i < ordered.length; i++) {
    const lower = ordered[i];
    if (lower.center - top.center <= levelTolerance + epsilon)
      issues.push(no(lower.item) + tr(' и ') + no(top.item) + tr(' делят вершину. Оставьте наверху ') + wanted + '.');
    let widest = null;
    for (let j = 0; j < i; j++) {
      const upper = ordered[j], a = upper.item, b = lower.item;
      if (settings.layoutStyle !== 'scatter' && lower.center - upper.center > levelTolerance + epsilon && (!widest || upper.edge > widest.edge)) widest = upper;
      const distance = Math.hypot(a.x-b.x,a.z-b.z);
      if (distance < epsilon) issues.push(tr('Лески ') + no(a) + tr(' и ') + no(b) + tr(' совпадают в одном отверстии.'));
      if (upper.item.drop <= b.drop + epsilon && distance <= lineRadius(upper.parts,b.drop) + epsilon)
        issues.push(tr('Леска ') + no(b) + tr(' касается украшения ') + no(a) + tr(' по его габаритам.'));
      if (lower.item.drop <= a.drop + epsilon && distance <= lineRadius(lower.parts,a.drop) + epsilon)
        issues.push(tr('Леска ') + no(a) + tr(' касается украшения ') + no(b) + tr(' по его габаритам.'));
      const touch = upper.parts.some(p => lower.parts.some(q =>
        distance <= p.radius+q.radius+epsilon && distance <= overlapRadius(p,q)+epsilon));
      if (touch) issues.push(tr('Украшения ') + no(a) + tr(' и ') + no(b) + tr(' соприкасаются по габаритам.'));
    }
    if (widest && lower.radius + epsilon < widest.edge)
      issues.push(tr('Отверстие ') + no(lower.item) + tr(' слишком близко к оси. Внешний край верхнего украшения ') + no(widest.item) + tr(' требует радиуса не меньше ') + fmt((Math.ceil(widest.edge*10)/10)) + tr(' см.'));
  }
  return issues;
}

const KEY = 'podves-tree-project-v2';
const oldKey = 'podves-tree-project-v1';
const valid = (n,min,max) => Number.isFinite(n) && n >= min && n <= max;
const itemLimits = {width:[0.1,100], height:[0.1,150], drop:[0,1000], x:[-100,100], z:[-100,100]};

export function clampPoint(x,z,settings) {
  const limit = getBaseRadius(settings), rounded = {x:round(x), z:round(z)};
  if (Math.hypot(rounded.x,rounded.z)<=limit) return rounded;
  const scale = Math.min(1,limit/Math.hypot(x,z));
  return {x:Math.trunc(x*scale*10)/10, z:Math.trunc(z*scale*10)/10};
}

function readSave(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (data && Array.isArray(data.items)) return data;
  } catch { /* Storage can be disabled or contain an incomplete previous save. */ }
  return null;
}

function readItems(rows) {
  const byId = new Map(rows.filter(row => row && Number.isInteger(row.id)).map(row => [row.id,row]));
  return initialItems().map(item => {
    const row = byId.get(item.id);
    if (row) for (const [field,[low,high]] of Object.entries(itemLimits)) {
      if (valid(row[field],low,high)) item[field] = row[field];
    }
    return item;
  });
}

function placeSavedTopper(items, savedRows) {
  const star = items.find(isTopStar);
  const oldTop = items.reduce((top,item) => bodyCenter(item) < bodyCenter(top) ? item : top);
  // Reuse the retired topper's line and leave every other hole in place.
  const retired = savedRows.find(row => row?.id === 30);
  if (valid(retired?.drop,...itemLimits.drop) && retired.drop <= Math.min(...items.map(item=>item.drop))) {
    Object.assign(star,{x:0,z:0,drop:retired.drop});
    return;
  }
  if (star !== oldTop) {
    const topDrop = oldTop.drop;
    // Keep the original holes and tier centres; the two stars have different hangers.
    oldTop.drop = Math.max(0,round(bodyCenter(star)-bodyCenterOffset(oldTop)));
    oldTop.x = star.x;
    oldTop.z = star.z;
    star.drop = topDrop;
  }
  star.x = 0;
  star.z = 0;
}

function migrateCircle(items, oldDiameter, settings) {
  if (!layoutIssues(items,settings).length) return items;
  const sx = (settings.boardWidth - 2*holeInset) / oldDiameter;
  const sz = (settings.boardDepth - 2*holeInset) / oldDiameter;
  const scalePositions = (kx,kz) => items.map(item => ({...item, ...clampPoint(item.x*kx,item.z*kz,settings)}));
  const affine = scalePositions(sx,sz);
  for (const candidate of [affine, scalePositions(Math.min(sx,sz),Math.min(sx,sz))]) {
    if (!layoutIssues(candidate,settings).length) return candidate;
  }

  // Repack a recognisable saved tree using its own tier membership, angle order
  // and heights.
  const ordered = [...items].sort((a,b) => bodyCenter(a) - bodyCenter(b) || a.id - b.id);
  const tiers = [];
  for (const item of ordered) {
    const last = tiers.at(-1);
    if (last && bodyCenter(item) - bodyCenter(last[0]) <= levelTolerance + epsilon) last.push(item);
    else tiers.push([item]);
  }
  let positions = null;
  if (tiers.length === initialTiers.length && isTopStar(tiers[0][0]) && tiers.every((tier,k) => tier.length === initialTiers[k].length)) {
    const coordinates = tiers.map(tier => ({
      center:tier.reduce((total,item) => total + bodyCenter(item),0)/tier.length,
      angles:tier.map(item => Math.atan2(item.z,item.x))
    }));
    for (const clearance of [0.8,0.5,0.25,0.04]) {
      positions = arrange(tiers,settings,false,clearance,coordinates);
      if (positions) break;
    }
  }
  positions ??= fixedPositions(items,settings);
  if (positions) {
    const repacked = items.map(item => ({...item,...positions.get(item.id)}));
    const withOriginalDrops = repacked.map((item,i) => ({...item,drop:items[i].drop}));
    if (!layoutIssues(withOriginalDrops,settings).length) return withOriginalDrops;
    if (!layoutIssues(repacked,settings).length) return repacked;
  }
  // An unusually large measured ornament may make a valid repack impossible.
  // Keep the legacy dimensions and lengths editable; show the scaled design's warnings.
  return affine;
}

export function loadProject() {
  const current = readSave(KEY);
  const saved = current || readSave(oldKey);
  const settings = {...initialSettings};
  if (!saved) return {items:initialItems(),settings};
  delete settings.treeHeight;
  const source = saved.settings ?? {};
  for (const key of ['lines','grid','flatBottom']) if (typeof source[key] === 'boolean') settings[key] = source[key];
  if (valid(source.allowance,0,100)) settings.allowance = source.allowance;
  const items = readItems(saved.items);
  const replaceTopper = saved.topperId !== topperId;
  if (replaceTopper) placeSavedTopper(items,saved.items);
  if (current) {
    if (source.layoutStyle === 'rings' || source.layoutStyle === 'scatter') settings.layoutStyle = source.layoutStyle;
    for (const key of ['boardWidth','boardDepth']) if (valid(source[key],20,200)) settings[key] = source[key];
    settings.baseRadius = getBaseRadius({...settings,baseRadius:source.baseRadius});
    if (valid(source.spread,0,100)) settings.spread = source.spread;
    if (Number.isInteger(source.layoutSeed) && valid(source.layoutSeed,0,4294967295)) settings.layoutSeed = source.layoutSeed;
    if (valid(source.ceilingGap,0,1000)) settings.ceilingGap = source.ceilingGap;
    if (valid(source.treeHeight,Number.MIN_VALUE,1200)) settings.treeHeight = source.treeHeight;
    // Former rectangular projects can contain valid user measurements outside
    // today's circle. Keep their holes and report them through layoutIssues.
    if (replaceTopper) saveProject(items,settings);
    return {items,settings};
  }
  const migrated = migrateCircle(items,valid(source.diameter,20,200) ? source.diameter : 92,settings);
  saveProject(migrated,settings);
  return {items:migrated,settings};
}

export function saveProject(items,settings) {
  try {
    localStorage.setItem(KEY,JSON.stringify({items,settings,topperId}));
    return true;
  } catch { return false; }
}
