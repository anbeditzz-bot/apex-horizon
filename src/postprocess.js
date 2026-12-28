import * as THREE from 'three';

// Custom GLSL Cinematic Color Grading, Vignette, Chromatic Aberration & Film Grain Pass!
export const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.12 },
    uTint: { value: new THREE.Vector3(1.0, 1.02, 1.06) },
    uShadow: { value: new THREE.Vector3(0.0, 0.01, 0.03) },
    uHighlight: { value: new THREE.Vector3(0.02, 0.01, 0.0) },
    uVignette: { value: 0.28 },
    uChroma: { value: 0.0 },
    uTime: { value: 0.0 },
    uGrain: { value: 0.018 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uTint;
    uniform vec3 uShadow;
    uniform vec3 uHighlight;
    uniform float uVignette;
    uniform float uChroma;
    uniform float uTime;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233)) + uTime * 3.1) * 43758.5453);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Subtle speed/nitro radial chromatic aberration
      vec2 offset = center * (uChroma * dist * 0.018);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + offset).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - offset).b;

      // Lift / Gain shadow & highlight color grading
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += uShadow * (1.0 - smoothstep(0.0, 0.55, luma));
      col += uHighlight * smoothstep(0.45, 1.0, luma);

      // Biome tint
      col *= uTint;

      // Contrast S-curve around mid-gray
      col = (col - 0.5) * uContrast + 0.5;

      // Saturation adjustment
      float gray = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(gray), col, uSaturation);

      // Subtle cinematic vignette
      float vig = 1.0 - smoothstep(0.42, 0.96, dist) * uVignette;
      col *= vig;

      // Very light filmic grain
      col += (rand(vUv) - 0.5) * uGrain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `
};
