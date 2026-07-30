export const cloudsVertexShader = /* glsl */ `
  varying vec2 vCloudUv;
  varying vec3 vWorldNormal;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vCloudUv = uv;
    vWorldNormal = normalize(
      mat3(transpose(inverse(modelMatrix))) * normal
    );
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const cloudsFragmentShader = /* glsl */ `
  uniform sampler2D uCloudAlpha;
  uniform vec3 uSunDirection;
  uniform float uOpacity;
  uniform float uCloudLow;
  uniform float uCloudHigh;

  varying vec2 vCloudUv;
  varying vec3 vWorldNormal;

  void main() {
    float sourceAlpha = texture2D(uCloudAlpha, vCloudUv).g;
    float cloud = sourceAlpha * smoothstep(uCloudLow, uCloudHigh, sourceAlpha);
    float nDotL = dot(
      normalize(vWorldNormal),
      normalize(uSunDirection)
    );
    float sunAmount = smoothstep(0.06, 0.62, nDotL);
    vec3 nightScatter = vec3(0.10, 0.17, 0.27);
    vec3 dayScatter = vec3(0.94, 0.98, 1.0);
    vec3 scattering = mix(nightScatter, dayScatter, sunAmount);
    float opacity = cloud * uOpacity * pow(sunAmount, 2.4);
    gl_FragColor = vec4(scattering, opacity);
  }
`;
