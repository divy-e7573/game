import type { Textures } from 'phaser'
import type { Market } from './market'
import { config, point, type Point } from './config'
import type { Animal, Customer } from './customers'

const ink = '#291c35', cream = '#fff3ce', gold = '#ffcf52'
const navy = '#211e3c', teal = '#55efd2'
type Paint = string | CanvasGradient
type Sprite = Animal | 'raccoon' | 'panda'

// All visual definitions live here. Positions refer to the feet of actors
// or the interaction point of a station. The street is baked once per size.
export class Assets {
  private c!: CanvasRenderingContext2D
  private street: Textures.CanvasTexture
  private frame: Textures.CanvasTexture
  private seed = 1
  constructor(private scene: Market) {
    this.street = scene.textures.createCanvas('street', 1, 1)!
    this.frame = scene.textures.createCanvas('market', 1, 1)!
    this.resize()
    for (const texture of [this.street, this.frame]) {
      const image = scene.add.image(0, 0, texture.key).setOrigin(0)
      scene.scale.on('resize', () => image.setSizeToFrame())
    }
  }

  resize() {
    const { scale, w, h } = this.scene.map
    for (const texture of [this.street, this.frame]) {
      texture.setSize(Math.round(w * scale), Math.round(h * scale))
      this.c = texture.getContext()
      this.c.setTransform(scale, 0, 0, scale, w * scale / 2, 0)
      this.c.lineJoin = this.c.lineCap = 'round'
      if (texture === this.street) this.background()
    }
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

  private lantern(x: number, y: number, size = 1) {
    this.at(x, y, () => {
      this.glow(0, 0, 90, '#ff81267a')
      this.line('#ac4237', 6, 0, 21, 0, 43)
      this.line(gold, 3, -3, 31, 3, 31)
      this.box(-12, -29, 24, 58, 4, '#5a2833', ink)
      this.box(-21,-23,42,46,16,this.gradient(-22,23,'#ff5236','#fd672e'), '#8c2a37', 2)
      this.glow(0,0,25,'#fff78cff')
      for (let i = -14; i <= 14; i += 7) this.line('#ae312e59',1.5,-18,i,18,i)
      this.box(-10,-27,20,3,1,gold)
      this.box(-9,24,18,3,1,'#dc8948')
      this.oval(-12,-5,2.5,9,'#fffbb386')
    }, size)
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
    this.box(-w/2,0,w,bottom+19,0,this.gradient(0,bottom,'#12132acc','#19133537'))
  }

  private background() {
    const m = this.scene.map
    const { w,h,stall,portrait } = m
    this.seed = 52
    const back = portrait ? stall.y - 225 : stall.y - 198
    this.box(-w/2,0,w,h,0,'#2b3051')
    const tiles = ['#46496c','#454a70','#404669','#3e4369','#43496e','#494c72']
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
    this.box(-w/2,0,w,h,0,this.gradient(back,h,'#181c3a73','#405a8212'))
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
    for(const pos of [stall,m.table]) this.glow(pos.x,pos.y-29,229,'#ffac5633')
    for (let i=0; i<95; i++) {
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
    this.garland(-w/2,47,w/2,0,71)
    if(!portrait) {
      this.garland(-w/2,218,-w/2+346,-250,57)
      this.garland(w/2,218,w/2-346,-250,57)
    }
    this.at(stall.x,stall.y,()=>this.noodles(),portrait?.88:1)
  }

  private bowl(x: number, y: number, s = 1) {
    this.at(x,y,()=>{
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
    },s)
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
      this.lantern(x,-143,1)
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
    this.bowl(0,-65,.62)
  }

  private table(pos: Point, eating: boolean) {
    this.at(pos.x,pos.y,()=>{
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
      if(eating) this.bowl(0,-39,.92)
    })
  }

  private actor(kind: Sprite, walk: boolean, facing = 1, carrying = false) {
    const raccoon = kind === 'raccoon', panda = kind === 'panda', duck = kind === 'duck'
    const cat = kind === 'cat', spiky = kind === 'hedgehog'
    const fur = raccoon?'#a7afc3':panda?'#e55c32':cat?'#ffb457':duck?'#ffdf57':'#ad654b'
    const dark = raccoon?'#393551':panda?'#722a32':cat?'#d36935':duck?'#ed9538':'#6b3640'
    const time = this.scene.elapsed
    const step = walk ? Math.sin(time * 2*Math.PI/config.time.step) : 0
    const bounce = walk ? Math.abs(step)*6 : 1.6*Math.sin(time*2*Math.PI/config.time.bob)
    this.c.scale(facing,1)
    if(raccoon || panda) {
      this.at(-28,-23,()=>{
        this.oval(-13,0,32,15,fur,ink,4)
        for(const x of [-34,-15,4]) this.oval(x,0,7,x===-34?12:14,dark)
      },1,.56+step*.12)
    }
    for(const i of [-1,1]) this.oval(i*13,-6-i*step*5,10,7,dark,ink,3)
    this.c.translate(0,-bounce)
    const shirt=raccoon?'#1bb7a1':panda?'#edac39':cat?'#e3656a':duck?'#48a5ab':'#8986d7'
    this.box(-25,-52,50,43,16,shirt,ink,4)
    this.box(-17,-34,34,19,6,raccoon?'#75edc7':cream,ink,2)
    if(raccoon) this.spark(0,-24,6,'#198576')
    for (const i of [-1,1]) this.oval(i*25,-27+step*i*4,8,12,dark,ink,3,i*.36)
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
    if(!duck) {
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
    for(const i of [-1,1]) {
      this.oval(i*19+1,-67,6.2,8.4,'#21182b')
      this.oval(i*19-1,-70,2.5,3, '#fffdf5')
      this.oval(i*31,-56,6,3,'#ff847b')
      if(cat) for (let j=0;j<2;j++) this.line(ink,2,i*33,-59+j*6,i*49,-63+j*10)
    }
    if(duck) this.oval(1,-54,16,8,'#ff9736',ink,3)
    else {
      this.oval(1,-59,6,4.5,cat?'#ba5256':ink)
      this.line(ink,2,1,-57,1,-53,-3,-50,-6,-52)
      this.line(ink,2,1,-53,5,-50,8,-52)
    }
    if(raccoon) {
      this.box(-20,-42,40,7,3,'#fa5041',ink,2)
      this.path([-17,-39,-29,-32,-25,-25,-10,-37],'#f44539',ink,2)
      if(carrying) {
        this.bowl(3,-25,1.15)
        for(const i of [-1,1]) this.oval(3+i*24,-21,7,7,dark,ink,2)
        this.steam(5,-41,.48)
      }
    }
    if(panda) {
      this.box(-23,-116,46,22,6,cream,ink,3)
      for(let i=-1;i<=1;i++) this.oval(i*15,-116-(i?0:6),13,11,cream)
    }
  }

  private steam(x: number,y: number,scale: number) {
    this.at(x,y,()=>{
      for(let i=0;i<3;i++){
        const t = (this.scene.elapsed/config.time.steam+i*.32)%1
        this.c.save()
        this.c.globalAlpha = .68*(1-t)
        const a = (i-1)*15+Math.sin(t*7)*5,b = -t*41
        this.c.beginPath()
        this.c.moveTo(a,b)
        this.c.bezierCurveTo(a-14,b-11,a+14,b-17,a,b-26)
        this.paint('',cream,5)
        this.c.restore()
      }
    },scale)
  }

  private coin(x: number, y: number, s = 1) {
    this.at(x,y,()=>{
      this.oval(0,2,19,19,'#ce6824','#632c28',3)
      this.oval(0,-1,18,18,gold,'#ffeb8d',2)
      this.oval(0,-1,13,13,'#ffab29','#d97723',2)
      this.spark(0,-1,11,'#fff3a5')
    },s)
  }

  private bar(x: number,y: number,w: number,f: number, color: string) {
    this.box(x-w/2-3,y-3,w+6,13,6,navy)
    this.box(x-w/2,y,w,7,4,'#674958')
    this.box(x-w/2,y,Math.max(.01,w*f),7,4,color)
  }

  private guest(g: Customer) {
    const { x, y } = g.pos
    this.oval(x,y,40,12,'#18163270')
    this.at(x,y,()=>this.actor(g.species,g.walking,-1),g.seat===null?.76:.87)
    if (g.eating>0 || g.walking) return
    const second = g.seat === 1
    const bx = x + (second ? 88 : g.seat === 0 && this.scene.map.portrait ? -18 : 0)
    const by = y - (second ? 64 : 136)
    if (g.seat !== null) {
      this.at(bx,by,()=>{
        if(second) this.path([-32,-9,-50,0,-32,9],cream,ink,4)
        else this.path([-9,24,0,36,9,24],cream,ink,4)
        this.box(-39,-28,78,55,20,cream,ink,4)
        this.bowl(0,1,.88)
      })
    }
    const yBar = g.seat === null ? y - 101 : by - 45
    this.bar(bx,yBar,60,g.patience,g.patience<.26?'#ff6150':g.patience<.5?gold:'#6beb95')
  }

  private pad(pos: Point, hire: boolean) {
    const { progress } = this.scene.economy
    const locked = hire && !progress.table
    const price = hire ? config.price.helper : config.price.table
    const ready = !locked && price <= progress.cash
    const color = locked ? '#c2bbdc' : ready ? gold : teal
    this.at(pos.x,pos.y,()=>{
      this.glow(0,0,105,ready?'#ffbd3150':'#47e7df1a')
      this.oval(0,5,96,46,locked?'#2521437d':'#19526691')
      this.c.setLineDash([13,9])
      this.oval(0,2,96,46,'',color,4)
      this.c.setLineDash([])
      this.box(-76,-49,152,75,20,locked?'#302947eb':'#133949f0',color,3)
      if(hire) {
        this.box(-56,-35,15,18,7,'',color,4)
        this.box(-60,-26,23,17,4,color)
        this.oval(-48,-18,3,4,ink)
        if(!locked) {
          this.box(-63,-39,31,33,6,'#133949')
          this.oval(-48,-28,8,8,color)
          this.box(-60,-19,24,10,5,color)
        }
      } else {
        this.oval(-46,-27,16,7,color)
        this.line(color,4,-56,-25,-56,-12)
        this.line(color,4,-36,-25,-36,-12)
      }
      this.text(hire?'Helper':'Table',14,-22,23,color)
      this.coin(-23,7,.57)
      this.text(String(price),14,8,23,cream)
      if(this.scene.buying === (hire?'helper':'table')) this.bar(0,38,92,this.scene.buyTime/config.time.purchase,gold)
    },this.scene.map.portrait?.94:1)
  }

  private arrow(pos: Point) {
    const { map,elapsed } = this.scene
    const serving = pos===map.table || (pos===map.extra && this.scene.economy.progress.table)
    const dx = serving ? -94 : 0
    const dy = serving ? -18 : pos===map.stall ? 0 : -51
    const bob = Math.sin(elapsed*2*Math.PI/config.time.bob)
    this.at(pos.x+dx,pos.y+dy+bob*5,()=>{
      this.glow(0,-32,59,'#ffb00085')
      this.path([-13,-62,13,-62,13,-39,31,-39,0,-5,-31,-39,-13,-39], '#e7801e',ink,6)
      this.path([-12,-63,12,-63,12,-40,29,-40,0,-10,-29,-40,-12,-40],this.gradient(-62,-13,'#fff774','#ffb41d'),cream,3)
      this.spark(-38,-49,6+bob*2,gold)
      this.spark(32,-20,5-bob*2,gold)
    },.9)
  }

  private panel(x: number, y: number, w: number, h: number) {
    this.box(x-w/2,y-h/2+5,w,h,h/2,'#121325bc')
    this.box(x-w/2,y-h/2,w,h,h/2,'#23213ff7',ink,5)
    this.box(x-w/2,y-h/2,w,h,h/2,'','#ecad61',2.5)
  }

  get pausePos() {
    return point(this.scene.map.w/2-55,53)
  }

  private hud() {
    const { map, guide, economy, paused, player } = this.scene
    const { w,h,portrait } = map
    const cash = String(economy.progress.cash)
    const cw = Math.max(119, 77+cash.length*18)
    this.panel(-w/2+26+cw/2,53,cw,59)
    this.coin(-w/2+56,52,1.07)
    this.text(cash,-w/2+cw/2+46,55,30)
    const pause = this.pausePos
    this.panel(pause.x,pause.y,58,58)
    for(const i of [-1,1]) this.box(pause.x+i*7-4,pause.y-12,8,24,3,cream)
    const tx = portrait?24:0
    const tw = portrait?287:330
    this.panel(tx,53,tw,55)
    this.bowl(tx-tw/2+33,53,.7)
    this.text(guide.text,tx+20,54,portrait?20:23)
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
    if (paused) {
      this.box(-w/2,0,w,h,0,'#100f29b8')
      this.panel(0,h/2,365,154)
      this.text('Paused',0,h/2-26,36,gold)
      this.text('Tap anywhere to resume',0,h/2+25,22)
    }
  }

  draw() {
    const { map, player, customers, helper, stall, economy, guide, popup } = this.scene
    const { w,h,portrait } = map
    const { x,y } = map.stall
    this.c.clearRect(-w/2,0,w,h)
    this.at(x,y,()=>{
      this.oval(0,2,75,30,'#ffc64929')
      this.c.setLineDash([12,8])
      this.oval(0,2,75,30,'',guide.target===map.stall?gold:'#ffecbc88',3)
      this.c.setLineDash([])
      this.steam(-6,-147,1)
      if (helper) this.at(69,-115,()=>this.actor('panda',false,-1),.64)
      if (stall.phase==='ready') this.bowl(0,-95,1.1)
      else if (stall.elapsed>0) this.bar(0,39,124,stall.fraction,gold)
    },portrait?.88:1)
    if(!economy.progress.table) this.pad(map.extra,false)
    if(!helper) this.pad(map.hire,true)
    const layers: { depth: number, render: () => void }[] = []
    for (const g of customers.guests) {
      layers.push({ depth:g.pos.y, render:()=>this.guest(g) })
    }
    const tables = economy.progress.table?[map.table,map.extra]:[map.table]
    tables.forEach((pos,i)=>layers.push({
      depth:pos.y-14,
      render:()=>this.table(pos,customers.guests.some(g=>g.seat===i && g.eating>0))
    }))
    const p = player.pos
    layers.push({ depth:p.y, render:()=>{
      this.oval(p.x,p.y,53,16,'#14132d87')
      this.at(p.x,p.y,()=>this.actor('raccoon',player.walking,player.facing,player.carrying),1.05)
    }})
    layers.sort((a,b)=>a.depth-b.depth).forEach(layer=>layer.render())
    if(guide.target) this.arrow(guide.target)
    if(popup) this.at(popup.pos.x,popup.pos.y-155-48*popup.age/config.time.popup,()=>{
      this.c.globalAlpha=Math.min(1,3*(1-popup.age/config.time.popup))
      if(popup.text.startsWith('+')) this.coin(-43,-1,.72)
      this.text(popup.text,0,0,31,gold,ink)
    })
    this.hud()
  }
}
