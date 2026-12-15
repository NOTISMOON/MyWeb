import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const TAU = 2 * Math.PI
const { sin, cos } = Math

// 立方体、卫星和碎片共用同一种冷光晶体。高光随相机和实例法线变化。
function crystal({ accent, glow }, faceted = false) {
  return new THREE.ShaderMaterial({
    defines: faceted ? { CUBE: 1 } : {},
    uniforms: {
      light: { value: new THREE.Color(accent) },
      base: { value: new THREE.Color(glow) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vEye;
      varying vec3 vLocal;
      void main() {
        vec4 pos = vec4(position, 1.);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          pos = instanceMatrix * pos;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * pos;
        vLocal = position;
        vNormal = normalMatrix * n;
        vEye = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 light;
      uniform vec3 base;
      varying vec3 vNormal;
      varying vec3 vEye;
      varying vec3 vLocal;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vEye);
        vec3 r = reflect(-eye, n);
        float rim = pow(1. - clamp(abs(dot(n, eye)),0.,1.), 3.);
        float face = dot(n, normalize(vec3(-.35, .85, .3))) * .5 + .5;
        float sweep = dot(r, vec3(.32,.88,.26)) + dot(vLocal, vec3(.26,.61,.42));
        float strip = exp(-46. * abs(sweep - .54)) + .5 * exp(-65. * abs(sweep + .67));
        vec3 ink = base * (.014 + .16 * face * face + .03 * sweep) + light * pow(face, 5.) * .14;
        ink += light * (rim * 1.4 + strip * .34);
        ink += vec3(.68,.89,1.) * pow(max(0., r.y), 28.);
        #ifdef CUBE
          // 取离第二个面的距离，沿倒角和内侧刻线聚光。
          vec3 a = abs(vLocal);
          float edge = max(min(a.x,a.y),min(max(a.x,a.y),a.z));
          float line = 1. - smoothstep(.0,.013,abs(edge-.405));
          float bevel = smoothstep(.46,.492,edge);
          ink += light * (.10*line + 1.55*bevel + .16*pow(2.*edge,8.));
          ink += base * .15 * max(0., vLocal.y + .36);
        #endif
        gl_FragColor = vec4(ink, 1.);
      }
    `
  })
}

function lit(color, strength = 1) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) })
}

function filament(points, color, opacity = .6) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points)
  const material = new THREE.LineBasicMaterial({
    color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  })
  return new THREE.Line(geometry, material)
}

function ring(radius, color, opacity) {
  const path = new THREE.EllipseCurve(0, 0, radius, radius)
  return filament(path.getPoints(160), color, opacity)
}

// Schema 约束逐层收紧，让游离的单元对齐到同一个三维网格。
function buildSchema(group, visual) {
  const block = new RoundedBoxGeometry(1, 1, 1, 2, .035)
  const cubes = new THREE.InstancedMesh(block, crystal(visual, true), 26)
  const core = new THREE.Mesh(block, lit(visual.accent, 3))
  core.scale.setScalar(.51)
  group.add(cubes, core)

  const cells = []
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x || y || z) cells.push(new THREE.Vector3(x, y, z))
      }
    }
  }
  const small = new THREE.InstancedMesh(block, lit(visual.accent, 1.25), 90)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < small.count; i++) {
    const cell = cells[i % cells.length]
    dummy.position.copy(cell).normalize().multiplyScalar(1.36 + .52 * sin(i * 3.74))
    dummy.position.y += .18 * sin(i * 1.9)
    dummy.rotation.set(i, i * .47, 0)
    dummy.scale.setScalar(.016 + .022 * (1 + sin(i * .42)))
    dummy.updateMatrix()
    small.setMatrixAt(i, dummy.matrix)
  }
  group.add(small)
  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(2.26, 2.26, 2.26)),
    new THREE.LineBasicMaterial({ color: visual.accent, transparent: true, opacity: .33 })
  )
  group.add(frame)
  return (time, progress) => {
    group.rotation.set(.47 + .13 * sin(time * .4), .7 + .32 * sin(time * .32) + progress * Math.PI, -.14)
    const scatter = 1 - progress
    cells.forEach((cell, i) => {
      const offset = (.08 + .055 * sin(time * .9 + i * 4.3) + (i % 7 === 0 ? .18 : 0)) * scatter
      dummy.position.copy(cell).multiplyScalar(.58 + offset)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(.53)
      dummy.updateMatrix()
      cubes.setMatrixAt(i, dummy.matrix)
    })
    cubes.instanceMatrix.needsUpdate = true
    frame.scale.setScalar(.8 + .23 * scatter)
    small.rotation.y = time * .11
    small.scale.setScalar(.8 + .2 * scatter)
  }
}

// RAG：离散星群沿最近的检索轨迹聚集，留下亮度最高的候选。
function buildVectors(group, visual) {
  const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(.47, 1), crystal(visual))
  const nodes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), lit(visual.accent, 1.8), 112)
  const base = Array.from({ length: nodes.count }, (_, i) => {
    const p = Math.acos(1 - 2 * (i + .5) / nodes.count)
    return new THREE.Vector3().setFromSphericalCoords(1.38, p, i * 2.39996)
  })
  const connections = []
  for (let i = 0; i < nodes.count; i++) {
    connections.push(i, (i + 13) % nodes.count, i, (i + 21) % nodes.count)
    if (i % 7 === 0) connections.push(i, nodes.count)
  }
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.BufferAttribute(new Float32Array((nodes.count + 1) * 3), 3)
  geometry.setAttribute('position', positions)
  geometry.setIndex(connections)
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color: visual.accent, transparent: true, opacity: .34, blending: THREE.AdditiveBlending
  }))
  group.add(globe, lines, nodes)
  const dummy = new THREE.Object3D()
  return (time, progress) => {
    group.rotation.set(.2, time * .14, -.32)
    globe.rotation.y = -time * .45
    base.forEach((pos, i) => {
      const hit = i % 7 === 0
      const pulse = sin(time * 1.1 + i)
      const radius = hit ? 1 - progress * .54 : 1 + .08 * pulse
      dummy.position.copy(pos).multiplyScalar(radius)
      dummy.rotation.y = time + i
      dummy.scale.setScalar(hit ? .095 : .028 + .016 * pulse)
      dummy.updateMatrix()
      nodes.setMatrixAt(i, dummy.matrix)
      dummy.position.toArray(positions.array, i * 3)
    })
    nodes.instanceMatrix.needsUpdate = positions.needsUpdate = true
  }
}

// 四个状态围绕同一条 ReAct 回路，发光的脉冲在它们之间传递。
function buildLoop(group, visual) {
  const curve = new THREE.Curve()
  curve.getPoint = (t, target = new THREE.Vector3()) => {
    const a = TAU * t
    return target.set(1.48 * sin(a), .86 * sin(2 * a), .55 * cos(a))
  }
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 200, .135, 12, true), crystal(visual))
  group.add(tube)
  for (const radius of [.17, .225]) {
    const g = new THREE.TubeGeometry(curve, 180, radius, 6, true)
    group.add(new THREE.LineSegments(new THREE.WireframeGeometry(g),
      new THREE.LineBasicMaterial({ color: visual.accent, transparent: true, opacity: .16 })))
    g.dispose()
  }
  const stations = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.19, 1), lit(visual.accent, 1.45), 4)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < 4; i++) {
    curve.getPoint(i / 4, dummy.position)
    dummy.updateMatrix()
    stations.setMatrixAt(i, dummy.matrix)
  }
  const pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), lit('#ffe2cb', 1.55), 28)
  group.add(stations, pulses)
  return (time, progress) => {
    group.rotation.set(.42 + .26 * sin(time * .6), .45 * sin(time * .24), .37 + progress * .65)
    for (let i = 0; i < pulses.count; i++) {
      curve.getPointAt((time * .12 + progress + 1 - i * .005) % 1, dummy.position)
      dummy.scale.setScalar(.17 - i * .0025)
      dummy.updateMatrix()
      pulses.setMatrixAt(i, dummy.matrix)
    }
    pulses.instanceMatrix.needsUpdate = true
  }
}

function buildNetwork(group, visual) {
  const hub = new THREE.Mesh(new THREE.IcosahedronGeometry(.65, 0), crystal(visual))
  const cage = new THREE.LineSegments(new THREE.EdgesGeometry(hub.geometry), lit(visual.accent, 2))
  cage.scale.setScalar(1.05)
  hub.add(cage)
  group.add(hub)
  const nodeGeometry = new RoundedBoxGeometry(1, 1, 1, 2, .05)
  const nodes = new THREE.InstancedMesh(nodeGeometry, crystal(visual, true), 8)
  const pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 8, 6), lit(visual.accent, 3), 8)
  group.add(nodes, pulses)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < nodes.count; i++) {
    const a = TAU * i / nodes.count
    const at = new THREE.Vector3(1.42 * cos(a), 1.42 * sin(a), i % 2 ? -.54 : .54)
    dummy.position.copy(at)
    dummy.scale.setScalar(.32)
    dummy.rotation.set(.57, a + .33, .22)
    dummy.updateMatrix()
    nodes.setMatrixAt(i, dummy.matrix)
    group.add(filament([new THREE.Vector3(), at], visual.accent))
  }
  return (time, progress) => {
    group.rotation.set(.38 + .4 * progress, sin(time * .4) * .53, time * .12)
    hub.rotation.set(time * .22, time * .4, .1)
    for (let i = 0; i < nodes.count; i++) {
      nodes.getMatrixAt(i, dummy.matrix)
      dummy.position.setFromMatrixPosition(dummy.matrix).multiplyScalar((time * .47 + i * .24 + progress) % 1)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      pulses.setMatrixAt(i, dummy.matrix)
    }
    pulses.instanceMatrix.needsUpdate = true
  }
}

function buildStream(group, visual) {
  const strands = []
  for (let i = 0; i < 36; i++) {
    const phase = i * TAU / 36
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 50 }, (_, j) => {
      const t = j / 49
      const a = phase + t * TAU * 1.75
      const r = .34 + .18 * cos(t * TAU * 2 + .6) + .13 * sin(phase * 3)
      return new THREE.Vector3(3.1 * t - 1.55, .57 * sin(TAU * t + .38) + r * cos(a), r * sin(a))
    }))
    group.add(filament(path.getPoints(120), i % 3 ? visual.accent : visual.glow, .65))
    strands.push(path)
  }
  const tokens = new THREE.InstancedMesh(new RoundedBoxGeometry(.13, .046, .046, 1, .012), lit(visual.accent, 2), 112)
  const dummy = new THREE.Object3D()
  group.add(tokens)
  return (time, progress) => {
    group.rotation.set(.4 * sin(time * .7), .24 * sin(time * .35), .78 - progress * .58)
    for (let i = 0; i < tokens.count; i++) {
      const path = strands[i % strands.length]
      const t = (time * (.12 + i % 4 * .022) + i * .618 + progress) % 1
      path.getPoint(t, dummy.position)
      const tangent = path.getTangent(t)
      dummy.rotation.z = Math.atan2(tangent.y, tangent.x)
      dummy.updateMatrix()
      tokens.setMatrixAt(i, dummy.matrix)
    }
    tokens.instanceMatrix.needsUpdate = true
  }
}

const builders = {
  'prompt-schema': buildSchema,
  'rag-vector-space': buildVectors,
  'agent-loop': buildLoop,
  'mcp-topology': buildNetwork,
  'streaming-pipeline': buildStream
}

export function createArticleModel(article) {
  const group = new THREE.Group()
  const body = new THREE.Group()
  group.add(body)
  const animate = builders[article.sceneId](body, article.visual)
  const orbit = ring(1.95, article.visual.accent, .55)
  const satellite = new THREE.Mesh(new THREE.SphereGeometry(.038, 12, 8), lit(article.visual.accent, 4))
  satellite.position.x = 1.95
  orbit.add(satellite)
  group.add(orbit)
  return {
    group,
    update(time, progress) {
      orbit.rotation.set(1.05 + .14 * sin(time * .29), .1, .52 + .16 * cos(time * .35), 'ZXY')
      satellite.position.set(1.95 * cos(time * .63), 1.95 * sin(time * .63), 0)
      animate(time, progress)
    },
    dispose() {
      group.traverse((item) => {
        item.geometry?.dispose()
        item.material?.dispose()
        if (item.isInstancedMesh) item.dispose()
      })
    }
  }
}
