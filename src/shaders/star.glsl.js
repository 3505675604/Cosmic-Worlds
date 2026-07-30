export const starVertexShader = /* glsl */ `
  uniform float uViewportHeight;
  uniform float uPixelRatio;
  uniform float uMinPointSize;
  uniform float uMaxPointSize;

  in vec3 aColor;
  in float aSize;
  in float aSeed;
  in float aTemperature;
  in float aSpikeCount;
  in float aTwinkleRate;

  out vec3 vColor;
  out float vSeed;
  out float vTemperature;
  out float vSpikeCount;
  out float vTwinkleRate;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float distanceScale = uViewportHeight / max(1.0, -mvPosition.z);
    gl_PointSize = clamp(
      aSize * distanceScale * uPixelRatio,
      uMinPointSize,
      uMaxPointSize
    );
    gl_Position = projectionMatrix * mvPosition;
    vColor = aColor;
    vSeed = aSeed;
    vTemperature = aTemperature;
    vSpikeCount = aSpikeCount;
    vTwinkleRate = aTwinkleRate;
  }
`;

export const starFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uTierMode;

  in vec3 vColor;
  in float vSeed;
  in float vTemperature;
  in float vSpikeCount;
  in float vTwinkleRate;

  out vec4 fragColor;

  float srgbChannelToLinear(float channel) {
    return channel <= 0.04045
      ? channel / 12.92
      : pow((channel + 0.055) / 1.055, 2.4);
  }

  vec3 srgbToLinear(vec3 color) {
    return vec3(
      srgbChannelToLinear(color.r),
      srgbChannelToLinear(color.g),
      srgbChannelToLinear(color.b)
    );
  }

  vec3 blackBodySrgb(float kelvin) {
    float temperature = clamp(kelvin, 2200.0, 12000.0) / 100.0;
    float red;
    float green;
    float blue;

    if (temperature <= 66.0) {
      red = 1.0;
      green = clamp((99.4708025861 * log(temperature) - 161.1195681661) / 255.0, 0.0, 1.0);
    } else {
      red = clamp((329.698727446 * pow(temperature - 60.0, -0.1332047592)) / 255.0, 0.0, 1.0);
      green = clamp((288.1221695283 * pow(temperature - 60.0, -0.0755148492)) / 255.0, 0.0, 1.0);
    }

    if (temperature >= 66.0) {
      blue = 1.0;
    } else if (temperature <= 19.0) {
      blue = 0.0;
    } else {
      blue = clamp((138.5177312231 * log(temperature - 10.0) - 305.0447927307) / 255.0, 0.0, 1.0);
    }
    return vec3(red, green, blue);
  }

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float radius = length(p);
    if (radius > 1.0) discard;

    float core = exp(-radius * radius * 138.0);
    float halo = exp(-radius * radius * 8.5);
    float diffractionAngle = vSeed * 6.28318530718;
    mat2 diffractionRotation = mat2(
      cos(diffractionAngle),
      -sin(diffractionAngle),
      sin(diffractionAngle),
      cos(diffractionAngle)
    );
    vec2 diffractionPoint = diffractionRotation * p;
    float cross4 = pow(
      max(
        0.0,
        1.0 - min(abs(diffractionPoint.x), abs(diffractionPoint.y)) * 18.0
      ),
      5.0
    );

    float axis0 = abs(diffractionPoint.y);
    float axis60 = abs(dot(diffractionPoint, vec2(-0.8660254, 0.5)));
    float axis120 = abs(dot(diffractionPoint, vec2(-0.8660254, -0.5)));
    float cross6 = pow(
      max(0.0, 1.0 - min(axis0, min(axis60, axis120)) * 22.0),
      6.0
    );

    vec3 temperatureColor = srgbToLinear(blackBodySrgb(vTemperature));
    vec3 baseColor = vColor * mix(vec3(1.0), temperatureColor, 0.68);
    float luminance = dot(baseColor, vec3(0.2126, 0.7152, 0.0722));
    float diffraction = mix(cross4, cross6, step(5.0, vSpikeCount));
    if (uTierMode < 0.5) {
      diffraction = 0.0;
    } else if (uTierMode < 1.5) {
      diffraction *= smoothstep(0.48, 0.82, luminance);
    }

    float twinkle = 0.94 + 0.06 * sin(uTime * vTwinkleRate + vSeed * 31.4159);
    float alpha = smoothstep(1.0, 0.0, radius)
      * (core + halo * 0.46 + diffraction * 0.24);
    alpha = clamp(alpha * twinkle, 0.0, 1.0);
    float tierEnergy = mix(1.38, 1.08, clamp(uTierMode * 0.5, 0.0, 1.0));
    vec3 rgb = baseColor * twinkle * tierEnergy
      * (0.82 + halo * 0.58 + core * 2.7);
    fragColor = vec4(rgb * alpha, alpha);
  }
`;
