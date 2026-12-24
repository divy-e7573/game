import type { Textures } from 'phaser'
import type { Market } from './market'
import { config, foods, point, skills, stallUnlocks, clamp, type Point, type Food, type Upgrade } from './config'
import type { Animal, Customer } from './customers'
import type { Motion } from './motion'
import type { Channel } from './audio'

const ink = '#291c35', cream = '#fff3ce', gold = '#ffcf52'
const navy = '#211e3c', teal = '#55efd2'
type Paint = string | CanvasGradient
type Sprite = Animal | 'raccoon' | 'panda'
type Mood = 'normal' | 'happy' | 'sad'
type Purchase = Upgrade | 'helper'
type Pose = Pick<Motion, 'strength' | 'facing' | 'stride' | 'vertical'>
const tau = Math.PI * 2
const rest: Pose = { strength: 0, facing: -1, stride: 0, vertical: 0 }

// All visual definitions live here. Positions refer to the feet of actors
// or the interaction point of a station. The two lighting states are baked once.
export class Assets {
  edgeHint?: { center: Point, target: Point }
  private c!: CanvasRenderingContext2D
  private street = document.createElement('canvas')
  private sunlight = document.createElement('canvas')
  private daylight = false
  private frame: Textures.CanvasTexture
  private stamps = new Map<string, HTMLCanvasElement>()
  private lights: { x: number, y: number, size: number }[] = []
  private payments: { pos: Point, start: number, amount: number, bonus: boolean }[] = []
  private unlock?: { item: Purchase, pos: Point, start: number, hire?: Food }
  private hireButton?: { food: Food, center: Point }
  private pausedFrame = false
  private audioNotice?: { label: string, end: number }
  private seed = 1
  constructor(private scene: Market) {
    this.frame = scene.textures.createCanvas('market', 1, 1)!
    const { width, height } = scene.map
    for (const canvas of [this.sunlight,this.street]) {
      this.daylight = canvas === this.sunlight
      canvas.width = width
      canvas.height = height
      this.c = canvas.getContext('2d')!
      this.c.translate(width/2,0)
      this.c.lineJoin = this.c.lineCap = 'round'
      this.background()
    }
    this.resize()
    const image = scene.add.image(0, 0, this.frame.key).setOrigin(0)
    scene.scale.on('resize', () => image.setSizeToFrame())
  }

  resize() {
    this.stamps.clear()
    this.pausedFrame = false
    const { scale, w, h } = this.scene.map
    this.frame.setSize(Math.round(w * scale), Math.round(h * scale))
    this.c = this.frame.getContext()
    this.c.setTransform(scale, 0, 0, scale, w * scale / 2, 0)
    this.c.lineJoin = this.c.lineCap = 'round'
  }

  sale(pos: Point, amount: number, bonus: boolean) {
    this.payments.push({ pos, amount, bonus, start: this.scene.elapsed })
  }

  purchase(item: Purchase, pos: Point, hire?: Food) {
    this.unlock = { item, pos, hire, start: this.scene.elapsed }
  }

  // Bake repeated vector details once and transform the resulting sprites.
  private stamp(key: string, width: number, height: number, paint: () => void) {
    let sprite = this.stamps.get(key)
    if (!sprite) {
      const parent = this.c
      sprite = document.createElement('canvas')
      const density = Math.min(2, Math.ceil(this.scene.map.scale * 1.4))
      sprite.width = width * density
      sprite.height = height * density
      this.c = sprite.getContext('2d')!
      this.c.setTransform(density, 0, 0, density, sprite.width / 2, sprite.height / 2)
      this.c.lineCap = this.c.lineJoin = 'round'
      paint()
      this.c = parent
      this.stamps.set(key, sprite)
    }
    this.c.drawImage(sprite, -width / 2, -height / 2, width, height)
  }

  private random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  private at(x: number, y: number, fn: () => void, scale = 1, angle = 0) {
    const c = this.c
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    if (angle) c.rotate(angle)
    fn()
    c.restore()
  }

  private paint(fill: Paint, edge = '', width = 3) {
    if (fill) {
      this.c.fillStyle = fill
      this.c.fill()
    }
    if (edge) {
      this.c.lineWidth = width
      this.c.strokeStyle = edge
      this.c.stroke()
    }
  }

  private box(x: number, y: number, w: number, h: number, r: number, fill: Paint, edge = '', width = 3) {
    this.c.beginPath()
    this.c.roundRect(x, y, w, h, r)
    this.paint(fill, edge, width)
  }

  private oval(x: number, y: number, w: number, h: number, fill: Paint, edge = '', width = 3, angle = 0) {
    this.c.beginPath()
    this.c.ellipse(x, y, w, h, angle, 0, 2 * Math.PI)
    this.paint(fill, edge, width)
  }

  private path(coords: number[], fill: Paint, edge = '', width = 3) {
    this.c.beginPath()
    this.c.moveTo(coords[0], coords[1])
    for (let i = 2; i < coords.length; i += 2) this.c.lineTo(coords[i], coords[i+1])
    if (fill) this.c.closePath()
    this.paint(fill, edge, width)
  }

  private line(color: string, width: number, ...coords: number[]) {
    this.path(coords, '', color, width)
  }

  private gradient(y: number, end: number, a: string, b: string) {
    const g = this.c.createLinearGradient(0, y, 0, end)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    return g
  }

  private glow(x: number, y: number, r: number, color: string) {
    const g = this.c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    this.oval(x, y, r, r, g)
  }

  private text(str: string, x: number, y: number, size: number, color = cream, outline = '', weight = 800) {
    const c = this.c
    c.font = weight + ' ' + size + 'px "Trebuchet MS", Arial, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (outline) {
      c.lineWidth = 5
      c.strokeStyle = outline
      c.strokeText(str, x, y)
    }
    c.fillStyle = color
    c.fillText(str, x, y)
  }

  private spark(x: number, y: number, r: number, color = cream) {
    this.path([x,y-r,x+r*.28,y-r*.25,x+r*.8,y,x+r*.28,y+r*.25,x,y+r,x-r*.28,y+r*.25,x-r*.8,y,x-r*.28,y-r*.25],color)
  }

  private lantern(x: number, y: number, size = 1, onStall = false) {
    // Collect hooks while drawing the static backdrop, including nested transforms.
    if (this.daylight) return
    const { width, counters } = this.scene.map
    const matrix = this.c.getTransform()
    const px = matrix.a * x + matrix.e - width / 2
    const py = matrix.d * y + matrix.f
    if (!onStall && Object.values(counters).some(p=>Math.abs(px-p.x)<160 && py<p.y && py>p.y-310)) return
    this.lights.push({ x: px, y: py, size: size * matrix.d })
  }

  private lanternSprite() {
    this.stamp('lantern', 50, 96, () => {
      this.line('#ac4237', 6, 0, 21, 0, 43)
      this.line(gold, 3, -3, 31, 3, 31)
      this.box(-12, -29, 24, 58, 4, '#5a2833', ink)
      this.box(-21,-23,42,46,16,this.gradient(-22,23,'#ff5236','#fd672e'), '#8c2a37', 2)
      this.glow(0,0,25,'#fff78cff')
      for (let i = -14; i <= 14; i += 7) this.line('#ae312e59',1.5,-18,i,18,i)
      this.box(-10,-27,20,3,1,gold)
      this.box(-9,24,18,3,1,'#dc8948')
      this.oval(-12,-5,2.5,9,'#fffbb386')
    })
  }

  private atmosphere() {
    const { elapsed, map } = this.scene
    const wind = tau * elapsed / config.time.sway
    const flame = tau * elapsed / config.time.flicker
    for (const { x, y, size } of this.lights) {
      const screen = this.scene.cameraView.toScreen({ x,y })
      if (Math.abs(screen.x) > map.w/2+100 || screen.y < -100 || screen.y > map.h+100) continue
      const phase = x * .014 + y * .008
      const angle = .105 * Math.sin(wind + phase) + .027 * Math.sin(wind * 2.1 - phase)
      const light = (.75 + .14 * Math.sin(flame + phase) + .08 * Math.sin(flame * 2.7 - phase)) * this.scene.economy.darkness
      this.at(x, y - 29 * size, () => {
        this.c.translate(0, 29)
        this.c.globalAlpha = light
        this.stamp('halo', 180, 180, () => this.glow(0, 0, 90, '#ff812694'))
        this.c.globalAlpha = 1
        this.lanternSprite()
        this.c.globalAlpha = light * .65
        this.stamp('flame', 52, 52, () => this.glow(0, 0, 25, '#fff6a5da'))
      }, size, angle)
    }
    // Fixed, staggered paths keep the petal count bounded without spawning objects.
    for (let i = 0; i < 32; i++) {
      const fall = (i * .38197 + elapsed / config.time.drift * (.8 + (i % 4) * .12)) % 1
      const flutter = elapsed * tau / config.time.flutter + i * 7
      const x = ((i * .723 + fall * .24) % 1 - .5) * (map.width + 80) + Math.sin(flutter) * 22
      const y = fall * (map.height + 40) - 20
      this.oval(x, y, 5.5, 1.8 + 1.2 * Math.cos(flutter), i % 3 ? '#ffa3b6cb' : '#ffcb77bf', '', 0, flutter * .7)
    }
  }

  private garland(x: number, y: number, end: number, dy: number, sag: number) {
    const points: number[] = []
    const height = (t: number) => y + dy * t + 4 * sag * t * (1-t)
    for (let i = 0; i <= 40; i++) points.push(x + (end - x) * i / 40, height(i/40))
    this.line('#181427',4,...points)
    const n = Math.round(Math.abs(end-x) / 48)
    for (let i = 1; i < n; i++) {
      const u = i / n, a = x + u * (end-x), b = height(u)
      this.line(ink,4,a,b,a,b+9)
      if (i % 6 === 2) this.lantern(a,b+29,.75)
      else {
        this.glow(a,b+12,23,'#ff9a239e')
        this.oval(a,b+12,5,7,'#ffb639')
        this.oval(a,b+11,3.5,5,'#fff9bb')
      }
    }
  }

  private foliage(x: number, y: number, s = 1) {
    this.at(x,y,() => {
      this.oval(0,7,56,21,'#12152e86')
      for (let i=0; i<28; i++) {
        const a = this.random()*90-45, b = this.random()*35-35
        this.oval(a,b,11,20,i<14?'#16354b':'#14565c','#14243c',2,a*.024)
        this.oval(a-2,b-6,5,10,i<14?'#215563':'#268471','',0,a*.024)
      }
      for (let i=0;i<6;i++) {
        const a=this.random()*76-38, b=this.random()*30-38
        for (let k=0;k<5;k++) this.oval(a+Math.cos(k*1.26)*4,b+Math.sin(k*1.26)*4,3.5,3.5,'#e78595')
        this.oval(a,b,2.5,2.5,gold)
      }
    },s)
  }

  private fence(x: number, y: number, w: number) {
    for (const dy of [-40,-18]) {
      this.box(x,y+dy,w,15,4,'#57384b',ink)
      this.box(x,y+dy,w,4,2,'#92605a')
    }
    for (let a=x; a<x+w; a+=83) {
      this.box(a-10,y-56,20,64,4,'#663849',ink)
      this.box(a-11,y-57,22,9,3,'#a56a5b',ink)
      this.box(a-7,y-46,4,46,2,'#874c4d')
    }
  }

  private shops(w: number, bottom: number) {
    this.box(-w/2,0,w,bottom+20,0,'#241d38')
    this.box(-w/2,bottom-3,w,21,0,'#49344a')
    this.box(-w/2,bottom-2,w,5,0,'#81515a')
    for (let a=-Math.ceil(w/520)*260;a<w/2;a+=260) {
      this.at(a,bottom,()=>{
        this.box(3,-122,254,119,0,'#38243a')
        for (let i=0;i<4;i++) {
          const x=16+59*i
          this.box(x,-96,51,77,2,this.gradient(-95,-18,'#ee7852','#ffc66c'),ink,5)
          for (let j=1;j<=3;j++) this.line('#93414a',3,x,-96+19*j,x+50,-96+19*j)
          this.line('#763348',3,x+25,-95,x+25,-19)
          this.box(x,-38,51,21,0,'#793e4a')
        }
        this.box(0,-132,14,135,3,'#8e4850',ink)
        for (let i=0;i<5;i++) {
          const x=13+i*47
          this.box(x,-115,46,56+i%2*3,4,a%520===0?'#20566a':'#94374c',ink,2)
          this.oval(x+23,-76,9,9,'','#ffc992a1',2)
          this.spark(x+23,-76,6,'#ffc992bd')
        }
        this.box(-2,-109,265,12,2,'#613b4c',ink)
        for (let b=-1; b<4; b++) {
          for(let j=0;j<13;j++){
            this.box(j*20,-212+b*28,21,40,7,this.gradient(-207+b*28,-172+b*28,'#343052','#4c527b'), '#221f39',2)
            this.box(j*20+3,-182+b*28,14,4,2,'#707095')
          }
        }
        this.lantern(7,-55,.93)
      })
    }
    this.box(-w/2,0,w,bottom+19,0,this.daylight ? this.gradient(0,bottom,'#ffdf9760','#ffd39105') : this.gradient(0,bottom,'#12132acc','#19133537'))
  }

  private background() {
    const m = this.scene.map
    const { width:w,height:h,stall,drinks,skewers } = m
    this.seed = 52
    const back = stall.y - 205
    this.box(-w/2,0,w,h,0,this.daylight?'#637d84':'#2b3051')
    const tiles = this.daylight
      ? ['#91abad','#99b6b5','#99b1b3','#93afb2','#a0bcbc','#a9bfb8']
      : ['#46496c','#454a70','#404669','#3e4369','#43496e','#494c72']
    for (let row=0;row<h/45;row++) {
      for(let x=-w/2-120+(row%2)*60;x<w/2;x+=120) {
        const y=row*45
        this.box(x,y,118,43,6,tiles[Math.floor(this.random()*tiles.length)])
        this.box(x+5,y+1,107,2,1,'#a4bff823')
        for(let i=0;i<3;i++) {
          const a=x+this.random()*80+9,b=y+this.random()*30+6
          this.line('#cac8ff13',2,a,b,a+this.random()*16,b)
        }
      }
    }
    this.box(-w/2,0,w,h,0,this.daylight ? this.gradient(back,h,'#375d7560','#ffe4aa6b') : this.gradient(back,h,'#181c3a73','#405a8212'))
    const side = m.right+60
    for (const sign of [-1,1]) {
      this.at(0,0,()=>{
        this.c.scale(sign,1)
        this.box(side,back,w/2,h,0,'#242740')
        for (let y=back; y<h; y+=72) {
          this.box(side-14,y,31,70,4,'#68678a',ink,2)
          this.box(side-10,y+4,4,62,2,'#9690af')
          this.box(side+17,y,240,68,3,'#363a58')
        }
        for(let y=back+40;y<h;y+=147){
          this.fence(side+36,y, w/2)
          for(let x=side+46;x<w/2+100;x+=95) this.foliage(x,y+46)
        }
      })
    }
    this.shops(w,back)
    for (let a=-Math.ceil(w/520)*260; a<w/2; a+=260) {
      this.glow(a,back,155,'#ff985239')
      this.foliage(a,back+34,.75)
    }
    for(const sign of [-1,1]) {
      const x=sign*(side+20)
      this.box(x-6,back+70,12,256,4,'#58384a',ink)
      this.line(ink,9,x-sign*34,back+95,x+sign*16,back+95)
      this.line('#ac6452',4,x-sign*34,back+93,x+sign*16,back+93)
      this.lantern(x-sign*23,back+129,1.1)
      this.foliage(x,back+338,1.3)
      this.foliage(x,back+378,.93)
      this.glow(x,back+277,163,'#ff932c30')
    }
    for(const pos of [stall,drinks,skewers,m.tables[0]]) this.glow(pos.x,pos.y-29,229,this.daylight?'#fff1b783':'#ffac5633')
    for (let i=0; i<220; i++) {
      const x=this.random()*w-w/2,y=back+40+this.random()*(h-back-50)
      if (Math.abs(x)<m.right*.75 && i%3) continue
      this.oval(x,y,3+this.random()*5,2.3,i%3?'#eb909ba8':'#ffd17da1','',0,this.random()*3)
    }
    // Glints and broken lantern reflections on wet paving.
    for (const [x,y] of [[m.left+10,m.bottom-90],[m.right-23,m.bottom-130],[3,back+87],[34,m.bottom+18]]) {
      this.oval(x,y,64,12,'#252e5090')
      this.oval(x+20,y+7,61,10,'#252e5090')
      for(let k=0;k<12;k++) {
        const a=x+this.random()*70-30, b=y+this.random()*21-8
        this.line(k%3?'#8cbff36b':'#ffbb757a',2,a,b,a+this.random()*30,b)
      }
    }
    const bottom = Math.min(h+15,m.bottom+117)
    this.box(-w/2,bottom-29,w,h-bottom+35,0,'#171b35')
    for (let a=-w/2; a<w/2+100; a+=89) this.foliage(a,bottom+2,1.25)
    this.fence(-w/2,bottom+4,w)
    for(const sign of [-1,1]){
      const x=sign*(m.right-20)
      this.foliage(x,bottom-41,1.15)
      this.foliage(x+sign*82,bottom-63,1.45)
      this.box(x-8,bottom-126,16,127,4,'#5c3143',ink)
      this.box(x-16,bottom-129,32,12,4,'#965244',ink)
      this.lantern(x,bottom-92,1.18)
    }
    for (const sign of [-1,1]) {
      this.garland(0,42,sign*w/2,0,72)
      this.fence(sign*600-150,bottom-45,300)
      for(let j=0;j<4;j++) this.foliage(sign*(515+j*84),bottom-52,1.25)
      for(let j=0;j<3;j++) this.foliage(sign*(side-15),780+105*j,1.28)
      this.box(sign*475-8, bottom-181,16,150,5,'#744450',ink)
      this.lantern(sign*475,bottom-145,1.12)
    }
    // Woven runners and lanterns mark the southern upgrade market.
    const row = m.capacity.y
    this.box(-426,row-121,852,218,34,'#241c3870')
    this.box(-426,row-131,852,218,34,this.daylight?'#906878':'#543859','#37213e',5)
    this.box(-416,row-121,832,198,28,'','#f5b276',3)
    this.box(-410,row-115,820,186,23,'','#f5b276',1)
    for (const side of [-1,1]) {
      const x = side*408
      this.box(x-8,row-138,16,77,4,'#944f45',ink)
      this.lantern(x,row-123,.96)
      this.foliage(x+side*38,row-53,.8)
      for (let i=-3;i<=3;i++) this.spark(side*138,row-25+i*20,i%2?5:8,'#ffc687b3')
    }
    this.at(stall.x,stall.y,()=>this.noodles())
    this.at(drinks.x,drinks.y,()=>this.drinkShop())
    this.at(skewers.x,skewers.y,()=>this.skewerShop())
  }

  private drink(x: number,y: number,s=1) {
    this.at(x,y,()=>this.stamp('drink',54,68,()=>{
      this.line(ink,7,2,-9,7,-28,14,-30)
      this.line('#ff866e',3,2,-9,7,-28,14,-30)
      this.path([-18,-15,18,-15,13,21,-13,21],cream,ink,3)
      this.path([-15,-9,15,-9,11,18,-11,18],'#eb7e99')
      for(const a of [-7,0,7]) this.oval(a,13,3,3,ink)
      this.box(-21,-18,42,7,3,teal,ink,2)
      this.oval(6,-5,7,7,'#ffdd65','#fff2c3',2)
      this.line(cream,3,-9,-5,-8,5)
    }),s)
  }

  private food(item: Food,x: number,y: number,s=1) {
    if(item==='noodles') this.bowl(x,y,s)
    else if(item==='drink') this.drink(x,y,s)
    else this.skewer(x,y,s)
  }

  private skewer(x: number,y: number,s=1) {
    this.at(x,y,()=>this.stamp('skewer',64,66,()=>{
      this.at(0,0,()=>{
        this.line(ink,7,0,31,0,-29)
        this.line('#ffc87b',3,0,31,0,-29)
        for (const a of [-19,-4,11]) {
          if (a<11) this.box(-10,a+4,20,8,3,a===-19?'#91d653':'#ffc13c',ink,2)
          this.box(-12,a-7,24,14,5,'#bb432e',ink,2.5)
          this.box(-10,a-5,20,7,3,'#ff8841')
          this.line('#ffe598',2,-7,a-3,-2,a-3)
          for (const k of [2,6]) this.line('#94363a',2,k,a+2,k+2,a-2)
        }
      },.97,.69)
    }),s)
  }

  private skewerShop() {
    const plum = '#703453', peach = '#ffad5c'
    this.oval(0,-49,167,39,'#15142e75')
    this.box(-117,-204,234,160,7,plum,ink,5)
    this.box(-103,-179,206,71,5,this.gradient(-175,-116,'#913041','#ff9652'),ink)
    for(let i=0;i<8;i++) this.box(-111+i*28,-91,26,42,3,'#ad5144','#743344',2)
    this.box(-130,-122,260,37,6,'#9d4640',ink,5)
    this.box(-130,-124,260,27,6,peach,ink)
    this.box(-29,-84,58,37,8,plum,ink,2)
    this.spark(0,-65,12,peach)
    for (const i of [-1,1]) {
      this.lantern(i*119,-142,1,true)
      this.box(i*79-12,-139,24,33,7,i<0?'#e94533':'#ffcf52',ink)
      this.box(i*79-7,-148,14,12,3,cream,ink,2)
    }
    // A bed of coals and a ribbed iron grate.
    this.box(-61,-133,122,34,7,'#493149',ink,4)
    this.box(-55,-122,110,16,5,'#992e3b',ink,2)
    for(let i=-3;i<=3;i++) this.oval(i*15,-114,5,4,i%2?gold:'#ff7036')
    this.box(-64,-137,128,10,4,'#807081',ink,3)
    for(let i=-5;i<=5;i++) this.line(ink,2,i*11,-137,i*11-2,-128)
    for(let i=-1;i<=1;i++) this.skewer(i*33,-139,.8)
    this.path([-143,-204,-111,-261,111,-261,143,-204],plum,ink,5)
    for(let i=0;i<8;i++) {
      const x=-142+i*35.5, top=-110+i*27.5
      this.path([x,-204,top,-260,top+27.5,-260,x+35.5,-204],i%2?'#ffd491':'#ad4b71')
      this.box(x,-205,35.5,26,9,i%2?peach:plum,ink,2)
      this.box(x+4,-201,27,14,6,i%2?'#ffca79':'#a04566')
    }
    this.box(-104,-269,208,55,12,'#48263f',ink,5)
    this.box(-100,-265,200,47,10,'',peach,3)
    this.skewer(-75,-241,.74)
    this.text('SKEWERS',20,-241,25,cream,ink,900)
  }

  private drinkShop() {
    this.oval(0,-49,166,39,'#15142e75')
    this.box(-116,-204,232,160,7,'#71384b',ink,5)
    this.box(-102,-177,204,69,6,this.gradient(-170,-108,'#246269','#6acdb6'),ink)
    for(let j=0;j<8;j++) {
      this.box(-110+j*28,-91,25,42,3,'#b46040','#723432',2)
      const left=-94+j*25
      this.box(left,-148,17,33,4,['#ffbc47','#fa807c','#b585e1'][j%3],ink)
      this.box(left+3,-157,11,10,2,cream,ink,2)
    }
    this.box(-129,-122,258,37,6,'#cc6945',ink,5)
    this.box(-129,-123,258,26,6,'#ffbd73',ink)
    for (const i of [-1,1]) this.lantern(i*118,-142,1,true)
    this.path([-140,-204,-109,-261,109,-261,140,-204],'#259f93',ink,5)
    for(let i=0;i<8;i++) {
      const x=-140+i*35, top=-108+27*i
      this.path([x,-204,top,-259,top+27,-259,x+35,-204],i%2?'#fff0b0':'#50d2b1')
      this.box(x,-205,35,26,9,i%2?'#ffc679':'#218e87',ink,2)
    }
    this.box(-94,-269,188,55,12,'#173b48',ink,5)
    this.box(-91,-266,182,48,10,'',teal,3)
    this.drink(-63,-239,.74)
    this.text('DRINKS',18,-242,27,cream,ink,900)
    for(const i of [-1,0,1]) this.drink(i*44,-115,.8)
    this.box(-29,-84,58,37,8,'#18776e',ink,2)
    this.spark(0,-65,12,teal)
  }

  private bowl(x: number, y: number, s = 1) {
    this.at(x,y,()=>this.stamp('bowl', 64, 54, ()=>{
      this.box(-11,12,22,6,3,cream,ink,2)
      this.oval(0,0,24,16,'#fff2d5',ink,3)
      this.oval(0,1,23,11,'#e94c3a')
      this.oval(0,-4,25,10,cream,ink,2)
      this.oval(0,-4,21,7,'#e9872f')
      for (let i=-12;i<10;i+=6) this.oval(i,-4,4,4,'',gold,2)
      this.oval(-8,-7,7,5,cream,ink,1)
      this.oval(-8,-7,3.5,3,'#ffab30')
      this.oval(8,-7,8,3,'#569339','',0,-.6)
      this.line('#713444',2.8,7,-6,23,-24)
      this.line('#713444',2.8,11,-5,29,-19)
    }),s)
  }

  private noodles() {
    this.oval(0,-49,174,39,'#15142e88')
    for(const x of [-111,111]) {
      this.box(x-8,-219,16,185,4,'#914637',ink,4)
      this.box(x-5,-212,4,172,2,'#db8148')
    }
    this.box(-115,-180,230,83,6,'#542438',ink,5)
    this.box(-102,-170,204,66,2,this.gradient(-165,-104,'#b9472c','#ffc35a'))
    for(let i=0;i<10;i++) this.box(-98+i*20,-166,4,61,2,'#79233760')
    this.glow(0,-100,144,'#ffaf344d')
    this.box(-121,-104,242,61,6,'#8e4636',ink,5)
    for (let j=-112; j<111;j+=28) {
      this.box(j,-88,26,42,3,'#bc6338','#743434',2)
      this.box(j+3,-77,3,23,1,'#d98240')
    }
    this.box(-118,-53,236,9,3,'#814034',ink,3)
    this.box(-133,-120,266,39,7,'#b15839',ink,5)
    this.box(-133,-122,266,30,6,this.gradient(-122,-92,'#ffbb65','#ea8544'),ink)
    this.box(-129,-99,258,5,2,'#ffce79')
    for (let i=2;i>=0;i--) {
      this.box(54,-119-i*6,42,15,8,cream,ink,2)
      this.oval(75,-119-i*6,21,6,'#f8c598',ink,2)
    }
    for(let j=-3;j<4;j++) this.line('#5a2a30',3,100,-119,100+j*3,-151+Math.abs(j)*3)
    this.box(89,-132,21,26,4,'#4d9b8d',ink)
    this.box(-51,-117,90,21,8,'#423447',ink)
    this.oval(-6,-108,28,6,'#f46928')
    this.oval(-6,-109,21,4,'#ffea52')
    this.box(-51,-138,90,9,4,'#8e92a1',ink)
    this.box(-40,-138,68,28,10,this.gradient(-136,-110,'#ada9a8','#636284'),ink)
    this.oval(-6,-138,35,10,'#e6e7cf',ink)
    this.oval(-6,-137,30,7,'#ef892f')
    for (let i=-3;i<4;i++) this.oval(-6+i*7,-137,4,4,'',gold,2)
    for (const x of [-125,125]) {
      this.line(ink,4,x,-211,x,-146)
      this.lantern(x,-143,1,true)
    }
    // Curved red canopy and striped cloth scallops.
    this.path([-145,-202,-114,-265,114,-265,145,-202], '#d63b3a',ink,6)
    for(let i=0;i<9;i++) {
      const x=-144+i*32, top=-113+i*25.1
      const a=i%2?'#ffb864':'#fa5744', b=i%2?'#ffe8ac':'#ff7760'
      this.path([x,-202,top,-263,top+25,-263,x+32,-202],this.gradient(-260,-202,b,a))
      this.box(x,-206,32,29,10,i%2?'#ffc36e':'#d83a36','#622238',2)
      this.box(x+3,-201,26,17,7,i%2?'#ffe3a1':'#ff5942')
    }
    this.box(-147,-207,294,8,4,'#ffbd64','#822f38',2)
    this.box(-100,-271,200,57,12,'#a84c32',ink,5)
    this.box(-96,-269,192,49,10,'#502638','#ffb858',3)
    this.bowl(-65,-243,.83)
    this.text('NOODLES',23,-243,26,'#ffdf97',ink,900)
    // Fresh vegetables in the produce crate.
    for (let i=-3;i<4;i++){
      const a=-92+i*7
      this.oval(a,-117,9,21,i%2?'#64b944':'#c5de56','#3e462f',2,i*.22)
      this.oval(a,-103,8,12,i%2?'#ef612e':'#ffac32',ink,1)
    }
    this.box(-124,-101,64,31,4,'#bc6036',ink)
    this.box(-127,-102,70,9,2,'#ffab57',ink,2)
    this.box(-105,-86,27,6,3,'#5a2c2d')
    this.box(-29,-84,58,37,8,'#ac2d39',ink,2)
    this.spark(0,-65,12,gold)
    for (const side of [-1,1]) this.spark(17*side,-65,5,cream)
  }

  private table(pos: Point, served: Food[], scale: number) {
    this.at(pos.x,pos.y,()=>{
      this.stamp('table', 190, 164, () => {
        this.oval(0,0,92,26,'#17152e89')
        for(const x of [-44,44]) this.box(x-9,-36,18,45,5,'#974232',ink,4)
        this.box(-74,-46,148,36,16,'#a95136',ink,5)
        this.oval(0,-39,75,30,'#ffae58',ink,4)
        this.oval(0,-40,68,25,'#ec8746','#ffce74',3)
        for (const y of [-53,-39,-25]) this.line('#c16037',2,-53,y,53,y)
        this.path([-30,-64,19,-64,26,-13,26,0,-27,0,-27,-13], '#d53840','#8a2938',2)
        this.line('#ffc45e',2,-26,-7,24,-7)
        for(let j=0;j<5;j++) this.line('#613047',3,44,-38,37+j*4,-77+j%3*6)
        this.box(33,-58,24,24,5,'#63b6a0',ink)
        this.box(35,-55,20,4,2,cream)
      })
      served.forEach((food,i)=>this.food(food,served.length===1?0:i*41-24,-39,.85))
    },scale)
  }

  private actor(kind: Sprite, pose: Pose, id: number, mood: Mood = 'normal', carrying?: Food) {
    const raccoon = kind === 'raccoon', panda = kind === 'panda', duck = kind === 'duck'
    const cat = kind === 'cat', spiky = kind === 'hedgehog'
    const fur = raccoon?'#a7afc3':panda?'#e55c32':cat?'#ffb457':duck?'#ffdf57':'#ad654b'
    const dark = raccoon?'#393551':panda?'#722a32':cat?'#d36935':duck?'#ed9538':'#6b3640'
    const time = this.scene.elapsed + id * .73
    const { strength, vertical, stride, facing } = pose
    const phase = stride * tau
    const step = Math.sin(phase) * strength
    const breath = Math.sin(time * tau / config.time.breathe) * (1 - strength)
    const bounce = (1 - Math.cos(phase * 2)) * 3.6 * strength + breath * 1.6
    const back = vertical < -.68 && strength > .45
    const happy = mood === 'happy', sad = mood === 'sad'
    const eyeTime = (time + config.time.blink) % config.time.blink
    const blink = eyeTime < config.time.blinkLength ? Math.abs(2 * eyeTime / config.time.blinkLength - 1) : 1
    const tilt = strength * Math.sqrt(Math.max(0, 1 - vertical * vertical))
    this.c.scale(facing,1)
    const tail = () => {
      this.at(back ? -6 : -28,-23-bounce*.6,()=>{
        this.oval(-13,0,32,15,fur,ink,4)
        for(const x of [-34,-15,4]) this.oval(x,0,7,x===-34?12:14,dark)
      },1,.56+breath*.09+Math.sin(phase-.7)*strength*.26)
    }
    if ((raccoon || panda) && !back) tail()
    for (const i of [-1,1]) {
      const lift = Math.max(0, step * i)
      const footX = i*13 + i*tilt*Math.cos(phase)*6
      const footY = -6-lift*9
      this.line(ink,12,i*12,-14-bounce,footX,footY)
      this.line(dark,7,i*12,-14-bounce,footX,footY)
      this.oval(footX,footY,10,7-lift,dark,ink,3,i*step*.35)
    }
    this.c.translate(0,-bounce)
    this.c.rotate(tilt * .06 + step * .027)
    this.c.scale(1 - .012 * breath, 1 + .012 * breath)
    const shirt=raccoon?'#1bb7a1':panda?'#edac39':cat?'#e3656a':duck?'#48a5ab':'#8986d7'
    this.box(-25,-52,50,43,16,shirt,ink,4)
    if (!back) {
      this.box(-17,-34,34,19,6,raccoon?'#75edc7':cream,ink,2)
      if(raccoon) this.spark(0,-24,6,'#198576')
    }
    for (const i of [-1,1]) this.oval(i*25,-27+step*i*6-(happy?12:0),8,12,dark,ink,3,i*.36+step*.32)
    this.c.save()
    this.c.translate(tilt*2, sad ? 6 : 0)
    this.stamp(kind + (back ? '-back' : '-head'), 112, 260, () => {
      if(!duck && !spiky) for (const i of [-1,1]) {
        if(cat) {
          this.path([i*39,-73,i*34,-114,i*7,-97],fur,ink,5)
          this.path([i*34,-85,i*31,-105,i*17,-93],'#ed7772')
        } else {
          this.oval(i*30,-92,15,18,fur,ink,4,i*.44)
          this.oval(i*30,-93,9,11,'#723f50')
          this.oval(i*30,-93,6,7,'#fd9587')
        }
      }
      if(spiky) for (let i=0;i<=12;i++) this.at(0,-72,()=>{
        this.path([-14,-29,0,-52,15,-28],dark,ink,3)
      },1,(i-6)*.34)
      if(duck) this.oval(-7,-100,7,14,fur,ink,3,-.6)
      this.box(-45,-101,90,65,31,fur,ink,4)
      if(!duck && !back) {
        this.oval(0,-59,40,22,cream)
        if(cat) for (let i=-1;i<=1;i++) this.oval(i*11,-92,4,i?7:10,dark)
        if(raccoon || panda) {
          for(const i of [-1,1]) {
            this.oval(i*21,-66,23,16,dark,'',0,i*.32)
            this.oval(i*20,-84,12,5,cream,'',0,i*.1)
          }
          this.oval(0,-54,15,12,cream)
        }
      }
    })
    if (!back) {
      this.c.translate(tilt * 4, vertical * strength * 2)
      for(const i of [-1,1]) {
        const x = i * 19 + 1
        if (happy || sad) {
          this.c.beginPath()
          this.c.moveTo(x-7,-66)
          this.c.quadraticCurveTo(x,sad ? -56 : -80,x+7,-66)
          this.paint('',ink,4)
          if (sad) this.oval(x+i*6,-56,3.5,6,'#8deafa',ink,1.3)
        } else {
          this.oval(x,-67,6.2,Math.max(1.4,8.4*blink),'#21182b')
          if (blink > .4) this.oval(x-2,-67-3*blink,2.5,3*blink,'#fffdf5')
        }
        this.oval(i*31,-56,happy?8:6,3,'#ff847b')
        if(cat) for (let j=0;j<2;j++) this.line(ink,2,i*33,-59+j*6,i*49,-63+j*10)
      }
      if(duck) this.oval(1,-54,16,happy?10:8,'#ff9736',ink,3)
      else {
        this.oval(1,-59,6,4.5,cat?'#ba5256':ink)
        if (happy) this.oval(1,-51,7,5,'#f27578',ink,2)
        else if (sad) this.line(ink,2.5,-6,-48,1,-52,8,-48)
        else {
          this.line(ink,2,1,-57,1,-53,-3,-50,-6,-52)
          this.line(ink,2,1,-53,5,-50,8,-52)
        }
      }
    }
    this.c.restore()
    if(raccoon) {
      this.box(-20,-42,40,7,3,'#fa5041',ink,2)
      this.path([-17,-39,-29,-32,-25,-25,-10,-37],'#f44539',ink,2)
      if(back) tail()
      if(carrying) this.at(back?33:3,-24+step*2,()=>{
        this.food(carrying,0,0,carrying==='drink'?.92:1.1)
        for(const i of [-1,1]) this.oval(i*24,4,7,7,dark,ink,2)
        if(carrying==='noodles') this.steam(2,-17,.42)
      },back?.76:1,Math.sin(phase-.7)*strength*.13+breath*.024)
    }
    if(panda) {
      this.box(-23,-116,46,22,6,cream,ink,3)
      for(let i=-1;i<=1;i++) this.oval(i*15,-116-(i?0:6),13,11,cream)
    }
  }

  private frogFace(blink = false) {
    this.stamp('frog',106,84,()=>{
      for(const i of [-1,1]) this.oval(i*24,-17,18,19,'#77ce6b',ink,4)
      this.box(-44,-20,88,52,25,'#77ce6b',ink,4)
      this.oval(0,15,37,15,'#dbf5a7')
      for(const i of [-1,1]) {
        this.oval(i*24,-17,14,15,cream)
        this.oval(i*30,7,7,4,'#ff9183')
      }
      this.line(ink,3,-10,8,-5,12,5,12,10,8)
      for(const i of [-1,1]) this.oval(i*5,0,1.6,2,'#397651')
    })
    for (const i of [-1,1]) {
      const x = i*24+2
      this.oval(x,-16,8,blink?1.5:10,ink)
      if(!blink) this.oval(x-2,-20,3,3,cream)
    }
  }

  private waiter(index: number, pose: Pose, carrying?: Food) {
    const time = this.scene.elapsed + index*.57
    const phase = tau*pose.stride
    const step = Math.sin(phase)*pose.strength
    const bob = (1-Math.cos(phase*2))*3*pose.strength + Math.sin(tau*time/config.time.breathe)*1.5
    const tie = ['#f45652','#4dc8eb','#ffbf43'][index]
    this.c.scale(pose.facing,1)
    for(const i of [-1,1]) {
      const foot = i*14 + i*Math.cos(phase)*pose.strength*6
      this.oval(foot,-5-Math.max(0,i*step)*9,13,7,'#80d46e',ink,3,i*step*.35)
    }
    this.c.translate(0,-bob)
    this.box(-26,-48,52,41,14,navy,ink,4)
    this.path([-19,-43,19,-43,8,-17,-8,-17],cream,ink,2)
    this.at(2,-69,()=>this.frogFace(time%config.time.blink<config.time.blinkLength),1,step*.05)
    for(const i of [-1,1]) {
      this.path([0,-34,i*13,-41,i*13,-27],tie,ink,2)
      this.oval(i*27,-23+step*6*i,8,11,'#80d46e',ink,3)
    }
    this.oval(0,-34,5,5,tie,ink,2)
    if (carrying) this.at(34,-26+step*2,()=>{
      this.oval(0,1,33,7,'#bb7043',ink,3)
      this.oval(0,-2,33,6,gold,ink,2)
      this.food(carrying,0,-16,carrying==='drink'?.95:1.1)
      this.oval(-13,6,9,6,'#80d46e',ink,2)
      if (carrying==='noodles') this.steam(0,-33,.45)
    },1,step*.07)
  }

  private steam(x: number,y: number,scale: number) {
    this.at(x,y,()=>{
      for(let i=0;i<3;i++){
        const t = (this.scene.elapsed/config.time.steam+i*.32)%1
        this.c.save()
        this.c.globalAlpha *= .7*Math.sin(Math.PI*t)
        const a = (i-1)*15+Math.sin(t*7+i)*5,b = -t*41
        this.c.beginPath()
        this.c.moveTo(a,b)
        this.c.bezierCurveTo(a-14,b-11,a+14,b-17,a,b-26)
        this.paint('',cream,5)
        this.c.restore()
      }
    },scale)
  }

  private coin(x: number, y: number, s = 1) {
    this.at(x,y,()=>this.stamp('coin', 48, 48, ()=>{
      this.oval(0,2,19,19,'#ce6824','#632c28',3)
      this.oval(0,-1,18,18,gold,'#ffeb8d',2)
      this.oval(0,-1,13,13,'#ffab29','#d97723',2)
      this.spark(0,-1,11,'#fff3a5')
    }),s)
  }

  private bar(x: number,y: number,w: number,f: number, color: string) {
    this.box(x-w/2-3,y-3,w+6,13,6,navy)
    this.box(x-w/2,y,w,7,4,'#674958')
    this.box(x-w/2,y,Math.max(.01,w*f),7,4,color)
  }

  private guest(g: Customer) {
    const { elapsed, map } = this.scene
    const { y } = g.pos
    // Walk the opening queue in visually. The first table is ready immediately.
    const entering = g.seat === null && elapsed < config.time.walkIn
    const t = entering ? elapsed / config.time.walkIn : 1
    const x = g.pos.x + (map.entrance.x - map.line[0].x) * (1-t)
    const pose = entering ? { ...rest, strength: 1, stride: elapsed / config.time.step } : g.motion
    const served = g.eating > 0 ? config.time.eat - g.eating : Infinity
    const cheer = Math.min(1, served / config.time.cheer)
    const jump = 21 * Math.abs(Math.sin(cheer * tau)) * (1-cheer)
    this.oval(x,y,40,12,'#18163270')
    this.at(x,y-jump,()=>this.actor(g.species,pose,g.id+1,cheer < 1 ? 'happy' : 'normal'),g.seat===null?.76:.87)
    if (cheer < 1) {
      this.at(x+38,y-90-32*cheer,()=>{
        this.c.globalAlpha = Math.min(1,4*(1-cheer))
        this.c.beginPath()
        this.c.moveTo(0,11)
        this.c.bezierCurveTo(-28,-7,-8,-22,0,-10)
        this.c.bezierCurveTo(8,-22,28,-7,0,11)
        this.paint('#ff6171',cream,2.5)
        this.spark(-17,-13,5,gold)
      },.7+.4*Math.sin(cheer*Math.PI))
    }
    if (g.eating>0 || g.walking || entering) return
    const side = g.seat !== null && g.seat > 0
    const bx = x + (side ? 115 : 0)
    const by = y - (side ? 64 : 136)
    if (g.seat !== null) {
      this.at(bx,by,()=>{
        const half = g.remaining.length>1 ? 61 : 39
        if(side) this.path([-half+5,-9,-half-11,0,-half+5,9],cream,ink,4)
        else this.path([-9,24,0,36,9,24],cream,ink,4)
        this.box(-half,-28,2*half,55,20,cream,ink,4)
        g.remaining.forEach((food,i)=>this.food(food,g.remaining.length===1?0:i*54-27,1,.84))
        if(g.remaining.length>1) this.text('+',1,0,17,ink)
      })
    }
    const yBar = g.seat === null ? y - 101 : by - 45
    this.bar(bx,yBar,60,g.patience,g.patience<.26?'#ff6150':g.patience<.5?gold:'#6beb95')
  }

  private departure(g: Customer, sad: boolean, age: number) {
    const t = age / config.time.exit
    const x = g.pos.x + (this.scene.map.entrance.x - g.pos.x) * t ** 1.4
    const y = g.pos.y + (g.seat === null ? -1 : 1) * Math.sin(t*Math.PI) * 44
    this.at(x,y,()=>{
      this.c.globalAlpha = Math.min(1,(1-t)*3)
      this.oval(0,0,39,11,'#18163270')
      this.actor(g.species, { facing: 1, vertical: 0, strength: .88, stride: age/config.time.step },
        g.id+1, sad ? 'sad' : 'happy')
    }, g.seat === null ? .76 : .87)
  }

  private pad(item: Upgrade) {
    const { economy, player } = this.scene
    const pos = this.scene.pad(item)
    const screen = this.scene.cameraView.toScreen(pos)
    const { w,h } = this.scene.map
    if (Math.abs(screen.x)>w/2+110 || screen.y < -110 || screen.y>h+110) return
    const skill = skills.find(key => key===item)
    const price = economy.cost(item)
    const ready = economy.canBuy(item)
    const color = ready ? gold : skill ? '#efc0ff' : teal
    this.at(pos.x,pos.y,()=>{
      this.glow(0,0,105,ready?'#ffbd3150':'#47e7df1a')
      this.oval(0,5,96,46,'#19526691')
      this.c.setLineDash([13,9])
      this.oval(0,2,96,46,'',color,4)
      this.c.setLineDash([])
      if(this.scene.buying === item) this.bar(0,57,92,this.scene.buyTime/this.scene.purchaseTime,gold)
      // Keep the price above the raccoon while it stands on an unlock spot.
      const dy = player.pos.y - pos.y
      if (!skill && Math.abs(player.pos.x - pos.x)<123 && dy > -56 && dy < 158) {
        this.c.translate(0,item==='table'?-145:-122)
      }
      const half = item==='waiters'?104:88
      this.box(-half,-49,half*2,75,20,skill?'#302947f5':'#133949f5',color,3)
      if(skill) {
        const level = economy.level(skill)
        const spec = config.upgrades[skill]
        this.text(spec.label,0,-24,22,color)
        this.box(-70,-84,140,32,15,navy,color,2)
        this.text('Lv '+level+' / '+spec.costs.length,0,-67,18,cream)
        if (skill==='waiters') this.at(-62,6,()=>this.frogFace(),.38)
      } else if(item==='drinks' || item==='skewers') {
        this.food(item==='drinks'?'drink':'skewer',-55,-21,.62)
        this.text(item==='drinks'?'Drinks':'Skewers',15,-22,22,color)
      } else {
        this.oval(-54,-27,16,7,color)
        this.line(color,4,-64,-25,-64,-12)
        this.line(color,4,-44,-25,-44,-12)
        this.text('Table '+(economy.progress.tables+1),15,-22,23,color)
      }
      if(price!==undefined) {
        this.coin(-23,7,.57)
        this.text(String(price),14,8,23,cream)
      } else this.text('MAX',0,7,20,gold)
    })
  }

  hireControl(pos: Point) {
    if (!this.hireButton) return
    const { center, food } = this.hireButton
    if (Math.abs(pos.x-center.x)<99 && Math.abs(pos.y-center.y)<32) return food
  }

  private hireSign(food: Food) {
    const { map, economy, cameraView } = this.scene
    const pos = map.counters[food]
    const center = cameraView.toScreen(point(pos.x,pos.y-142))
    if (center.y < (map.portrait?182:116) || Math.abs(center.x)>map.w/2+100) return
    this.hireButton = { food, center }
    const color = economy.progress.cash >= config.helperCost ? gold : teal
    const shortcut = this.scene.nearHire===food && !navigator.maxTouchPoints
    this.at(center.x,center.y,()=>{
      for(const i of [-1,1]) this.line(ink,4,i*64,-39,i*64,-21)
      this.box(-97,-24,194,50,19,navy,ink,5)
      this.box(-95,-23,190,46,17,'#302644',color,3)
      this.at(-72,17,()=>this.actor('panda',rest,-3),.28)
      this.text('Hire',shortcut?-30:-24,1,20,color)
      this.coin(shortcut?3:16,1,.52)
      this.text(String(config.helperCost),shortcut?36:52,1,20)
      if (shortcut) {
        this.box(60,-13,25,26,5,'#514260',cream,1.5)
        this.text('H',72,1,16)
      }
    })
  }

  private arrow(pos: Point) {
    const { map,elapsed,economy,stalls } = this.scene
    const serving = map.tables.some((table,i)=>table===pos && i<economy.progress.tables)
    const pickup = foods.find(food=>map.counters[food]===pos && economy.isOpen(food))
    const dx = serving ? -94 : pickup && stalls[pickup].phase === 'ready' ? -29 : 0
    const dy = serving ? -18 : pickup ? 26 : -51
    const bob = Math.sin(elapsed*2*Math.PI/config.time.bob)
    const screen = this.scene.cameraView.toScreen(point(pos.x+dx,pos.y+dy))
    const safe = config.camera.edge
    const ax = clamp(screen.x,-map.w/2+safe,map.w/2-safe)
    let ay = clamp(screen.y,map.portrait?215:155,map.h-safe)
    const off = ax!==screen.x || ay!==screen.y
    if (off && ax!==screen.x && Math.abs(ay+this.scene.cameraView.scroll.y-map.stall.y)<55) {
      ay = map.stall.y-this.scene.cameraView.scroll.y+94
    }
    if (off && screen.y < ay && ax === screen.x) {
      // Point up from below a partially visible pad instead of covering its price.
      ay = Math.max(ay,screen.y-dy+safe)
    }
    const angle = off ? Math.atan2(screen.y-ay,screen.x-ax) - Math.PI/2 : 0
    const anchor = this.scene.cameraView.toWorld(point(ax,ay))
    if(off) this.edgeHint = { center: point(ax+26*Math.sin(angle),ay-26*Math.cos(angle)), target: pos }
    this.at(anchor.x,anchor.y+bob*5,()=>{
      this.glow(0,-32,59,'#ffb00085')
      this.path([-13,-62,13,-62,13,-39,31,-39,0,-5,-31,-39,-13,-39], '#e7801e',ink,6)
      this.path([-12,-63,12,-63,12,-40,29,-40,0,-10,-29,-40,-12,-40],this.gradient(-62,-13,'#fff774','#ffb41d'),cream,3)
      this.spark(-38,-49,6+bob*2,gold)
      this.spark(32,-20,5-bob*2,gold)
    },pickup ? .72 : .9,angle)
  }

  private popScale(age: number) {
    const t = Math.min(1, age / config.time.pop)
    return 1 - Math.cos(t * tau) * (1-t) ** 3
  }

  private feedback() {
    const { elapsed, map } = this.scene
    this.payments = this.payments.filter(p => elapsed-p.start < config.time.popup)
    for (const payment of this.payments) {
      const age = elapsed - payment.start
      const { x, y } = this.scene.cameraView.toScreen(payment.pos)
      const progress = age / config.time.popup
      this.at(x-8,y-186-36*progress,()=>{
        this.c.globalAlpha = Math.min(1,3*(1-progress))
        this.text('+'+payment.amount,0,0,33,gold,ink)
        if(payment.bonus) this.text('COMBO',0,-29,20,teal,ink)
      },this.popScale(age))
      for (let i=0; i<3; i++) {
        const t = (age - i*config.time.coinDelay) / config.time.coinFlight
        if(t < 0 || t > 1) continue
        const arc = Math.sin(t * Math.PI)
        const cx = x + (-map.w/2+56-x)*t + arc*15*i
        const cy = (y-54)*(1-t) + 52*t - arc*(60+i*11)
        this.spark(cx+15,cy+9,6*arc,gold)
        this.at(cx,cy,()=>{
          this.c.scale(.42+.58*Math.abs(Math.cos(t*tau)),1)
          this.coin(0,0,.81)
        })
      }
    }
    if(this.unlock) {
      const item = this.unlock.item
      const { x,y } = this.scene.cameraView.toScreen(this.unlock.pos)
      const label = item==='helper'?'Helper hired!':item==='waiters'?'Waiter hired!':item==='table'?'Table open!':
        item==='drinks'?'Drinks open!':item==='skewers'?'Skewers open!':
        config.upgrades[item].label+' Lv '+this.scene.economy.level(item)
      const age = elapsed - this.unlock.start
      const t = Math.min(1,age/config.time.pop)
      this.at(x,y,()=>{
        this.c.globalAlpha = 1-t
        this.oval(0,0,124*t,63*t,'',gold,5*(1-t))
        for(let i=0;i<12;i++) {
          const angle = tau*i/12
          this.spark(Math.cos(angle)*122*t,Math.sin(angle)*96*t-38,11,i%2?gold:cream)
        }
      })
      const height = item === 'capacity' ? 205 : 130
      this.at(x,y-height-35*age/config.time.popup,()=>{
        this.c.globalAlpha = Math.min(1,3*(1-age/config.time.popup))
        this.text(label,0,0,27,gold,ink)
      },this.popScale(age))
      if (age >= config.time.popup) this.unlock = undefined
    }
  }

  private panel(x: number, y: number, w: number, h: number) {
    this.box(x-w/2,y-h/2+5,w,h,h/2,'#121325bc')
    this.box(x-w/2,y-h/2,w,h,h/2,'#23213ff7',ink,5)
    this.box(x-w/2,y-h/2,w,h,h/2,'','#ecad61',2.5)
  }

  get pausePos() {
    return point(this.scene.map.w/2-55,53)
  }

  private audioRow(channel: Channel) {
    return this.scene.map.h / 2 + (channel === 'music' ? -48 : 38)
  }

  audioControl(pos: Point): Channel | undefined {
    if (Math.abs(pos.x) > 175) return
    if (Math.abs(pos.y - this.audioRow('music')) < 40) return 'music'
    if (Math.abs(pos.y - this.audioRow('effects')) < 40) return 'effects'
  }

  audioChanged(channel: Channel) {
    this.pausedFrame = false
    if (this.scene.paused) return
    const { audio, elapsed } = this.scene
    const status = audio.settings[channel] ? 'on' : 'off'
    const label = (channel === 'effects' ? 'Effects ' : 'Music ') + status
    this.audioNotice = { label, end: elapsed + config.time.popup }
  }

  private pauseMenu() {
    const { audio, map: { w,h } } = this.scene
    this.box(-w/2,0,w,h,0,'#100f29b8')
    this.box(-206,h/2-182,412,375,36,ink,ink,6)
    this.box(-206,h/2-185,412,370,36,'#25233f','#ecad61',3)
    this.text('Paused',0,h/2-131,37,cream)
    for (const i of [-1,1]) this.spark(i*104,h/2-132,11,gold)
    for (const key of ['music','effects'] as const) {
      const y = this.audioRow(key)
      const enabled = audio.settings[key]
      const empty = key === 'music' && audio.musicFailed
      this.box(-175,y-37,350,74,19,'#191932','#514568',2)
      this.text(key === 'music' ? 'Music' : 'Effects',-85,y-(empty?10:0),24)
      if (empty) this.text('Unavailable',-85,y+15,15,'#d0c5dc')
      this.box(43,y-23,112,46,23,enabled ? teal : '#625979')
      this.oval(enabled ? 130 : 68,y,17,17,cream)
      this.text(enabled ? 'ON' : 'OFF',enabled ? 82 : 117,y+1,18,enabled ? navy : cream)
    }
    this.box(-138,h/2+100,276,57,28,gold,'#b46732',3)
    this.text('Resume',0,h/2+131,25,navy)
  }

  private hud() {
    const { map, guide, economy, paused, player } = this.scene
    const { w,h,portrait } = map
    const cash = String(economy.progress.cash)
    const cw = Math.min(portrait?164:225,Math.max(119, 77+cash.length*18))
    this.panel(-w/2+26+cw/2,53,cw,59)
    const payment = this.payments.at(-1)
    const landing = payment ? (this.scene.elapsed-payment.start-config.time.coinFlight) / config.time.pop : -1
    const pulse = landing > 0 && landing < 1 ? .32*Math.sin(Math.PI*landing) : 0
    this.coin(-w/2+56,52,1.07+pulse)
    this.text(cash,-w/2+cw/2+46,55,Math.min(30,(cw-65)*1.58/cash.length))
    const pause = this.pausePos
    this.panel(pause.x,pause.y,58,58)
    for(const i of [-1,1]) this.box(pause.x+i*7-4,pause.y-12,8,24,3,cream)
    const timeX = portrait ? 25 : w/2-205
    this.panel(timeX,53,202,55)
    this.at(timeX-72,53,()=>{
      if(economy.night) {
        this.oval(0,0,15,15,cream)
        this.oval(6,-5,13,13,'#23213f')
        this.spark(9,0,6,gold)
      } else {
        this.oval(0,0,10,10,gold)
        for(let i=0;i<8;i++) this.at(0,0,()=>this.line(gold,3,0,14,0,18),1,i*tau/8)
      }
    })
    const seconds = Math.ceil(economy.remaining)
    const countdown = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    this.text(economy.night?'Rush ×'+economy.phase.pay:'Day',timeX-14,54,economy.night?18:22,gold)
    this.text(countdown,timeX+60,54,20)
    const ty = portrait?119:53
    this.panel(0,ty,portrait?307:330,50)
    this.food(guide.food ?? 'noodles',portrait?-121:-133,ty,.69)
    this.text(guide.text,19,ty+1,portrait?20:23)
    const { scroll } = this.scene.cameraView
    if(player.moved && map.capacity.y-scroll.y>h+181) {
      const dx = map.capacity.x-scroll.x
      const direction = dx > w/2 ? '↘' : dx < -w/2 ? '↙' : '↓'
      this.box(-w/2+18,h-64,153,42,21,'#191833ef','#edbbff',2)
      this.text('Upgrades '+direction,-w/2+95,h-42,20,'#edbbff')
    }
    const locked = (['drinks','skewers'] as const).find(item=>!economy.progress[item] && map[item].x-scroll.x < -w/2-60)
    if(player.moved && locked) {
      this.box(-w/2+14,h-119,174,42,21,'#142f43ed',teal,2)
      this.text((locked==='drinks'?'← Drinks  ':'← Skewers  ')+config.price[locked],-w/2+101,h-97,18,teal)
    }
    if(player.moved && (player.tray.length || economy.stat('capacity')>1)) {
      const limit = economy.stat('capacity')
      const size = 94+limit*40
      this.box(w/2-size-19,h-74,size,55,26,'#181932ee','#efb465',2)
      this.text(player.tray.length+'/'+limit,w/2-62,h-46,21,cream)
      for(let i=0;i<limit;i++) {
        const x=w/2-size+15+i*40
        this.oval(x,h-46,18,18,'#484365')
        if(player.tray[i]) this.food(player.tray[i],x,h-45,.67)
      }
    }
    if (!player.moved) {
      const touch = navigator.maxTouchPoints > 0
      const label = touch ? 'Drag to move' : 'Drag to move   •   WASD or arrows'
      const size = touch ? 212 : 393
      this.box(-size/2,h-79,size,49,25,'#181932ed','#9082ab',2)
      this.at(-size/2+28,h-54,()=>{
        this.path([-10,-14,12,0,2,2,8,13,1,16,-4,5,-10,12],cream,ink,2)
      })
      this.text(label,16,h-53,20)
    }
    if (!economy.saved) this.text('Storage unavailable · Progress is temporary',0,h-25,18,cream,ink)
    if (this.audioNotice && this.audioNotice.end > this.scene.elapsed) {
      this.box(-158,h-151,316,46,23,navy,teal,2)
      this.text(this.audioNotice.label,0,h-126,19,cream)
    }
    if (paused) this.pauseMenu()
  }

  draw() {
    if(this.pausedFrame && this.scene.paused) return
    this.pausedFrame = this.scene.paused
    const { map, player, customers, stalls, economy, guide, elapsed } = this.scene
    const { w,h } = map
    const scroll = this.scene.cameraView.scroll
    // Crop the baked streets to the viewport. Only blend both during twilight.
    const darkness = economy.darkness
    const drawStreet = (canvas: HTMLCanvasElement) => {
      this.c.drawImage(canvas,scroll.x+(map.width-w)/2,scroll.y,w,h,-w/2,0,w,h)
    }
    if (darkness < 1) drawStreet(this.sunlight)
    if (darkness > 0) {
      this.c.globalAlpha = darkness
      drawStreet(this.street)
      this.c.globalAlpha = 1
    }
    this.c.save()
    this.c.translate(-scroll.x,-scroll.y)
    this.atmosphere()
    const pop = this.unlock ? this.popScale(elapsed-this.unlock.start) : 1
    for(const food of foods) {
      const pos = map.counters[food]
      if (Math.abs(pos.x-scroll.x)>w/2+180 || pos.y<scroll.y-80) continue
      const counter = stalls[food]
      const unlock = stallUnlocks[food]
      if(unlock && !economy.isOpen(food)) {
        this.at(pos.x,pos.y,()=>{
          this.box(-109,-174,218,79,6,'#334356',ink,3)
          for(let i=0;i<6;i++) this.line('#536681',4,-104,-164+i*12,104,-164+i*12)
          this.box(-13,-159,26,34,12,'',cream,5)
          this.box(-21,-141,42,29,5,gold,ink,3)
          this.oval(0,-127,4,7,ink)
        })
        this.pad(unlock)
        continue
      }
      this.at(pos.x,pos.y,()=>{
        this.oval(0,2,75,30,'#45375847')
        this.c.setLineDash([12,8])
        this.oval(0,2,75,30,'',guide.target===pos?gold:'#ffecbcae',3)
        this.c.setLineDash([])
        if(food!=='drink') this.steam(-6,food==='skewer'?-156:-147,1)
        if (economy.progress.helpers.includes(food)) {
          this.at(69,-115,()=>this.actor('panda',rest,-1-foods.indexOf(food)),.64*(this.unlock?.hire===food?pop:1))
        }
        if (counter.phase==='ready') {
          const bx = guide.target === pos ? 29 : 0
          this.oval(bx,15,26,7,'#201c3959')
          this.food(food,bx,3+2*Math.sin(elapsed*tau/config.time.bob),.91)
        }
        else if (counter.elapsed>0) this.bar(0,57,124,counter.fraction,gold)
      })
    }
    if(economy.progress.tables<map.tables.length) this.pad('table')
    this.at(map.capacity.x,map.capacity.y-158,()=>{
      this.box(-117,-24,234,48,15,'#502638',ink,4)
      this.box(-113,-20,226,40,13,'','#ffc569',2)
      this.text('UPGRADES',0,1,23,cream)
      for(const i of [-1,1])this.spark(i*90,0,11,gold)
    })
    for(const skill of skills) this.pad(skill)
    this.edgeHint = undefined
    if(guide.target) this.arrow(guide.target)
    const layers: { depth: number, render: () => void }[] = []
    for (const g of customers.guests) {
      layers.push({ depth:g.pos.y, render:()=>this.guest(g) })
    }
    for(const {guest,sad,age} of customers.exits) {
      layers.push({ depth: guest.pos.y, render:()=>this.departure(guest,sad,age) })
    }
    const tables = map.tables.slice(0,economy.progress.tables)
    tables.forEach((pos,i)=>{
      const guest = customers.guests.find(g=>g.seat===i)
      const served = guest?.order.filter(food=>!guest.remaining.includes(food)) ?? []
      layers.push({ depth:pos.y-14, render:()=>this.table(pos,served,this.unlock?.pos===pos?pop:1) })
    })
    const crew = this.scene.waiters.crew
    crew.forEach(({pos,motion,tray},i)=>{
      if (Math.abs(pos.x-scroll.x)>w/2+75 || pos.y<scroll.y-20 || pos.y>scroll.y+h+115) return
      const scale = this.unlock?.item==='waiters' && i===crew.length-1 ? pop : 1
      layers.push({ depth:pos.y, render:()=>{
        this.oval(pos.x,pos.y,36*scale,10*scale,'#17152e82')
        this.at(pos.x,pos.y,()=>this.waiter(i,motion,tray[0]),.8*scale)
      }})
    })
    const p = player.pos
    layers.push({ depth:p.y, render:()=>{
      // Project the feet onto the paving in front of the counter without moving the hitbox.
      const nearest = Math.min(...foods.map(food=>Math.abs(p.x-map.counters[food].x)))
      const near = clamp((229-nearest)/68,0,1)
      const feet = p.y + near*Math.max(0,map.stall.y+41-p.y)*.84
      this.oval(p.x,feet,53,16,'#14132d87')
      this.at(p.x,feet,()=>this.actor('raccoon',player.motion,0,'normal',player.tray.at(-1)),1.05)
    }})
    layers.sort((a,b)=>a.depth-b.depth).forEach(layer=>layer.render())
    this.c.restore()
    this.hireButton = undefined
    const offer = this.scene.hireOffer
    if (offer) this.hireSign(offer)
    this.feedback()
    this.hud()
  }
}
