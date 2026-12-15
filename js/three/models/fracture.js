import * as THREE from 'three'

// 月核使用无索引二十面体。为每个面的三个顶点写入相同的质心与随机数，
// 顶点着色器即可让 27,380 个面独立翻转，不再逐帧重建缓冲区。
export function fractureSurface(geometry, material) {
  const positions = geometry.attributes.position
  const seeds = new THREE.BufferAttribute(new Float32Array(positions.count * 4), 4)
  const center = new THREE.Vector3()
  const point = new THREE.Vector3()
  for (let i = 0; i < positions.count; i += 3) {
    center.set(0, 0, 0)
    for (let j = i; j < i + 3; j++) center.add(point.fromBufferAttribute(positions, j))
    center.divideScalar(3)
    const seed = Math.random()
    for (let j = i; j < i + 3; j++) seeds.setXYZW(j, center.x, center.y, center.z, seed)
  }
  geometry.setAttribute('shard', seeds)
  const phase = { value: 0 }
  const time = { value: 0 }
  material.side = THREE.DoubleSide
  material.onBeforeCompile = shader => {
    shader.uniforms.fracture = phase
    shader.uniforms.flightTime = time
    shader.vertexShader = /* glsl */ `
      uniform float fracture;
      uniform float flightTime;
      attribute vec4 shard;
      varying vec2 sparkle;
      mat2 spin(float a) {
        return mat2(cos(a),sin(a),-sin(a),cos(a));
      }
    ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      float seed = shard.w;
      float scatter = fract(seed * 137.97);
      float lift = smoothstep(seed*.22, .65 + seed*.22, fracture);
      sparkle = vec2(lift, scatter);
      if (fracture > .0) {
        vec3 p = position - shard.xyz;
        vec3 axis = normalize(mat3(modelMatrix) * shard.xyz);
        float angle = atan(axis.y,axis.x) + lift*(scatter*3. + flightTime*.1);
        float radius = .85 + seed * seed * 4.5;
        vec3 goal = vec3(radius*cos(angle), radius*sin(angle), 4. - scatter*11.);
        vec3 local = transpose(mat3(modelMatrix)) * goal;
        vec3 origin = shard.xyz * (1. - .46*smoothstep(.0,.28,fracture));
        p.xy = spin(lift*angle)*p.xy;
        p.yz = spin(lift*(seed*17. + flightTime*.55))*p.yz;
        p *= mix(1., .18+2.*pow(scatter,9.),lift);
        transformed = mix(origin,local,lift) + p * (1.-smoothstep(.72,1.,fracture));
      }
    `)
    shader.fragmentShader = 'varying vec2 sparkle;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        vec3 glow = mix(vec3(.055,.12,.95),vec3(.16,.81,1.),sparkle.y);
        totalEmissiveRadiance += glow * sparkle.x * (.12 + 1.45*pow(sparkle.y,7.));
      `
    )
  }
  return (progress, elapsed) => {
    phase.value = progress
    time.value = elapsed
  }
}

// 大颗晶体沿螺旋分布在月核与花冠之间，镜头真正从晶体内部的空隙穿过。
export function createShardTunnel() {
  const count = 760
  const geometry = new THREE.OctahedronGeometry(1)
  const material = new THREE.MeshStandardMaterial({
    roughness: .14, metalness: .68, flatShading: true, transparent: true
  })
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  const pose = new THREE.Object3D()
  const color = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996
    const radius = .94 + Math.random() ** 1.5 * 4.7
    const z = 2 - Math.random() * 10
    const scale = .018 + Math.random() ** 4 * .19
    pose.position.set(radius * Math.cos(angle), radius * Math.sin(angle), z)
    pose.rotation.set(angle, z, Math.random() * 3)
    pose.scale.set(scale * .66, scale * (1.2 + Math.random()), scale * .55)
    pose.updateMatrix()
    mesh.setMatrixAt(i, pose.matrix)
    color.setHSL(.52 + Math.random() * .18, .94, .35 + Math.random() * .54)
    mesh.setColorAt(i, color)
  }
  return mesh
}
