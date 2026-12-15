import * as THREE from 'three'
import { createCrystalPetalTextures } from '../textures.js'
import { createFresnelMaterial } from '../shaders.js'

/**
 * 构建程序化双曲弯曲花瓣几何体
 */
function createCurvedPetalGeometry(width, height, cupDepth, curlAngle) {
  const segX = 14
  const segY = 18
  const geom = new THREE.PlaneGeometry(width, height, segX, segY)
  const pos = geom.attributes.position
  const v = new THREE.Vector3()

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const u = THREE.MathUtils.clamp(v.x / (width * 0.5), -1, 1) // -1..1
    const t = THREE.MathUtils.clamp((v.y + height * 0.5) / height, 0, 1) // 0..1 避免浮点误差产生负值导致 Math.pow 返回 NaN

    // 花瓣轮廓宽度曲线：底部收窄、中上部圆润、顶端略微心形收口
    const profileWidth =
      Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92) * (1 - 0.14 * Math.pow(t, 4))
    const shapedX = v.x * (0.28 + 0.85 * profileWidth)

    // 横向包卷凹陷（向花心 -Z 包裹） + 纵向舒展外翻（向花外 +Z 卷曲）
    const cupZ = -Math.pow(u, 2) * cupDepth * (0.4 + 0.6 * t)
    const curlZ = Math.pow(Math.max(0, t - 0.55) / 0.45, 2.0) * curlAngle
    const dimple = Math.cos(u * Math.PI * 0.5) * 0.04 * Math.sin(t * Math.PI)

    pos.setXYZ(i, shapedX, t * height, cupZ + curlZ + dimple)
  }

  geom.computeVertexNormals()
  return geom
}

// 在每一片曲面的 UV 空间里生成星系，花瓣转动时旋臂与微光仍附着在它自己的表面。
function addGalaxies(material) {
  const time = { value: 0 }
  material.onBeforeCompile = shader => {
    shader.uniforms.galaxyTime = time
    shader.vertexShader = 'varying vec2 galaxyAxis;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        galaxyAxis = normalize(modelMatrix[0].xyz).xy;
      `
    )
    shader.fragmentShader = /* glsl */ `
      varying vec2 galaxyAxis;
      uniform float galaxyTime;
      float hashStar(vec2 p) {
        return fract(sin(dot(p,vec2(41.31,289.13)))*43758.54);
      }
    ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
      #include <emissivemap_fragment>
      vec2 uv = vMapUv;
      vec2 q = uv - vec2(.5, .68) - galaxyAxis*.066;
      q.y *= 1.3;
      float r = length(q);
      float a = atan(q.y,q.x) + galaxyAxis.x*2. + galaxyTime*.15;
      float spiral = .5 + .5*cos(2.*a - 12.*sqrt(r));
      float cloud = (pow(spiral, 3.) + .15)*exp(-9.*r);
      vec2 grid = uv*35.;
      float id = hashStar(floor(grid));
      float star = smoothstep(.84,1.,id) * exp(-14.*length(fract(grid)-.5));
      float border = min(min(uv.x,1.-uv.x),1.-uv.y);
      vec3 hue = mix(vec3(.22,.08,1.),vec3(.04,.78,1.),.5+.5*galaxyAxis.y);
      totalEmissiveRadiance += hue*(cloud*1.55 + .65*exp(-95.*border));
      totalEmissiveRadiance += vec3(.63,.9,1.)*(1.55*exp(-62.*r) + star*(2.8+sin(galaxyTime+32.*id)));
    `)
  }
  return time
}

/**
 * 3D 模型 2：冰蓝晶体玫瑰 (Crystal Rose)
 * 致敬个人头像意象：参数化多层螺旋花瓣、发光花蕊、弧形茎杆与玫瑰叶片
 */
export function createCrystalRoseModel() {
  const group = new THREE.Group()
  const { map: petalMap } = createCrystalPetalTextures()
  const disposables = [petalMap]
  const wireframeMaterials = []

  const roseRoot = new THREE.Group()
  roseRoot.position.y = -0.35
  group.add(roseRoot)

  // 1. 冰蓝晶体花瓣材质（物理清漆 + 虹彩通透光泽，关闭半透明混合避免多层花瓣交叠深度排序锯齿）
  const petalMat = new THREE.MeshPhysicalMaterial({
    map: petalMap,
    color: '#3778cf',
    emissive: '#2563eb',
    emissiveIntensity: 0.033,
    roughness: 0.38,
    metalness: 0.06,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
    iridescence: 0.65,
    envMapIntensity: 0.42,
    side: THREE.DoubleSide
  })
  const galaxyTime = addGalaxies(petalMat)
  const petalRimMat = createFresnelMaterial({
    color: '#e0f2fe',
    intensity: 0.34,
    power: 2.5,
    side: THREE.DoubleSide
  })
  wireframeMaterials.push(petalMat)
  disposables.push(petalMat, petalRimMat)

  // 2. 分层黄金角螺旋花冠（4 层共 24 片独立曲面花瓣）
  const bloomGroup = new THREE.Group()
  bloomGroup.position.y = 0.85
  roseRoot.add(bloomGroup)

  const layers = [
    { count: 4, radius: 0.12, tilt: 0.22, width: 0.56, height: 0.82, cup: 0.24, curl: 0.05, y: 0.08 },
    { count: 6, radius: 0.22, tilt: 0.44, width: 0.78, height: 0.98, cup: 0.28, curl: 0.14, y: 0.02 },
    { count: 7, radius: 0.34, tilt: 0.72, width: 0.96, height: 1.08, cup: 0.26, curl: 0.24, y: -0.05 },
    { count: 7, radius: 0.46, tilt: 1.05, width: 1.08, height: 1.12, cup: 0.22, curl: 0.34, y: -0.14 }
  ]

  const petalAnchors = []
  let globalIndex = 0
  const goldenAngle = 2.39996323

  layers.forEach((layer, layerIdx) => {
    const geom = createCurvedPetalGeometry(layer.width, layer.height, layer.cup, layer.curl)
    disposables.push(geom)

    for (let i = 0; i < layer.count; i++) {
      const theta = (i / layer.count) * Math.PI * 2 + layerIdx * goldenAngle
      globalIndex++

      const pivot = new THREE.Group()
      pivot.rotation.y = theta
      pivot.position.y = layer.y

      const holder = new THREE.Group()
      holder.position.z = layer.radius
      holder.rotation.x = layer.tilt

      const petalMesh = new THREE.Mesh(geom, petalMat)
      petalMesh.userData.inspectable = {
        tag: 'CRYSTAL PETALS',
        title: '冰晶玫瑰 · 花瓣里的星系',
        desc: '由 24 片按黄金角螺旋排列的双曲弯曲几何体构成，赋予清漆与虹彩物理材质。'
      }

      const rimMesh = new THREE.Mesh(geom, petalRimMat)
      rimMesh.scale.setScalar(1.005)

      holder.add(petalMesh, rimMesh)
      pivot.add(holder)
      bloomGroup.add(pivot)

      petalAnchors.push({
        holder,
        baseTilt: layer.tilt,
        radius: layer.radius,
        delay: (3 - layerIdx) * .14 + i * .012,
        phase: globalIndex * 0.55
      })
    }
  })

  // 3. 发光晶体花蕊核心
  const heartGeom = new THREE.OctahedronGeometry(0.16, 1)
  const heartMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#7dd3fc',
    emissiveIntensity: 1.65,
    roughness: 0.1,
    metalness: 0.2
  })
  wireframeMaterials.push(heartMat)
  const heartMesh = new THREE.Mesh(heartGeom, heartMat)
  heartMesh.position.y = 0.45
  heartMesh.userData.inspectable = {
    tag: 'LUMINOUS CORE',
    title: '晶体花蕊能量核',
    desc: '花冠中心的自发光晶体核，驱动边缘辉光与柔和中心漫射光。'
  }
  bloomGroup.add(heartMesh)
  disposables.push(heartGeom, heartMat)

  // 4. 花托与 5 片尖晶花萼
  const stemMat = new THREE.MeshStandardMaterial({
    color: '#4b688a',
    emissive: '#1e3a5f',
    emissiveIntensity: 0.25,
    metalness: 0.55,
    roughness: 0.35
  })
  wireframeMaterials.push(stemMat)
  disposables.push(stemMat)

  const receptacleGeom = new THREE.SphereGeometry(0.24, 20, 16)
  receptacleGeom.scale(1, 0.72, 1)
  const receptacle = new THREE.Mesh(receptacleGeom, stemMat)
  receptacle.position.y = 0.72
  roseRoot.add(receptacle)
  disposables.push(receptacleGeom)

  const sepalGeom = createCurvedPetalGeometry(0.22, 0.65, 0.08, 0.28)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const p = new THREE.Group()
    p.rotation.y = a
    p.position.y = 0.72
    const sMesh = new THREE.Mesh(sepalGeom, stemMat)
    sMesh.position.z = 0.2
    sMesh.rotation.x = 1.72
    p.add(sMesh)
    roseRoot.add(p)
  }
  disposables.push(sepalGeom)

  // 5. CatmullRomCurve3 优雅弧形枝干与玫瑰刺
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.72, 0),
    new THREE.Vector3(0.08, -0.1, 0.06),
    new THREE.Vector3(-0.1, -1.05, -0.05),
    new THREE.Vector3(0.04, -2.05, 0.04)
  ])
  const stemGeom = new THREE.TubeGeometry(stemCurve, 40, 0.058, 14, false)
  const stemMesh = new THREE.Mesh(stemGeom, stemMat)
  stemMesh.userData.inspectable = {
    tag: 'BOTANICAL STEM',
    title: '曲线导管茎叶与叶片',
    desc: '通过 CatmullRomCurve3 三次样条曲线与 TubeGeometry 生成 S 型自然枝干。'
  }
  roseRoot.add(stemMesh)
  disposables.push(stemGeom)

  // 2 枚曲线雕塑玫瑰叶片
  const leafShape = new THREE.Shape()
  leafShape.moveTo(0, 0)
  leafShape.bezierCurveTo(0.26, 0.18, 0.34, 0.56, 0, 0.92)
  leafShape.bezierCurveTo(-0.34, 0.56, -0.26, 0.18, 0, 0)
  const leafGeom = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2
  })
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: '#5b7ea8',
    emissive: '#1e3a5f',
    emissiveIntensity: 0.35,
    roughness: 0.26,
    metalness: 0.25,
    clearcoat: 0.8
  })
  wireframeMaterials.push(leafMat)

  const leaf1 = new THREE.Mesh(leafGeom, leafMat)
  leaf1.position.set(0.04, -0.32, 0.04)
  leaf1.rotation.set(0.95, 0.3, -0.82)
  leaf1.scale.setScalar(0.85)

  const leaf2 = new THREE.Mesh(leafGeom, leafMat)
  leaf2.position.set(-0.08, -0.98, -0.03)
  leaf2.rotation.set(1.05, -0.45, 0.92)
  leaf2.scale.setScalar(0.95)

  roseRoot.add(leaf1, leaf2)
  disposables.push(leafGeom, leafMat)

  // 6. 围绕花冠旋转的细环与被花心吸入的发光花粉
  const haloRingGeom = new THREE.TorusGeometry(1.82, 0.005, 8, 100)
  const haloRingMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    emissive: '#7dd3fc',
    emissiveIntensity: .75,
    roughness: 0.2
  })
  wireframeMaterials.push(haloRingMat)
  const haloRing = new THREE.Mesh(haloRingGeom, haloRingMat)
  haloRing.position.y = .85
  haloRing.rotation.set(0.92, 0.16, -.38)
  roseRoot.add(haloRing)
  disposables.push(haloRingGeom, haloRingMat)

  const particleCount = 420
  const pPos = new Float32Array(particleCount * 3)
  const particleGeom = new THREE.BufferGeometry()
  particleGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3))

  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = 64
  glowCanvas.height = 64
  const gCtx = glowCanvas.getContext('2d')
  const gGrad = gCtx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gGrad.addColorStop(0, 'rgba(224, 242, 254, 1)')
  gGrad.addColorStop(0.35, 'rgba(125, 211, 252, 0.75)')
  gGrad.addColorStop(1, 'rgba(125, 211, 252, 0)')
  gCtx.fillStyle = gGrad
  gCtx.fillRect(0, 0, 64, 64)
  const pollenSprite = new THREE.CanvasTexture(glowCanvas)

  const particleMat = new THREE.PointsMaterial({
    color: '#bae6fd',
    map: pollenSprite,
    size: 0.055,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })
  const pollen = new THREE.Points(particleGeom, particleMat)
  bloomGroup.add(pollen)
  disposables.push(particleGeom, particleMat, pollenSprite)

  return {
    group,
    setWireframe(enabled) {
      wireframeMaterials.forEach((m) => {
        m.wireframe = enabled
      })
    },
    setTheme(theme) {
      petalMat.emissive.set(theme.secondary)
      heartMat.emissive.set(theme.primary)
      haloRingMat.color.set(theme.primary)
      haloRingMat.emissive.set(theme.primary)
      particleMat.color.set(theme.tint)
      petalRimMat.uniforms.uColor.value.set(theme.tint)
    },
    update(elapsed, delta, unfold) {
      galaxyTime.value = elapsed
      roseRoot.rotation.y = .23 * Math.sin(elapsed * .32)
      roseRoot.position.y = -.35 + Math.sin(elapsed * 1.1) * .06
      bloomGroup.rotation.set(.87 + .23 * unfold, elapsed * .13, .04 * Math.sin(elapsed * .7))

      for (const item of petalAnchors) {
        const open = THREE.MathUtils.smoothstep(unfold, item.delay, item.delay + .53)
        const breath = Math.sin(elapsed * 1.3 + item.phase) * .035
        item.holder.rotation.x = THREE.MathUtils.lerp(-.085, item.baseTilt, open) + breath
        item.holder.position.z = item.radius * (.63 + open * .37)
      }

      heartMesh.rotation.y -= delta * 1.2
      haloRing.rotation.y = .3 + .28 * Math.sin(elapsed * .38)
      haloRing.scale.setScalar(.48 + unfold * .52)

      for (let i = 0; i < particleCount; i++) {
        const t = (elapsed * (.075 + (i % 5) * .012) + i * .61803) % 1
        const angle = i * goldenAngle + 4 * t + t * t * 6
        const radius = (1 - t) * (2.4 + .6 * Math.sin(i))
        pPos[i * 3] = Math.cos(angle) * radius
        pPos[i * 3 + 1] = .62 + (1 - t) * (.5 + .94 * Math.sin(i * 3.9))
        pPos[i * 3 + 2] = Math.sin(angle) * radius
      }
      particleGeom.attributes.position.needsUpdate = true
    },
    dispose() {
      disposables.forEach((d) => d.dispose?.())
    }
  }
}
