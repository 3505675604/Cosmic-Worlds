export const nightLightsVertexShader = /* glsl */ `
  uniform mat3 uWorldNormalMatrix;

  varying vec2 vNightUv;
  varying vec3 vWorldNormal;

  void main() {
    vNightUv = uv;
    vWorldNormal = normalize(uWorldNormalMatrix * normal);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const nightLightsFragmentShader = /* glsl */ `
  uniform sampler2D uNightMap;
  uniform vec3 uSunDirection;
  uniform float uIntensity;

  varying vec2 vNightUv;
  varying vec3 vWorldNormal;

  void main() {
    vec3 nightSample = texture2D(uNightMap, vNightUv).rgb;
    float luminance = dot(nightSample, vec3(0.2126, 0.7152, 0.0722));
    float cityLights = smoothstep(0.08, 0.55, luminance);
    cityLights = pow(cityLights, 1.35);
    float nightMask = 1.0 - smoothstep(
      -0.28,
      0.34,
      dot(normalize(vWorldNormal), normalize(uSunDirection))
    );
    float warmth = smoothstep(0.18, 0.82, luminance);
    vec3 warmLights = mix(
      vec3(1.0, 0.34, 0.08),
      vec3(1.0, 0.86, 0.52),
      warmth
    );
    float alpha = cityLights * nightMask * uIntensity;
    gl_FragColor = vec4(warmLights, alpha);
  }
`;
