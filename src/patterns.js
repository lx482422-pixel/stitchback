// All points are holes, in grid units. Direction 3 starts at the upper right.
export const vectors = [[1, 0], [0, 1], [1, 1], [-1, 1]]
export const keyOf = ({x, y, d}) => (y * 64 + x) * 4 + d
export const inBox = (p, x, y) => x >= 0 && x <= p.cols && y >= 0 && y <= p.rows
export function fits(p, {x, y, d}) {
  const [dx, dy] = vectors[d]
  return inBox(p, x, y) && inBox(p, x + dx, y + dy)
}
export function between(a, b, c) {
  let [x,y] = a, [t,u] = b
  if (y > u || (y === u && x > t)) [x,y,t,u] = [t,u,x,y]
  const d = vectors.findIndex(([dx,dy]) => t - x === dx && u - y === dy)
  return d < 0 ? null : {x,y,d,c}
}

export const palettes = [
  ['蓝与柿', '#193457', '#fff2d6', '#ff8255', '#85d5d7'],
  ['松烟', '#184b45', '#f9edd0', '#f5bc65', '#a3d1c2'],
  ['茜红', '#903537', '#fff2d8', '#ffb976', '#edc2b6'],
  ['素麻', '#ded1b3', '#1c3b5c', '#b3361d', '#317365'],
  ['暮藤', '#49395e', '#ffeaca', '#f5a3a9', '#c2aedb'],
  ['黛青', '#254967', '#f8f2dd', '#d0dc6b', '#86cfea'],
  ['玄墨', '#252931', '#f9eed9', '#f2b458', '#b1c0cb'],
  ['落霞', '#b55b37', '#fff6dc', '#412c3e', '#ffd093'],
  ['冬雾', '#d1e2de', '#203955', '#ae4030', '#35674f']
]
export const patterns = [
  ['hanabishi','花菱',0], ['stream','涟漪',1], ['flare','烟花',2],
  ['wind','风车',3], ['woven','叠井',4], ['snow','初雪',5],
  ['lantern','灯笼',7], ['twill','山径',6], ['pearl','连珠',8],
  ['fir','松林',1], ['basket','藤编',0], ['lace','繁星',2]
]
export const pattern = id => patterns.find(row => row[0] === id)
export function paletteAt(i) {
  const [,cloth,...threads] = palettes[i]
  return {cloth,threads}
}

const mod = (x, n) => ((x % n) + n) % n

// Each repeat is defined by geometry rather than an image. Clipping to the grid
// lets the same motif be used for small library swatches and printable pieces.
export function drawPattern(id, cols, rows) {
  const map = new Map()
  const p = {cols,rows}
  function put(x,y,d,c=0) {
    const e = {x,y,d,c}
    if (fits(p, e)) map.set(keyOf(e), e)
  }
  function repeat(w,h,fn,ox=0,oy=0) {
    for (let j=-1; j<=Math.ceil(rows/h); j++) {
      for (let i=-1; i<=Math.ceil(cols/w); i++) fn(i*w+ox,j*h+oy,i,j)
    }
  }
  function star(x,y,c,r) {
    put(x-r,y-r,2,c); put(x+r,y-r,3,c)
    put(x+r-1,y+r-1,2,c); put(x-r+1,y+r-1,3,c)
  }
  function diamond(x,y,c) {
    put(x,y-1,2,c); put(x,y-1,3,c)
    put(x+1,y,3,c); put(x-1,y,2,c)
  }
  function plusRing(x,y,r,c) {
    put(x-r,y,0,c); put(x+r-1,y,0,c)
    put(x,y-r,1,c); put(x,y+r-1,1,c)
  }
  function grid(fn) {
    for (let y=0;y<=rows;y++) for (let x=0;x<=cols;x++) fn(x,y)
  }
  function rhythm(h,v,colour=()=>0) {
    grid((x,y) => {
      if (x%2 === +h[y%h.length]) put(x,y,0,colour(y,0,x))
      if (y%2 === +v[x%v.length]) put(x,y,1,colour(x,1,y))
    })
  }
  switch (id) {
    case 'hanabishi':
      rhythm('00101101','00101101')
      grid((x,y)=>{
        const a=x%8-4, b=y%8-4
        if(a===0 && b===0) { put(x,y,2,2); put(x+1,y,3,2) }
        if (Math.abs(a)===Math.abs(b) && Math.abs(a)%2) {
          if(a*b<0) put(x+1,y,3,1)
          else put(x,y,2,1)
        }
      })
      break
    case 'stream':
      grid((x,y) => {
        const a = mod(x+4*Math.floor(y/5),8)
        const b = y%5
        if (b === 0 && a%2 === 0) put(x,y,0,1)
        if (b && x%2 === (a < 4 ? b : b+1)%2) put(x,y,0,b === 4 ? 2 : 0)
        if ((a <= 4 ? a : 8-a) % 2 === b%2 && b && a%4 !== 0) put(x,y,1,0)
      })
      break
    case 'flare':
      grid((x,y)=>{
        const u=x%6,v=y%6
        if(x%2===0 && v===3)put(x,y,0,1)
        if(y%2===0 && u===3)put(x,y,1,1)
        if(x%2 && (u===v||u===v-1))put(x,y,2,0)
        if(y%2 && (u+v===6||u+v===5))put(x,y,3,0)
        if(x%2 && v===0)put(x,y,0,2)
        if(y%2 && u===0)put(x,y,1,2)
      })
      break
    case 'wind':
      repeat(4,4,(x,y,i,j)=>{
        const c=mod(i+j,2)?0:1
        put(x,y,2,c);put(x+1,y,3,c)
        put(x+2,y+2,2,c);put(x-1,y+2,3,c)
        put(x+1,y+1,0,0);put(x-1,y,0,0)
        put(x+1,y-1,1,0);put(x,y+1,1,0)
        put(x+1,y,0,0);put(x-1,y+1,0,0)
        put(x,y-1,1,0);put(x+1,y+1,1,0)
      },2,2)
      break
    case 'woven':
      rhythm('00011110','00011110',i=>[0,0,1,0,0,0,2,0][i%8])
      break
    case 'snow':
      repeat(6,6,(x,y)=>{
        star(x,y,0,2)
        plusRing(x,y,2,0)
        diamond(x,y,1)
        diamond(x+3,y+3,1)
        plusRing(x+3,y+3,2,2)
      },3,3)
      break
    case 'lantern':
      rhythm('00101101','11100001',i=>i%8===0?1:i%8===6?2:0)
      repeat(8,8,(x,y)=>{
        put(x,y,2,1);put(x+1,y,3,1)
        put(x+4,y+4,2,1);put(x+5,y+4,3,1)
      },2,0)
      break
    case 'twill':
      grid((x,y) => {
        if(y%2===1) return
        const d = x%12 < 6 ? 2 : 3
        const lane=d===2?y-x:y+x-11
        put(x+(d===3?1:0),y,d,mod(lane,8)<2?1:mod(lane,8)<4?2:0)
      })
      break
    case 'pearl':
      grid((x,y) => {
        if (x%2===0&&y%4===2) put(x,y,0,1)
        if (y%2===0&&x%4===2) put(x,y,1,1)
        if (x%2 && mod(x+y,4)===0) put(x,y,3,0)
        if (x%2 && mod(x-y,4)===0) put(x,y,2,0)
        if (x%2===0 && mod(x+y,4)===2) put(x,y,3,2)
        if (x%2===0 && mod(x-y,4)===2) put(x,y,2,2)
      })
      break
    case 'fir':
      repeat(8,8,(x,y,i,j)=>{
        const c=mod(i+j,2)?0:2
        for(const b of [-3,-1,1]){
          put(x,y+b,2,c);put(x,y+b,3,c)
          put(x+2,y+b+2,2,c);put(x-2,y+b+2,3,c)
          put(x,y+b+1,1,1)
        }
        put(x,y+4,1,1)
      },4,3)
      break
    case 'basket':
      rhythm('00110110','01101100',(i,d)=>i%8===2?1:d?0:2)
      break
    case 'lace':
      rhythm('0110','1001',i=>i%4===0?1:0)
      break
  }
  return [...map.values()]
}
