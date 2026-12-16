export function progress(total, left){
  return left<=0 ? 100 : Math.max(0,Math.min(99,Math.floor(100*(1-left/total)+1e-8)))
}

export function remainingMinutes(left, speed){
  return Number.isFinite(speed)&&speed>=1 ? Math.ceil(left*60/speed) : null
}

export function phase(land,speed,alt,rate){
  if(land)return !Number.isFinite(speed)?'Markläge':speed<1?'Stilla':'I rörelse'
  if(rate>=90)return 'Stiger'
  if(rate<=-90)return 'Sjunker'
  if(Number.isFinite(speed)&&speed<60)return 'På marken'
  if(Number.isFinite(rate)&&alt>1000&&speed>150)return 'Marschflygning'
  return 'Mäter flygfas'
}

// Estimate the vertical trend over 10–30 seconds to limit GPS noise.
export function verticalRate(samples,time,alt){
  while(samples.length&&time-samples[0].time>30000)samples.shift()
  if(!Number.isFinite(alt))return null
  samples.push({time,alt})
  const elapsed=time-samples[0].time
  return elapsed>=10000?(alt-samples[0].alt)*60000/elapsed:null
}
