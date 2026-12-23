import {bodyCenterOffset,isTopStar} from './model.js';

const precise=value=>Number(value.toFixed(4));

export function measureTree(items){
  const gap=Math.min(...items.map(item=>item.drop));
  const longest=Math.max(...items.map(item=>item.drop));
  const bottom=Math.max(...items.map(item=>item.drop+item.height));
  return {gap,height:precise(bottom-gap),maxGap:precise(1000-longest+gap)};
}

export function setTreeGap(items,value){
  const {gap,maxGap}=measureTree(items);
  const delta=precise(Math.max(0,Math.min(maxGap,value))-gap);
  for(const item of items)item.drop=precise(item.drop+delta);
}

// Choose the point on each ornament that stays aligned when resizing the tree.
export function heightProfile(items,{layoutStyle:style,flatBottom}){
  const flatBase=style==='scatter' && flatBottom;
  const lowest=flatBase ? Math.max(...items.map(item=>item.drop+item.height)) : 0;
  const levels=items.map((item,index)=>{
    const alignBottom=flatBase && !isTopStar(item) && lowest-item.drop-item.height<.100001;
    const offset=alignBottom ? item.height : bodyCenterOffset(item);
    return {index,offset,height:item.height,center:item.drop+offset};
  });
  if(style==='rings'){
    const sorted=[...levels].sort((a,b)=>a.center-b.center);
    for(let start=0;start<sorted.length;){
      let end=start+1;
      while(end<sorted.length && sorted[end].center-sorted[start].center<=.150001)end++;
      const group=sorted.slice(start,end);
      const mean=group.reduce((sum,entry)=>sum+entry.center,0)/group.length;
      for(const entry of group)entry.center=mean;
      start=end;
    }
  }
  const first=Math.min(...levels.map(entry=>entry.center));
  for(const entry of levels)entry.center-=first;
  let shell;
  if(flatBase){
    const center=item=>item.drop+bodyCenterOffset(item);
    const tip=items.reduce((a,b)=>center(a)<=center(b)?a:b);
    const apex=center(tip);
    const depth=Math.max(...items.map(center))-apex;
    const radius=Math.max(...items.map(item=>Math.hypot(item.x,item.z)));
    // Only retarget holes for a generated shell. Keep custom hole positions when resizing a manual design.
    if(depth>0 && items.every(item=>Math.abs(Math.hypot(item.x,item.z)-radius*(center(item)-apex)/depth)<.2)){
      shell={tip,radius,poses:items.map(item=>({item,angle:Math.atan2(item.z,item.x)}))};
    }
  }
  return {levels,shell};
}

export function setTreeHeight(items,{levels,shell},requested){
  const gap=measureTree(items).gap;
  const extent=factor=>{
    let top=Infinity,bottom=-Infinity,last=-Infinity;
    for(const {center,offset,height} of levels){
      const eye=center*factor-offset;
      top=Math.min(top,eye);bottom=Math.max(bottom,eye+height);last=Math.max(last,eye);
    }
    return {top,height:bottom-top,lastDrop:gap+last-top};
  };
  let low=0,high=1;
  while(high<16384 && extent(high).height<requested && extent(high).lastDrop<1000)high*=2;
  for(let i=0;i<40;i++){
    const mid=(low+high)/2, bounds=extent(mid);
    if(bounds.height>requested||bounds.lastDrop>1000)high=mid;
    else low=mid;
  }
  const {top}=extent(low);
  for(const entry of levels){
    items[entry.index].drop=precise(gap+entry.center*low-entry.offset-top);
  }
  if(shell){
    const apex=shell.tip.drop+bodyCenterOffset(shell.tip);
    const depths=shell.poses.map(({item})=>Math.max(0,item.drop+bodyCenterOffset(item)-apex));
    const deepest=Math.max(...depths);
    if(deepest>0)shell.poses.forEach(({item,angle},i)=>{
      const r=shell.radius*depths[i]/deepest;
      item.x=precise(r*Math.cos(angle));
      item.z=precise(r*Math.sin(angle));
    });
  }
}
