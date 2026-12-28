import test from 'node:test'
import assert from 'node:assert/strict'
import {speed,pos,degree} from './src/core.js'
test('perpindahan yang dikalibrasi pada bidang gambar',()=>{
 const points=[{x:0,y:0},{x:0,y:1},{x:0,y:0,t:1},{x:1,y:0,t:3}]
 assert.equal(speed(points,1000,500,100),1)
 assert.equal(speed(points.slice(0,3),1000,500,100),null)
 points[3].t=1
 assert.equal(speed(points,1000,500,100),null)
})
test('cari sampel berdasarkan waktu dan abaikan sudut hilang',()=>{
 assert.equal(pos([{t:0},{t:.22},{t:.62}],.45),1)
 assert.equal(degree(-1),'—')
 assert.equal(degree(0),'0°')
})
