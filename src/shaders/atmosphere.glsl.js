export const atmosphereVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;
  varying vec3 vViewDirection;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vec3 worldNormal = mat3(transpose(inverse(modelMatrix))) * normal;
    #ifdef FLIP_SIDED
      worldNormal = -worldNormal;
    #endif
    vWorldPosition = worldPosition.xyz;
    vWorldNormal = normalize(worldNormal);
    vViewDirection = cameraPosition - worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const atmosphereFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uDensity;
  uniform float uOpacity;
  uniform vec3 uSunDirection;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;
  varying vec3 vViewDirection;

  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vWorldNormal), normalize(vViewDirection)), 0.0), 3.4);
    float day = smoothstep(-0.18, 0.42, dot(normalize(vWorldNormal), normalize(uSunDirection)));
    float horizon = fresnel * mix(0.22, 1.0, day);
    gl_FragColor = vec4(uColor * horizon * uDensity, horizon * uOpacity);
  }
`;
