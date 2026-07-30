const RAW_VISIBLE_CATALOG = [
  { name: '天狼星', latin: 'Sirius', designation: 'α Canis Majoris', type: '恒星', constellation: '大犬座', distanceLy: 8.6, color: '#dfefff', scale: 24 },
  { name: '老人星', latin: 'Canopus', designation: 'α Carinae', type: '恒星', constellation: '船底座', distanceLy: 310, color: '#fff0cf', scale: 22 },
  { name: '大角星', latin: 'Arcturus', designation: 'α Boötis', type: '恒星', constellation: '牧夫座', distanceLy: 36.7, color: '#ffd19a', scale: 21 },
  { name: '织女星', latin: 'Vega', designation: 'α Lyrae', type: '恒星', constellation: '天琴座', distanceLy: 25.0, color: '#d8eaff', scale: 20 },
  { name: '五车二', latin: 'Capella', designation: 'α Aurigae', type: '恒星系统', constellation: '御夫座', distanceLy: 42.9, color: '#fff2bd', scale: 20 },
  { name: '参宿七', latin: 'Rigel', designation: 'β Orionis', type: '蓝超巨星', constellation: '猎户座', distanceLy: 860, color: '#cfe4ff', scale: 22 },
  { name: '南河三', latin: 'Procyon', designation: 'α Canis Minoris', type: '恒星系统', constellation: '小犬座', distanceLy: 11.46, color: '#f4fbff', scale: 18 },
  { name: '参宿四', latin: 'Betelgeuse', designation: 'α Orionis', type: '红超巨星', constellation: '猎户座', distanceLy: 548, color: '#ff9f70', scale: 23 },
  { name: '水委一', latin: 'Achernar', designation: 'α Eridani', type: '恒星', constellation: '波江座', distanceLy: 139, color: '#cfe2ff', scale: 19 },
  { name: '马腹一', latin: 'Hadar', designation: 'β Centauri', type: '恒星系统', constellation: '半人马座', distanceLy: 390, color: '#d7e8ff', scale: 19 },
  { name: '河鼓二', latin: 'Altair', designation: 'α Aquilae', type: '恒星', constellation: '天鹰座', distanceLy: 16.7, color: '#eef7ff', scale: 18 },
  { name: '十字架二', latin: 'Acrux', designation: 'α Crucis', type: '恒星系统', constellation: '南十字座', distanceLy: 321, color: '#dbeaff', scale: 19 },
  { name: '毕宿五', latin: 'Aldebaran', designation: 'α Tauri', type: '红巨星', constellation: '金牛座', distanceLy: 65.3, color: '#ffb17a', scale: 19 },
  { name: '心宿二', latin: 'Antares', designation: 'α Scorpii', type: '红超巨星', constellation: '天蝎座', distanceLy: 554, color: '#ff8f69', scale: 22 },
  { name: '角宿一', latin: 'Spica', designation: 'α Virginis', type: '双星系统', constellation: '室女座', distanceLy: 250, color: '#cddfff', scale: 18 },
  { name: '北河三', latin: 'Pollux', designation: 'β Geminorum', type: '巨星', constellation: '双子座', distanceLy: 33.7, color: '#ffd79d', scale: 18 },
  { name: '北落师门', latin: 'Fomalhaut', designation: 'α Piscis Austrini', type: '恒星', constellation: '南鱼座', distanceLy: 25.1, color: '#f2f8ff', scale: 18 },
  { name: '天津四', latin: 'Deneb', designation: 'α Cygni', type: '蓝白超巨星', constellation: '天鹅座', distanceLy: 2600, color: '#d9e9ff', scale: 24 },
  { name: '十字架三', latin: 'Mimosa', designation: 'β Crucis', type: '蓝巨星', constellation: '南十字座', distanceLy: 280, color: '#d4e5ff', scale: 18 },
  { name: '轩辕十四', latin: 'Regulus', designation: 'α Leonis', type: '恒星系统', constellation: '狮子座', distanceLy: 79, color: '#e4efff', scale: 18 },
  { name: '弧矢七', latin: 'Adhara', designation: 'ε Canis Majoris', type: '蓝巨星', constellation: '大犬座', distanceLy: 430, color: '#d7e7ff', scale: 18 },
  { name: '尾宿八', latin: 'Shaula', designation: 'λ Scorpii', type: '恒星系统', constellation: '天蝎座', distanceLy: 570, color: '#d6e7ff', scale: 18 },
  { name: '北河二', latin: 'Castor', designation: 'α Geminorum', type: '多星系统', constellation: '双子座', distanceLy: 51, color: '#eef7ff', scale: 17 },
  { name: '十字架一', latin: 'Gacrux', designation: 'γ Crucis', type: '红巨星', constellation: '南十字座', distanceLy: 89, color: '#ffb27e', scale: 18 },
  { name: '参宿五', latin: 'Bellatrix', designation: 'γ Orionis', type: '蓝巨星', constellation: '猎户座', distanceLy: 240, color: '#dcecff', scale: 17 },
  { name: '五车五', latin: 'Elnath', designation: 'β Tauri', type: '巨星', constellation: '金牛座', distanceLy: 134, color: '#dcecff', scale: 17 },
  { name: '南船五', latin: 'Miaplacidus', designation: 'β Carinae', type: '恒星', constellation: '船底座', distanceLy: 113, color: '#eef7ff', scale: 17 },
  { name: '参宿二', latin: 'Alnilam', designation: 'ε Orionis', type: '蓝超巨星', constellation: '猎户座', distanceLy: 2000, color: '#cfe3ff', scale: 22 },
  { name: '鹤一', latin: 'Alnair', designation: 'α Gruis', type: '恒星', constellation: '天鹤座', distanceLy: 101, color: '#e7f2ff', scale: 16 },
  { name: '玉衡', latin: 'Alioth', designation: 'ε Ursae Majoris', type: '恒星', constellation: '大熊座', distanceLy: 83, color: '#e2eeff', scale: 17 },
  { name: '参宿一', latin: 'Alnitak', designation: 'ζ Orionis', type: '三合星系统', constellation: '猎户座', distanceLy: 1260, color: '#d3e5ff', scale: 20 },
  { name: '天枢', latin: 'Dubhe', designation: 'α Ursae Majoris', type: '恒星系统', constellation: '大熊座', distanceLy: 123, color: '#ffd79d', scale: 17 },
  { name: '天船三', latin: 'Mirfak', designation: 'α Persei', type: '超巨星', constellation: '英仙座', distanceLy: 510, color: '#fff0cc', scale: 18 },
  { name: '弧矢一', latin: 'Wezen', designation: 'δ Canis Majoris', type: '超巨星', constellation: '大犬座', distanceLy: 1600, color: '#fff1cc', scale: 20 },
  { name: '尾宿五', latin: 'Sargas', designation: 'θ Scorpii', type: '巨星', constellation: '天蝎座', distanceLy: 270, color: '#ffe0ad', scale: 17 },
  { name: '箕宿三', latin: 'Kaus Australis', designation: 'ε Sagittarii', type: '巨星', constellation: '人马座', distanceLy: 143, color: '#d8e9ff', scale: 17 },
  { name: '海石一', latin: 'Avior', designation: 'ε Carinae', type: '双星系统', constellation: '船底座', distanceLy: 630, color: '#ffe6b5', scale: 18 },
  { name: '摇光', latin: 'Alkaid', designation: 'η Ursae Majoris', type: '恒星', constellation: '大熊座', distanceLy: 104, color: '#dbeaff', scale: 17 },
  { name: '五车三', latin: 'Menkalinan', designation: 'β Aurigae', type: '双星系统', constellation: '御夫座', distanceLy: 81, color: '#e9f3ff', scale: 16 },
  { name: '三角形三', latin: 'Atria', designation: 'α Trianguli Australis', type: '巨星', constellation: '南三角座', distanceLy: 420, color: '#ffcc92', scale: 18 },
  { name: '井宿三', latin: 'Alhena', designation: 'γ Geminorum', type: '恒星', constellation: '双子座', distanceLy: 109, color: '#e4efff', scale: 16 },
  { name: '孔雀十一', latin: 'Peacock', designation: 'α Pavonis', type: '恒星', constellation: '孔雀座', distanceLy: 180, color: '#d8e9ff', scale: 17 },
  { name: '军市一', latin: 'Mirzam', designation: 'β Canis Majoris', type: '蓝巨星', constellation: '大犬座', distanceLy: 500, color: '#d7e8ff', scale: 17 },
  { name: '星宿一', latin: 'Alphard', designation: 'α Hydrae', type: '巨星', constellation: '长蛇座', distanceLy: 177, color: '#ffc184', scale: 17 },
  { name: '娄宿三', latin: 'Hamal', designation: 'α Arietis', type: '巨星', constellation: '白羊座', distanceLy: 66, color: '#ffcf92', scale: 16 },
  { name: '勾陈一', latin: 'Polaris', designation: 'α Ursae Minoris', type: '造父变星系统', constellation: '小熊座', distanceLy: 433, color: '#fff2cc', scale: 18 },
  { name: '轩辕十二', latin: 'Algieba', designation: 'γ Leonis', type: '双星系统', constellation: '狮子座', distanceLy: 130, color: '#ffd79d', scale: 16 },
  { name: '大陵五', latin: 'Algol', designation: 'β Persei', type: '食双星系统', constellation: '英仙座', distanceLy: 90, color: '#dbeaff', scale: 16 },
  { name: '开阳', latin: 'Mizar', designation: 'ζ Ursae Majoris', type: '多星系统', constellation: '大熊座', distanceLy: 83, color: '#e2eeff', scale: 16 },
  { name: '辅星', latin: 'Alcor', designation: '80 Ursae Majoris', type: '恒星', constellation: '大熊座', distanceLy: 82, color: '#eef7ff', scale: 15 },
  { name: '天璇', latin: 'Merak', designation: 'β Ursae Majoris', type: '恒星', constellation: '大熊座', distanceLy: 80, color: '#e4efff', scale: 16 },
  { name: '天玑', latin: 'Phecda', designation: 'γ Ursae Majoris', type: '恒星', constellation: '大熊座', distanceLy: 83, color: '#e4efff', scale: 16 },
  { name: '天权', latin: 'Megrez', designation: 'δ Ursae Majoris', type: '恒星', constellation: '大熊座', distanceLy: 80, color: '#e4efff', scale: 15 },
  { name: '候', latin: 'Rasalgethi', designation: 'α Herculis', type: '红巨星系统', constellation: '武仙座', distanceLy: 360, color: '#ff9f70', scale: 18 },
  { name: '危宿三', latin: 'Enif', designation: 'ε Pegasi', type: '橙超巨星', constellation: '飞马座', distanceLy: 690, color: '#ffbd82', scale: 19 },
  { name: '室宿一', latin: 'Markab', designation: 'α Pegasi', type: '恒星', constellation: '飞马座', distanceLy: 140, color: '#dfefff', scale: 16 },
  { name: '室宿二', latin: 'Scheat', designation: 'β Pegasi', type: '红巨星', constellation: '飞马座', distanceLy: 196, color: '#ffb17a', scale: 17 },
  { name: '壁宿二', latin: 'Alpheratz', designation: 'α Andromedae', type: '恒星', constellation: '仙女座', distanceLy: 97, color: '#dbeaff', scale: 16 },
  { name: '王良一', latin: 'Caph', designation: 'β Cassiopeiae', type: '恒星', constellation: '仙后座', distanceLy: 55, color: '#f0f8ff', scale: 16 },
  { name: '王良四', latin: 'Schedar', designation: 'α Cassiopeiae', type: '橙巨星', constellation: '仙后座', distanceLy: 230, color: '#ffc184', scale: 17 },
  { name: '仙后座 δ', latin: 'Ruchbah', designation: 'δ Cassiopeiae', type: '食双星系统', constellation: '仙后座', distanceLy: 99, color: '#e4efff', scale: 16 },
  { name: '奎宿九', latin: 'Almach', designation: 'γ Andromedae', type: '多星系统', constellation: '仙女座', distanceLy: 350, color: '#ffd79d', scale: 17 }
];

export const REAL_VISIBLE_CATALOG = Object.freeze(
  RAW_VISIBLE_CATALOG.map((item) => Object.freeze({
    ...item,
    id: `star:${item.latin.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  }))
);

export const REAL_SMALL_PARTICLE_CATALOG = Object.freeze([
  Object.freeze({ catalog: 'Messier', prefix: 'M', total: 110, type: '梅西耶深空天体', detail: '梅西耶目录真实编号' }),
  Object.freeze({ catalog: 'NGC', prefix: 'NGC', total: 1840, type: '新总表深空天体', detail: 'New General Catalogue 真实编号' }),
  Object.freeze({ catalog: 'IC', prefix: 'IC', total: 560, type: '索引星表深空天体', detail: 'Index Catalogue 真实编号' })
]);

export const VIRGO_CLUSTER_MEMBERS = Object.freeze([
  { id: 'virgo:m87', name: 'M87', catalog: 'NGC 4486', type: '巨椭圆星系', subgroup: '室女座 A 核心', x: 0, y: 0, z: 0, size: 86, color: '#ffe7bf', morphology: 'elliptical', detail: '室女座星系团核心巨椭圆星系，中心有超大质量黑洞。' },
  { id: 'virgo:m49', name: 'M49', catalog: 'NGC 4472', type: '巨椭圆星系', subgroup: '室女座 B 子群', x: -210, y: -76, z: 120, size: 68, color: '#ffe3b8', morphology: 'elliptical', detail: '室女座星系团最亮成员之一，位于南侧子群。' },
  { id: 'virgo:m86', name: 'M86', catalog: 'NGC 4406', type: '透镜状星系', subgroup: 'Markarian 链', x: -108, y: 32, z: -94, size: 54, color: '#e8efff', morphology: 'lenticular', detail: 'Markarian 链的重要成员，正高速穿过团内介质。' },
  { id: 'virgo:m84', name: 'M84', catalog: 'NGC 4374', type: '透镜状星系', subgroup: 'Markarian 链', x: -152, y: 18, z: -38, size: 50, color: '#e8efff', morphology: 'lenticular', detail: 'Markarian 链成员，靠近室女座星系团核心。' },
  { id: 'virgo:m60', name: 'M60', catalog: 'NGC 4649', type: '椭圆星系', subgroup: '东侧椭圆星系群', x: 190, y: -36, z: -82, size: 57, color: '#ffdfb2', morphology: 'elliptical', detail: '室女座东侧明亮椭圆星系，邻近 NGC 4647。' },
  { id: 'virgo:m59', name: 'M59', catalog: 'NGC 4621', type: '椭圆星系', subgroup: '东侧椭圆星系群', x: 145, y: -48, z: -46, size: 42, color: '#ffe6c5', morphology: 'elliptical', detail: '靠近 M60 的椭圆星系。' },
  { id: 'virgo:m58', name: 'M58', catalog: 'NGC 4579', type: '棒旋星系', subgroup: '室女座核心外缘', x: 92, y: -16, z: 96, size: 45, color: '#cfe5ff', morphology: 'barred-spiral', detail: '室女座星系团中的棒旋星系，有清晰棒状核心和旋臂。' },
  { id: 'virgo:m89', name: 'M89', catalog: 'NGC 4552', type: '椭圆星系', subgroup: '核心外缘', x: 56, y: 50, z: 48, size: 39, color: '#ffe7c8', morphology: 'elliptical', detail: '近圆形外观的椭圆星系。' },
  { id: 'virgo:m90', name: 'M90', catalog: 'NGC 4569', type: '螺旋星系', subgroup: '核心外缘', x: 74, y: 92, z: 138, size: 48, color: '#cfeaff', morphology: 'spiral', detail: '大型螺旋星系，受星系团环境影响明显。' },
  { id: 'virgo:m100', name: 'M100', catalog: 'NGC 4321', type: '宏伟旋涡星系', subgroup: '北侧螺旋星系群', x: -246, y: 116, z: -188, size: 59, color: '#d7ecff', morphology: 'grand-spiral', detail: '室女座星系团中最著名的宏伟旋涡星系之一。' },
  { id: 'virgo:m98', name: 'M98', catalog: 'NGC 4192', type: '倾斜螺旋星系', subgroup: '北侧螺旋星系群', x: -340, y: 78, z: -96, size: 48, color: '#dcecff', morphology: 'edge-spiral', detail: '高倾角螺旋星系，呈细长盘面。' },
  { id: 'virgo:m99', name: 'M99', catalog: 'NGC 4254', type: '螺旋星系', subgroup: '北侧螺旋星系群', x: -292, y: 146, z: -240, size: 50, color: '#d7ecff', morphology: 'spiral', detail: '非对称旋臂明显的螺旋星系。' },
  { id: 'virgo:m61', name: 'M61', catalog: 'NGC 4303', type: '棒旋星系', subgroup: '南侧螺旋星系群', x: -210, y: -126, z: 245, size: 52, color: '#d6ebff', morphology: 'barred-spiral', detail: '活跃的棒旋星系，拥有明亮核心和旋臂。' },
  { id: 'virgo:ngc-4435-4438', name: 'NGC 4435/4438', catalog: '双眼星系', type: '相互作用星系对', subgroup: 'Markarian 链', x: -84, y: 70, z: -10, size: 46, color: '#ffd5e9', morphology: 'interacting', detail: '被称为“眼睛星系”的相互作用星系对。' },
  { id: 'virgo:ngc-4567-4568', name: 'NGC 4567/4568', catalog: '暹罗双子星系', type: '相互作用螺旋星系', subgroup: '南侧星系对', x: 58, y: -122, z: 210, size: 48, color: '#cfefff', morphology: 'interacting-spiral', detail: '正在相互作用的两座螺旋星系。' },
  { id: 'virgo:ngc-4388', name: 'NGC 4388', catalog: '塞佛特星系', type: '活动螺旋星系', subgroup: '核心外缘', x: -44, y: -40, z: 162, size: 42, color: '#cfeaff', morphology: 'edge-spiral', detail: '活动星系核明显，气体受星系团环境剥离。' },
  { id: 'virgo:ngc-4216', name: 'NGC 4216', catalog: 'UGC 7284', type: '侧向螺旋星系', subgroup: '北侧螺旋星系群', x: -384, y: 154, z: -30, size: 50, color: '#dcecff', morphology: 'edge-spiral', detail: '侧向螺旋星系，盘面细长。' },
  { id: 'virgo:ngc-4526', name: 'NGC 4526', catalog: 'UGC 7718', type: '透镜状星系', subgroup: '核心外缘', x: 24, y: -88, z: 76, size: 44, color: '#f1f4ff', morphology: 'lenticular', detail: '尘埃盘明显的透镜状星系。' },
  { id: 'virgo:ngc-4261', name: 'NGC 4261', catalog: '3C 270', type: '椭圆射电星系', subgroup: '西侧子群', x: -420, y: -188, z: 180, size: 48, color: '#ffe0b8', morphology: 'elliptical', detail: '拥有射电喷流的椭圆星系。' },
  { id: 'virgo:ngc-4639', name: 'NGC 4639', catalog: 'UGC 7884', type: '棒旋星系', subgroup: '东侧外缘', x: 230, y: 88, z: 164, size: 38, color: '#d7ecff', morphology: 'barred-spiral', detail: '含造父变星距离测量历史的棒旋星系。' }
].map(Object.freeze));

export function buildRealSmallParticleCatalog() {
  return REAL_SMALL_PARTICLE_CATALOG.flatMap((series) =>
    Array.from({ length: series.total }, (_, index) => {
      const number = index + 1;
      const designation = `${series.prefix} ${number}`;
      return {
        id: `${series.catalog.toLowerCase()}:${number}`,
        name: `${series.catalog} ${designation}`,
        designation,
        catalog: series.catalog,
        type: series.type,
        detail: series.detail
      };
    })
  );
}
