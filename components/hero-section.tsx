'use client'

import React, { useEffect, useRef } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { SignedIn, SignedOut, UserButton } from '@clerk/nextjs'
import { EigenMark } from '@/components/logo'
import { FlipText } from '@/components/block/flip-text'
import { HeroGraphPreview } from '@/components/landing/hero-graph-preview'
import './runcycle-hero.css'

const cssIdx = (i: number): React.CSSProperties =>
  ({ '--i': i }) as React.CSSProperties

const DW = 1440
const DH = 900
const TOP = 600

/* x, y, radius of each blossom; small ones are buds and swing from their stem */
const FLOWERS: ReadonlyArray<readonly [number, number, number]> = [
  [102, 55, 44], [52, 68, 32], [205, 82, 58], [193, 142, 38], [45, 128, 24],
  [16, 97, 17], [12, 212, 34], [60, 248, 32], [92, 286, 13], [97, 321, 15],
  [172, 354, 47], [258, 316, 42], [80, 412, 46], [130, 408, 20], [165, 451, 19],
  [232, 462, 13], [278, 438, 38], [268, 201, 20], [288, 80, 18], [229, 208, 13],
  [366, 146, 56], [434, 128, 24], [422, 204, 58], [323, 207, 15], [371, 47, 18],
  [396, 264, 14], [474, 265, 13], [532, 88, 34], [541, 176, 50], [578, 264, 30],
  [546, 318, 32], [624, 233, 14], [601, 109, 19], [698, 144, 45], [655, 178, 15],
  [667, 204, 12], [744, 178, 14], [764, 168, 20], [791, 104, 37], [848, 128, 55],
  [814, 203, 40], [889, 221, 18], [955, 222, 30], [919, 59, 19], [951, 77, 20],
  [996, 140, 16], [955, 148, 15], [790, 53, 14], [1057, 38, 46], [1116, 84, 38],
  [1161, 133, 29], [1097, 171, 22], [1148, 258, 48], [1025, 269, 18], [1063, 293, 21],
  [1099, 294, 16], [1182, 324, 13], [1303, 64, 25], [1376, 162, 44], [1418, 140, 36],
  [1313, 212, 46], [1220, 188, 20], [1254, 236, 38], [1384, 282, 58], [1310, 291, 16],
  [1260, 372, 55], [1232, 438, 50], [1361, 408, 18], [1327, 430, 19], [1357, 506, 36],
  [1418, 474, 22], [215, 35, 40], [715, 35, 50], [1240, 30, 55], [480, 15, 36],
  [610, 10, 18],
]

const GLASS = {
  bezel: 35,
  depth: 132,
  split: 0.055,
  radius: 20,
  tint: 0.3,
  rim: 0.75,
}

const LENS_FRAGMENT_SHADER = `precision highp float;
uniform sampler2D s;uniform vec2 res;uniform vec4 box;
uniform vec4 g;
uniform vec4 k;
float sd(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float bend(float x){
  float i=1.-clamp(x,.012,1.),i3=i*i*i,slope=i3/pow(1.-i3*i,.75);
  float a=atan(slope);return sin(a-asin(sin(a)/1.5));
}
vec3 tap(vec2 p){return texture2D(s,clamp(p,vec2(.5),res-.5)/res).rgb;}
void main(){
  vec2 f=gl_FragCoord.xy;vec3 back=tap(f);
  vec2 p=f-box.xy;float d=sd(p,box.zw,g.z);
  float shade=.10*exp(-max(sd(p+vec2(0.,1.5*g.w),box.zw,g.z),0.)/(2.2*g.w));
  if(d>1.){gl_FragColor=vec4(back*(1.-shade*k.z),1.);return;}
  float R=min(max(g.z,g.x*1.25),min(box.z,box.w)),e=1.;
  vec2 n=vec2(sd(p+vec2(e,0.),box.zw,R)-sd(p-vec2(e,0.),box.zw,R),sd(p+vec2(0.,e),box.zw,R)-sd(p-vec2(0.,e),box.zw,R));
  n/=max(length(n),1e-4);
  float x=-d/g.x,push=bend(x)*g.y*k.z;
  vec3 c=vec3(0.);
  for(int i=-2;i<=2;i++){
    float j=float(i)*.011;
    c.r+=tap(f-n*push*(1.+k.x+j)).r;c.g+=tap(f-n*push*(1.+j)).g;c.b+=tap(f-n*push*(1.-k.x+j)).b;
  }
  c/=5.;
  c*=1.-k.y;
  vec2 L=normalize(vec2(-.42,.91));float ndl=dot(n,L),band=pow(clamp(1.-x,0.,1.),3.);
  c+=band*(.13*max(ndl,0.)+.05*max(-ndl,0.));
  float line=1.-smoothstep(k.w-.5,k.w+.5,-d);
  c=mix(c,vec3(1.),line*mix(.13,ndl>0.?.62:.36,ndl*ndl));
  gl_FragColor=vec4(mix(back,c,k.z*(1.-smoothstep(-.5,.5,d))),1.);
}`

interface BloomState {
  x: number
  y: number
  r: number
  bud: boolean
  v: Float32Array
  a: number
  s: number
  ph: number
  f: number
  amp: number
}

interface PetalState {
  x: number
  y: number
  z: number
  s: number
  r: number
  vr: number
  p: number
  q: number
  sp: number
  vx: number
  vy: number
  age: number
}

interface Uniforms {
  uv: WebGLBuffer | null
  art: WebGLTexture | null
  pet: WebGLTexture | null
  s: WebGLUniformLocation | null
  res: WebGLUniformLocation | null
  box: WebGLUniformLocation | null
  g: WebGLUniformLocation | null
  k: WebGLUniformLocation | null
  m1: WebGLUniformLocation | null
  m2: WebGLUniformLocation | null
}

export default function HeroSection() {
  const heroRef = useRef<HTMLElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const markRef = useRef<SVGSVGElement | null>(null)
  const navRef = useRef<HTMLElement | null>(null)
  const linksRef = useRef<HTMLDivElement | null>(null)
  const burgerRef = useRef<HTMLButtonElement | null>(null)
  const resourcesRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const hero = heroRef.current
    const cv = canvasRef.current
    const mark = markRef.current
    const nav = navRef.current
    const links = linksRef.current
    const burger = burgerRef.current
    if (!hero || !cv || !mark || !nav || !links || !burger) return

    // Apple devices use SF Pro Display; everything else gets Inter Display Web
    const ua = navigator.platform || navigator.userAgent
    if (!/Mac|iPhone|iPad|iPod/.test(ua)) {
      hero.classList.add('rc-no-sf')
    }

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    const cleanups: Array<() => void> = []

    const addListener = <K extends keyof HTMLElementEventMap>(
      el: HTMLElement | Document | Window,
      type: K | string,
      fn: EventListenerOrEventListenerObject
    ) => {
      el.addEventListener(type, fn)
      cleanups.push(() => el.removeEventListener(type, fn))
    }

    /* ================= dropdowns ================= */
    let openItem: HTMLElement | null = null
    let leaveTimer = 0
    let introMenuTimer = 0
    const menuItems = Array.from(hero.querySelectorAll<HTMLElement>('.rc-has-menu'))
    const desk = () => window.innerWidth > 980
    const isMouse = (e: PointerEvent) => e.pointerType === 'mouse' && desk()

    const parts = (it: HTMLElement) => ({
      btn: it.querySelector<HTMLButtonElement>('button'),
      menu: it.querySelector<HTMLUListElement>('.rc-menu'),
      hl: it.querySelector<HTMLLIElement>('.rc-hl'),
      rows: Array.from(it.querySelectorAll<HTMLAnchorElement>('.rc-menu a')),
    })

    const light = (it: HTMLElement, i: number) => {
      const hl = it.querySelector<HTMLLIElement>('.rc-hl')
      if (hl) hl.style.transform = `translateY(${i * 100}%)`
    }

    let triggerLensUpdate: () => void = () => {}

    const setOpen = (it: HTMLElement | null) => {
      window.clearTimeout(leaveTimer)
      if (it === openItem) return
      menuItems.forEach((o) => {
        const isOpen = o === it
        o.classList.toggle('open', isOpen)
        o.querySelector('button')?.setAttribute('aria-expanded', String(isOpen))
      })
      openItem = it
      if (it) light(it, 0)
      triggerLensUpdate()
    }

    menuItems.forEach((it) => {
      const { btn, rows } = parts(it)
      addListener(it, 'pointerenter', (e) => {
        if (isMouse(e as PointerEvent)) setOpen(it)
      })
      addListener(it, 'pointerleave', (e) => {
        if (isMouse(e as PointerEvent)) {
          window.clearTimeout(leaveTimer)
          leaveTimer = window.setTimeout(() => setOpen(null), 180)
        }
      })
      if (btn) {
        addListener(btn, 'click', (e) => {
          const me = e as MouseEvent
          const hover = Boolean(me.detail && window.matchMedia('(hover:hover)').matches && desk())
          setOpen(!hover && openItem === it ? null : it)
        })
      }
      rows.forEach((a, i) => {
        addListener(a, 'pointerenter', () => light(it, i))
        addListener(a, 'focus', () => light(it, i))
        addListener(a, 'click', () => {
          setOpen(null)
          nav.classList.remove('show')
          burger.setAttribute('aria-expanded', 'false')
          triggerLensUpdate()
        })
      })
      addListener(it, 'focusout', (e) => {
        const fe = e as FocusEvent
        if (fe.relatedTarget && !it.contains(fe.relatedTarget as Node) && openItem === it && desk()) {
          setOpen(null)
        }
      })
    })

    addListener(document, 'keydown', (e) => {
      const ke = e as KeyboardEvent
      if (!openItem) return
      const it = openItem
      const { btn, rows } = parts(it)
      const inside = it.contains(document.activeElement)
      if (ke.key === 'Escape') {
        setOpen(null)
        if (inside) btn?.focus()
      }
      if ((ke.key === 'ArrowDown' || ke.key === 'ArrowUp') && inside && rows.length > 0) {
        ke.preventDefault()
        const n = rows.indexOf(document.activeElement as HTMLAnchorElement)
        const L = rows.length
        rows[ke.key === 'ArrowDown' ? (n + 1) % L : n <= 0 ? L - 1 : n - 1]?.focus()
      }
    })

    addListener(document, 'pointerdown', (e) => {
      if (openItem && desk() && !openItem.contains(e.target as Node)) {
        setOpen(null)
      }
    })

    hero.querySelectorAll<HTMLElement>('.rc-item:not(.rc-has-menu)').forEach((o) => {
      addListener(o, 'pointerenter', () => {
        if (desk()) setOpen(null)
      })
    })

    if (desk() && resourcesRef.current) {
      introMenuTimer = window.setTimeout(() => {
        if (!openItem && resourcesRef.current && desk()) {
          setOpen(resourcesRef.current)
        }
      }, calm.matches ? 0 : 2100)
    }

    addListener(burger, 'click', () => {
      const on = nav.classList.toggle('show')
      burger.setAttribute('aria-expanded', String(on))
      triggerLensUpdate()
    })

    /* ================= WebGL blossom tree & liquid glass ================= */
    let W = 0
    let H = 0
    let k = 1
    let ox = 0
    let dpr = 1

    const COLS = 144
    const ROWS = 60
    const N = (COLS + 1) * (ROWS + 1) + 2 * (COLS + 1)
    const X = new Float32Array(N)
    const Y = new Float32Array(N)
    const B = new Float32Array(N)
    const pos = new Float32Array(N * 2)
    const uv = new Float32Array(N * 2)

    const smooth = (a: number, b: number, v: number) => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }

    let nIdx = 0
    for (let j = 0; j <= ROWS + 1; j++) {
      for (let i = 0; i <= COLS; i++, nIdx++) {
        const x = (i / COLS) * DW
        const y = j > ROWS ? DH : (j / ROWS) * TOP
        X[nIdx] = x
        Y[nIdx] = y
        uv[nIdx * 2] = x / DW
        uv[nIdx * 2 + 1] = y / DH
        B[nIdx] =
          smooth(0, 430, y) *
          smooth(0, 70, x) *
          smooth(0, 70, DW - x) *
          (1 - smooth(TOP - 50, TOP - 5, y))
      }
    }

    const blooms: BloomState[] = FLOWERS.map(([x, y, r], i) => {
      const bud = r < 27
      const cy = bud ? y - r * 0.9 : y
      const R = r * (bud ? 1.75 : 1.4)
      const v: number[] = []
      for (let q = 0; q < N; q++) {
        const dx = X[q] - x
        const dy = Y[q] - y
        const d = Math.hypot(dx, dy) / R
        if (d < 1 && Y[q] > 0 && X[q] > 0 && X[q] < DW) {
          const e = 1 - d * d
          v.push(q, e * e * (3 - 2 * e), X[q] - x, Y[q] - cy)
        }
      }
      return {
        x,
        y,
        r,
        bud,
        v: new Float32Array(v),
        a: 0,
        s: 0,
        ph: i * 2.399,
        f: 1.1 + ((i * 0.618) % 1) * 0.9,
        amp: bud ? 0.085 : 0.05,
      }
    })

    const idx = new Uint16Array(COLS * (ROWS + 1) * 6)
    {
      let q = 0
      for (let j = 0; j <= ROWS; j++) {
        for (let i = 0; i < COLS; i++) {
          const a = j * (COLS + 1) + i
          const b = a + COLS + 1
          idx.set([a, b, a + 1, a + 1, b, b + 1], q)
          q += 6
        }
      }
    }

    /* falling petals atlas */
    const petals: PetalState[] = []
    const TINT: ReadonlyArray<readonly [string, string]> = [
      ['#f7b09c', '#dd6f86'],
      ['#f09a94', '#cf5676'],
      ['#f9bda6', '#e58190'],
    ]
    const MAXP = 26
    const petalData = new Float32Array(MAXP * 30)
    const atlas = document.createElement('canvas')
    atlas.width = 288
    atlas.height = 96
    const atlasCtx = atlas.getContext('2d')
    if (atlasCtx) {
      TINT.forEach(([a, b], i) => {
        atlasCtx.setTransform(1, 0, 0, 1, 48 + i * 96, 48)
        atlasCtx.globalAlpha = 1
        const f = atlasCtx.createLinearGradient(0, -40, 0, 42)
        f.addColorStop(0, a)
        f.addColorStop(0.55, a)
        f.addColorStop(1, b)
        atlasCtx.fillStyle = f
        atlasCtx.beginPath()
        atlasCtx.moveTo(0, 42)
        atlasCtx.bezierCurveTo(-20, 28, -37, 2, -27, -24)
        atlasCtx.bezierCurveTo(-21, -39, -7, -41, 0, -31)
        atlasCtx.bezierCurveTo(7, -41, 21, -39, 27, -24)
        atlasCtx.bezierCurveTo(37, 2, 20, 28, 0, 42)
        atlasCtx.fill()
        atlasCtx.globalAlpha = 0.22
        atlasCtx.strokeStyle = '#fff'
        atlasCtx.lineWidth = 1.4
        for (const s of [-11, 0, 11]) {
          atlasCtx.beginPath()
          atlasCtx.moveTo(0, 34)
          atlasCtx.quadraticCurveTo(s * 1.1, 6, s, -18)
          atlasCtx.stroke()
        }
      })
    }

    let gl: WebGLRenderingContext | null = null
    let ok = false
    let buf: WebGLBuffer | null = null
    let P1: WebGLProgram | null = null
    let P2: WebGLProgram | null = null
    let P3: WebGLProgram | null = null
    let quad: WebGLBuffer | null = null
    let fbt: WebGLTexture | null = null
    let pbuf: WebGLBuffer | null = null
    const L: Uniforms = {
      uv: null,
      art: null,
      pet: null,
      s: null,
      res: null,
      box: null,
      g: null,
      k: null,
      m1: null,
      m2: null,
    }

    const lens = { p: 0, v: 0, on: false, x: 0, y: 0, w: 0, h: 0, u: 1, tint: GLASS.tint }
    const G: Record<'x' | 'y' | 'w' | 'h', [number, number]> = {
      x: [0, 0],
      y: [0, 0],
      w: [0, 0],
      h: [0, 0],
    }
    let lensEl: HTMLElement | null = null

    const size = () => {
      W = hero.clientWidth
      H = hero.clientHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      cv.width = Math.max(1, Math.round(W * dpr))
      cv.height = Math.max(1, Math.round(H * dpr))
      k = Math.max(W / DW, H / DH)
      ox = (W - DW * k) / 2
      if (ok && gl && fbt) {
        gl.bindTexture(gl.TEXTURE_2D, fbt)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGB,
          cv.width,
          cv.height,
          0,
          gl.RGB,
          gl.UNSIGNED_BYTE,
          null
        )
      }
    }

    const initGL = (img: HTMLImageElement) => {
      gl = cv.getContext('webgl', {
        alpha: false,
        antialias: false,
        powerPreference: 'low-power',
      })
      if (!gl) return

      const ctx = gl
      const sh = (t: number, s: string) => {
        const o = ctx.createShader(t)
        if (!o) return null
        ctx.shaderSource(o, s)
        ctx.compileShader(o)
        if (!ctx.getShaderParameter(o, ctx.COMPILE_STATUS)) {
          console.warn(ctx.getShaderInfoLog(o))
        }
        return o
      }

      const prog = (v: string, f: string, names: string[]) => {
        const p = ctx.createProgram()
        const vs = sh(ctx.VERTEX_SHADER, v)
        const fs = sh(ctx.FRAGMENT_SHADER, f)
        if (!p || !vs || !fs) return null
        ctx.attachShader(p, vs)
        ctx.attachShader(p, fs)
        names.forEach((name, i) => ctx.bindAttribLocation(p, i, name))
        ctx.linkProgram(p)
        return ctx.getProgramParameter(p, ctx.LINK_STATUS) ? p : null
      }

      const VS =
        'attribute vec2 p,t;attribute float a;uniform vec4 m;varying vec3 v;void main(){v=vec3(t,a);gl_Position=vec4(p*m.xy+m.zw,0.,1.);}'
      P1 = prog(
        VS,
        'precision highp float;varying vec3 v;uniform sampler2D s;void main(){gl_FragColor=vec4(texture2D(s,v.xy).rgb,1.);}',
        ['p', 't', 'a']
      )
      P2 = prog(
        VS,
        'precision mediump float;varying vec3 v;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,v.xy)*v.z;}',
        ['p', 't', 'a']
      )
      P3 = prog(
        'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}',
        LENS_FRAGMENT_SHADER,
        ['p']
      )
      if (!P1 || !P2 || !P3) return

      const make = (data: Float32Array, use: number) => {
        const b = ctx.createBuffer()
        ctx.bindBuffer(ctx.ARRAY_BUFFER, b)
        ctx.bufferData(ctx.ARRAY_BUFFER, data, use)
        return b
      }

      L.uv = make(uv, ctx.STATIC_DRAW)
      buf = make(pos, ctx.DYNAMIC_DRAW)
      pbuf = make(petalData, ctx.DYNAMIC_DRAW)
      quad = make(new Float32Array([-1, -1, 3, -1, -1, 3]), ctx.STATIC_DRAW)
      const ebo = ctx.createBuffer()
      ctx.bindBuffer(ctx.ELEMENT_ARRAY_BUFFER, ebo)
      ctx.bufferData(ctx.ELEMENT_ARRAY_BUFFER, idx, ctx.STATIC_DRAW)

      const tex = (src?: TexImageSource) => {
        const x = ctx.createTexture()
        ctx.bindTexture(ctx.TEXTURE_2D, x)
        if (src) ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, src)
        ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR)
        ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR)
        ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE)
        ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE)
        return x
      }

      const max = ctx.getParameter(ctx.MAX_TEXTURE_SIZE) as number
      let src: TexImageSource = img
      if (img.width > max) {
        const c = document.createElement('canvas')
        c.width = max
        c.height = Math.round((max * DH) / DW)
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
        src = c
      }

      L.art = tex(src)
      ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      L.pet = tex(atlas)
      ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      fbt = tex()

      L.s = ctx.getUniformLocation(P3, 's')
      L.res = ctx.getUniformLocation(P3, 'res')
      L.box = ctx.getUniformLocation(P3, 'box')
      L.g = ctx.getUniformLocation(P3, 'g')
      L.k = ctx.getUniformLocation(P3, 'k')
      L.m1 = ctx.getUniformLocation(P1, 'm')
      L.m2 = ctx.getUniformLocation(P2, 'm')
      ctx.blendFunc(ctx.ONE, ctx.ONE_MINUS_SRC_ALPHA)
      ok = true
      size()
    }

    const measure = (dt: number) => {
      const small = window.innerWidth <= 980
      const el = small
        ? nav.classList.contains('show')
          ? links
          : null
        : openItem?.querySelector<HTMLElement>('.rc-menu') ?? null
      lens.on = Boolean(el)
      if (el) lensEl = el

      const spring = (s: [number, number], to: number, st: number, c: number) => {
        for (let i = 0; i < 3; i++) {
          s[1] += ((to - s[0]) * st - s[1] * c) * (dt / 3)
          s[0] += s[1] * (dt / 3)
        }
      }

      const fresh = lens.p < 0.02
      const P: [number, number] = [lens.p, lens.v]
      if (calm.matches) {
        P[0] = lens.on ? 1 : 0
        P[1] = 0
      } else if (lens.on) {
        spring(P, 1, 260, 27)
      } else {
        spring(P, 0, 520, 44)
      }
      lens.p = P[0]
      lens.v = P[1]
      if (!lens.on && lens.p < 0.004) {
        lens.p = 0
        lens.v = 0
        return
      }
      if (lensEl) {
        const r = lensEl.getBoundingClientRect()
        const o = hero.getBoundingClientRect()
        if (r.width) {
          const to: Record<'x' | 'y' | 'w' | 'h', number> = {
            x: r.left - o.left,
            y: r.top - o.top,
            w: r.width,
            h: r.height,
          }
          ;(['x', 'y', 'w', 'h'] as const).forEach((key) => {
            if (fresh || calm.matches) {
              G[key][0] = to[key]
              G[key][1] = 0
            } else {
              spring(G[key], to[key], 250, 27)
            }
          })
          lens.u = small ? 1 : r.width / 176
        }
      }
      lens.x = G.x[0]
      lens.y = G.y[0]
      lens.w = G.w[0]
      lens.h = G.h[0]
      lens.tint = small ? 0.42 : GLASS.tint
    }

    const petal = (from?: BloomState) => {
      if (petals.length > 22) return
      const vis = blooms.filter((b) => b.y > 90 && !b.bud && b.x * k + ox > 0 && b.x * k + ox < W)
      const b = from || vis[(Math.random() * vis.length) | 0]
      if (!b) return
      const z = 0.6 + Math.random() * 0.7
      petals.push({
        x: b.x + (Math.random() - 0.5) * b.r,
        y: b.y + b.r * 0.4,
        z,
        s: (Math.random() * 3) | 0,
        r: Math.random() * 6.3,
        vr: (Math.random() - 0.5) * 1.3,
        p: Math.random() * 6.3,
        q: Math.random() * 6.3,
        sp: 0.9 + Math.random() * 0.6,
        vx: from ? (Math.random() - 0.5) * 70 : 8,
        vy: from ? -24 : 4,
        age: 0,
      })
    }

    const ptr = { x: -999, y: -999, vx: 0, vy: 0, on: false }
    let lastPtrTime = 0

    addListener(hero, 'pointermove', (ev) => {
      const e = ev as PointerEvent
      const r = hero.getBoundingClientRect()
      const x = (e.clientX - r.left - ox) / k
      const y = (e.clientY - r.top) / k
      const now = performance.now()
      const dt = Math.max(8, now - lastPtrTime)
      lastPtrTime = now
      if (ptr.on && dt < 120) {
        ptr.vx += ((x - ptr.x) / dt - ptr.vx) * 0.4
        ptr.vy += ((y - ptr.y) / dt - ptr.vy) * 0.4
      }
      ptr.x = x
      ptr.y = y
      ptr.on = true
    })

    addListener(hero, 'pointerleave', () => {
      ptr.on = false
    })

    addListener(hero, 'pointerdown', (ev) => {
      const e = ev as PointerEvent
      if (calm.matches || (e.target as HTMLElement)?.closest('a,button,.rc-menu')) return
      const r = hero.getBoundingClientRect()
      const x = (e.clientX - r.left - ox) / k
      const y = (e.clientY - r.top) / k
      let hit: BloomState | undefined
      for (const b of blooms) {
        const d = Math.hypot(b.x - x, b.y - y)
        if (d < 170) {
          b.s += (b.x < x ? -1 : 1) * (1 - d / 170) * 2.6
          if (d < b.r) hit = b
        }
      }
      if (hit) {
        for (let i = 0; i < 3; i++) petal(hit)
      }
    })

    const wind = (x: number, t: number) =>
      0.62 + 0.38 * Math.sin(t * 0.42 - x * 0.0021) + 0.22 * Math.sin(t * 0.93 - x * 0.0034 + 1.7)
    let intro = 1

    const sway = (t: number, dt: number) => {
      for (let i = 0; i < N; i++) {
        const b = B[i]
        const x = X[i]
        const y = Y[i]
        if (b === 0) {
          pos[i * 2] = x
          pos[i * 2 + 1] = y
          continue
        }
        const g = wind(x, t) + intro * 1.1
        const c = x * 0.0052 + y * 0.0031
        pos[i * 2] =
          x + b * g * (7.2 * Math.sin(t * 0.86 - c) + 2.1 * Math.sin(t * 1.73 - c * 2.3 + 0.8) + 2.4)
        pos[i * 2 + 1] =
          y + b * g * (2.9 * Math.sin(t * 0.86 - c + 1.1) + 1.1 * Math.sin(t * 1.9 - c * 2.1))
      }

      const pv = Math.min(2.5, Math.hypot(ptr.vx, ptr.vy))
      for (const b of blooms) {
        const g = wind(b.x, t) + intro * 1.2
        const goal = b.amp * g * Math.sin(t * b.f + b.ph)
        let push = 0
        if (pv > 0.02) {
          const d = Math.hypot(b.x - ptr.x, b.y - ptr.y)
          if (d < 150) push = (1 - d / 150) ** 2 * (ptr.vx + ptr.vy * 0.4) * 16
        }
        b.s += ((goal - b.a) * 34 - b.s * 4.2 + push) * dt
        b.s = Math.max(-3, Math.min(3, b.s))
        b.a += b.s * dt
        const a = Math.max(-0.3, Math.min(0.3, b.a))
        const co = Math.cos(a) - 1
        const si = Math.sin(a)
        const br = b.bud ? 0 : 0.022 * g * Math.sin(t * b.f * 0.8 + b.ph * 1.7)
        const v = b.v
        for (let q = 0; q < v.length; q += 4) {
          const i = v[q] * 2
          const w = v[q + 1]
          const dx = v[q + 2]
          const dy = v[q + 3]
          pos[i] += w * (co * dx - si * dy + br * dx)
          pos[i + 1] += w * (si * dx + co * dy - br * dy)
        }
      }

      ptr.vx *= Math.exp(-dt * 7)
      ptr.vy *= Math.exp(-dt * 7)
      for (let j = 0; j <= ROWS + 1; j++) {
        const a = j * (COLS + 1) * 2
        pos[a] = 0
        pos[a + COLS * 2] = DW
      }
      for (let i = 0; i <= COLS; i++) pos[i * 2 + 1] = 0
    }

    let nextPetal = 2.4
    const fall = (t: number, dt: number) => {
      if ((nextPetal -= dt) < 0) {
        petal()
        nextPetal = 1.5 + Math.random() * 2.4
      }
      for (let i = petals.length; i--; ) {
        const p = petals[i]
        p.age += dt
        const g = wind(p.x, t)
        const swing = Math.sin(t * p.sp + p.p)
        p.vx += ((g * 26 + swing * 24) * p.z - p.vx) * dt * 1.3
        p.vy += ((34 + Math.cos(t * p.sp * 2 + p.p * 2) * 11) * p.z - p.vy) * dt * 1.1
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.r += (p.vr + swing * 0.55) * dt
        const px = p.x * k + ox
        const py = p.y * k
        if (py > H + 30 || px > W + 40 || px < -40) {
          petals.splice(i, 1)
          continue
        }
      }
      const corners: ReadonlyArray<readonly [number, number]> = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ]
      petals.forEach((p, i) => {
        const s = 8.6 * p.z
        const w = s * (0.28 + 0.72 * Math.abs(Math.cos(t * p.sp * 1.25 + p.q)))
        const c = Math.cos(p.r)
        const sn = Math.sin(p.r)
        const a = Math.min(1, p.age * 1.4) * (0.62 + 0.33 * Math.min(1, p.z))
        corners.forEach(([x, y], j) =>
          petalData.set(
            [p.x + c * x * s - sn * y * w, p.y + sn * x * s + c * y * w, (p.s + 0.5 + x * 0.5) / 3, 0.5 + y * 0.5, a],
            i * 30 + j * 5
          )
        )
      })
    }

    const draw = () => {
      if (!gl || !P1 || !P2 || !P3 || !buf || !L.uv || !L.art || !L.pet || !pbuf || !quad || !fbt) {
        return
      }
      const ctx = gl
      const m = new Float32Array([(2 * k) / W, (-2 * k) / H, (2 * ox) / W - 1, 1])
      const glass = lens.p > 0
      ctx.viewport(0, 0, cv.width, cv.height)

      /* tree */
      ctx.useProgram(P1)
      ctx.uniform4fv(L.m1, m)
      ctx.bindTexture(ctx.TEXTURE_2D, L.art)
      ctx.enableVertexAttribArray(0)
      ctx.enableVertexAttribArray(1)
      ctx.disableVertexAttribArray(2)
      ctx.bindBuffer(ctx.ARRAY_BUFFER, buf)
      ctx.bufferSubData(ctx.ARRAY_BUFFER, 0, pos)
      ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0)
      ctx.bindBuffer(ctx.ARRAY_BUFFER, L.uv)
      ctx.vertexAttribPointer(1, 2, ctx.FLOAT, false, 0, 0)
      ctx.drawElements(ctx.TRIANGLES, idx.length, ctx.UNSIGNED_SHORT, 0)

      /* petals */
      if (petals.length) {
        ctx.useProgram(P2)
        ctx.uniform4fv(L.m2, m)
        ctx.bindTexture(ctx.TEXTURE_2D, L.pet)
        ctx.enable(ctx.BLEND)
        ctx.enableVertexAttribArray(2)
        ctx.bindBuffer(ctx.ARRAY_BUFFER, pbuf)
        ctx.bufferSubData(ctx.ARRAY_BUFFER, 0, petalData)
        ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 20, 0)
        ctx.vertexAttribPointer(1, 2, ctx.FLOAT, false, 20, 8)
        ctx.vertexAttribPointer(2, 1, ctx.FLOAT, false, 20, 16)
        ctx.drawArrays(ctx.TRIANGLES, 0, petals.length * 6)
        ctx.disable(ctx.BLEND)
        ctx.disableVertexAttribArray(2)
      }

      /* liquid glass refraction */
      if (glass) {
        const q = dpr
        const u = lens.u * q
        const s = 0.955 + 0.045 * lens.p
        const hw = (lens.w / 2) * s
        const hh = (lens.h / 2) * s
        const cx = lens.x + lens.w / 2
        const cy = lens.y + hh
        const a = Math.min(1, Math.max(0, lens.p))
        ctx.useProgram(P3)
        ctx.bindTexture(ctx.TEXTURE_2D, fbt)
        const pad = 10 * q
        const x0 = Math.max(0, Math.floor((cx - hw) * q - pad))
        const y0 = Math.max(0, Math.floor(cv.height - (cy + hh) * q - pad))
        const x1 = Math.min(cv.width, Math.ceil((cx + hw) * q + pad))
        const y1 = Math.min(cv.height, Math.ceil(cv.height - (cy - hh) * q + pad))
        if (x1 <= x0 || y1 <= y0) return
        ctx.copyTexSubImage2D(ctx.TEXTURE_2D, 0, x0, y0, x0, y0, x1 - x0, y1 - y0)
        ctx.enable(ctx.SCISSOR_TEST)
        ctx.scissor(x0, y0, x1 - x0, y1 - y0)
        ctx.uniform2f(L.res, cv.width, cv.height)
        ctx.uniform4f(L.box, cx * q, cv.height - cy * q, hw * q, hh * q)
        ctx.uniform4f(L.g, GLASS.bezel * u, GLASS.depth * u, GLASS.radius * u, q)
        ctx.uniform4f(L.k, GLASS.split, lens.tint, a, GLASS.rim * q)
        ctx.disableVertexAttribArray(1)
        ctx.bindBuffer(ctx.ARRAY_BUFFER, quad)
        ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0)
        ctx.drawArrays(ctx.TRIANGLES, 0, 3)
        ctx.disable(ctx.SCISSOR_TEST)
      }
    }

    let t = 0
    let prev = 0
    let mx = 0
    let my = 0
    let playing = 0
    let seen = true
    let disposed = false

    const step = (dt: number) => {
      t += dt
      intro *= Math.exp(-dt * 0.9)
      fall(t, dt)
      if (ok) {
        sway(t, dt)
        measure(dt)
        draw()
      }
      if (window.innerWidth > 980) {
        const gx = ptr.on ? ptr.x / DW - 0.5 : 0
        const gy = ptr.on ? ptr.y / DH - 0.5 : 0
        mx += (gx - mx) * Math.min(1, dt * 3)
        my += (gy - my) * Math.min(1, dt * 3)
        mark.style.transform = `translate(${(mx * 16).toFixed(2)}px,${(my * 12).toFixed(2)}px)`
      } else {
        mark.style.transform = ''
      }
    }

    const frame = (now: number) => {
      if (disposed) return
      const dt = Math.min(0.04, (now - prev) / 1000 || 0.016)
      prev = now
      step(dt)
      playing = window.requestAnimationFrame(frame)
    }

    const still = () => {
      if (ok) {
        lens.p = 0
        measure(0.016)
        if (lens.on) {
          lens.p = 1
          lens.v = 0
        }
        petals.length = 0
        for (let i = 0; i < N; i++) {
          pos[i * 2] = X[i]
          pos[i * 2 + 1] = Y[i]
        }
        draw()
      }
    }

    const run = () => {
      window.cancelAnimationFrame(playing)
      playing = 0
      if (disposed) return
      if (calm.matches) {
        still()
      } else if (seen) {
        prev = performance.now()
        playing = window.requestAnimationFrame(frame)
      }
    }

    triggerLensUpdate = () => {
      if (calm.matches) still()
    }

    const ro = new ResizeObserver(() => {
      size()
      if (calm.matches || !playing) still()
    })
    ro.observe(hero)

    const io = new IntersectionObserver((entries) => {
      seen = entries[0]?.isIntersecting ?? true
      run()
    })
    io.observe(hero)

    const onCalmChange = () => run()
    calm.addEventListener('change', onCalmChange)

    const onContextLost = (e: Event) => {
      e.preventDefault()
      ok = false
      cv.style.display = 'none'
      hero.classList.add('rc-no-gl')
    }
    cv.addEventListener('webglcontextlost', onContextLost)

    size()
    const img = new window.Image()
    img.onload = () => {
      if (disposed) return
      initGL(img)
      if (!ok) {
        cv.style.display = 'none'
        hero.classList.add('rc-no-gl')
      }
      run()
    }
    img.src = '/hero/blossoms.jpg'

    return () => {
      disposed = true
      img.onload = null
      window.cancelAnimationFrame(playing)
      window.clearTimeout(leaveTimer)
      window.clearTimeout(introMenuTimer)
      ro.disconnect()
      io.disconnect()
      calm.removeEventListener('change', onCalmChange)
      cv.removeEventListener('webglcontextlost', onContextLost)
      cleanups.forEach((fn) => fn())
    }
  }, [])

  return (
    <>
      <section ref={heroRef} className="rc-hero" aria-labelledby="hero-heading">
        <div className="rc-scene" aria-hidden="true">
          <canvas ref={canvasRef} />
        </div>

        <EigenMark ref={markRef} className="rc-mark" aria-hidden="true" />

        <div className="rc-nav-wrap">
          <nav ref={navRef} className="rc-nav" aria-label="Main">
            <Link href="/" className="rc-logo" aria-label="EigenPlot home" style={cssIdx(0)}>
              <EigenMark className="rc-logo-mark" aria-hidden="true" />
              <FlipText className="rc-logo-word">EIGENPLOT</FlipText>
            </Link>

            <div ref={linksRef} className="rc-links" id="rc-links">
              <div className="rc-item rc-has-menu">
                <button
                  type="button"
                  aria-expanded="false"
                  aria-controls="rc-features-menu"
                  style={cssIdx(1)}
                >
                  Features
                  <svg className="rc-chev" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M4 6l4 4 4-4" />
                  </svg>
                </button>
                <ul className="rc-menu" id="rc-features-menu">
                  <li className="rc-hl" role="presentation" />
                  <li style={cssIdx(0)}>
                    <Link href="#features">Core Engine</Link>
                  </li>
                  <li style={cssIdx(1)}>
                    <Link href="#ai">AI Capabilities</Link>
                  </li>
                  <li style={cssIdx(2)}>
                    <Link href="/calculator">Graphing Studio</Link>
                  </li>
                  <li style={cssIdx(3)}>
                    <Link href="/dashboard">Dashboard</Link>
                  </li>
                </ul>
              </div>

              <div ref={resourcesRef} className="rc-item rc-has-menu">
                <button
                  type="button"
                  aria-expanded="false"
                  aria-controls="rc-resources-menu"
                  style={cssIdx(2)}
                >
                  Resources
                  <svg className="rc-chev" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M4 6l4 4 4-4" />
                  </svg>
                </button>
                <ul className="rc-menu" id="rc-resources-menu">
                  <li className="rc-hl" role="presentation" />
                  <li style={cssIdx(0)}>
                    <Link href="#preview">Live Preview</Link>
                  </li>
                  <li style={cssIdx(1)}>
                    <Link href="#features">Implicit Plotting</Link>
                  </li>
                  <li style={cssIdx(2)}>
                    <Link href="#features">Vector Fields</Link>
                  </li>
                  <li style={cssIdx(3)}>
                    <Link href="#pricing">Pricing</Link>
                  </li>
                </ul>
              </div>

              <div className="rc-item rc-has-menu">
                <button
                  type="button"
                  aria-expanded="false"
                  aria-controls="rc-workspace-menu"
                  style={cssIdx(3)}
                >
                  Workspace
                  <svg className="rc-chev" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M4 6l4 4 4-4" />
                  </svg>
                </button>
                <ul className="rc-menu" id="rc-workspace-menu">
                  <li className="rc-hl" role="presentation" />
                  <li style={cssIdx(0)}>
                    <Link href="/dashboard">Projects</Link>
                  </li>
                  <li style={cssIdx(1)}>
                    <Link href="/calculator">Calculator</Link>
                  </li>
                  <li style={cssIdx(2)}>
                    <Link href="/signup">Create Account</Link>
                  </li>
                </ul>
              </div>

              <div className="rc-item">
                <Link href="#pricing" style={cssIdx(4)}>
                  <span className="rc-line">Pricing</span>
                </Link>
              </div>
            </div>

            <div className="rc-account">
              <SignedOut>
                <Link href="/login" className="rc-line" style={cssIdx(5)}>
                  Sign in
                </Link>
                <Link href="/calculator" className="rc-btn rc-solid" style={cssIdx(6)}>
                  Get started
                </Link>
              </SignedOut>
              <SignedIn>
                <UserButton
                  appearance={{
                    elements: {
                      userButtonAvatarBox: 'h-8 w-8 ring-1 ring-white/40',
                    },
                  }}
                />
              </SignedIn>
              <button
                ref={burgerRef}
                type="button"
                className="rc-burger"
                aria-label="Menu"
                aria-expanded="false"
                aria-controls="rc-links"
                style={cssIdx(7)}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M3 7h14" />
                  <path d="M3 13h14" />
                </svg>
              </button>
            </div>
          </nav>
        </div>

        <div className="rc-cover-bottom">
          <div className="rc-cover-inner">
            <div className="rc-cover-grid">
              <div>
                <span className="rc-cover-kicker">
                  00 / EigenPlot Graphing Engine
                </span>
                <h1
                  id="hero-heading"
                  className="rc-h1"
                  aria-label="Graph the math. Skip the busywork."
                >
                  <span aria-hidden="true">
                    <span className="rc-w" style={cssIdx(0)}>
                      Graph
                    </span>{' '}
                    <span className="rc-w" style={cssIdx(1)}>
                      the
                    </span>{' '}
                    <span className="rc-w" style={cssIdx(2)}>
                      math.
                    </span>
                  </span>
                  <span aria-hidden="true">
                    <span className="rc-w rc-m" style={cssIdx(3)}>
                      Skip
                    </span>{' '}
                    <span className="rc-w rc-m" style={cssIdx(4)}>
                      the
                    </span>{' '}
                    <span className="rc-w rc-m" style={cssIdx(5)}>
                      busywork.
                    </span>
                  </span>
                </h1>
              </div>

              <div className="rc-side">
                <p>
                  EigenPlot pairs a C++20 WebAssembly engine with AI symbolic
                  input, so you spend less time wiring equations and more on
                  discovery.
                </p>
                <div className="rc-cta">
                  <Link href="/calculator" className="rc-btn rc-solid" style={cssIdx(0)}>
                    <span>Open Calculator</span>
                    <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                  </Link>
                  <Link href="/dashboard" className="rc-btn rc-glass" style={cssIdx(1)}>
                    <span>Go to Dashboard</span>
                  </Link>
                </div>
              </div>
            </div>

            <div className="rc-cover-foot">
              <span>C++20 WebAssembly · SIMD128 · AI Symbolic Input</span>
              <Link href="#preview" className="rc-line">
                Explore interactive canvas →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <main id="main-content" className="relative bg-white">
        <section
          id="preview"
          aria-label="Interactive EigenPlot Graph Preview"
          className="rc-section"
        >
          <div className="rc-container">
            <div className="rc-meta-bar">
              <span>EigenPlot / Interactive Canvas</span>
              <span className="hidden sm:inline">WASM + SIMD128 Engine</span>
              <span>01</span>
            </div>

            <div className="grid gap-8 md:grid-cols-12 md:items-end">
              <div className="md:col-span-6">
                <h2 className="rc-heading">
                  Interactive{' '}
                  <span className="rc-heading-accent">Canvas</span>
                </h2>
              </div>
              <div className="md:col-span-6 md:border-l md:border-[#e5e8ef] md:pl-8">
                <p className="rc-sub">
                  Toggle expressions or sweep the frequency slider to preview
                  real-time harmonic rendering directly on the coordinate plane.
                </p>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[11px] font-medium text-[#8a94a6]">
                  <span>Explicit y = f(x)</span>
                  <span>Implicit F(x,y) = 0</span>
                  <span>60fps Rendering</span>
                </div>
              </div>
            </div>

            <div className="mt-12">
              <HeroGraphPreview />
            </div>

            <div className="rc-foot-rule">
              <span>Interactive Canvas</span>
            </div>
          </div>
        </section>
      </main>
    </>
  )
}
