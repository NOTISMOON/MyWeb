import * as THREE from 'three'

/**
 * 确定性伪随机哈希，保证程序化表面纹理每次加载保持一致美感
 */
function hash2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function smoothNoise2D(x, y) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)

  const a = hash2D(ix, iy)
  const b = hash2D(ix + 1, iy)
  const c = hash2D(ix, iy + 1)
  const d = hash2D(ix + 1, iy + 1)

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function fbm2D(x, y, octaves = 4) {
  let value = 0
  let amplitude = 0.5
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    value += amplitude * smoothNoise2D(x * freq, y * freq)
    freq *= 2.02
    amplitude *= 0.5
  }
  return value
}

/**
 * 通过 Canvas 实时生成月球反照率贴图、法线贴图与粗糙度贴图
 */
export function createLunarTextures() {
  const width = 512
  const height = 256

  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = width
  colorCanvas.height = height
  const colorCtx = colorCanvas.getContext('2d')

  const normalCanvas = document.createElement('canvas')
  normalCanvas.width = width
  normalCanvas.height = height
  const normalCtx = normalCanvas.getContext('2d')

  const roughCanvas = document.createElement('canvas')
  roughCanvas.width = width
  roughCanvas.height = height
  const roughCtx = roughCanvas.getContext('2d')

  // 生成预设陨石坑
  const craters = []
  for (let i = 0; i < 42; i++) {
    craters.push({
      u: hash2D(i * 1.7, 3.1),
      v: 0.12 + hash2D(i * 2.3, 9.7) * 0.76,
      radius: 0.025 + hash2D(i * 5.1, 4.3) * 0.075,
      depth: 0.25 + hash2D(i * 7.9, 1.9) * 0.45
    })
  }

  const heights = new Float32Array(width * height)
  const colorImg = colorCtx.createImageData(width, height)
  const roughImg = roughCtx.createImageData(width, height)

  for (let y = 0; y < height; y++) {
    const v = y / height
    for (let x = 0; x < width; x++) {
      const u = x / width
      // 球面无缝水平采样
      const angle = u * Math.PI * 2
      const nx = Math.cos(angle) * 2.4 + 4.0
      const nz = Math.sin(angle) * 2.4 + 4.0
      const ny = v * 4.8

      let h = fbm2D(nx + ny * 0.35, nz + ny * 0.65, 5)
      const mariaMask = fbm2D(nx * 0.45 + 11.2, nz * 0.45 + ny * 0.4, 3)

      // 叠加环形山高度场
      let craterShade = 0
      for (let i = 0; i < craters.length; i++) {
        const c = craters[i]
        let du = Math.abs(u - c.u)
        if (du > 0.5) du = 1 - du
        const dv = v - c.v
        const dist = Math.hypot(du * 1.8, dv)
        if (dist < c.radius) {
          const t = 1 - dist / c.radius
          const bowl = -Math.pow(t, 2.1) * c.depth * 0.42
          const rim = Math.sin(t * Math.PI) * 0.13 * c.depth
          h += bowl + rim
          craterShade += rim * 1.5 - Math.abs(bowl) * 0.5
        }
      }

      const idx = y * width + x
      heights[idx] = h

      // 月海暗部与高地冰银/月蓝渐变
      const mare = THREE.MathUtils.smoothstep(mariaMask, 0.38, 0.68)
      const heightClamp = THREE.MathUtils.clamp(h, 0, 1)

      const baseR = THREE.MathUtils.lerp(42, 176, mare * 0.65 + heightClamp * 0.35)
      const baseG = THREE.MathUtils.lerp(56, 198, mare * 0.65 + heightClamp * 0.35)
      const baseB = THREE.MathUtils.lerp(78, 228, mare * 0.65 + heightClamp * 0.35)

      const p = idx * 4
      colorImg.data[p] = THREE.MathUtils.clamp(baseR + craterShade * 90, 0, 255)
      colorImg.data[p + 1] = THREE.MathUtils.clamp(baseG + craterShade * 105, 0, 255)
      colorImg.data[p + 2] = THREE.MathUtils.clamp(baseB + craterShade * 125, 0, 255)
      colorImg.data[p + 3] = 255

      const roughVal = THREE.MathUtils.clamp(195 - craterShade * 70 - mare * 35, 90, 245)
      roughImg.data[p] = roughVal
      roughImg.data[p + 1] = roughVal
      roughImg.data[p + 2] = roughVal
      roughImg.data[p + 3] = 255
    }
  }

  colorCtx.putImageData(colorImg, 0, 0)
  roughCtx.putImageData(roughImg, 0, 0)

  // Sobel 高度场转法线贴图
  const normalImg = normalCtx.createImageData(width, height)
  const strength = 4.2
  for (let y = 0; y < height; y++) {
    const yPrev = Math.max(0, y - 1)
    const yNext = Math.min(height - 1, y + 1)
    for (let x = 0; x < width; x++) {
      const xPrev = (x - 1 + width) % width
      const xNext = (x + 1) % width

      const dx = heights[y * width + xNext] - heights[y * width + xPrev]
      const dy = heights[yNext * width + x] - heights[yPrev * width + x]

      let nx = -dx * strength
      let ny = -dy * strength
      let nz = 1.0
      const len = Math.hypot(nx, ny, nz)
      nx /= len
      ny /= len
      nz /= len

      const p = (y * width + x) * 4
      normalImg.data[p] = Math.round((nx * 0.5 + 0.5) * 255)
      normalImg.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      normalImg.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      normalImg.data[p + 3] = 255
    }
  }
  normalCtx.putImageData(normalImg, 0, 0)

  const map = new THREE.CanvasTexture(colorCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.anisotropy = 4

  const normalMap = new THREE.CanvasTexture(normalCanvas)
  normalMap.wrapS = THREE.RepeatWrapping

  const roughnessMap = new THREE.CanvasTexture(roughCanvas)
  roughnessMap.wrapS = THREE.RepeatWrapping

  return { map, normalMap, roughnessMap }
}

/**
 * 为冰蓝晶体玫瑰生成细腻脉络纹理与粗糙度贴图
 */
export function createCrystalPetalTextures() {
  const size = 256
  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = size
  colorCanvas.height = size
  const ctx = colorCanvas.getContext('2d')

  const grad = ctx.createLinearGradient(0, size, 0, 0)
  grad.addColorStop(0, '#5a78a8')
  grad.addColorStop(0.38, '#8ab4e8')
  grad.addColorStop(0.75, '#bae6fd')
  grad.addColorStop(1, '#f0f9ff')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // 绘制花瓣放射脉络
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
  ctx.lineWidth = 1.2
  for (let i = -9; i <= 9; i++) {
    ctx.beginPath()
    ctx.moveTo(size * 0.5 + i * 2.2, size)
    ctx.quadraticCurveTo(
      size * 0.5 + i * 9,
      size * 0.45,
      size * 0.5 + i * 13,
      size * 0.06
    )
    ctx.stroke()
  }

  const map = new THREE.CanvasTexture(colorCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  return { map }
}

/**
 * 生成天文观测台全息刻度圆盘贴图
 */
export function createObservatoryDialTexture() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const cx = size / 2
  const cy = size / 2

  ctx.clearRect(0, 0, size, size)

  // 同心刻度圆环
  const radii = [90, 145, 195, 232]
  radii.forEach((r, idx) => {
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.strokeStyle = idx % 2 === 0 ? 'rgba(125, 211, 252, 0.55)' : 'rgba(129, 140, 248, 0.35)'
    ctx.lineWidth = idx === 2 ? 2 : 1
    if (idx === 1) ctx.setLineDash([6, 8])
    else ctx.setLineDash([])
    ctx.stroke()
  })
  ctx.setLineDash([])

  // 72 等分刻度线
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2
    const inner = i % 6 === 0 ? 182 : 190
    const outer = 204
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer)
    ctx.strokeStyle = i % 6 === 0 ? 'rgba(186, 230, 253, 0.85)' : 'rgba(125, 211, 252, 0.35)'
    ctx.lineWidth = i % 6 === 0 ? 2 : 1
    ctx.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
