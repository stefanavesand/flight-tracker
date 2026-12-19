import assert from 'node:assert/strict'
import {route,distance,bearing} from './public/geo.mjs'
import {readFileSync} from 'node:fs'
const ports=JSON.parse(readFileSync('public/airports.json'))
const a=ports.ARN.slice(0,2), b=ports.BCN.slice(0,2)
assert.ok(Math.abs(distance(a,b)-2315)<20)
assert.ok(distance(route(a,b).at(-1),b)<0.001)
assert.equal(bearing([0,0],[0,1]),90)
assert.ok(route([0,179],[0,-179]).at(-1)[1]>180)
import {progress,remainingMinutes,phase,verticalRate} from './public/trip.mjs'
assert.equal(progress(100,120),0)
assert.equal(progress(100,50),50)
assert.equal(progress(100,0),100)
assert.equal(remainingMinutes(100,0),null)
assert.equal(remainingMinutes(100,200),30)
const samples=[]
assert.equal(verticalRate(samples,0,500),null)
assert.equal(verticalRate(samples,10000,550),300)
assert.equal(verticalRate(samples,50000,500),null)
assert.equal(phase(false,800,9000,-200),'Sjunker')
assert.equal(phase(true,0,0,null),'Stilla')
import {ahead,indexPlaces} from './public/coming.mjs'
const bands=indexPlaces([['West','SE',.05,-.01],['East','SE',.05,.01],['Behind','SE',-.05,.01]],[])
assert.deepEqual(ahead(bands,[0,0],0,true,12,'left').map(x=>x.name),['West'])
assert.deepEqual(ahead(bands,[0,0],0,true,12,'right').map(x=>x.name),['East'])
assert.equal(ahead(bands,[0,0],0,true,3).length,0)
assert.equal(ahead(bands,[0,0],180,true,12)[0].side,'left')
import {match} from './public/guide.mjs'
const hit={name:'Lund',label:'Ort · SE',point:[55.7,13.2]}
const page={title:'Lund',extract:'Lund',coordinates:[{lat:55.705,lon:13.193}]}
assert.equal(match(hit,{pages:[page]}),page)
assert.equal(match({...hit,point:[59,16]},{pages:[page]}),undefined)
assert.equal(match(hit,{pages:[{...page,pageprops:{disambiguation:''}}]}),undefined)
import {delta,around} from './public/window.mjs'
assert.equal(delta(1,359),2)
assert.equal(delta(359,1),-2)
assert.equal(around(bands,[0,0],2,{}).length,0)
assert.equal(around(bands,[0,0],10,{}).length,3)
import {targets} from './public/window.mjs'
assert.deepEqual(targets([],0),[])
assert.deepEqual(targets([{angle:210},{angle:311}],0),[{angle:311}])
assert.deepEqual(targets([{angle:2},{angle:140}],357),[{angle:2}])
import {lensYaw} from './public/window.mjs'
assert.equal(lensYaw(0,90,0),0)
assert.equal(lensYaw(180,90,0),180)
assert.equal(lensYaw(90,0,-90),0)
assert.equal(lensYaw(270,0,90),0)
assert.equal(lensYaw(90,0,90),180)
assert.equal(lensYaw(0,0,0),null)
