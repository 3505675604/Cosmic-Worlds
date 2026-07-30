export const dustVertexShader = /* glsl */`
in vec3 aWorldPosition;
in float aSeed;
in float aSize;
in float aRotation;
in float aOpacity;
in vec3 aTint;
in float aDepthBias;

out vec2 vUv;
out vec3 vWorldPosition;
out float vSeed;
out float vOpacity;
out vec3 vTint;
out float vDepthBias;

void main() {
  float cosine = cos(aRotation);
  float sine = sin(aRotation);
  vec2 corner = mat2(cosine, -sine, sine, cosine) * position.xy * aSize;
  vec4 viewCenter = modelViewMatrix * vec4(aWorldPosition, 1.0);
  viewCenter.xy += corner;

  vUv = uv;
  vWorldPosition = (modelMatrix * vec4(aWorldPosition, 1.0)).xyz;
  vSeed = aSeed;
  vOpacity = aOpacity;
  vTint = aTint;
  vDepthBias = aDepthBias;
  gl_Position = projectionMatrix * viewCenter;
}
`;

export const dustFragmentShader = /* glsl */`
uniform float uTime;
uniform bool uHasDepth;
uniform sampler2D uSceneDepth;
uniform vec2 uDepthResolution;
uniform float uCameraNear;
uniform float uCameraFar;
uniform vec3 uLightDirection;

in vec2 vUv;
in vec3 vWorldPosition;
in float vSeed;
in float vOpacity;
in vec3 vTint;
in float vDepthBias;

out vec4 outColor;

float viewDistanceFromDepth(float depth) {
  float viewZ = (uCameraNear * uCameraFar) /
    ((uCameraFar - uCameraNear) * depth - uCameraFar);
  return -viewZ;
}

void main() {
  vec2 centered = vUv * 2.0 - 1.0;
  float radialMask = smoothstep(1.0, 0.05, dot(centered, centered));
  radialMask *= 0.78 + 0.22 * sin(uTime * 0.17 + vSeed * 83.0);

  float depthFade = 1.0;
  if (uHasDepth) {
    vec2 depthUv = gl_FragCoord.xy / max(uDepthResolution, vec2(1.0));
    float sceneDepth = texture(uSceneDepth, depthUv).r;
    float sceneDistance = viewDistanceFromDepth(sceneDepth);
    float dustDistance = viewDistanceFromDepth(gl_FragCoord.z);
    depthFade = smoothstep(0.0, 54.0, sceneDistance - dustDistance);
  }

  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  vec3 lightDir = normalize(uLightDirection);
  float g = 0.58;
  float phase = (1.0 - g * g) /
    pow(max(0.001, 1.0 + g * g - 2.0 * g * dot(viewDir, lightDir)), 1.5);
  phase = clamp(phase * 0.115, 0.075, 1.0);
  float alpha = radialMask * depthFade * phase * vOpacity;
  alpha *= mix(0.84, 1.08, vDepthBias * 0.5 + 0.5);
  if (alpha < 0.0008) discard;

  vec3 color = vTint * mix(0.72, 1.08, phase);
  outColor = vec4(color * alpha, alpha);
}
`;
