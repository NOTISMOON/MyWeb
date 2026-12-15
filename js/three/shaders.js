import * as THREE from 'three'

/**
 * 创建带闪烁节奏与景深衰减的多层深空粒子星空
 */
export function createStarfieldSystem(count = 1600) {
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const scales = new Float32Array(count)
  const phases = new Float32Array(count)

  const palette = [
    new THREE.Color('#e0f2fe'),
    new THREE.Color('#7dd3fc'),
    new THREE.Color('#a5b4fc'),
    new THREE.Color('#cbd5e1')
  ]

  for (let i = 0; i < count; i++) {
    // 在球壳空间分布，保持镜头中心附近不过于杂乱
    const radius = 14 + Math.random() * 34
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = radius * Math.cos(phi) * 0.72
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta) - 6

    const c = palette[Math.floor(Math.random() * palette.length)]
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b

    scales[i] = 0.6 + Math.random() * 2.2
    phases[i] = Math.random() * Math.PI * 2
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aScale;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vColor = color;
        vTwinkle = 0.55 + 0.45 * sin(uTime * 1.4 + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aScale * uPixelRatio * (46.0 / max(-mvPosition.z, 1.0));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        float d = distance(gl_PointCoord, vec2(0.5));
        if (d > 0.5) discard;
        float core = smoothstep(0.48, 0.03, d);
        float glow = exp(-d * 6.5);
        float alpha = (core * 0.5 + glow * 0.85) * vTwinkle;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true
  })

  const points = new THREE.Points(geometry, material)
  return {
    points,
    update(elapsed) {
      material.uniforms.uTime.value = elapsed
      points.rotation.y = elapsed * 0.015
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    }
  }
}

/**
 * 创建菲涅尔边缘光材质（用于月晕大气、晶体边缘光）
 */
export function createFresnelMaterial({
  color = '#7dd3fc',
  intensity = 0.85,
  power = 2.8,
  side = THREE.FrontSide
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
      uPower: { value: power }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        float ndotv = clamp(dot(normalize(vNormalW), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, uPower);
        gl_FragColor = vec4(uColor, fresnel * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side
  })
}

/**
 * 创建底部流动波动数字网格地形（增强深空三维地平线纵深）
 */
export function createHorizonGrid() {
  const geometry = new THREE.PlaneGeometry(54, 54, 72, 72)
  geometry.rotateX(-Math.PI / 2)

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#5b8def') }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vElevation;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float dist = length(pos.xz);
        float wave = sin(pos.x * 0.35 + uTime * 0.7) * cos(pos.z * 0.35 - uTime * 0.5) * 0.42;
        float ridge = sin(dist * 0.45 - uTime * 0.85) * 0.25;
        pos.y += wave + ridge;
        vElevation = pos.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vElevation;

      void main() {
        vec2 grid = abs(fract(vUv * 36.0 - 0.5) - 0.5) / fwidth(vUv * 36.0);
        float line = min(grid.x, grid.y);
        float lineMask = 1.0 - min(line, 1.0);

        float dist = distance(vUv, vec2(0.5)) * 2.0;
        float fade = smoothstep(0.95, 0.18, dist);
        float alpha = lineMask * fade * (0.16 + clamp(vElevation * 0.12, 0.0, 0.18));
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(0, -4.6, -4)

  return {
    mesh,
    setColor(hex) {
      material.uniforms.uColor.value.set(hex)
    },
    update(elapsed) {
      material.uniforms.uTime.value = elapsed
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    }
  }
}

/**
 * 创建全息扫描波纹着色器材质（用于天体观测枢纽底部雷达盘）
 */
export function createRadarPulseMaterial(color = '#7dd3fc') {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float dist = distance(vUv, vec2(0.5)) * 2.0;
        if (dist > 1.0) discard;
        float ring = fract(dist * 2.4 - uTime * 0.55);
        float pulse = smoothstep(0.06, 0.0, abs(ring - 0.5));
        float edge = smoothstep(1.0, 0.85, dist) * smoothstep(0.08, 0.2, dist);
        float alpha = (pulse * 0.65 + 0.06) * edge;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  })
}
