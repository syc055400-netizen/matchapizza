/* Deterministic local seat competition. No real inventory or other buyers. */
(function(root){
  'use strict';
  const GRACE_MS=2400, INTERVAL_MS=1100, PER_TICK=2;
  const initialTaken=(event,zoneIndex,rowIndex,colIndex)=>(rowIndex*7+colIndex*3+event.seed+zoneIndex*5)%13<3;
  const keyFor=(zone,row,col)=>`${zone.id}:${String.fromCharCode(65+row)}:${col+1}`;
  function candidates(event,zoneIndex){
    const zone=event.zones[zoneIndex],result=[];
    if(!zone)return result;
    for(let row=0;row<event.rows;row++)for(let col=0;col<event.cols;col++){
      if(!initialTaken(event,zoneIndex,row,col))result.push(keyFor(zone,row,col));
    }
    let seed=((event.seed+1)*2654435761+(zoneIndex+1)*1013904223)>>>0;
    const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
    for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
    return result;
  }
  function snapshot({event,zoneIndex,mode,startAt,now=Date.now(),selectedKeys=[]}){
    const keys=candidates(event,zoneIndex),protectedKeys=new Set(selectedKeys);
    const elapsed=Number.isFinite(startAt)&&startAt>0?Math.max(0,now-startAt):0;
    const ticks=mode==='solo'&&startAt>0?Math.max(0,Math.floor((elapsed-GRACE_MS)/INTERVAL_MS)+1):0;
    // Keep two fallback seats in each zone so a learner can still finish a rehearsal.
    const count=Math.min(Math.max(0,keys.length-2),ticks*PER_TICK);
    const sold=new Set(keys.slice(0,count).filter(key=>!protectedKeys.has(key)));
    return {sold,total:keys.length,remaining:keys.length-sold.size-selectedKeys.filter(key=>keys.includes(key)).length,ticks};
  }
  const api=Object.freeze({initialTaken,keyFor,candidates,snapshot,GRACE_MS,INTERVAL_MS,PER_TICK});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MatchaCompetition=api;
})(typeof window!=='undefined'?window:globalThis);
