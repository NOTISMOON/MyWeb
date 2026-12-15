import * as THREE from 'three'
import { fractureSurface } from './fracture.js'
import { createLunarTextures } from '../textures.js'
import { createFresnelMaterial } from '../shaders.js'

/**
 * 3D 模型 1：陨石月核 (Lunar Core)
 * 包含：程序化环形山月核、半剖玻璃月蚀壳、72刻度浑天仪环、绕月探测器与晶体信标
 */
export function createLunarCoreModel() {
  const group = new THREE.Group()
  const textures = createLunarTextures()
  const disposables = [textures.map, textures.normalMap, textures.roughnessMap]
  const wireframeMaterials = []

  // 1. 顶点级程序化陨石坑月球内核
  const coreGeom = new THREE.IcosahedronGeometry(1.36, 36)
  const posAttr = coreGeom.attributes.position
  const v = new THREE.Vector3()
  const craterCenters = [
    new THREE.Vector3(0.7, 0.45, 0.55).normalize(),
    new THREE.Vector3(-0.6, 0.5, 0.62).normalize(),
    new THREE.Vector3(0.2, -0.78, 0.58).normalize(),
    new THREE.Vector3(-0.82, -0.35, -0.45).normalize(),
    new THREE.Vector3(0.55, 0.15, -0.82).normalize(),
    new THREE.Vector3(-0.1, 0.92, -0.38).normalize()
  ]

  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i)
    const dir = v.clone().normalize()
    // 多频柔和起伏
    const fbm =
      Math.sin(dir.x * 5.2 + dir.y * 3.1) * 0.024 +
      Math.cos(dir.z * 7.4 - dir.x * 4.2) * 0.016 +
      Math.sin(dir.y * 13.0 + dir.z * 9.0) * 0.008

    let craterOffset = 0
    for (let c = 0; c < craterCenters.length; c++) {
      const d = dir.distanceTo(craterCenters[c])
      const radius = 0.34 + (c % 3) * 0.09
      if (d < radius) {
        const t = Math.max(0, 1 - d / radius)
        const rim = Math.sin(t * Math.PI) * 0.042
        const bowl = -Math.pow(t, 2.2) * 0.085
        craterOffset += rim + bowl
      }
    }

    v.copy(dir).multiplyScalar(1.36 + fbm + craterOffset)
    posAttr.setXYZ(i, v.x, v.y, v.z)
  }
  coreGeom.computeVertexNormals()

  const coreMat = new THREE.MeshStandardMaterial({
    map: textures.map,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: textures.roughnessMap,
    roughness: 0.85,
    metalness: 0.12
  })
  wireframeMaterials.push(coreMat)

  const fracture = fractureSurface(coreGeom, coreMat)
  const coreMesh = new THREE.Mesh(coreGeom, coreMat)
  coreMesh.frustumCulled = false
  coreMesh.userData.inspectable = {
    tag: 'LUNAR CORE',
    title: '程序化环形山月核',
    desc: '高细分二十面体经 3D 顶点坑洼位移并重算法线，搭配 Canvas 实时绘制的法线与月海贴图。'
  }
  group.add(coreMesh)
  disposables.push(coreGeom, coreMat)

  // 2. "ISNOTMOON" 半剖全息玻璃月蚀壳 + 测地线网格笼
  const shellGeom = new THREE.SphereGeometry(1.56, 48, 36, 0, Math.PI * 1.15, 0.25, Math.PI - 0.5)
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.12,
    metalness: 0.05,
    transmission: 0.32,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    ior: 1.45,
    side: THREE.DoubleSide
  })
  const shellMesh = new THREE.Mesh(shellGeom, shellMat)
  shellMesh.rotation.z = 0.24
  shellMesh.userData.inspectable = {
    tag: 'ECLIPSE SHELL',
    title: '半剖冰蓝折射月蚀壳',
    desc: '物理玻璃材质包裹半侧月体，象征“月影之外 (ISNOTMOON)”的虚实叠加空间。'
  }
  group.add(shellMesh)
  disposables.push(shellGeom, shellMat)

  const cageGeom = new THREE.IcosahedronGeometry(1.61, 2)
  const cageMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    wireframe: true,
    transparent: true,
    opacity: 0.11
  })
  const cageMesh = new THREE.Mesh(cageGeom, cageMat)
  group.add(cageMesh)
  disposables.push(cageGeom, cageMat)

  // 3. 大气菲涅尔边缘光球体
  const haloGeom = new THREE.SphereGeometry(1.74, 36, 36)
  const haloMat = createFresnelMaterial({ color: '#7dd3fc', intensity: 0.55, power: 4.1 })
  const haloMesh = new THREE.Mesh(haloGeom, haloMat)
  group.add(haloMesh)
  disposables.push(haloGeom, haloMat)

  // 4. 三层精密天文浑天仪环 + InstancedMesh 刻度
  const ringsGroup = new THREE.Group()
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.88,
    roughness: 0.24,
    emissive: '#1e3a5f',
    emissiveIntensity: 0.35
  })
  const glowRingMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    emissive: '#38bdf8',
    emissiveIntensity: 1.35,
    metalness: 0.4,
    roughness: 0.2
  })
  wireframeMaterials.push(metalMat, glowRingMat)
  disposables.push(metalMat, glowRingMat)

  const ringSpecs = [
    { radius: 2.15, tube: 0.026, rot: [0.45, 0.2, 0.15], mat: metalMat },
    { radius: 2.48, tube: 0.018, rot: [-0.65, 0.5, -0.3], mat: glowRingMat },
    { radius: 2.82, tube: 0.022, rot: [1.1, -0.35, 0.6], mat: metalMat }
  ]

  const rings = ringSpecs.map((spec, idx) => {
    const g = new THREE.TorusGeometry(spec.radius, spec.tube, 20, 120)
    const m = new THREE.Mesh(g, spec.mat)
    m.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2])
    m.userData.inspectable = {
      tag: `ORBIT RING 0${idx + 1}`,
      title: '天文浑天仪轨道环',
      desc: '三轴交叉倾角圆环以独立角速度运转，模拟天体赤道仪空间坐标系。'
    }
    ringsGroup.add(m)
    disposables.push(g)
    return m
  })

  // 在主外环上批量实例化 72 枚金属刻度块（仅 1 次 Draw Call）
  const tickGeom = new THREE.BoxGeometry(0.022, 0.09, 0.032)
  const tickCount = 72
  const ticks = new THREE.InstancedMesh(tickGeom, glowRingMat, tickCount)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < tickCount; i++) {
    const angle = (i / tickCount) * Math.PI * 2
    const r = 2.15
    dummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0)
    dummy.rotation.set(0, 0, angle + Math.PI / 2)
    const scaleY = i % 6 === 0 ? 1.85 : 0.9
    dummy.scale.set(1, scaleY, 1)
    dummy.updateMatrix()
    ticks.setMatrixAt(i, dummy.matrix)
  }
  ticks.instanceMatrix.needsUpdate = true
  rings[0].add(ticks)
  disposables.push(tickGeom, ticks)
  group.add(ringsGroup)

  // 5. 绕月空间探测器卫星（复合建模：八角机身 + 车削天线罩 + 太阳能翼 + 推进灯）
  const probeOrbit = new THREE.Group()
  const probe = new THREE.Group()

  const hullGeom = new THREE.CylinderGeometry(0.11, 0.13, 0.24, 8)
  const hullMesh = new THREE.Mesh(hullGeom, metalMat)
  hullMesh.rotation.z = Math.PI / 2
  probe.add(hullMesh)

  // LatheGeometry 抛物面通信天线
  const dishPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.05, 0.01),
    new THREE.Vector2(0.1, 0.035),
    new THREE.Vector2(0.13, 0.075)
  ]
  const dishGeom = new THREE.LatheGeometry(dishPoints, 20)
  const dishMesh = new THREE.Mesh(dishGeom, metalMat)
  dishMesh.rotation.z = -Math.PI / 2
  dishMesh.position.x = 0.13
  probe.add(dishMesh)

  const panelGeom = new THREE.BoxGeometry(0.16, 0.012, 0.44)
  const panelMat = new THREE.MeshStandardMaterial({
    color: '#1d4ed8',
    emissive: '#38bdf8',
    emissiveIntensity: 0.4,
    metalness: 0.65,
    roughness: 0.22
  })
  wireframeMaterials.push(panelMat)
  const leftWing = new THREE.Mesh(panelGeom, panelMat)
  leftWing.position.z = 0.34
  const rightWing = new THREE.Mesh(panelGeom, panelMat)
  rightWing.position.z = -0.34
  probe.add(leftWing, rightWing)

  const beaconGeom = new THREE.SphereGeometry(0.04, 12, 12)
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#bae6fd' })
  const beaconMesh = new THREE.Mesh(beaconGeom, beaconMat)
  beaconMesh.position.x = -0.15
  probe.add(beaconMesh)

  probe.position.set(2.82, 0, 0)
  probe.traverse((child) => {
    if (child.isMesh) {
      child.userData.inspectable = {
        tag: 'LUNAR PROBE',
        title: '绕月空间探测器模型',
        desc: '由八角仓体、LatheGeometry 车削抛物面天线、光伏翼板及发光信标组装而成。'
      }
    }
  })
  probeOrbit.add(probe)
  probeOrbit.rotation.set(0.32, 0, 0.24)
  group.add(probeOrbit)
  disposables.push(hullGeom, dishGeom, panelGeom, panelMat, beaconGeom, beaconMat)

  // 6. 对向绕行晶体信标
  const crystalGeom = new THREE.OctahedronGeometry(0.17, 0)
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: '#a5b4fc',
    emissive: '#6366f1',
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.2
  })
  wireframeMaterials.push(crystalMat)
  const crystalMesh = new THREE.Mesh(crystalGeom, crystalMat)
  crystalMesh.userData.inspectable = {
    tag: 'ORBIT BEACON',
    title: '共轭晶体信标',
    desc: '沿反向轨道巡航的八面体晶体节点，维持双星体动力学视觉平衡。'
  }
  group.add(crystalMesh)
  disposables.push(crystalGeom, crystalMat)

  return {
    group,
    setWireframe(enabled) {
      wireframeMaterials.forEach((mat) => {
        mat.wireframe = enabled
      })
      shellMat.wireframe = enabled
    },
    setTheme(theme) {
      cageMat.color.set(theme.primary)
      haloMat.uniforms.uColor.value.set(theme.primary)
      glowRingMat.color.set(theme.primary)
      glowRingMat.emissive.set(theme.primary)
      crystalMat.emissive.set(theme.secondary)
      shellMat.color.set(theme.tint)
    },
    update(elapsed, delta, phase) {
      fracture(phase, elapsed)
      const shell = 1 - THREE.MathUtils.smoothstep(phase, 0, .26)
      shellMesh.visible = cageMesh.visible = haloMesh.visible = shell > 0
      shellMat.opacity = shell * .22
      cageMat.opacity = shell * .11
      haloMat.uniforms.uIntensity.value = shell * .55
      const expand = 1 + 3.5 * THREE.MathUtils.smoothstep(phase, .02, .52)
      ringsGroup.scale.setScalar(expand)
      probeOrbit.scale.setScalar(expand)
      ringsGroup.visible = probeOrbit.visible = crystalMesh.visible = phase < .54
      crystalMesh.scale.setScalar(shell)

      coreMesh.rotation.y += delta * 0.14
      shellMesh.rotation.y -= delta * 0.08
      cageMesh.rotation.y += delta * 0.06
      cageMesh.rotation.x = Math.sin(elapsed * 0.25) * 0.12

      rings[0].rotation.z += delta * 0.18
      rings[1].rotation.x += delta * 0.14
      rings[1].rotation.y -= delta * 0.1
      rings[2].rotation.y += delta * 0.12

      probeOrbit.rotation.y = elapsed * 0.42
      probe.rotation.x = elapsed * 0.8

      const cAngle = -elapsed * 0.55 + Math.PI
      crystalMesh.position.set(
        Math.cos(cAngle) * 2.45,
        Math.sin(cAngle * 1.3) * 0.72,
        Math.sin(cAngle) * 2.45
      )
      crystalMesh.rotation.y += delta * 1.4
      crystalMesh.rotation.x += delta * 0.9
    },
    dispose() {
      disposables.forEach((d) => d.dispose?.())
    }
  }
}
