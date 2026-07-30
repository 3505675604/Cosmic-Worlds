export const SOLAR_BODIES = Object.freeze([
  { id: 'planet:mercury', name: '水星', textureKey: 'mercury', radiusKm: 2439.7, orbitAu: 0.387, periodDays: 87.969, rotationDays: 58.646, axialTiltDeg: 0.034, meanLongitudeDeg: 252.25084, type: '岩质行星', color: '#b9aa92' },
  { id: 'planet:venus', name: '金星', textureKey: 'venus', radiusKm: 6051.8, orbitAu: 0.723, periodDays: 224.701, rotationDays: -243.025, axialTiltDeg: 177.36, meanLongitudeDeg: 181.97973, type: '岩质行星', color: '#e7c478' },
  { id: 'planet:earth', name: '地球', textureKey: 'earth', radiusKm: 6371, orbitAu: 1, periodDays: 365.256, rotationDays: 0.9972695667, axialTiltDeg: 23.44, meanLongitudeDeg: 100.46646, type: '岩质行星', color: '#69b7ff' },
  { id: 'planet:mars', name: '火星', textureKey: 'mars', radiusKm: 3389.5, orbitAu: 1.524, periodDays: 686.98, rotationDays: 1.02595675, axialTiltDeg: 25.19, meanLongitudeDeg: 355.433, type: '岩质行星', color: '#d47a52' },
  { id: 'planet:ceres', name: '谷神星', textureKey: 'ceres', radiusKm: 473, orbitAu: 2.77, periodDays: 1680, rotationDays: 0.3781, axialTiltDeg: 4, meanLongitudeDeg: 95.989, type: '矮行星', color: '#c8c0b2' },
  { id: 'planet:jupiter', name: '木星', textureKey: 'jupiter', radiusKm: 69911, orbitAu: 5.203, periodDays: 4332.59, rotationDays: 0.41354, axialTiltDeg: 3.13, meanLongitudeDeg: 34.351, type: '气态巨行星', color: '#e8c18d' },
  { id: 'planet:saturn', name: '土星', textureKey: 'saturn', radiusKm: 58232, orbitAu: 9.537, periodDays: 10759, rotationDays: 0.444, axialTiltDeg: 26.73, meanLongitudeDeg: 50.077, type: '气态巨行星', ring: 'saturn', color: '#e6d39b' },
  { id: 'planet:uranus', name: '天王星', textureKey: 'uranus', radiusKm: 25362, orbitAu: 19.191, periodDays: 30685, rotationDays: -0.71833, axialTiltDeg: 97.77, meanLongitudeDeg: 314.055, type: '冰巨行星', ring: 'uranus', color: '#9fe4e5' },
  { id: 'planet:neptune', name: '海王星', textureKey: 'neptune', radiusKm: 24622, orbitAu: 30.07, periodDays: 60190, rotationDays: 0.67125, axialTiltDeg: 28.32, meanLongitudeDeg: 304.348, type: '冰巨行星', color: '#6f96ff' },
  { id: 'planet:pluto', name: '冥王星', textureKey: 'pluto', radiusKm: 1188.3, orbitAu: 39.48, periodDays: 90560, rotationDays: -6.387, axialTiltDeg: 119.61, meanLongitudeDeg: 238.929, type: '矮行星', color: '#cdbca4' }
].map(Object.freeze));

export const EARTH_MOON = Object.freeze({
  id: 'moon:luna',
  name: '月球',
  type: '天然卫星',
  radiusKm: 1737.4,
  orbitKm: 384400,
  periodDays: 27.321661,
  rotationDays: 27.321661,
  axialTiltDeg: 6.68,
  color: '#d6dbe8',
  visualRadius: 4.8,
  orbitRadius: 27,
  startDeg: 218.316,
  orbitTiltDeg: 5.145
});

export const DEEP_SPACE_ANCHORS = Object.freeze([
  { id: 'anchor:orion-nebula', name: '猎户座星云', type: '恒星诞生区', distanceLy: 1344, color: '#70d9ff', textureKey: 'nebula', textureSeed: 811, scale: Object.freeze([520, 360]) },
  { id: 'anchor:sgr-a-star', name: '银河系中心黑洞 Sgr A*', type: '超大质量黑洞', distanceLy: 26000, color: '#ffad5b', blackHole: true },
  { id: 'anchor:andromeda-galaxy', name: '仙女座星系', type: '螺旋星系', distanceLy: 2540000, color: '#e6f1ff', textureKey: 'distant-galaxy', textureSeed: 917, scale: Object.freeze([540, 160]) },
  { id: 'anchor:virgo-cluster', name: '室女座星系团', type: '星系团', distanceLy: 54000000, color: '#c7b7ff', cluster: true },
  { id: 'anchor:observable-universe-boundary', name: '可观测宇宙边界', type: '宇宙视界', distanceLy: 46500000000, color: '#8aa7ff', horizon: true }
].map(Object.freeze));

export const UNIVERSE_LAYERS = Object.freeze({
  solarBoundaryStructures: Object.freeze([
    { id: 'layer:heliopause', name: '日球层顶', type: '太阳风边界', distanceAu: 120, color: '#8dc7ff', detail: '太阳风与星际介质相遇的边界，约 120 AU。' },
    { id: 'layer:kuiper-belt', name: '柯伊伯带', type: '冰质小天体带', distanceAu: 44, color: '#b7d7ff', detail: '海王星外侧的冰质天体带，冥王星等矮行星所在区域。' },
    { id: 'layer:oort-cloud', name: '奥尔特云', type: '长周期彗星云', distanceAu: 100000, color: '#d7e9ff', detail: '假想球壳状彗星云，外缘可达约 100,000 AU，接近 1.6 光年。' }
  ].map(Object.freeze)),
  nearbyStars: Object.freeze([
    { id: 'layer:proxima-centauri', name: '比邻星', type: '红矮星', distanceLy: 4.2465, color: '#ff9b70', detail: '距离太阳最近的恒星，约 4.2465 光年，有已知行星。' },
    { id: 'layer:alpha-centauri-ab', name: '半人马座 α A/B', type: '双星系统', distanceLy: 4.37, color: '#fff2bd', detail: '离太阳最近的类太阳恒星系统，肉眼可见于南天。' },
    { id: 'layer:barnards-star', name: '巴纳德星', type: '红矮星', distanceLy: 5.96, color: '#ff8f68', detail: '高自行红矮星，距离约 5.96 光年。' },
    { id: 'layer:wolf-359', name: '沃尔夫 359', type: '红矮星', distanceLy: 7.86, color: '#ff6f5b', detail: '附近低质量恒星，亮度很低。' },
    { id: 'layer:sirius', name: '天狼星', type: 'A 型主序星 + 白矮星', distanceLy: 8.6, color: '#dfefff', detail: '夜空最亮恒星，距离约 8.6 光年。' },
    { id: 'layer:vega', name: '织女星', type: 'A 型主序星', distanceLy: 25.04, color: '#d6e8ff', detail: '夏季大三角之一，曾是北极星候选方向。' }
  ].map(Object.freeze)),
  milkyWayStructures: Object.freeze([
    { id: 'layer:orion-arm', name: '猎户臂', type: '太阳所在局部旋臂', distanceLy: 0, color: '#bdefff', detail: '太阳位于猎户臂附近，距银河中心约 26,000 光年。' },
    { id: 'layer:perseus-arm', name: '英仙臂', type: '银河旋臂', distanceLy: 6400, color: '#d8f5ff', detail: '银河系主要旋臂之一，包含大量恒星形成区。' },
    { id: 'layer:sagittarius-arm', name: '人马臂', type: '银河旋臂', distanceLy: 6500, color: '#ffe2a6', detail: '靠近银心方向的重要旋臂结构。' },
    { id: 'layer:m13', name: 'M13 球状星团', type: '球状星团', distanceLy: 22500, color: '#fff3bd', detail: '武仙座球状星团，包含数十万颗古老恒星。' },
    { id: 'layer:crab-nebula', name: '蟹状星云', type: '超新星遗迹', distanceLy: 6500, color: '#ff9ed4', detail: '公元 1054 年超新星遗迹，中心有脉冲星。' }
  ].map(Object.freeze)),
  localGroupGalaxies: Object.freeze([
    { id: 'layer:large-magellanic-cloud', name: '大麦哲伦云', type: '卫星星系', distanceLy: 163000, color: '#d7efff', detail: '银河系卫星星系，南天可见。' },
    { id: 'layer:small-magellanic-cloud', name: '小麦哲伦云', type: '卫星星系', distanceLy: 200000, color: '#c8e6ff', detail: '银河系卫星星系，富含气体和年轻恒星。' },
    { id: 'layer:andromeda-m31', name: '仙女座星系 M31', type: '螺旋星系', distanceLy: 2540000, color: '#f2f7ff', detail: '本星系群最大星系之一，正向银河系靠近。' },
    { id: 'layer:triangulum-m33', name: '三角座星系 M33', type: '螺旋星系', distanceLy: 2730000, color: '#e2edff', detail: '本星系群第三大星系。' },
    { id: 'layer:local-group', name: '本星系群', type: '星系群', distanceLy: 5000000, color: '#cbb8ff', detail: '由银河系、仙女座、三角座及数十个矮星系组成。' }
  ].map(Object.freeze)),
  largeScaleStructures: Object.freeze([
    { id: 'layer:virgo-cluster', name: '室女座星系团', type: '星系团', distanceLy: 54000000, color: '#d2c5ff', detail: '本星系群所在更大结构的邻近星系团核心。' },
    { id: 'layer:great-attractor', name: '巨引源', type: '引力异常区', distanceLy: 150000000, color: '#ffb86b', detail: '影响本地星系运动的大尺度引力集中区域。' },
    { id: 'layer:laniakea-supercluster', name: '拉尼亚凯亚超星系团', type: '超星系团', distanceLy: 250000000, color: '#bfa7ff', detail: '银河系所在的超星系团，直径约 5.2 亿光年。' },
    { id: 'layer:bootes-void', name: '牧夫座空洞', type: '宇宙空洞', distanceLy: 700000000, color: '#5f7dff', detail: '已知巨大低密度宇宙空洞之一。' },
    { id: 'layer:sloan-great-wall', name: '斯隆长城', type: '星系长城', distanceLy: 1000000000, color: '#91f2ff', detail: '由星系团组成的大尺度纤维结构。' },
    { id: 'layer:cosmic-microwave-background', name: '宇宙微波背景', type: '早期宇宙余辉', distanceLy: 46500000000, color: '#8aa7ff', detail: '来自约 138 亿年前热大爆炸后的余辉，现位于可观测宇宙边界。' }
  ].map(Object.freeze))
});
