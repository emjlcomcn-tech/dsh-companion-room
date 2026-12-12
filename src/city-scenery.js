import * as THREE from 'three';
import { concrete, draw, mulberry, rep } from './tex.js';
import { buildLoftLayout } from './loft-layout.js';
import { windSlant, DUSK_SUN_DIR, overcastFor } from './tod.js';

const DAY = {
  sky: 0xd9e6f1, sun: 0xffe3bd, ambient: 0xdceaff, bounce: 0xa89882,
  land: 0xa5afb2, road: 0x66707a, paving: 0xb5afa7, stone: 0x667582,
  roof: 0x737e89, frame: 0x344455, foliage: 0x537b5f, grass: 0x627f65,
  water: 0x436f83, ripple: 0xa8cbd6,
  loftRoof: 0x9c6b4f, loftTrim: 0xe6dbc6,
};
const DUSK = {
  sky: 0x5c5368, sun: 0xffa66b, ambient: 0xb096b4, bounce: 0x7d5848,
  land: 0x7b7578, road: 0x545963, paving: 0x9b8e88, stone: 0x676b74,
  roof: 0x6f6e78, frame: 0x3b4453, foliage: 0x4b6b59, grass: 0x576b5a,
  water: 0x2a4562, ripple: 0x89849e,
  loftRoof: 0x835440, loftTrim: 0xb9a895,
};
const NIGHT = {
  sky: 0x192342, sun: 0xadbbf4, ambient: 0x9eabf6, bounce: 0x644e68,
  land: 0x505b73, road: 0x465466, paving: 0x7e8092, stone: 0x69788c,
  roof: 0x8591a8, frame: 0x4b5b74, foliage: 0x426e68, grass: 0x52736f,
  water: 0x182c4a, ripple: 0x557a9f,
  loftRoof: 0x54382e, loftTrim: 0x6b665e,
};
const LOFT_DAY = {
  sky: 0xd9e6f1, sun: 0xffe3bd, ambient: 0xdceaff, bounce: 0xa89882,
  land: 0x9aa9a6, road: 0x66707a, paving: 0xb7b1a8, stone: 0x667582,
  roof: 0x737e89, frame: 0x344455, foliage: 0x537b5f, grass: 0x5c805d,
  water: 0x436f83, ripple: 0xa8cbd6,
  loftRoof: 0x557566, loftTrim: 0xeae2d2,
};
const LOFT_DUSK = {
  sky: 0x5c5368, sun: 0xffa66b, ambient: 0xb096b4, bounce: 0x7d5848,
  land: 0x565466, road: 0x3b4254, paving: 0x7e767a, stone: 0x575d6a,
  roof: 0x6f6e78, frame: 0x3b4453, foliage: 0x436351, grass: 0x486452,
  water: 0x264060, ripple: 0x8d829d,
  loftRoof: 0x486258, loftTrim: 0xc8b9a5,
};
const LOFT_NIGHT = {
  sky: 0x111a34, sun: 0xb4c8ff, ambient: 0x98aef0, bounce: 0x5b4a62,
  land: 0x1b2948, road: 0x202e4c, paving: 0x42526e, stone: 0x354560,
  roof: 0x5f6e88, frame: 0x36445c, foliage: 0x547d4e, grass: 0x466d4a,
  water: 0x10203e, ripple: 0x5580b0,
  loftRoof: 0x5c7f6c, loftTrim: 0xd6cbb8,
};

const LANDMARKS = {
  home: { width: 10.4, depth: 8.7, face: 0x74879c, light: 'warm' },
  bakery: { width: 11.6, depth: 8.1, face: 0xa18675, light: 'amber', sign: '面包店' },
  library: { width: 14.5, depth: 9, face: 0x9ba9b0, light: 'sky', sign: '图书室' },
  office: { width: 11.8, depth: 9.8, face: 0x5a7289, light: 'sky', sign: '工作室' },
  shopping: { width: 12.4, depth: 8.3, face: 0x777280, light: 'pink', sign: '街边小店' },
  cafe: { width: 11.5, depth: 7.6, face: 0x86766e, light: 'amber', sign: '咖啡馆' },
  cinema: { width: 14, depth: 9.7, face: 0x585d7e, light: 'pink', sign: '小电影院' },
  gym: { width: 13.8, depth: 8.6, face: 0x617c83, light: 'mint', sign: '健身房' },
  hospital: { width: 13.4, depth: 9.6, face: 0xa7abb0, light: 'sky', sign: '医院' },
};
const LIGHT_COLORS = { warm: 0xffd09d, amber: 0xffb469, sky: 0xa4d5ff, pink: 0xff81c9, mint: 0x74e4d7 };

const clamp01 = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 0;
};

function waterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, night: { value: 0 }, loft: { value: 0 }, base: { value: new THREE.Color() }, light: { value: new THREE.Color() },
    },
    vertexShader: `varying vec2 vMap;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vMap = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `uniform float time, night, loft;
      uniform vec3 base, light;
      varying vec2 vMap;
      float ripple(vec2 p) {
        return sin(p.x*.49 + p.y*2.15 + time*1.10) * .55
          + sin(p.x*1.21 - p.y*4.2 - time*.72) * .32
          + sin(p.y*8.4 + sin(p.x*.73 + time*.44)*2.2) * .13;
      }
      void main() {
        vec2 p = vMap;
        float crest = ripple(p + vec2(.42*sin(p.y*.29), .31*sin(p.x*.60+p.y*.18)));
        float lines = smoothstep(.32,.92,crest);
        float shore = exp(-min(abs(p.x-68.1),abs(p.x-102.0))*.38);
        vec3 color = base * (.83 + .20*sin(p.x*.10 - p.y*.018));
        color += light * (lines * .14 + shore*.13);
        float footbridge = exp(-abs(p.y-13.1)*.78) * (.13 + lines*.80);
        float harbor = exp(-abs(p.x-72.)*.21) * pow(.5+.5*cos(p.y*.85+crest*.65), 6.0);
        float opposite = exp(-abs(p.x-98.)*.18) * pow(.5+.5*sin(p.y*.53+crest*.61),4.0);
        if (loft > 0.5) {
          float swell = sin(p.x*.30 + p.y*1.08 + time*.90)*.62 + sin(p.x*.66 - p.y*1.95 - time*.58)*.38;
          float smoothLines = smoothstep(-.12, .80, swell);
          float leftBank = exp(-abs(p.x-70.2)*.16) * (
            pow(.5+.5*cos(p.y*.42+swell*.45), 3.6) * .78
            + pow(.5+.5*cos(p.y*.88-swell*.35), 5.0) * .42
          );
          float rightBank = exp(-abs(p.x-99.8)*.16) * (
            pow(.5+.5*cos(p.y*.42+1.1+swell*.45), 3.6) * .78
            + pow(.5+.5*sin(p.y*.88+swell*.32), 5.0) * .42
          );
          float midShimmer = exp(-abs(p.x-85.)*.085) * pow(.5+.5*sin(p.y*.65+swell*.55), 3.4);
          float bridgeGlow = exp(-abs(p.y-14.5)*.45) * (.18 + smoothLines*.62);
          color += night * (
            vec3(1.22,.76,.32) * (leftBank + rightBank) * (.20 + smoothLines*.52)
            + vec3(1.24,.78,.36) * bridgeGlow * .58
            + vec3(.36,.24,.82) * midShimmer * (.08 + smoothLines*.24)
            + vec3(.14,.46,.78) * footbridge * .18
          );
        } else {
          color += night * (vec3(.23,.78,1.2)*footbridge*.54 + vec3(1.1,.41,.13)*harbor*(.06+lines*.40)
            + vec3(.58,.25,1.0)*opposite*(.09+lines*.33));
        }
        gl_FragColor = vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// 人字形屋顶：底面在 y=0，脊线在 y=1，宽度 1，前后深 1（用实例矩阵缩放）。
function gableGeometry() {
  const points = [];
  const quad = (a, b, c, d) => { points.push(...a, ...b, ...c, ...a, ...c, ...d); };
  const A = [-.5, 0, -.5], B = [.5, 0, -.5], C = [.5, 0, .5], D = [-.5, 0, .5];
  const R1 = [0, 1, -.5], R2 = [0, 1, .5];
  quad(A, D, R2, R1);
  quad(B, R1, R2, C);
  points.push(...A, ...R1, ...B);
  points.push(...D, ...C, ...R2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildCityScenery(places, { low = false, style = 'city' } = {}) {
  const scene = new THREE.Scene();
  const world = new THREE.Group(); scene.add(world);
  const random = mulberry(138), range = (lo, hi) => lo + (hi-lo)*random();
  const pick = choices => choices[Math.floor(random()*choices.length)];
  const cube = new THREE.BoxGeometry(), leaf = new THREE.IcosahedronGeometry(1, low ? 0 : 1);
  const gable = gableGeometry();
  const ground = concrete({ size: 128, tone: [.87,.87,.87], contrast: .23, seed: 571 });
  const roadTexture = rep(ground, 24, 18);
  const standard = options => new THREE.MeshStandardMaterial(options);
  const initPalette = style === 'loft' ? LOFT_DAY : DAY;
  const mats = {
    land: standard({ color: initPalette.land, roughness: .96 }),
    road: standard({ roughnessMap: roadTexture.roughnessMap, normalMap: roadTexture.normalMap,
      color: initPalette.road, roughness: .88, normalScale: new THREE.Vector2(.11,.11) }),
    paving: standard({ ...rep(ground, 4, 4), color: initPalette.paving, roughness: .84, normalScale: new THREE.Vector2(.2,.2) }),
    stone: standard({ color: initPalette.stone, roughness: .78 }),
    roof: standard({ ...rep(ground, 3, 3), color: initPalette.roof, roughness: .83, normalScale: new THREE.Vector2(.22,.22) }),
    frame: standard({ color: initPalette.frame, roughness: .34, metalness: .45 }),
    foliage: standard({ color: initPalette.foliage, roughness: .93 }),
    grass: standard({ color: initPalette.grass, roughness: .98 }),
    loftRoof: standard({ ...rep(ground, 3, 3), color: initPalette.loftRoof, roughness: .85, side: THREE.DoubleSide }),
    loftTrim: standard({ color: initPalette.loftTrim, roughness: .74 }),
  };
  const loftHomeRoof = standard({ ...rep(ground, 3, 3), color: 0x8c6241, roughness: .82, side: THREE.DoubleSide });
  const loftPlaster = standard({ color: 0xf0ebe1, roughness: .82 });
  const loftRoofCap = standard({ color: 0xf6f3ec, roughness: .88 });
  const loftPool = standard({ color: 0x4ca9c4, roughness: .18, metalness: .08, emissive: 0x3ad0f0, emissiveIntensity: 0 });
  const loftRailGlass = standard({ color: 0x9ecae0, roughness: .15, metalness: .12, transparent: true, opacity: .34 });
  const loftBlossom = standard({ color: 0xe89eb8, roughness: .92, emissive: 0x3b182a, emissiveIntensity: 0 });
  const loftFoliageLight = standard({ color: 0x6ba05e, roughness: .91 });
  const loftFence = standard({ color: 0x8c7055, roughness: .84 });
  const loftSlide = standard({ color: 0xe65c4f, roughness: .65 });
  const loftUmbrella = standard({ color: 0xd6b98c, roughness: .72 });
  const loftShopAwning = standard({ color: 0xc97686, roughness: .72 });
  const loftCinemaTrim = standard({ color: 0x6b4b7a, roughness: .72 });
  const loftCarMats = [0xd8dde6, 0x8b98ab, 0xd18a9c].map(c => standard({ color: c, roughness: .35, metalness: .4 }));
  const loftLantern = standard({ color: 0xfff2cc, roughness: .25, emissive: 0xffe4a0, emissiveIntensity: 0 });
  const loftWarm = standard({ color: 0x8a8278, roughness: .42, emissive: 0xffcf82, emissiveIntensity: 0 });
  const loftClinicGlow = standard({ color: 0x98b5aa, roughness: .4, emissive: 0x9df0cf, emissiveIntensity: 0 });
  const paint = standard({ color: 0xbdc5c4, roughness: .78 });
  const wood = standard({ color: 0x76604c, roughness: .8 });
  const pool = standard({ color: 0x4789a8, roughness: .2, emissive: 0x246a9b });
  const glass = standard({ color: 0x2e4c68, metalness: .18, roughness: .31 });
  const metal = standard({ color: 0xa3b3c2, metalness: .45, roughness: .42 });
  const walls = [0x788797, 0xa6a59d, 0x7d8497, 0x999291].map(color => standard({ color, roughness: .74 }));
  const loftWalls = [0xd8c9b0, 0xc9b9a3, 0xe0d3bd, 0xbfad98].map(color => standard({ color, roughness: .79 }));
  const dimGlass = standard({ color: 0x34485f, roughness: .43, metalness: .22 });
  const glows = new Map(Object.entries(LIGHT_COLORS).map(([key, color]) => [key,
    standard({ color: 0x83919d, roughness: .44, emissive: color, emissiveIntensity: 0 }),
  ]));
  const windowGlass = [dimGlass,dimGlass,dimGlass,dimGlass,glows.get('warm'),glows.get('sky'),glows.get('amber')];
  const lamps = new THREE.Group(); scene.add(lamps);
  const haloTexture = draw(96,96,(ctx,w,h) => {
    const halo = ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    halo.addColorStop(0,'rgba(255,255,255,.9)'); halo.addColorStop(.34,'rgba(255,255,255,.32)'); halo.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=halo; ctx.fillRect(0,0,w,h);
  });
  // loft 专用柔和光晕贴图：平滑衰减边缘，避免地面出现生硬圆点光斑。
  const loftHaloTexture = draw(128,128,(ctx,w,h) => {
    const halo = ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    halo.addColorStop(0,'rgba(255,255,255,.48)');
    halo.addColorStop(.22,'rgba(255,255,255,.28)');
    halo.addColorStop(.48,'rgba(255,255,255,.11)');
    halo.addColorStop(.75,'rgba(255,255,255,.025)');
    halo.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=halo; ctx.fillRect(0,0,w,h);
  });
  const haloPlane = new THREE.PlaneGeometry().rotateX(-Math.PI/2);
  const haloMaterials = new Map();
  const loftHaloMaterials = new Map();
  const batches = new Map();
  function instance(geometry, material, shape, shadows = false, target = world) {
    let byKey = batches.get(target);
    if (!byKey) { byKey = new Map(); batches.set(target, byKey); }
    const key = `${geometry.uuid}:${material.uuid}`;
    let group = byKey.get(key);
    if (!group) { group = { geometry, material, shapes: [], shadows }; byKey.set(key, group); }
    group.shapes.push(shape);
    if (shadows) group.shadows = true;
  }
  function box(x,y,z,w,h,d,material,cast = false,target = world) {
    // Cast shadows for every object in a structural material batch.
    instance(cube,material,[x,y+h/2,z,w,h,d],cast,target);
  }
  function halo(x,z,w,d,color,y=-.263,target = lamps) {
    if (!haloMaterials.has(color)) haloMaterials.set(color, new THREE.MeshBasicMaterial({
      map:haloTexture, color, blending:THREE.AdditiveBlending, transparent:true, opacity:.34, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,
    }));
    instance(haloPlane,haloMaterials.get(color),[x,y,z,w,1,d],false,target);
  }
  function loftHalo(x,z,w,d,color,y,target) {
    if (!loftHaloMaterials.has(color)) loftHaloMaterials.set(color, new THREE.MeshBasicMaterial({
      map:loftHaloTexture, color, blending:THREE.AdditiveBlending, transparent:true, opacity:.44, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,
    }));
    instance(haloPlane,loftHaloMaterials.get(color),[x,y,z,w,1,d],false,target);
  }
  function tree(x,z,scale=1,target = world) {
    box(x,.01,z,.20*scale,1.82*scale,.20*scale,wood,true,target);
    for (const [dx,dy,dz,r] of [[0,1.96,0,1.14],[-.56,1.66,.26,.68],[.48,1.78,-.38,.73],[.12,2.55,.22,.70]]) {
      instance(leaf,mats.foliage,[x+dx*scale,dy*scale,z+dz*scale,r*scale,r*1.08*scale,r*scale,range(0,Math.PI)],true,target);
    }
  }
  function loftTree(x,z,scale,rot,blossom,target) {
    box(x,.01,z,.20*scale,1.82*scale,.20*scale,wood,true,target);
    const leaves = [[0,1.96,0,1.14],[-.56,1.66,.26,.68],[.48,1.78,-.38,.73],[.12,2.55,.22,.70]];
    leaves.forEach(([dx,dy,dz,r],index) => {
      const canopyMat = blossom ? loftBlossom : index < 2 ? mats.foliage : loftFoliageLight;
      const yaw = ((rot + index*.618) % 1) * Math.PI;
      const crown = r * 1.22 * scale;
      instance(leaf,canopyMat,[x+dx*scale,dy*scale,z+dz*scale,crown,crown*1.08,crown,yaw],true,target);
    });
  }
  function loftStreetLight(x,z,groundY=0,target = world,haloTarget = lamps) {
    box(x,groundY,z,.105,2.9,.105,mats.frame,false,target);
    box(x+.20,groundY+2.83,z,.49,.14,.16,mats.frame,false,target);
    box(x+.30,groundY+2.68,z,.28,.20,.28,loftLantern,false,target);
    loftHalo(x+.30,z,7.8,6.9,0xffe094,groundY+.025,haloTarget);
  }
  function bench(x,z,target = world) {
    box(x,.34,z,1.8,.13,.60,wood,true,target);
    box(x,.50,z-.24,1.8,.32,.13,wood,true,target);
    for (const dx of [-.67,.67]) box(x+dx,.02,z,.13,.33,.31,mats.frame,false,target);
  }
  function streetLight(x,z,groundY=0,key='warm',target = world,haloTarget = lamps) {
    box(x,groundY,z,.105,2.9,.105,mats.frame,false,target);
    box(x+.20,groundY+2.83,z,.49,.14,.16,mats.frame,false,target);
    box(x+.28,groundY+2.81,z,.24,.05,.14,glows.get(key),false,target);
    halo(x+.30,z,5.0,4.35,LIGHT_COLORS[key],groundY+.018,haloTarget);
  }
  function planter(x,z,target = world) {
    box(x,.02,z,2.18,.34,.82,mats.stone,false,target);
    for (const dx of [-.71,0,.71]) instance(leaf,mats.foliage,[x+dx,.45,z,.43,.33,.39,range(0,Math.PI)],true,target);
  }

  const signMaterials=[];
  function sign(x,y,z,width,text,key,target = world) {
    const color=LIGHT_COLORS[key];
    const map=draw(256,96,(ctx,w,h)=>{
      ctx.fillStyle='#141b2b'; ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#7c8b9d'; ctx.lineWidth=3; ctx.strokeRect(3,3,w-6,h-6);
      ctx.fillStyle=new THREE.Color(color).getStyle();
      ctx.font='600 49px "Microsoft YaHei", "PingFang SC", sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(text,w/2,h/2+2,w-18);
    });
    const material=standard({ map, emissive:0xffffff, emissiveMap:map, emissiveIntensity:.05, roughness:.68 });
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(width,width*.375),material);
    panel.position.set(x,y,z); target.add(panel); signMaterials.push(material);
  }
  // loft 招牌：夜里带柔和暖背光，方便辨认店名。
  const loftSignMaterials=[];
  function loftSign(x,y,z,width,text,target) {
    if (!text) return;
    const map=draw(256,96,(ctx,w,h)=>{
      ctx.fillStyle='#e6dbc4'; ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#7a5b3c'; ctx.lineWidth=6; ctx.strokeRect(6,6,w-12,h-12);
      ctx.fillStyle='#4d3a26';
      ctx.font='600 46px "Microsoft YaHei", "PingFang SC", sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(text,w/2,h/2+2,w-20);
    });
    const material=standard({ map, emissive:0xffe2b0, emissiveMap:map, emissiveIntensity:0, roughness:.8 });
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(width,width*.375),material);
    panel.position.set(x,y,z); target.add(panel); loftSignMaterials.push(material);
  }

  function facade(x,z,w,d,h,face,{groundFloor=false, accent=null}={},target = world) {
    box(x,0,z,w,h,d,face,true,target);
    box(x,-.31,z,w+.40,.47,d+.40,mats.stone,false,target);
    box(x,h-.08,z,w+.20,.24,d+.20,mats.roof,true,target);
    const cols=Math.max(3,Math.round(w/2.08)), sides=Math.max(3,Math.round(d/2.15));
    const rowStart=groundFloor ? 3.15 : .88;
    for(let y=rowStart;y<h-1.06;y+=2.15) {
      for(let i=0;i<cols;i++) {
        const xx=x-w/2+(i+.5)*w/cols;
        box(xx,y,z+d/2+.008,w/cols*.72,1.20,.052,pick(windowGlass),false,target);
        box(xx,y,z-d/2-.008,w/cols*.72,1.20,.052,pick(windowGlass),false,target);
      }
      for(let i=0;i<sides;i++) {
        const zz=z-d/2+(i+.5)*d/sides;
        box(x+w/2+.008,y,zz,.052,1.20,d/sides*.69,pick(windowGlass),false,target);
        box(x-w/2-.008,y,zz,.052,1.20,d/sides*.69,pick(windowGlass),false,target);
      }
      if(accent) box(x,y-.23,z+d/2+.021,w+.04,.12,.06,mats.frame,false,target);
    }
    for(const a of [-1,1]) for(const b of [-1,1]) box(x+a*(w/2-.13),.1,z+b*d/2,.21,h-.2,.13,mats.frame,false,target);
  }
  function parapet(x,z,w,d,h,target = world) {
    for(const sign of [-1,1]) {
      box(x,h,z+sign*d/2,w,.27,.14,mats.frame,false,target);
      box(x+sign*w/2,h,z,.14,.27,d,mats.frame,false,target);
    }
  }
  function equipment(x,z,y,wide=1.9,target = world) {
    box(x,y,z,wide,.66,1.32,metal,true,target);
    for(const dx of [-.33,.33]) box(x+dx,y+.65,z,.46,.04,.45,mats.frame,false,target);
    box(x,y,z+.67,wide*.7,.38,.04,mats.frame,false,target);
  }
  function highrise(x,z,w,d,h,face,{trim=false}={},target = world) {
    const setback = h > 16 && trim;
    const roofY = setback ? h*.77 : h;
    facade(x,z,w,d,roofY,face,{accent:trim},target);
    parapet(x,z,w,d,roofY+.16,target);
    const topX=x-w*.19, topZ=z-d*.19;
    if (setback) {
      box(x-.53,roofY+.14,z-.60,w*.72,h-roofY,d*.72,glass,true,target);
      box(x-.53,h+.14,z-.60,w*.75,.23,d*.74,mats.roof,false,target);
      for (let offset=-.28;offset<=.29;offset+=.14) {
        const material = random() < .55 ? glows.get('sky') : dimGlass;
        box(x-.53+w*offset,roofY+.53,z-.60+d*.36,.09,h-roofY-.76,.11,material,false,target);
      }
    } else {
      box(topX,h+.12,topZ,w*.29,1.18,d*.30,face,true,target);
      box(topX,h+1.26,topZ,w*.31,.14,d*.32,mats.roof,false,target);
      equipment(x+w*.26,z+d*.22,h+.18,1.9,target);
    }
    if(trim) {
      box(x+w*.20,h+.12,z-d*.27,.11,2.3,.11,metal,false,target);
      box(x+w*.20,h+2.42,z-d*.27,.18,.17,.18,glows.get('pink'),false,target);
      box(x,roofY-.26,z+d/2+.048,w*.94,.083,.08,glows.get('sky'),false,target);
    }
  }
  function storefront(x,z,w,d,h,key,name,face,id,target = world,haloTarget = lamps) {
    const front=z+d/2, lit=glows.get(key);
    const wide=w*.77;
    box(x,.32,front+.052,wide,2.14,.108,lit,false,target);
    box(x,.30,front+.124,.88,2.1,.10,glass,false,target);
    for(const dx of [-.36,-.22,-.06,.06,.22,.36]) box(x+w*dx,.34,front+.14,.082,2.22,.083,mats.frame,false,target);
    box(x,1.32,front+.15,wide,.074,.10,mats.frame,false,target);
    box(x,2.52,front+.37,w*.94,.21,1.12,mats.frame,true,target);
    box(x,2.48,front+.94,w*.86,.075,.06,lit,false,target);
    sign(x,Math.min(h-.56,3.43),front+.115,id==='cinema'?4.5:3.15,name,key,target);
    halo(x,front+1.26,w*.94,4.4,LIGHT_COLORS[key],.017,haloTarget);
    halo(x,front+6.65,w*.85,8.4,LIGHT_COLORS[key],-.263,haloTarget);
    if(id==='bakery'||id==='cafe') {
      for(let i=-3;i<=3;i++) box(x+i*w*.112,2.78,front+.48,w*.112,.13,1.45,i%2?face:metal,false,target);
      if(id==='cafe') { bench(x-2.35,front+3.5,target); bench(x+2.35,front+3.5,target); }
    }
  }

  // ---- 风格：city 保持原样，loft 把塔楼换成低层住宅和小店 ----
  const styleGroups = new Map(), styleLamps = new Map();
  const loftLayout = buildLoftLayout(places);
  let activeStyle = style === 'loft' ? 'loft' : 'city';
  function styleGroup(name) {
    let group = styleGroups.get(name);
    if (!group) {
      group = new THREE.Group();
      const lampGroup = new THREE.Group();
      group.add(lampGroup);
      styleGroups.set(name, group);
      styleLamps.set(name, lampGroup);
      scene.add(group);
    }
    return group;
  }

  // 城市风格的目的地建筑，和改动前完全一致。
  function buildCityDestination(id,x,z,h,target,haloTarget) {
    const {width:w,depth:d,face:color,light,sign:name}=LANDMARKS[id];
    const face=standard({color,roughness:.71});
    const centerZ=z-2;
    if(id==='home') {
      highrise(x,centerZ,w,d,h-.14,face,{trim:true},target);
      box(x+1.9,h+.035,centerZ+.67,4.51,.16,3.34,mats.paving,false,target);
      box(x+2.16,h+.20,centerZ+.71,3.56,.11,2.51,pool,false,target);
      box(x-2.42,h+.15,centerZ-.89,3.1,2.05,2.79,glass,true,target);
      box(x-2.42,h+2.20,centerZ-.89,3.28,.14,2.97,mats.frame,false,target);
      box(x-2.1,h+.70,centerZ+.525,.76,1.12,.072,glows.get('warm'),false,target);
    } else if(id==='office') {
      facade(x,centerZ,w,d,h,face,{groundFloor:true,accent:true},target);
      for(const dx of [-.44,-.25,0,.25,.44]) box(x+w*dx,2.87,centerZ+d/2+.11,.12,h-3,.13,metal,false,target);
      box(x-.35,h+.04,centerZ-.35,w*.66,1.27,d*.65,glass,true,target);
      box(x-.35,h+1.35,centerZ-.35,w*.70,.12,d*.70,mats.roof,false,target);
      storefront(x,centerZ,w,d,h,light,name,face,id,target,haloTarget);
    } else {
      facade(x,centerZ,w,d,h,face,{groundFloor:true,accent:id==='library'||id==='hospital'},target);
      parapet(x,centerZ,w,d,h+.14,target);
      equipment(x+w*.28,centerZ-d*.28,h+.15,id==='hospital'?2.4:1.55,target);
      storefront(x,centerZ,w,d,h,light,name,face,id,target,haloTarget);
      if(id==='hospital') {
        const cross=glows.get('pink');
        box(x+3.49,h-2.5,centerZ+d/2+.141,.20,1.37,.11,cross,false,target);
        box(x+3.49,h-1.91,centerZ+d/2+.141,1.37,.20,.11,cross,false,target);
      } else if(id==='cinema') {
        box(x,h-.34,centerZ+d/2+.083,w*.89,.11,.18,glows.get('pink'),false,target);
        box(x-6.16,h-4.1,centerZ+d/2+.10,.30,3.70,.23,glows.get('sky'),false,target);
      } else if(id==='library') {
        for(const dx of [-4.8,-3.2,-1.6,0,1.6,3.2,4.8]) box(x+dx,3.08,centerZ+d/2+.16,.11,2.28,.24,metal,false,target);
      }
    }
  }
  // 城市风格外围那几排装饰塔楼。
  function buildCityRows(target) {
    for(const x of [-103,-85,-69,-48,-27,-7,13,34,54]) for(const z of [-54,-80,-107]) {
      const h=range(z===-54?7:11,z===-54?21:42);
      highrise(x+range(-2,2),z+range(-2,2),range(7,13),range(8,14),h,pick(walls),{trim:random()<.35},target);
    }
    for(const x of [-92,-75,112,130,150]) for(const z of [-33,-10,12,35,58]) {
      const max=x>=130?32:16;
      highrise(x,z,range(7,12),range(8,13),range(5,max),pick(walls),{trim:random()<.30},target);
    }
    for(const x of [-53,-33,-12,10,30,51]) for(const z of [55,78]) {
      box(x,-.305,z,range(12,16),.30,range(12,16),mats.paving,false,target);
      highrise(x,z,range(7,10),range(6,11),range(3.0,8.5),pick(walls),{},target);
      tree(x-5.8,z+4.6,.73,target);
    }
  }
  // loft 的一栋小楼：暖调抹灰墙、人字屋顶、暖窗、小院子与商店招牌。
  function loftHouse(house,target,lampTarget) {
    const {x,z,w,d}=house;
    const baseY=house.id?.060:.020;
    const wall=loftWalls[house.wall%loftWalls.length];

    if (house.id==='home') {
      const cx=x-.35, cz=z-.55, H_L=4.35;
      const x0=cx-6.8, x1=cx+6.8, z0=cz-5.1, z1=cz+5.1;
      const nx=cx+.5, nz=cz-.1;

      // L 形奶油白灰泥主楼（西翼 + 东北翼，严格不重叠）与平屋顶女儿墙
      box((x0+nx)/2,baseY,cz,nx-x0,H_L,z1-z0,loftPlaster,true,target);
      box((nx+x1)/2,baseY,(z0+nz)/2,x1-nx,H_L,nz-z0,loftPlaster,true,target);
      box((x0+nx)/2,baseY+H_L,cz,nx-x0,.14,z1-z0,loftRoofCap,true,target);
      box((nx+x1)/2,baseY+H_L,(z0+nz)/2,x1-nx,.14,nz-z0,loftRoofCap,true,target);

      const pY=baseY+H_L+.14;
      box(cx,pY,z0+.12,x1-x0,.24,.24,loftPlaster,true,target);
      box((nx+x1)/2,pY,nz-.12,x1-nx-.48,.24,.24,loftPlaster,true,target);
      box((x0+nx)/2,pY,z1-.12,nx-x0-.48,.24,.24,loftPlaster,true,target);
      box(x0+.12,pY,(z0+.24+z1)/2,.24,.26,z1-(z0+.24),loftPlaster,true,target);
      box(nx-.12,pY,(nz+.24+z1)/2,.24,.26,z1-(nz+.24),loftPlaster,true,target);
      box(x1-.12,pY,(z0+.24+nz)/2,.24,.26,nz-(z0+.24),loftPlaster,true,target);

      // 内凹 L 沿暖橡木挑檐梁
      box(nx+.11,baseY+H_L-.32,(nz+z1)/2,.22,.28,z1-nz,wood,true,target);
      box((nx+.22+x1)/2,baseY+H_L-.32,nz+.11,x1-nx-.22,.28,.22,wood,true,target);

      // 落地暖光玻璃幕墙 + 暖橡木 4×2 格栅窗框
      const curtainWall=(wallPos,from,to,alongZ,y0,height,bays)=>{
        const len=to-from, mid=(from+to)/2;
        const place=(uOff,tOff,y,w,h,mat)=>{
          if(alongZ) box(wallPos+tOff,y,mid+uOff,.08,h,w,mat,false,target);
          else box(mid+uOff,y,wallPos+tOff,w,h,.08,mat,false,target);
        };
        place(0,0,y0+.06,len,height-.12,loftWarm);
        for(let i=0;i<=bays;i++) place(-len/2+i*len/bays,.02,y0+.02,.11,height-.04,wood);
        place(0,.02,y0,len+.08,.08,wood);
        place(0,.02,y0+height*.46,len+.06,.08,wood);
        place(0,.02,y0+height-.08,len+.08,.08,wood);
      };
      const gY0=.315, gH=H_L-.68;
      curtainWall(nx+.05,nz+.45,z1-.45,true,gY0,gH,4);
      curtainWall(nz+.05,nx+.45,x1-.45,false,gY0,gH,4);
      curtainWall(z1+.05,x0+.9,nx-.7,false,gY0,gH,3);
      curtainWall(x1+.05,z0+.8,nz-.6,true,gY0,gH,3);

      // 东南角露天木甲板露台、嵌入发光泳池、透明玻璃围栏与边缘暖灯带
      const dx0=nx+.02, dx1=x1+.65, dz0=nz+.02, dz1=z1+.65;
      box((dx0+dx1)/2,baseY+.02,(dz0+dz1)/2,dx1-dx0,.22,dz1-dz0,wood,true,target);
      box(nx+1.25,baseY+.02,dz1+.24,2.1,.12,.48,wood,false,target);

      const pcx=(dx0+dx1)/2+.2, pcz=(dz0+dz1)/2+.35, pw=3.7, pd=2.6, pt=.14;
      box(pcx,.300,pcz-pd/2-pt/2,pw+pt*2,.055,pt,mats.loftTrim,false,target);
      box(pcx,.300,pcz+pd/2+pt/2,pw+pt*2,.055,pt,mats.loftTrim,false,target);
      box(pcx-pw/2-pt/2,.300,pcz,pt,.055,pd,mats.loftTrim,false,target);
      box(pcx+pw/2+pt/2,.300,pcz,pt,.055,pd,mats.loftTrim,false,target);
      box(pcx,.300,pcz,pw,.032,pd,loftPool,false,target);

      // 露台躺椅
      box(dx0+1.25,.300,dz0+1.15,.68,.18,1.52,wood,true,target);
      box(dx0+1.25,.480,dz0+1.15,.60,.09,1.42,loftRoofCap,false,target);

      // 玻璃栏杆与立柱（东缘 + 南缘右侧）
      const railSX0=nx+2.45, railSX1=dx1-.08;
      box((railSX0+railSX1)/2,.305,dz1-.04,railSX1-railSX0,.62,.05,loftRailGlass,false,target);
      box(dx1-.04,.305,(dz0+.20+dz1-.10)/2,.05,.62,dz1-dz0-.30,loftRailGlass,false,target);
      for(const rx of [railSX0,(railSX0+railSX1)/2,railSX1]) box(rx,.305,dz1-.04,.07,.68,.07,mats.frame,false,target);
      for(const rz of [dz0+.20,(dz0+dz1)/2]) box(dx1-.04,.305,rz,.07,.68,.07,mats.frame,false,target);

      // 露台外沿暖金 LED 灯带
      box(dx1+.025,.250,(dz0+dz1)/2,.04,.038,dz1-dz0,loftLantern,false,target);
      box((dx0+dx1-.04)/2,.250,dz1+.025,dx1-dx0-.04,.038,.04,loftLantern,false,target);

      // 左侧樱花与前院绿植、门廊壁灯球及室内/泳池暖青光晕
      loftTree(x0-1.35,z1-.45,.76,.25,true,target);
      instance(leaf,loftBlossom,[nx+.85,baseY+.26,dz1+.75,.38,.30,.38,.7],true,target);
      instance(leaf,loftLantern,[nx+.28,.48,dz1-.28,.12,.14,.12,0],false,target);
      loftHalo(pcx-.6,pcz-.4,8.8,7.6,0xffd68a,0.312,lampTarget);
      loftHalo(pcx,pcz,pw*1.45,pd*1.55,0x5be0ff,0.365,lampTarget);
      return;
    }

    const {wallH,roofH}=house;
    const isHomeLot=false;
    const shop=house.kind==='shop'||house.kind==='hall'||house.kind==='clinic'||house.id==='office';
    const doubleFront=house.id==='gym'||house.id==='library'||house.id==='office';
    const variant=shop?-1:Math.abs(Math.round(x*7+z*13))%3;
    const effRoofH=shop?roofH*1.18:roofH*1.36;
    const pitchCross=!shop&&(variant===1||variant===2);
    const roofRot=pitchCross?Math.PI/2:0;
    const roofW=pitchCross?d+.78:w+.86;
    const roofD=pitchCross?w+.88:d+.78;

    box(x,baseY,z,w,wallH,d,wall,true,target);
    box(x,baseY+wallH-.16,z,w+.62,.24,d+.62,mats.loftTrim,true,target);
    instance(gable,mats.loftRoof,[x,baseY+wallH+.06,z,roofW,effRoofH,roofD,roofRot],true,target);
    if(house.chimney) {
      const chX=x+w*.26, chZ=z-d*.18, chY=baseY+wallH+effRoofH*.26, chH=effRoofH*.92;
      box(chX,chY,chZ,.56,chH,.56,mats.stone,true,target);
      box(chX,chY+chH,chZ,.68,.10,.68,mats.loftTrim,true,target);
    }
    if(house.id==='cinema') box(x,baseY+wallH-.46,z,w+.16,.24,d+.16,loftCinemaTrim,true,target);

    // 邻里住宅形态变体 1：带凸出前山墙 L 翼与暖光大窗
    if(variant===1) {
      const wx=x-w*.18, wz=z+d*.24, ww=w*.50, wd=d*.64, wh=Math.max(2.35,wallH-.42);
      box(wx,baseY,wz,ww,wh,wd,wall,true,target);
      box(wx,baseY+wh-.14,wz,ww+.52,.20,wd+.52,mats.loftTrim,true,target);
      instance(gable,mats.loftRoof,[wx,baseY+wh+.04,wz,ww+.72,effRoofH*.82,wd+.66,0],true,target);
      const wingF=wz+wd/2+.03;
      box(wx,baseY+.82,wingF,ww*.52,1.18,.06,loftWarm,false,target);
      box(wx,baseY+.72,wingF+.03,ww*.58,.10,.10,mats.loftTrim,false,target);
      box(wx,baseY+1.98,wingF+.03,ww*.58,.10,.10,mats.loftTrim,false,target);
      box(wx,baseY+.82,wingF+.02,.08,1.22,.08,mats.loftTrim,false,target);
    }
    // 邻里住宅形态变体 2：全宽暖光内凹覆盖式前门廊（石阶 + 木甲板 + 立柱 + 挑檐）
    if(variant===2) {
      const pw=w*.74, pd=1.35, pz=z+d/2+pd/2;
      box(x,baseY,pz,pw+.30,.14,pd+.24,mats.stone,false,target);
      box(x,baseY+.14,pz,pw,.08,pd,wood,true,target);
      box(x,baseY+2.14,pz+.06,pw+.44,.14,pd+.32,mats.loftTrim,true,target);
      instance(gable,mats.loftRoof,[x,baseY+2.28,pz+.06,pd+.38,.78,pw+.56,Math.PI/2],true,target);
      for(const px of [-pw*.42,0,pw*.42]) box(x+px,baseY+.22,z+d/2+pd-.16,.11,1.92,.11,mats.loftTrim,true,target);
      box(x,baseY+.40,z+d/2+.04,pw*.72,1.62,.06,loftWarm,false,target);
    }

    for(let floor=0;floor<house.storeys;floor++) {
      const y=baseY+.88+floor*2.62;
      for(const side of [1,-1]) {
        if(side===1&&floor===0&&(shop||variant===2)) continue;
        const zz=z+side*(d/2+.03);
        for(const dx of [-.29,.29]) {
          if(variant===1&&side===1&&dx<0) continue;
          const wx=x+dx*w;
          box(wx,y,zz,1.06,1.22,.06,loftWarm,false,target);
          box(wx,y-.10,zz+side*.03,1.20,.10,.10,mats.loftTrim,false,target);
          box(wx,y,zz+side*.02,.08,1.26,.08,mats.loftTrim,false,target);
          box(wx,y+.58,zz+side*.02,1.10,.07,.08,mats.loftTrim,false,target);
          box(wx,y+1.22,zz,1.20,.10,.10,mats.loftTrim,false,target);
        }
      }
      for(const side of [1,-1]) {
        const xx=x+side*(w/2+.03);
        box(xx,y,z,.06,1.22,1.06,loftWarm,false,target);
        box(xx+side*.03,y-.10,z,.10,.10,1.20,mats.loftTrim,false,target);
        box(xx+side*.02,y,z,.08,1.26,.08,mats.loftTrim,false,target);
        box(xx+side*.02,y+.58,z,.08,.07,1.10,mats.loftTrim,false,target);
        box(xx+side*.03,y+1.22,z,.10,.10,1.20,mats.loftTrim,false,target);
      }
    }
    // 阁楼山墙小窗（医院前山墙留给发光十字标志；横脊屋顶把阁楼窗放左右山墙）
    if(!pitchCross) {
      for(const side of [1,-1]) {
        if(side===1&&house.id==='hospital') continue;
        const gz=z+side*(d/2+.38), gy=baseY+wallH+effRoofH*.26;
        box(x,gy,gz,.88,.76,.08,loftWarm,false,target);
        box(x,gy-.08,gz+side*.02,1.00,.08,.12,mats.loftTrim,false,target);
        box(x,gy,gz+side*.02,.07,.80,.10,mats.loftTrim,false,target);
        box(x,gy+.76,gz+side*.02,1.00,.08,.12,mats.loftTrim,false,target);
      }
    } else {
      for(const side of [1,-1]) {
        const gx=x+side*(w/2+.38), gy=baseY+wallH+effRoofH*.26;
        box(gx,gy,z,.08,.76,.88,loftWarm,false,target);
        box(gx+side*.02,gy-.08,z,.12,.08,1.00,mats.loftTrim,false,target);
        box(gx+side*.02,gy,z,.10,.80,.07,mats.loftTrim,false,target);
        box(gx+side*.02,gy+.76,z,.12,.08,1.00,mats.loftTrim,false,target);
      }
    }

    const doorX=x+(variant===1?w*.22:variant===2?0:-w*(shop?.36:.17));
    const doorZ=variant===1?z+d/2+.04:z+d/2+.04;
    if(variant!==2) {
      box(doorX,baseY,doorZ,1.02,2.04,.10,wood,false,target);
      box(doorX,baseY+1.25,doorZ+.055,.54,.58,.04,loftWarm,false,target);
      if (!shop) {
        box(doorX,baseY+2.08,z+d/2+.24,1.56,.12,.68,mats.loftTrim,true,target);
        instance(gable,mats.loftRoof,[doorX,baseY+2.20,z+d/2+.24,1.72,.80,.76],true,target);
      } else {
        box(doorX,baseY+2.00,z+d/2+.16,1.34,.12,.56,mats.loftRoof,true,target);
      }
    }
    instance(leaf,loftLantern,[doorX+.72,baseY+1.56,z+d/2+(variant===2?1.25:.16),.13,.15,.13,0],false,target);

    if(shop) {
      const lobbyMat = house.id==='hospital' ? loftClinicGlow : loftWarm;
      if(doubleFront) {
        for(const fx of [.02,.28]) {
          box(x+fx*w,baseY+.42,z+d/2+.04,w*.22,2.08,.08,lobbyMat,false,target);
          box(x+fx*w,baseY+.42,z+d/2+.06,.09,2.12,.11,wood,false,target);
          box(x+fx*w,baseY+.30,z+d/2+.07,w*.25,.12,.12,mats.loftTrim,false,target);
        }
        box(x+.15*w,baseY+1.72,z+d/2+.06,w*.52,.08,.11,wood,false,target);
        box(x+.15*w,baseY+.42,z+d/2+.06,.12,2.16,.12,mats.loftTrim,false,target);
      } else {
        box(x+w*.12,baseY+.42,z+d/2+.04,w*.54,2.08,.08,lobbyMat,false,target);
        for(const mx of [-.06,.12,.30]) box(x+w*mx,baseY+.42,z+d/2+.06,.09,2.12,.11,wood,false,target);
        box(x+w*.12,baseY+1.74,z+d/2+.06,w*.56,.08,.11,wood,false,target);
        box(x+w*.12,baseY+.30,z+d/2+.07,w*.58,.12,.12,mats.loftTrim,false,target);
      }
      const signY=house.storeys>1?baseY+2.65:baseY+Math.min(2.75,wallH-.45);
      box(x,signY-.32,z+d/2+.48,w*.86,.12,.92,mats.loftTrim,true,target);
      loftSign(x,signY+.08,z+d/2+.06,Math.min(w*.6,2.8),house.sign,target);

      if(house.id==='bakery'||house.id==='cafe') {
        for(let i=-3;i<=3;i++) {
          box(x+i*w*.122,baseY+2.12,z+d/2+.58,w*.120,.14,1.12,i%2===0?mats.loftRoof:mats.loftTrim,true,target);
        }
        for(const tx of [-2.4,0,2.4,4.0]) {
          if(house.id==='bakery'&&tx===0) continue;
          const px=x+tx, pz=z+d/2+2.02;
          box(px,baseY,pz,.09,1.62,.09,wood,true,target);
          box(px,baseY+.56,pz,.94,.09,.94,wood,true,target);
          for(const cx of [-.56,.56]) box(px+cx,baseY,pz,.28,.40,.28,loftFence,true,target);
          box(px,baseY+1.62,pz,1.76,.11,1.76,loftUmbrella,true,target);
          box(px,baseY+1.73,pz,1.16,.09,1.16,mats.loftTrim,false,target);
          box(px,baseY+1.82,pz,.34,.08,.34,loftUmbrella,false,target);
          loftHalo(px,pz,3.2,3.2,0xffd68a,baseY+.022,lampTarget);
        }
        loftHalo(x,z+d/2+2.0,w*1.35,6.4,0xffd68a,baseY+.016,lampTarget);
      } else if(house.id==='shopping') {
        for(let i=-3;i<=3;i++) {
          box(x+i*w*.120,baseY+2.12,z+d/2+.56,w*.118,.14,1.06,i%2===0?loftShopAwning:mats.loftTrim,true,target);
        }
      } else if(house.id==='cinema') {
        box(x,baseY+2.12,z+d/2+.54,w*.88,.15,.98,loftCinemaTrim,true,target);
        box(x,baseY+2.04,z+d/2+.92,w*.80,.05,.10,loftWarm,false,target);
        for(const mx of [-.38,-.25,-.12,0,.12,.25,.38]) {
          instance(leaf,loftLantern,[x+mx*w,baseY+2.20,z+d/2+.99,.09,.09,.09,0],false,target);
        }
      }
      if(house.id==='hospital') {
        const cz=z+d/2+.42, cy=baseY+wallH+effRoofH*.34;
        box(x,cy,cz,.28,1.24,.10,loftClinicGlow,false,target);
        box(x-.38,cy+.48,cz,.48,.28,.10,loftClinicGlow,false,target);
        box(x+.38,cy+.48,cz,.48,.28,.10,loftClinicGlow,false,target);
        loftHalo(x,z+d/2+1.4,w*1.15,5.0,0xa8f5d8,baseY+.020,lampTarget);
        // 诊所前深色石板停车区与 3 条白色停车线
        const bx=house.yard.x, bz=house.yard.z+5.8;
        box(bx,.025,bz,13.6,.040,4.8,mats.stone,false,target);
        for(const lx of [2.4,4.2,6.0]) box(bx+lx,.068,bz,.22,.020,3.2,paint,false,target);
      }
    }
    if(house.id==='cafe'||house.id==='bakery'||house.wall%2===0) {
      for(const [dx,dy,dz,r] of [[0,.26,0,.40],[-.28,.22,.16,.28],[.26,.30,-.14,.30]]) {
        instance(leaf,loftBlossom,[x+w/2+.74+dx,baseY+dy,z+d/2+.5+dz,r,r*.88,r,dx+.6],true,target);
      }
    }
    if(!shop) {
      const fxBase=variant===1?x+w/2+.55:x-w/2-.55;
      for(const [dx,dy,dz,r] of [[0,.24,0,.38],[-.26,.20,.14,.26],[.22,.28,-.12,.28]]) {
        instance(leaf,mats.foliage,[fxBase+dx,baseY+dy,z+d/2+.35+dz,r,r*.85,r,dz+.4],true,target);
        instance(leaf,loftFoliageLight,[x-w/2-.55+dx,baseY+dy+.12,z-d/2+.5+dz,r*.8,r*.8,r*.8,dx+.9],true,target);
      }
    }
    if(!isHomeLot) loftHalo(x,z+d/2+1.35,w*1.32,6.0,0xffd68a,baseY+.014,lampTarget);
  }
  // loft 风格：地块里的住宅、院子、花坛凉亭、游乐设施、行道树、停泊小车与路灯。
  function buildLoftContent(target,lampTarget) {
    const outerRand = mulberry(90210);
    const outerRange = (lo, hi) => lo + (hi - lo) * outerRand();
    const roads = loftLayout.roads || [];
    const onRoadBox = (cx, cz, hw, hd) => roads.some(r => {
      if (r.axis === 'z') return Math.abs(cx - r.at) < r.width / 2 + hw && cz + hd > r.from && cz - hd < r.to;
      return Math.abs(cz - r.at) < r.width / 2 + hd && cx + hw > r.from && cx - hw < r.to;
    });
    const inPlazaBox = (cx, cz, hw, hd) => Math.abs(cx) < 65 + hw && Math.abs(cz) < 47 + hd;
    const inHomeArea = (cx, cz, hw, hd) => cx + hw > -26.5 && cx - hw < -6.5 && cz + hd > 22.5 && cz - hd < 36.5;

    // 渲染一个外围住宅地块的石板路缘、人行道镶边、草坪与三面木栅栏（三层顶高 -0.055 / -0.010 / +0.020，绝不共面）
    function renderOuterCurbedYard(cx, cz, gw, gd, stoneBaseY = -.305, stoneH = .250, allowWideRoad = false) {
      let cw = gw + 1.8, cd = gd + 1.8;
      if (!allowWideRoad && onRoadBox(cx, cz, cw / 2, cd / 2)) { cw = gw + .5; cd = gd + .5; }
      const pw = Math.max(gw + .15, cw - .7), pd = Math.max(gd + .15, cd - .7);
      box(cx, stoneBaseY, cz, cw, stoneH, cd, mats.stone, false, target);
      box(cx, -.055, cz, pw, .045, pd, mats.paving, false, target);
      box(cx, -.010, cz, gw, .030, gd, mats.grass, false, target);
      const zRear = cz - gd / 2 + .16, zFront = cz + gd / 2 - 1.10;
      const xL = cx - gw / 2 + .12, xR = cx + gw / 2 - .12;
      box(cx, .020, zRear, (xR - xL) - .20, .42, .10, loftFence, true, target);
      for (const fx of [xL, xR]) box(fx, .020, (zRear + zFront) / 2, .10, .42, (zFront - zRear) - .20, loftFence, true, target);
      for (const fx of [xL, xR]) for (const fz of [zRear, zFront]) box(fx, .020, fz, .18, .50, .18, loftFence, true, target);
    }

    const occupiedOuterYards = [];
    for(const garden of loftLayout.gardens) {
      if(garden.kind!=='yard') continue;
      const isCore=garden.id!==null;
      const baseY=isCore?.060:.020;
      const gw=isCore?21.8:garden.w, gd=isCore?19.2:garden.d;
      if (!isCore) {
        renderOuterCurbedYard(garden.x, garden.z, gw, gd);
        occupiedOuterYards.push({ x: garden.x, z: garden.z, hw: gw / 2 + 1.2, hd: gd / 2 + 1.2 });
        continue;
      }
      if(garden.id==='hospital') {
        box(garden.x,.025,garden.z-3.2,gw,.035,12.8,mats.grass,false,target);
      } else {
        box(garden.x,.025,garden.z,gw,.035,gd,mats.grass,false,target);
      }
      // 三面木栅栏，留出正门面给树篱和小径
      const zRear=garden.z-gd/2+.16, zFront=garden.z+gd/2-1.10;
      const xL=garden.x-gw/2+.12, xR=garden.x+gw/2-.12;
      box(garden.x,baseY,zRear,(xR-xL)-.20,.42,.10,loftFence,true,target);
      for(const fx of [xL,xR]) box(fx,baseY,(zRear+zFront)/2,.10,.42,(zFront-zRear)-.20,loftFence,true,target);
      for(const fx of [xL,xR]) for(const fz of [zRear,zFront]) box(fx,baseY,fz,.18,.50,.18,loftFence,true,target);
    }
    for(const [id,{x,z}] of Object.entries(places)) {
      if(id==='park'||id==='garden') continue;
      if(id==='home') continue;
      for(const dx of [-9.45,9.45]) {
        loftTree(x+dx,z+5.95,outerRange(.62,.88),outerRand(),id==='bakery'||outerRand()<.22,target);
        loftStreetLight(x+dx,z-7.7,0,target,lampTarget);
      }
    }
    for(const house of loftLayout.houses) loftHouse(house,target,lampTarget);
    for(const hedge of loftLayout.hedges) {
      const hy=hedge.h>.6?.060:.020;
      box(hedge.x,hy,hedge.z,hedge.w,hedge.h,hedge.d,mats.foliage,true,target);
    }
    for(const path of loftLayout.paths) {
      const isCore=path.w>1.4;
      box(path.x,isCore?.062:.022,path.z,path.w,isCore?.018:.023,path.d,mats.paving,false,target);
    }
    for(const t of loftLayout.trees) loftTree(t.x,t.z,t.scale,t.rot,!!t.blossom,target);
    for(const lamp of loftLayout.streetlights) loftStreetLight(lamp.x,lamp.z,lamp.y||0,target,lampTarget);
    for(const seat of loftLayout.benches) bench(seat.x,seat.z,target);

    // 地图专用外围填充住宅地块（不动 loft-layout.js，补齐北/西/南空隙街区）
    const infillCandidates = [
      // 北侧街区（-64..-32, -32..0, 0..32.5, 32.5..62 之间的空档）
      [-16, -56.5], [16, -56.5], [47, -56.5],
      [-48, -83], [-16, -83], [16, -83], [47, -83],
      [-80, -56], [-98, -56], [-80, -83], [-98, -83],
      // 西侧住宅带（-110..-78, z 夹在 -44 / -14.5 / 14.5 / 44 之间）
      [-79, -29.5], [-98, -29.5], [-116, -29.5],
      [-79, 0], [-98, 0], [-116, 0],
      [-79, 29.5], [-98, 29.5], [-116, 29.5],
      // 南侧住宅带（z=56 与 z=81）
      [-45, 56], [-23, 56], [-1, 56], [21, 56], [43, 56],
      [-45, 81], [-23, 81], [-1, 81], [21, 81], [43, 81],
    ];
    for (const [cx0, cz0] of infillCandidates) {
      const cx = cx0 + outerRange(-1.1, 1.1), cz = cz0 + outerRange(-1.1, 1.1);
      const w = outerRange(7.4, 9.2), d = outerRange(6.2, 7.6);
      const gw = w + 5.2, gd = d + 5.2;
      const hw = gw / 2 + 1.2, hd = gd / 2 + 1.2;
      if (cx > 62 - hw && cx < 107 + hw) continue;
      if (onRoadBox(cx, cz, hw, hd) || inPlazaBox(cx, cz, hw, hd) || inHomeArea(cx, cz, hw, hd)) continue;
      if (occupiedOuterYards.some(o => Math.abs(cx - o.x) < hw + o.hw && Math.abs(cz - o.z) < hd + o.hd)) continue;
      occupiedOuterYards.push({ x: cx, z: cz, hw, hd });
      renderOuterCurbedYard(cx, cz, gw, gd);
      const storeys = outerRand() < .30 ? 2 : 1;
      const wallH = storeys === 2 ? outerRange(4.9, 5.4) : outerRange(2.9, 3.3);
      const roofH = outerRange(1.7, 2.2);
      const ih = {
        id: null, kind: 'house', sign: '', wall: Math.floor(outerRand() * 4), storeys,
        chimney: outerRand() < .5, x: cx, z: cz - .35, w, d, wallH, roofH,
        height: wallH + roofH, yard: { x: cx, z: cz, w: gw, d: gd },
      };
      loftHouse(ih, target, lampTarget);
      box(cx, .020, cz + gd / 2 - .9, gw - 1.4, .56, .8, mats.foliage, true, target);
      box(cx, .022, cz - .35 + d / 2 + 1.25, 1.3, .023, 2.3, mats.paving, false, target);
      loftTree(cx - gw / 2 + 1.4, cz + gd / 2 - 2.2, outerRange(.62, .88), outerRand(), outerRand() < .24, target);
      if (outerRand() < .75) loftTree(cx + gw / 2 - 1.4, cz - gd / 2 + 2.0, outerRange(.58, .84), outerRand(), outerRand() < .20, target);
      if (outerRand() < .45) loftStreetLight(cx + gw / 2 + .55, cz + gd / 2 - .5, 0, target, lampTarget);
    }

    // 沿街加密林带与街角花丛（严格避开道路与 home 占地）
    const denseTreeSpots = [];
    for (const z of [-97, -69, 67, 95]) {
      for (let x = -56; x <= 56; x += 9.5) {
        denseTreeSpots.push([x + outerRange(-1.4, 1.4), z - 4.3], [x + outerRange(-1.4, 1.4), z + 4.3]);
      }
    }
    for (const z of [-44, -14.5, 14.5, 44]) {
      for (let x = -126; x <= -70; x += 9.5) {
        denseTreeSpots.push([x + outerRange(-1.2, 1.2), z - 4.4], [x + outerRange(-1.2, 1.2), z + 4.4]);
      }
    }
    for (const [tx, tz] of denseTreeSpots) {
      if (tx > 63 && tx < 107) continue;
      if (onRoadBox(tx, tz, 1.15, 1.15) || inHomeArea(tx, tz, 1.2, 1.2)) continue;
      if (occupiedOuterYards.some(o => Math.abs(tx - o.x) < o.hw - 1.1 && Math.abs(tz - o.z) < o.hd - 1.1)) continue;
      loftTree(tx, tz, outerRange(.60, .86), outerRand(), outerRand() < .20, target);
    }

    // 外围路口斑马线（paint 顶面 -0.253，避开核心与已有标线）
    for (const x of [-64, -32, 0, 32.5]) {
      for (const z of [-69, -97]) {
        for (const i of [-2, -1, 0, 1, 2]) {
          box(x + 4.5, -.277, z + i * .58, 1.45, .024, .26, paint, false, target);
          box(x + i * .58, -.277, z - 4.1, .26, .024, 1.45, paint, false, target);
        }
      }
    }

    // 社区花园：弯曲石径 + 中央高挑木凉亭（保留 loftHomeRoof 屋顶）+ 大粉樱花与花簇
    if(places.garden) {
      const gx=places.garden.x, gz=places.garden.z, cx=gx+2.6, cz=gz-.2;
      const gardenRand = mulberry(7711);
      // 弯曲散步石阶小径（顶面 +0.168，错开草坪顶面 +0.114，互不重叠）
      const curvePts=[
        [-9.2, 2.2],[-6.8, 1.5],[-4.4, .5],[-2.0, -.4],[.3, -.4],
        [2.6, 2.4],[2.6, 4.9],[2.4, 7.2],[2.6, -2.9],[3.1, -5.3],[3.4, -7.5],
        [5.4, -.1],[7.8, .6],[9.6, 1.2],
      ];
      for(const [dx,dz] of curvePts) {
        instance(cube,mats.paving,[gx+dx,.142,gz+dz,1.95,.052,1.65,(dx*.12)*.35],false,target);
      }
      box(cx,.168,cz,3.6,.056,3.6,wood,true,target);
      for(const px of [-1.45,1.45]) for(const pz of [-1.45,1.45]) box(cx+px,.224,cz+pz,.18,2.55,.18,wood,true,target);
      box(cx,2.774,cz,3.9,.18,3.9,wood,true,target);
      instance(gable,loftHomeRoof,[cx,2.95,cz,4.2,1.72,4.2],true,target);
      box(cx,2.30,cz,.40,.44,.40,loftLantern,false,target);
      box(cx,2.72,cz,.09,.12,.09,mats.frame,false,target);
      loftHalo(cx,cz,9.2,9.2,0xffe29a,.232,lampTarget);
      // 凉亭左侧主樱花树与周边绿树花丛
      loftTree(gx-5.8,gz-1.8,.95,.2,true,target);
      loftTree(gx-8.2,gz-6.2,.84,.5,false,target);
      loftTree(gx+7.8,gz-6.1,.86,.8,false,target);
      loftTree(gx+8.4,gz+6.2,.78,.4,true,target);
      for(const [bx,bz,yaw] of [[gx-2.6,gz+3.2,0],[gx+7.2,gz-2.8,.4],[gx-6.4,gz+5.4,0]]) {
        box(bx,.34,bz,1.8,.13,.60,wood,true,target);
        box(bx,.50,bz-.24,1.8,.32,.13,wood,true,target);
      }
      for(const [lx,lz] of [[gx-6.2,gz+1.0],[gx+6.8,gz+2.4],[gx-.2,gz-5.4]]) {
        loftStreetLight(lx,lz,.114,target,lampTarget);
      }
      for(const [fx,fz] of [[gx-6.6,gz-4.2],[gx-3.0,gz+4.2],[gx+7.2,gz-4.1],[gx+7.2,gz+3.8],[cx-2.3,cz-2.3],[cx+2.3,cz+2.3],[gx-1.2,gz-3.8]]) {
        for(const [dx,dy,dz,r] of [[0,.56,0,.44],[-.28,.48,.16,.32],[.26,.52,-.16,.34]]) {
          const mat = gardenRand() < .58 ? loftBlossom : loftFoliageLight;
          instance(leaf,mat,[fx+dx,dy,fz+dz,r,r*.92,r,dx+.8],true,target);
        }
      }
    }

    // 公园步道东南草坪：木质秋千架 + 亮红色滑梯 + 公园绿树与两盏暖灯
    if(places.park) {
      const px=places.park.x, pz=places.park.z;
      box(px,.116,pz,19.2,.052,2.05,mats.paving,false,target);
      box(px+2.8,.168,pz,2.05,.046,16.8,mats.paving,false,target);
      box(px-4.35,.126,pz-3.85,6.25,.32,3.8,mats.stone,false,target);
      box(px-4.35,.446,pz-3.85,5.92,.028,3.46,pool,false,target);
      for(const [dx,dz,s,b] of [[-8.5,-6.4,.92,false],[-4.2,6.8,.84,false],[6.8,-6.6,.88,true],[8.9,6.8,.80,false],[-8.6,6.4,.76,false]]) {
        loftTree(px+dx,pz+dz,s,dx*.1+dz,b,target);
      }
      for(const [bx,bz] of [[px-7.6,pz+2.0],[px+7.2,pz-2.1]]) bench(bx,bz,target);
      const sx=px+6.0, sz=pz+4.4;
      for(const dx of [-1.15,1.15]) {
        for(const dz of [-.48,.48]) box(sx+dx,.114,sz+dz,.12,1.98,.12,wood,true,target);
        box(sx+dx,1.98,sz,.14,.10,1.12,wood,true,target);
      }
      box(sx,2.094,sz,2.6,.14,.16,wood,true,target);
      for(const dx of [-.45,.45]) {
        box(sx+dx,.62,sz,.46,.08,.30,wood,true,target);
        for(const rx of [-.18,.18]) box(sx+dx+rx,.70,sz,.04,1.394,.04,mats.frame,false,target);
      }
      const slx=px+8.3, slz=pz+4.6;
      for(const dz of [-.30,.30]) box(slx-.45,.114,slz+dz,.10,1.65,.10,wood,true,target);
      box(slx-.25,1.38,slz,.72,.10,.76,wood,true,target);
      for(const ry of [.48,.82,1.14]) box(slx-.56,ry,slz,.08,.07,.56,wood,false,target);
      box(slx-.10,1.764,slz,.72,.10,.68,loftSlide,true,target);
      box(slx+1.42,.114,slz,.46,.14,.56,loftSlide,true,target);
      const chute=new THREE.Mesh(cube,loftSlide);
      chute.position.set(slx+.68,.82,slz); chute.scale.set(1.75,.10,.58); chute.rotation.z=-.62;
      chute.castShadow=true; chute.receiveShadow=true; target.add(chute);

      loftStreetLight(px+4.1,pz+2.5,.114,target,lampTarget);
      loftStreetLight(px+8.8,pz+2.4,.114,target,lampTarget);
      loftStreetLight(px-7.2,pz-1.8,.114,target,lampTarget);
    }

    // 中央喷泉广场 (48, 0)：石池外框 + 喷泉底座水光 + 暖灯与四角绿植长椅
    box(48,.014,0,7.1,.34,5.9,mats.stone,false,target);
    box(48,.354,0,6.5,.08,5.3,mats.loftTrim,false,target);
    box(48,.434,0,5.9,.04,4.7,loftPool,false,target);
    box(48,.474,0,.72,.68,.72,mats.loftTrim,true,target);
    box(48,1.154,0,.38,.36,.38,loftPool,false,target);
    loftHalo(48,0,8.2,7.2,0x7ce4ff,.476,lampTarget);
    for(const [lx,lz] of [[41.8,-4.8],[54.2,-4.8],[41.8,4.8],[54.2,4.8]]) {
      loftStreetLight(lx,lz,0,target,lampTarget);
    }
    for(const [bx,bz] of [[42.2,2.2],[53.8,2.2]]) bench(bx,bz,target);
    for(const [sx,sz] of [[43.2,-6.2],[52.8,-6.2],[43.2,6.2],[52.8,6.2]]) {
      instance(leaf,mats.foliage,[sx,.28,sz,.52,.44,.52,.4],true,target);
      instance(leaf,loftFoliageLight,[sx+.24,.36,sz-.18,.38,.34,.38,1.1],true,target);
    }

    // 跨河暖石低栏杆步行桥 (z = 14.5)、双岸木石护栏与暖灯长廊（无赛博金属拱）
    for(const side of [-1,1]) {
      const bz=14.5+side*3.05;
      box(85,-.240,bz,40.4,.52,.36,mats.stone,true,target);
      box(85,.280,bz,40.6,.12,.44,mats.loftTrim,true,target);
      for(let px=67;px<=103;px+=3) {
        box(px,-.240,bz,.50,.86,.52,mats.stone,true,target);
        box(px,.620,bz,.60,.10,.62,mats.loftTrim,true,target);
      }
      for(const bx of [70,76,82,88,94,100]) {
        box(bx,.720,bz,.16,.34,.16,mats.frame,false,target);
        instance(leaf,loftLantern,[bx,1.15,bz,.22,.24,.22,0],false,target);
        loftHalo(bx,bz,4.8,4.0,0xffe094,-.115,lampTarget);
      }
    }
    for(const x of [66.45,103.65]) {
      box(x,.16,-31,.10,.09,81,wood,false,target);
      box(x,.16,46,.10,.09,54,wood,false,target);
      for(let z=-72;z<=72;z+=4) {
        if(Math.abs(z-14.5)<4.2) continue;
        box(x,-.200,z,.16,.46,.16,wood,false,target);
      }
      for(let z=-60;z<=65;z+=11) {
        if(Math.abs(z-14.5)<4.8) continue;
        loftStreetLight(x+(x<85?-.26:-.04),z,-.200,target,lampTarget);
      }
    }
    for(let z=-48;z<=48;z+=6.7) {
      if(Math.abs(z-14.5)<4.6) continue;
      loftTree(62,z,outerRange(.60,.86),outerRand(),outerRand()<.18,target);
    }

    // 东岸临河小屋与路缘院落（避开 z = 14.5 桥头引道；底高 -0.285 高于 east road -0.290，绝不共面）
    for(const cz of [-42,-16,1,31,56]) {
      const cx=115.0, gw=12.6, gd=11.4, w=7.8, d=6.4;
      renderOuterCurbedYard(cx,cz,gw,gd,-.285,.230,true);
      const storeys = outerRand() < .35 ? 2 : 1;
      const wallH = storeys === 2 ? outerRange(4.8,5.3) : outerRange(2.9,3.2);
      const roofH = outerRange(1.75,2.15);
      loftHouse({
        id:null, kind:'house', sign:'', wall:Math.floor(outerRand()*4), storeys,
        chimney:true, x:cx, z:cz-.35, w, d, wallH, roofH, height:wallH+roofH,
        yard:{ x:cx, z:cz, w:gw, d:gd },
      }, target, lampTarget);
      box(cx,.020,cz+gd/2-.9,gw-1.4,.56,.8,mats.foliage,true,target);
      box(cx,.022,cz-.35+d/2+1.25,1.3,.023,2.3,mats.paving,false,target);
      loftTree(cx-gw/2+1.4,cz+gd/2-2.0,outerRange(.64,.88),outerRand(),outerRand()<.25,target);
      loftTree(cx+gw/2-1.4,cz-gd/2+2.0,outerRange(.60,.84),outerRand(),false,target);
      loftStreetLight(cx-gw/2-1.2,cz+3.2,-.20,target,lampTarget);
    }

    // 居民区路边停泊小车
    for(const car of loftLayout.parkedCars) {
      const bodyMat=loftCarMats[car.colorIndex%loftCarMats.length];
      instance(cube,bodyMat,[car.x,-.20,car.z,1.55,.30,.72,car.yaw],true,target);
      instance(cube,glass,[car.x,.05,car.z,.84,.20,.58,car.yaw],false,target);
      for(const side of [-.22,.22]) {
        const hx=car.x+Math.cos(car.yaw)*.76+Math.sin(car.yaw)*side;
        const hz=car.z-Math.sin(car.yaw)*.76+Math.cos(car.yaw)*side;
        instance(cube,loftLantern,[hx,-.19,hz,.07,.09,.14,car.yaw],false,target);
      }
    }
  }

  // Main streets, tile seams, pedestrian crossings and both river banks.
  box(-105,-2.80,0,342,2.49,560,mats.land);
  box(190,-2.80,0,172,2.49,560,mats.land);
  box(0,-.78,0,130,.50,94,mats.road);
  for(const z of [-44,-14.5,14.5,44]) box(-121,-.78,z,112,.49,6.8,mats.road);
  for(const z of [-69,-97,67,95]) box(0,-.78,z,132,.49,6.6,mats.road);
  for(const x of [-64,-32,0,32.5,62]) box(x,-.79,-97,6.1,.49,100,mats.road);
  box(122,-.79,0,39,.50,220,mats.road);
  for(const z of [-29,0,29]) for(const x of [-47,-17,17,48]) {
    box(x,-.35,z,23.8,.33,21,mats.stone);
    box(x,-.15,z,23.4,.15,20.62,mats.paving);
    for(const dx of [-8,-4,0,4,8]) box(x+dx,.003,z,.047,.009,20.4,mats.stone);
    for(const dz of [-8,-4,0,4,8]) box(x,.004,z+dz,23.2,.009,.043,mats.stone);
  }
  for(const z of [-14.5,14.5]) {
    for(let x=-60;x<=62;x+=4.5) {
      if([-32,0,32.5].some(c=>Math.abs(x-c)<5.2)) continue;
      box(x,-.277,z,1.83,.023,.095,paint);
    }
    for(const x of [-32,0,32.5]) for(const i of [-2,-1,0,1,2]) {
      box(x+4.5,-.277,z+i*.58,1.47,.024,.26,paint);
      box(x+i*.58,-.277,z-4.03,.26,.024,1.47,paint);
    }
  }
  for(const x of [-32,0,32.5]) for(let z=-41;z<=42;z+=4.3) {
    if(Math.abs(Math.abs(z)-14.5)>5) box(x,-.277,z,.095,.024,1.72,paint);
  }
  const water=waterMaterial();
  water.uniforms.loft.value=activeStyle==='loft'?1:0;
  const river=new THREE.Mesh(new THREE.PlaneGeometry(35.8,550),water);
  river.rotation.x=-Math.PI/2; river.position.set(85,-1.50,0); scene.add(river);
  for(const x of [66.45,103.65]) {
    box(x,-2,0,2.55,1.7,545,mats.stone);
    box(x,-.38,0,2.2,.18,545,mats.paving);
  }
  for(const x of [70,100]) box(x,-2.2,14.5,1.10,2,6.14,mats.stone,true);
  box(85,-.49,14.5,42,.25,6.7,mats.stone);
  box(85,-.235,14.5,42,.09,4.7,mats.road);

  // city 风格的跨河金属拱桥与两岸装饰（与 loft 解耦，保持 city 原封不动）。
  function buildCityBridgeAndBanks(target, lampTarget) {
    for(const x of [66.45,103.65]) {
      box(x,-.1,0,.072,.51,540,mats.frame,false,target);
      for(let z=-77;z<=77;z+=4) box(x,-.2,z,.15,.68,.13,metal,false,target);
      for(let z=-60;z<=65;z+=11) streetLight(x-.31,z,-.20,'amber',target,lampTarget);
    }
    for(const side of [-1,1]) {
      const z=14.5+side*3.19;
      box(85,-.12,z,42,.27,.14,mats.frame,false,target);
      box(85,.22,z,41,.07,.082,glows.get('sky'),false,target);
      for(let x=66;x<=104;x+=2.45) box(x,-.13,z,.13,.47,.12,metal,false,target);
      const archY = x => .27 + 4.16*(1-((x-85)/18)**2);
      const points = Array.from({length:13},(_,i)=>{
        const x=67+i*3;
        return new THREE.Vector3(x,archY(x),z);
      });
      const shape=new THREE.CatmullRomCurve3(points);
      const arch=new THREE.Mesh(new THREE.TubeGeometry(shape,24,.12,7,false),metal);
      arch.castShadow=true; arch.receiveShadow=true; target.add(arch);
      for(let x=70;x<=100;x+=3) box(x,.26,z,.068,archY(x)-.26,.068,mats.frame,false,target);
    }
    for(let z=-48;z<=48;z+=6.7) tree(62,z,range(.57,.81),target);
  }

  // city 风格的公园/花园/中央喷泉与街角细节点缀（与 loft 解耦，保持 city 原封不动）。
  function buildCityParksAndPlaza(target, lampTarget) {
    for(const [id,{x,z}] of Object.entries(places)) {
      if(id==='park'||id==='garden') {
        box(x,.116,z,19.5,.055,2.05,mats.paving,false,target);
        box(x+3,.117,z,2.05,.055,16.9,mats.paving,false,target);
        for(const dx of [-8.7,-4.3,6.6,9.0]) for(const dz of [-6.7,7.1]) tree(x+dx,z+dz,range(.6,1.07),target);
        for(const dx of [-7.7,7.7]) { bench(x+dx,z+2.05,target); streetLight(x+dx,z-1.76,.14,'warm',target,lampTarget); }
        if(id==='park') {
          box(x-4.35,.126,z-3.85,6.25,.32,3.8,mats.stone,false,target);
          box(x-4.35,.446,z-3.85,5.92,.028,3.46,pool,false,target);
        } else for(const dx of [-6.65,-2.82,7.35]) for(const dz of [-3.88,3.58]) {
          box(x+dx,.15,z+dz,2.85,.31,1.24,wood,false,target);
          for(const bud of [-.81,0,.81]) instance(leaf,mats.foliage,[x+dx+bud,.575,z+dz,.35,.23,.38],false,target);
        }
        continue;
      }
      if(id==='home') continue;
      for(const dx of [-9.45,9.45]) {
        tree(x+dx,z+5.95,range(.59,.87),target);
        streetLight(x+dx,z-7.7,0,'warm',target,lampTarget);
        planter(x+dx,z+2.90,target);
      }
    }
    box(48,.014,0,6.81,.37,5.60,mats.stone,false,target);
    box(48,.384,0,6.16,.038,4.98,pool,false,target);
    box(48,.386,0,.54,.58,.54,metal,false,target);
    for(const x of [40,56]) {
      bench(x,2.25,target); streetLight(x,-.53,0,'warm',target,lampTarget);
      for(const z of [-6.50,6.50]) tree(x,z,.81,target);
    }
  }

  const initialGroup = styleGroup(activeStyle);
  for(const [id,{x,z,h}] of Object.entries(places)) {
    if(id==='park'||id==='garden') {
      box(x,.014,z,22.15,.10,18.8,mats.grass);
      continue;
    }
    if(activeStyle==='city') buildCityDestination(id,x,z,h,initialGroup,styleLamps.get(activeStyle));
    if(id==='home') {
      for(const dx of [-9.45,9.45]) {
        tree(x+dx,z+5.95,range(.59,.87));
        streetLight(x+dx,z-7.7);
      }
    }
  }
  if(activeStyle==='city') {
    buildCityRows(initialGroup);
    buildCityParksAndPlaza(initialGroup, styleLamps.get(activeStyle));
    buildCityBridgeAndBanks(initialGroup, styleLamps.get(activeStyle));
  }
  else buildLoftContent(initialGroup, styleLamps.get(activeStyle));

  const transform=new THREE.Object3D();
  function matrix(mesh,index,x,y,z,w,h,d,yaw=0) {
    transform.position.set(x,y,z); transform.scale.set(w,h,d); transform.rotation.y=yaw;
    transform.updateMatrix(); mesh.setMatrixAt(index,transform.matrix);
  }
  function flush(target) {
    const byMaterial = batches.get(target);
    if (!byMaterial) return;
    for(const {geometry,material,shapes,shadows} of byMaterial.values()) {
      if (!shapes.length) continue;
      const mesh=new THREE.InstancedMesh(geometry,material,shapes.length);
      shapes.forEach((shape,index)=>matrix(mesh,index,...shape));
      mesh.castShadow=shadows; mesh.receiveShadow=target!==lamps; target.add(mesh);
    }
    byMaterial.clear();
  }
  flush(world); flush(lamps); flush(initialGroup);
  for (const group of styleLamps.values()) flush(group);

  const traffic=[[-14.5,-1,-55,4.6],[-14.5,1,12,4.2],[14.5,1,-45,6.0],[14.5,-1,34,5.5],[14.5,1,9,5.36]];
  const autoBody=new THREE.InstancedMesh(cube,standard({color:0x8797ad,roughness:.32,metalness:.47}),traffic.length);
  const autoGlass=new THREE.InstancedMesh(cube,glass,traffic.length);
  const autoLights=new THREE.InstancedMesh(cube,glows.get('warm'),traffic.length);
  const autoTails=new THREE.InstancedMesh(cube,glows.get('pink'),traffic.length);
  const autos=[autoBody,autoGlass,autoLights,autoTails];
  for(const mesh of autos) { mesh.frustumCulled=false; scene.add(mesh); }

  const rainDrops = low ? 360 : 800;
  const raindrops = new Float32Array(rainDrops*6);
  const dropHeights = new Float32Array(raindrops.length/3);
  const dropLens = new Float32Array(raindrops.length/3);
  for(let i=0; i<raindrops.length; i+=6) {
    const x=range(-78,107), y=range(1,38), z=range(-70,75), L=range(1.3,2.4);
    raindrops.set([x,y,z, x,y-L,z],i);
    dropHeights.set([y,y],i/3);
    dropLens.set([0,L],i/3);
  }
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute('position',new THREE.BufferAttribute(raindrops,3));
  rainGeometry.setAttribute('dropY',new THREE.BufferAttribute(dropHeights,1));
  rainGeometry.setAttribute('dropLen',new THREE.BufferAttribute(dropLens,1));
  const rainMaterial = new THREE.ShaderMaterial({
    uniforms:{ time:{value:0}, opacity:{value:0}, wind:{value:new THREE.Vector2(.06,.05)}, color:{value:new THREE.Color(0x9ec4e8)} },
    transparent:true, depthWrite:false,
    vertexShader:`uniform float time; uniform vec2 wind; attribute float dropY, dropLen;
      void main(){
        vec3 p = position;
        p.x += wind.x * dropLen;
        p.z += wind.y * dropLen;
        p.y += mod(dropY - time * 11.0, 38.0) - dropY;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader:`uniform float opacity; uniform vec3 color;
      void main(){gl_FragColor=vec4(color,opacity);
        #include <colorspace_fragment>
      }`,
  });
  const rain = new THREE.LineSegments(rainGeometry,rainMaterial);
  rain.frustumCulled=false; scene.add(rain);


  const sky=new THREE.HemisphereLight();
  const sun=new THREE.DirectionalLight();
  const duskSunPos = new THREE.Vector3(0, 0, 8).sub(new THREE.Vector3(...DUSK_SUN_DIR).normalize().multiplyScalar(95));
  sun.position.set(-43,85,43); sun.target.position.set(0,0,8); scene.add(sky,sun,sun.target);

  sun.castShadow=true;
  sun.shadow.mapSize.setScalar(low?1024:2048);
  Object.assign(sun.shadow.camera,{left:-73,right:73,top:62,bottom:-62,near:10,far:205});
  sun.shadow.bias=-.00025; sun.shadow.normalBias=.065; sun.shadow.radius=2;
  sun.shadow.autoUpdate=false;

  // 目的地屋顶高度：city 用原来的楼高，loft 用小楼的脊高。
  const roofHeights = {};
  function applyHeights(name) {
    for(const key of Object.keys(roofHeights)) delete roofHeights[key];
    for(const [id,place] of Object.entries(places)) {
      const fallback = Number.isFinite(place.h) ? place.h : 0;
      roofHeights[id] = name==='loft' ? (loftLayout.heights[id] ?? fallback) : fallback;
    }
  }
  applyHeights(activeStyle);

  let currentMode = 'day';
  let weather = null;
  let rainAmount = 0, wetness = 0, cloud = 0;
  const effectiveMode = () => (activeStyle === 'city' && currentMode === 'dusk' ? 'night' : currentMode);
  const paletteFor = (eff) => (activeStyle === 'loft' ? { day: LOFT_DAY, dusk: LOFT_DUSK, night: LOFT_NIGHT } : { day: DAY, dusk: DUSK, night: NIGHT })[eff];

  // 天气：condition 决定有没有雨，intensity 决定雨量和路面湿度，cloud 压低太阳和天光。
  // 没有天气数据时沿用旧行为（夜里下雨，白天不下）。
  function applyWeather() {
    const eff = effectiveMode();
    const night = eff === 'night', dusk = eff === 'dusk';
    const palette = paletteFor(eff);
    if (weather) {
      cloud = clamp01(weather.cloud);
      rainAmount = weather.condition === 'rain' ? clamp01(weather.intensity ?? 1) : 0;
      wetness = rainAmount;
    } else {
      cloud = 0;
      rainAmount = night ? 1 : 0;
      wetness = 0;
    }
    const oc = activeStyle === 'loft' ? overcastFor(weather, { isLoft: true }) : 0;
    const skyColor = new THREE.Color(palette.sky);
    if (cloud > 0) skyColor.lerp(new THREE.Color(night ? 0x141b2b : dusk ? 0x4b4a5e : 0x8792a0), cloud * .55);
    if (oc > 0) skyColor.lerp(new THREE.Color(night ? 0x0e131d : dusk ? 0x4a4756 : 0x7f8790), oc * .35);
    scene.background = skyColor.clone();
    scene.fog = new THREE.Fog(skyColor.clone(),154,326);
    for(const [name,mat] of Object.entries(mats)) {
      mat.color.setHex(palette[name]);
      if (wetness > 0 && (name==='road'||name==='paving'||name==='stone')) {
        mat.color.lerp(new THREE.Color(0x333a41), wetness * .32);
      }
    }
    mats.road.roughness = (night?.59:dusk?.74:.86) * (1 - wetness * .58);
    mats.paving.roughness = .84 * (1 - wetness * .45);
    mats.stone.roughness = .78 * (1 - wetness * .38);
    sky.color.setHex(palette.ambient); sky.groundColor.setHex(palette.bounce);
    const skyBase = night ? (activeStyle === 'loft' ? 1.88 : 1.27) : dusk ? 1.55 : 2.0;
    const sunBase = night ? (activeStyle === 'loft' ? 1.28 : .67) : dusk ? 1.75 : 2.85;
    sky.intensity = skyBase * (1 - cloud * .34);
    sun.color.setHex(palette.sun); sun.intensity = sunBase * (1 - cloud * .52);
    sky.intensity *= (1 - .15 * oc);
    sun.intensity *= (1 - .6 * oc);
    const slant = weather ? windSlant(weather.wind) : { sx: .06, sz: .05 };
    rainMaterial.uniforms.wind.value.set(slant.sx, slant.sz);
    rainMaterial.uniforms.color.value.setHex(night ? 0x99bce6 : dusk ? 0x8ea9cc : 0x6c89a8);
    rainMaterial.uniforms.opacity.value = (night ? .44 : dusk ? .40 : .38) * rainAmount;
    rainGeometry.setDrawRange(0, Math.round(rainDrops * rainAmount) * 2);
  }

  function setMode(mode) {
    currentMode = mode;
    const eff = effectiveMode(), night = eff === 'night', dusk = eff === 'dusk', lit = night || dusk;
    const palette = paletteFor(eff);
    applyWeather();
    if (dusk) sun.position.copy(duskSunPos); else sun.position.set(-43, 85, 43);
    for(const [name,glow] of glows) {
      glow.color.setHex(lit?LIGHT_COLORS[name]:0x83919d);
      glow.emissiveIntensity=night?(name==='pink'?1.48:1.03):dusk?(name==='pink'?.95:.72):.045;
    }
    loftHomeRoof.color.setHex(night ? 0x9c6e46 : dusk ? 0x7d573a : 0x8c6241);
    loftPlaster.color.setHex(night ? 0xd6cfc4 : dusk ? 0xc9bfb4 : 0xf0ebe1);
    loftRoofCap.color.setHex(night ? 0xcad1dc : dusk ? 0xd4cbc2 : 0xf6f3ec);
    loftPool.emissiveIntensity = night ? 1.18 : dusk ? .62 : .12;
    loftBlossom.color.setHex(night ? 0xf09ec4 : dusk ? 0xc97e9c : 0xe89eb8);
    loftBlossom.emissiveIntensity = night ? .32 : dusk ? .16 : 0;
    loftFoliageLight.color.setHex(night ? 0x5e8e52 : dusk ? 0x57804d : 0x6ba05e);
    loftFence.color.setHex(night ? 0x826a52 : dusk ? 0x6b5542 : 0x8c7055);
    loftUmbrella.color.setHex(night ? 0x7e6d5a : dusk ? 0xb59872 : 0xd6b98c);
    loftShopAwning.color.setHex(night ? 0xb86677 : dusk ? 0xb56878 : 0xc97686);
    loftCinemaTrim.color.setHex(night ? 0x4d365c : dusk ? 0x593d66 : 0x6b4b7a);
    loftLantern.emissiveIntensity = night ? 2.35 : dusk ? 1.45 : .08;
    loftWarm.color.setHex(lit ? 0xffe4b8 : 0x8a8278);
    loftWarm.emissiveIntensity = night ? 1.55 : dusk ? 1.02 : .05;
    loftClinicGlow.color.setHex(lit ? 0xd2ffed : 0x98b5aa);
    loftClinicGlow.emissiveIntensity = night ? 1.85 : dusk ? 1.15 : .08;
    autoBody.material.color.setHex(activeStyle === 'loft' ? 0xdce4f0 : 0x8797ad);
    for(const material of signMaterials) material.emissiveIntensity=night?1.4:dusk?.75:.10;
    for(const material of loftSignMaterials) material.emissiveIntensity=night?.45:dusk?.25:0;
    for(const hm of haloMaterials.values()) hm.opacity = dusk ? .22 : .34;
    for(const hm of loftHaloMaterials.values()) hm.opacity = dusk ? .32 : .56;
    pool.emissiveIntensity=night?.7:dusk?.35:0;
    lamps.visible=lit;
    for(const group of styleLamps.values()) group.visible=lit;
    sun.shadow.needsUpdate=true;
    water.uniforms.base.value.setHex(palette.water);
    water.uniforms.light.value.setHex(palette.ripple);
    water.uniforms.night.value=night?1:dusk?.45:0;
    water.uniforms.loft.value=activeStyle==='loft'?1:0;
  }
  function setWeather(next) {
    weather = next || null;
    applyWeather();
  }
  // 运行时切换风格：另一套内容按需生成，不重建地图对象。
  function setStyle(next) {
    const name = next === 'loft' ? 'loft' : 'city';
    if (name !== activeStyle) {
      let group = styleGroups.get(name);
      if (!group) {
        group = styleGroup(name);
        const lampGroup = styleLamps.get(name);
        if (name === 'loft') buildLoftContent(group, lampGroup);
        else {
          for(const [id,{x,z,h}] of Object.entries(places)) {
            if (id === 'park' || id === 'garden') continue;
            buildCityDestination(id,x,z,h,group,lampGroup);
          }
          buildCityRows(group);
          buildCityParksAndPlaza(group, lampGroup);
          buildCityBridgeAndBanks(group, lampGroup);
        }
        flush(group); flush(lampGroup);
      }
      for(const [key,other] of styleGroups) other.visible = key === name;
      activeStyle = name;
      applyHeights(name);
      setMode(currentMode);
    }
    return roofHeights;
  }
  function update(t, moving) {
    const time=moving?t:0;
    water.uniforms.time.value=time;
    rain.visible = rainAmount > 0;
    rainMaterial.uniforms.time.value=time;
    traffic.forEach(([lane,direction,offset,speed],i)=>{
      const x=((offset+62+time*speed*direction)%124+124)%124-62;
      const z=lane+direction*.94;
      matrix(autoBody,i,x,-.12,z,1.14,.23,.54);
      matrix(autoGlass,i,x-direction*.09,.067,z,.61,.17,.45);
      matrix(autoLights,i,x+direction*.56,-.087,z,.06,.10,.43);
      matrix(autoTails,i,x-direction*.56,-.091,z,.059,.072,.38);
    });
    for(const mesh of autos) mesh.instanceMatrix.needsUpdate=true;
  }
  return {scene,setMode,update,setWeather,setStyle,heights:roofHeights};
}
