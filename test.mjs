import assert from 'node:assert/strict'
import {route,distance,bearing} from './public/geo.mjs'
import {readFileSync} from 'node:fs'
const ports=JSON.parse(readFileSync('public/airports.json'))
const a=ports.ARN.slice(0,2), b=ports.BCN.slice(0,2)
assert.ok(Math.abs(distance(a,b)-2315)<20)
assert.ok(distance(route(a,b).at(-1),b)<0.001)
assert.equal(bearing([0,0],[0,1]),90)
assert.ok(route([0,179],[0,-179]).at(-1)[1]>180)
