import {tr,fmt} from './units.js';
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { mountHeight } from './inventory.js';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

function heartOutline() {
  const path = new THREE.Shape();
  path.moveTo(0, .28);
  path.bezierCurveTo(-.26, .67, -.66, .35, -.45, -.01);
  path.bezierCurveTo(-.36, -.18, -.12, -.37, 0, -.50);
  path.bezierCurveTo(.12, -.37, .36, -.18, .45, -.01);
  path.bezierCurveTo(.66, .35, .26, .67, 0, .28);
  return path;
}

function snowflakeOutline() {
  const side = [[0,.5],[.025,.47],[.025,.38],[.115,.45],[.143,.42],
    [.026,.315],[.026,.24],[.14,.315],[.166,.279],[.035,.162],[.035,.10]];
  const branch = side.slice(1).reverse().map(([x,y])=>[-x,y]).concat(side);
  const points = [];
  for (let ray=0; ray<6; ray++) {
    const angle = -ray * TAU / 6;
    for (const [x,y] of branch) {
      points.push(new THREE.Vector2(x*Math.cos(angle)-y*Math.sin(angle), x*Math.sin(angle)+y*Math.cos(angle)));
    }
  }
  return new THREE.Shape(points);
}

const flatOrnaments = {heart:heartOutline(), snowflake:snowflakeOutline()};
const flatContours = Object.fromEntries(Object.entries(flatOrnaments).map(([name,path])=>[name,path.getPoints(20)]));

function sculptedBody(shape) {
  if (shape.toLowerCase().includes('star')) return starBody(shape);
  if (Object.hasOwn(flatOrnaments,shape)) {
    const heart = shape === 'heart';
    return new THREE.ExtrudeGeometry(flatOrnaments[shape], {
      depth: heart ? .16 : .045, bevelEnabled:true, bevelThickness: heart ? .055 : .01,
      bevelSize: heart ? .045 : .006, bevelSegments:3
    });
  }
  if (shape === 'gift') return new THREE.BoxGeometry(1,1,1);
  if (shape === 'bell') {
    // Trace the clapper, inside of the bell, flared lip and outer dome in one revolution.
    const profile = [[0,-.52],[.055,-.5],[.085,-.45],[.065,-.39],[.023,-.37],
      [.023,.19],[.11,.22],[.17,.12],[.21,-.16],[.27,-.29],[.46,-.36],
      [.5,-.35],[.49,-.30],[.4,-.26],[.32,-.13],[.28,.14],[.25,.27],
      [.18,.38],[.09,.425],[0,.43]];
    return new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),64);
  }
  const geo = new THREE.SphereGeometry(0.5, shape === "ribbedBall" ? 170 : 96, shape === "pinecone" ? 98 : 48);
  const points = geo.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const t = clamp(y + 0.5, 0, 1);
    const phi = Math.atan2(z, x);
    let radius = Math.hypot(x, z);
    if (shape === 'icicle') {
      radius = (0.94 + .06*Math.cos(10*phi+12*t)) * Math.pow(t, 1.7) * Math.pow(Math.sin(Math.PI * t), 0.6);
    } else if (shape === 'finial' || shape === 'shell') {
      radius = 0.5 * Math.pow(Math.sin(Math.PI * t), 0.82) * (0.66 + 0.66 * t);
      radius *= 0.94 + 0.06 * Math.cos(14 * phi + t * 1.4);
    } else if (shape === 'ribbedBall') {
      radius *= 0.938 + 0.062 * Math.cos(17 * phi + 3.5 * t);
    } else if (shape === 'pinecone') {
      const row = t * 7;
      const scallop = .5 + .5*Math.cos(phi*10 + Math.floor(row)*Math.PI);
      const scale = Math.sin(Math.PI*(row%1))**2 * (.35+.65*scallop);
      radius *= (.74+.39*t) * (.79+.25*scale);
    }
    points.setXYZ(i, radius * Math.cos(phi), y, radius * Math.sin(phi));
  }
  geo.computeVertexNormals();
  return geo;
}

function starBody(shape) {
  const contour = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + Math.PI * i / 5;
    const r = i % 2 ? 0.225 : 0.52;
    contour.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)));
  }
  if (shape === 'openStar') {
    const outline = new THREE.Shape(contour);
    function eyelet(x, y, rx, ry, angle) {
      const hole = new THREE.Path();
      hole.absellipse(x, y, rx, ry, 0, TAU, true, angle);
      outline.holes.push(hole);
    }
    eyelet(0, 0, 0.04, 0.04, 0);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + TAU * i / 5;
      for (const [dist, halfWidth, halfLength] of [[0.16,0.034,0.063],[0.325,0.025,0.059]]) {
        eyelet(dist * Math.cos(a), dist * Math.sin(a), halfLength, halfWidth, a);
      }
      const b = a + Math.PI / 5;
      eyelet(0.13 * Math.cos(b), 0.13 * Math.sin(b), 0.034, 0.034, 0);
    }
    const g = new THREE.ExtrudeGeometry(outline, {
      depth: 0.075, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.009, bevelThickness: 0.016
    });
    g.center();
    return g;
  }
  const vertices = [];
  function tri(a, b, c) { vertices.push(...a, ...b, ...c); }
  // Ridges meet along each point, like a pressed metal ornament.
  for (let i = 0; i < 10; i++) {
    const a = contour[i], b = contour[(i + 1) % 10];
    const front = [a.x, a.y, 0.018], next = [b.x, b.y, 0.018];
    const back = [a.x, a.y, -0.018], nextBack = [b.x, b.y, -0.018];
    if (shape === 'ribbedStar') {
      for (let j = 0; j < 6; j++) {
        const u = j / 6, v = (j + 1) / 6;
        const point = t => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0.018 + 0.022 * (Math.round(t * 6) % 2)];
        tri([0, 0, 0.18], point(u), point(v));
        tri(point(v), point(u), [0, 0, -0.16]);
      }
    } else {
      tri([0, 0, 0.17], front, next);
      tri([0, 0, -0.17], nextBack, back);
    }
    tri(front, nextBack, next);
    tri(front, back, nextBack);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  g.center();
  return g;
}

function studioEnvironment(renderer) {
  // A small linear HDR studio map gives mirror ornaments real softbox reflections.
  const width = 512, height = 256, data = new Float32Array(width * height * 4);
  const boxes = [
    [0.15, 0.37, 0.055, 0.13, [4.2, 5.4, 6.8]],
    [0.38, 0.30, 0.10, 0.052, [2.5, 3.2, 3.7]],
    [0.65, 0.42, 0.065, 0.17, [6.8, 5.6, 4.4]],
    [0.79, 0.32, 0.026, 0.12, [3.6, 4.5, 5.6]],
    [0.95, 0.46, 0.009, 0.18, [1.3, 2.6, 3.2]]
  ];
  for (let y = 0; y < height; y++) {
    const v = 1 - (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width, idx = 4 * (y * width + x);
      const base = v < 0.5 ? 0.48 - v * 0.48 : 0.03 + 0.15 * (v - 0.56) ** 2;
      data.set([base * 0.9, base, base * 1.1, 1], idx);
      for (const [a,b,w,h,light] of boxes) {
        const d = Math.max(Math.abs((u - a) / w), Math.abs((v - b) / h));
        const weight = clamp((1.05 - d) * 7, 0, 1);
        for (let c = 0; c < 3; c++) data[idx + c] += weight * light[c];
      }
    }
  }
  const raw = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  raw.mapping = THREE.EquirectangularReflectionMapping;
  raw.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(raw);
  pmrem.dispose(); raw.dispose();
  return env;
}

function glitterTexture() {
  const n = 96, data = new Uint8Array(n * n * 4);
  let seed = 54;
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < data.length; i += 4) {
    const value = rand(), g = Math.floor(value > 0.91 ? 250 : 87 + 139 * rand());
    data.set([g, g, g, 255], i);
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function faintGrid() {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { extent: { value: 160 } },
    vertexShader: 'varying vec2 pos; void main(){pos=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      varying vec2 pos; uniform float extent;
      void main() {
        vec2 q=pos*extent/10.;
        vec2 lines=abs(fract(q-.5)-.5)/max(fwidth(q),vec2(.0001));
        float a=1.-clamp(min(lines.x,lines.y),0.,1.);
        float fade=1.-smoothstep(.09,.50,length(pos));
        gl_FragColor=vec4(.40,.65,.60,a*fade*.18);
      }`
  });
  const grid = new THREE.Mesh(geo, mat);
  grid.rotation.x = -Math.PI / 2;
  grid.renderOrder = -2;
  return grid;
}

const boardRim = Array.from({length:128},(_,i) => v3(Math.cos(TAU*i/128),0,Math.sin(TAU*i/128)));

function disposeLines(group) {
  for (const child of Array.from(group.children)) {
    child.geometry.dispose(); child.material.dispose();
    group.remove(child);
  }
}

export function createScene(host, onSelect) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab;position:absolute;inset:0';
  const editorLabel=tr('Трёхмерная модель парящей ёлки. Перетащите для вращения, нажмите на украшение для выбора.');
  canvas.setAttribute('aria-label', editorLabel);
  canvas.setAttribute('role', 'img');
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  host.style.background = 'radial-gradient(ellipse at 50% 43%, #213735 0%, #182c2a 38%, #112320 75%, #101f1d 100%)';
  host.append(canvas);

  const marker = document.createElement('div');
  const corners = ['left top', 'right top', 'left bottom', 'right bottom'];
  const marks = corners.flatMap(pos => [`linear-gradient(#ebcc8a,#ebcc8a) ${pos}/7px 1.5px no-repeat`, `linear-gradient(#ebcc8a,#ebcc8a) ${pos}/1.5px 7px no-repeat`]);
  marker.style.cssText = `position:absolute;pointer-events:none;display:none;left:0;top:0;background:${marks.join(',')}`;
  marker.setAttribute('aria-hidden', 'true');
  host.append(marker);
  const ceilingLabel = document.createElement('span');
  ceilingLabel.style.cssText = 'display:none;position:absolute;pointer-events:none;color:#b2c6be;font:12px/1.2 system-ui,sans-serif;white-space:nowrap';
  host.append(ceilingLabel);

  let renderer, ctx;
  try {
    const context = canvas.getContext('webgl2', {antialias:true,alpha:true,powerPreference:'low-power'});
    if (!context) throw new Error('WebGL2 unavailable');
    renderer = new THREE.WebGLRenderer({canvas, context, antialias:true, alpha:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.13;
  } catch {
    ctx = canvas.getContext('2d');
  }
  const scene = new THREE.Scene();
  const env = renderer ? studioEnvironment(renderer) : null;
  if (env) scene.environment = env.texture;
  scene.add(new THREE.HemisphereLight(0xddefff, 0x607a75, 0.85));
  const key = new THREE.DirectionalLight(0xfff0d9, 2.7);
  key.position.set(-35, 65, 85);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xa6dafe, 2.2);
  rim.position.set(40, 35, -45);
  scene.add(rim);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 3000);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.8;
  controls.minPolarAngle = 0.008;
  controls.maxPolarAngle = Math.PI * 0.83;

  const grid = faintGrid(); scene.add(grid);
  const outline = new THREE.BufferGeometry().setFromPoints(boardRim);
  const edgeMaterial = new THREE.LineBasicMaterial({color:0xc3d4ca, transparent:true, opacity:0.66});
  const edge = new THREE.LineLoop(outline, edgeMaterial);
  const board = new THREE.Mesh(new THREE.CircleGeometry(1, 128), new THREE.MeshBasicMaterial({
    color: 0xd8e3d8, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false
  }));
  board.rotation.x = -Math.PI / 2;
  // A dashed dimension line runs from the left rim to the ceiling, with a horizontal witness line above.
  const ceilingPath = [v3(-1,0,0),v3(-1,1,0),v3(0.7,1,0)];
  const ceilingGeometry = new THREE.BufferGeometry().setFromPoints(ceilingPath);
  ceilingGeometry.setAttribute('lineDistance', new THREE.Float32BufferAttribute([0,1,2.7],1));
  const ceilingMaterial = new THREE.LineDashedMaterial({color:0xb9cbbe,transparent:true,opacity:0.48,dashSize:0.95,gapSize:0.85});
  const ceiling = new THREE.Line(ceilingGeometry, ceilingMaterial);
  scene.add(edge, board, ceiling);
  const threads = new THREE.Group(), objects = new THREE.Group();
  scene.add(threads, objects);
  const shapes = new Map(), materials = new Map();
  const makeShape = shape => {
    if (!shapes.has(shape)) {
      const geometry = sculptedBody(shape);
      geometry.center();
      geometry.computeBoundingBox();
      const size = geometry.boundingBox.getSize(v3());
      geometry.scale(1 / size.x, 1 / size.y, 1 / size.x);
      shapes.set(shape, geometry);
    }
    return shapes.get(shape);
  };
  const glitter = glitterTexture();
  const sparkGeometry = new THREE.BufferGeometry(), sparkCoords = [], sparkColors = [];
  let sparkSeed = 871;
  const nextSpark = () => ((sparkSeed = (Math.imul(1664525,sparkSeed) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 640; i++) {
    const y = nextSpark() * 2 - 1;
    const angle = nextSpark() * TAU, radius = Math.sqrt(1 - y * y);
    sparkCoords.push(radius * Math.cos(angle) * .5, y * .5, radius * Math.sin(angle) * .5);
    const intensity = 0.32 + 0.68 * Math.pow(nextSpark(), 4);
    sparkColors.push(intensity * .86, intensity * .96, intensity);
  }
  sparkGeometry.setAttribute('position',new THREE.Float32BufferAttribute(sparkCoords,3));
  sparkGeometry.setAttribute('color',new THREE.Float32BufferAttribute(sparkColors,3));
  const sparkMaterial = new THREE.PointsMaterial({vertexColors:true, size:.15, transparent:true, opacity:.82, depthWrite:false});
  const metal = new THREE.MeshStandardMaterial({color: 0xc5d1cf, metalness: 0.93, roughness: 0.24});
  const cap = new THREE.LatheGeometry(
    [[0,-.5],[.5,-.5],[.53,-.42],[.53,-.33],[.48,-.29],[.46,.28],[.49,.32],[.49,.4],[.4,.5],[0,.5]]
      .map(([r,y])=>new THREE.Vector2(r,y)),48);
  const pos=cap.attributes.position;
  for(let i=0;i<pos.count;i++){
    const scale=1+.045*Math.cos(16*Math.atan2(pos.getX(i),pos.getZ(i)));
    pos.setXYZ(i,pos.getX(i)*scale,pos.getY(i),pos.getZ(i)*scale);
  }
  cap.computeVertexNormals();
  const loop = new THREE.TorusGeometry(0.38, 0.092, 10, 32);
  const ribbon = new THREE.BoxGeometry(1,1,1);
  function appearance(type) {
    const cacheKey = type.color + type.finish;
    if (materials.has(cacheKey)) return materials.get(cacheKey);
    const specs = type.finish === 'glitter' ?
      {metalness: 0.61, roughness: 0.35, map: glitter, bumpMap: glitter, bumpScale: 0.12} :
      type.finish === 'mirror' ? {metalness: 0.96, roughness: 0.105} :
        {metalness: 0.47, roughness: 0.33, clearcoat:.38, clearcoatRoughness:.16};
    const material = new THREE.MeshPhysicalMaterial({color:type.color, ...specs});
    if(materials.size>=256){
      const oldest=materials.keys().next().value;
      materials.get(oldest).dispose();
      materials.delete(oldest);
    }
    materials.set(cacheKey, material);
    return material;
  }

  const models = new Map();
  let items = [], types = {}, settings = {}, selected, depth = 100, baseRadius = 21.5, ceilingGap = 0;
  let halfX = baseRadius, halfZ = baseRadius;
  let width = 1, height = 1, fit = 100, view = 'perspective', ready = false, frame = 0;
  const framingDirection = name => (name === 'top' ? v3(0, 1, 0.009) :
    name === 'front' ? v3(0, 0.008, 1) : v3(0.30, 0.15, 1)).normalize();
  function distanceToFit(target, direction) {
    const right = v3().crossVectors(camera.up, direction).normalize();
    const up = v3().crossVectors(direction, right).normalize();
    const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tanX = tanY * camera.aspect;
    let distance = 1;
    // Project the bounding-box corners into the camera basis, accounting for near corners in perspective.
    function include(x,y,z) {
      const p = v3(x,y,z).sub(target);
      const span = Math.max(Math.abs(p.dot(right)) / tanX, Math.abs(p.dot(up)) / tanY);
      distance = Math.max(distance, p.dot(direction) + 1.14 * span);
    }
    for (const x of [-halfX, halfX]) for (const y of [-depth, 0]) for (const z of [-halfZ, halfZ]) include(x,y,z);
    if (ceilingGap > 0 && view !== 'top') {
      include(-baseRadius,ceilingGap,0);
      include(baseRadius*.7,ceilingGap,0);
    }
    return distance;
  }
  function reframe(force = false) {
    const target = v3(0, view === 'top' ? 0 : (ceilingGap - depth) / 2, 0);
    const direction = ready && !force ? camera.position.clone().sub(controls.target).normalize() : framingDirection(view);
    const ratio = ready && !force ? camera.position.distanceTo(controls.target) / fit : 1;
    fit = distanceToFit(target,direction);
    if(measurement||view==='close'){
      const gap=Math.min(...items.map(i=>i.drop));
      target.y=-(gap+depth)/2;
      const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      fit=Math.max((depth-gap)*(measurement ? .67 : .73),Math.max(...items.map(i=>Math.hypot(i.x,i.z)+i.width/2))*1.22/camera.aspect)/tangent;
    }
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(direction, fit * ratio);
    controls.minDistance = Math.max(2, fit * 0.23);
    controls.maxDistance = fit * 4;
    camera.far = Math.max(1600, fit * 10);
    camera.updateProjectionMatrix();
    controls.update();
    ready = true;
    invalidate();
  }
  // Specular glints stay attached to the projected ornaments while the camera turns.
  const gleam=document.createElement('canvas');
  gleam.width=gleam.height=128;
  const brush=gleam.getContext('2d');
  const halo=brush.createRadialGradient(64,64,0,64,64,64);
  halo.addColorStop(0,'#fff');halo.addColorStop(.14,'#ffe9c780');halo.addColorStop(1,'#ffd39200');
  brush.fillStyle=halo;brush.fillRect(0,0,128,128);
  brush.fillStyle='#fffbec';
  brush.translate(64,64);
  for(let i=0;i<4;i++){
    brush.rotate(Math.PI/2);brush.beginPath();brush.moveTo(-4,0);
    brush.lineTo(0,i%2?54:40);brush.lineTo(4,0);brush.fill();
  }
  const gleamMap=new THREE.CanvasTexture(gleam);
  const gleamMat=new THREE.SpriteMaterial({map:gleamMap,opacity:.48,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true});
  const gleams=new THREE.Group();
  scene.add(gleams);
  function glint(item){
    const sparkle=new THREE.Sprite(gleamMat);
    const star=item.type==='facetedStar' && item.drop<40;
    const size=item.width*(star ? 2.45 : .86);
    sparkle.position.set(item.x-(star?0:item.width*.22),-item.drop-item.height*(star ? .53 : .27),item.z+item.width*.49);
    sparkle.scale.setScalar(size);
    gleams.add(sparkle);
  }
  function makeModel(item, type) {
    const root = new THREE.Group();
    const body = new THREE.Mesh(makeShape(type.shape), appearance(type));
    if (type.shape === 'gift') {
      for (const dimensions of [[.13,1.008,1.008],[1.008,1.008,.13]]) {
        const band = new THREE.Mesh(ribbon,metal);
        band.scale.set(...dimensions);
        band.userData.itemID = item.id;
        body.add(band);
      }
    }
    if (type.shape === 'ball' && type.finish === 'glitter') {
      const flecks = new THREE.Points(sparkGeometry, sparkMaterial);
      flecks.raycast = () => {};
      body.add(flecks);
    }
    const crown = new THREE.Mesh(cap, metal), eye = new THREE.Mesh(loop, metal);
    root.add(body, crown, eye);
    // The face of each star is visible from the initial studio camera, including either topper.
    const faceCamera = type.shape.toLowerCase().includes('star') || Object.hasOwn(flatOrnaments,type.shape);
    root.rotation.y = faceCamera ? Math.atan2(0.30, 1) : item.id * 2.4;
    for (const child of root.children) child.userData.itemID = item.id;
    objects.add(root);
    return {root, body, crown, eye, type: item.type, appearance: type};
  }
  function update(nextItems, nextTypes, nextSettings, nextSelected) {
    items = nextItems; types = nextTypes; settings = nextSettings; selected = nextSelected;
    const oldDepth = depth, oldHalfX = halfX, oldHalfZ = halfZ, oldGap = ceilingGap;
    const maxRadius = Math.min(settings.boardWidth ?? 43,settings.boardDepth ?? 59)/2;
    baseRadius = clamp(settings.baseRadius ?? 21.5,0,maxRadius);
    ceilingGap = Math.max(0,settings.ceilingGap ?? 0);
    ceilingLabel.textContent = tr('Потолок · ') + fmt(ceilingGap) + tr(' см до основы');
    depth = Math.max(15, ...items.map(item => item.drop + item.height));
    halfX = Math.max(baseRadius, ...items.map(item => Math.abs(item.x) + item.width / 2));
    halfZ = Math.max(baseRadius, ...items.map(item => Math.abs(item.z) + item.width / 2));
    const live = new Set(items.map(item => item.id));
    for (const [id, m] of models) if (!live.has(id)) {objects.remove(m.root); models.delete(id);}
    gleams.clear();
    const normal = [], active = [];
    for (const item of items) {
      const type = types[item.type];

      let m = models.get(item.id);
      if (!m || m.type !== item.type || m.appearance !== type) {
        if (m) objects.remove(m.root);
        m = makeModel(item, type);
        models.set(item.id, m);
      }
      const h = item.height, w = item.width, mount = mountHeight(item);
      const bodyH = h - mount;
      m.body.scale.set(w, bodyH, w);
      m.body.position.y = -(mount + bodyH / 2);
      m.crown.scale.set(w * 0.22, mount * 0.42, w * 0.22);
      m.crown.position.y = -mount * 0.81;
      m.eye.scale.setScalar(mount * 0.82);
      m.eye.position.y = -mount * 0.39;
      m.root.position.set(item.x, -item.drop, item.z);
      (item.id === selected ? active : normal).push(item.x,0,item.z,item.x,-item.drop,item.z);
    }
    disposeLines(threads);
    for (const [points, color, opacity] of [[normal, 0xb3d2cd, 0.21], [active, 0xf1d397, 0.7]]) {
      if (!points.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      threads.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, opacity, transparent: true, depthWrite: false })));
    }
    threads.visible = settings.lines !== false;
    edge.scale.setScalar(baseRadius);
    board.scale.setScalar(baseRadius);
    ceilingPath.forEach((p,i) => ceilingGeometry.attributes.position.setXYZ(i,p.x*baseRadius,p.y*ceilingGap,0));
    ceilingGeometry.attributes.position.needsUpdate = true;
    ceilingGeometry.computeBoundingSphere();
    const ticks = ceilingGeometry.attributes.lineDistance;
    ticks.setX(1,ceilingGap);ticks.setX(2,ceilingGap+1.7*baseRadius);ticks.needsUpdate = true;
    const floorSize = Math.max(baseRadius * 7.4, depth * 2.9);
    grid.scale.setScalar(floorSize);
    grid.position.y = -depth - Math.max(4, depth * 0.07);
    grid.material.uniforms.extent.value = floorSize;
    grid.visible = settings.grid !== false;
    if (!ready || depth !== oldDepth || halfX !== oldHalfX || halfZ !== oldHalfZ || ceilingGap !== oldGap) reframe();
    invalidate();
  }
  function project(x,y,z) {
    const p = v3(x,y,z).project(camera);
    return {x:(p.x + 1) * width / 2, y:(1 - p.y) * height / 2, z:p.z};
  }
  function bodyPixels(item, includeMount = true) {
    const mount = includeMount ? 0 : mountHeight(item);
    const center = v3(item.x, -item.drop - (item.height + mount) / 2, item.z);
    const centerView = center.clone().applyMatrix4(camera.matrixWorldInverse);
    const units = height / (-centerView.z * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const p = project(center.x, center.y, center.z);
    return {...p, w:item.width * units, h:(item.height - mount) * units, units};
  }
  function showMarker() {
    const item = items.find(i => i.id === selected);
    if (!item) {marker.style.display = 'none'; return;}
    const p = bodyPixels(item);
    const fromTop = Math.abs(camera.getWorldDirection(v3()).y);
    const w = Math.max(17,p.w + 9), h = Math.max(17,p.h * (1 - fromTop) + p.w * fromTop + 9);
    marker.style.display = p.z < 1 && p.z > -1 ? 'block' : 'none';
    marker.style.width = w + 'px'; marker.style.height = h + 'px';
    marker.style.transform = `translate(${p.x - w/2}px,${p.y - h/2}px)`;
  }

  function renderFallback() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0, 0, width, height);
    const stroke = (a,b,color) => {
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.strokeStyle=color; ctx.stroke();
    };
    if (grid.visible) {
      const extent = baseRadius * 2.3, y = grid.position.y;
      for (let t = -Math.floor(extent/10)*10; t <= extent; t += 10) {
        stroke(project(t,y,-extent),project(t,y,extent),'#95c2b220');
        stroke(project(-extent,y,t),project(extent,y,t),'#95c2b220');
      }
    }
    if (ceiling.visible) {
      ctx.save(); ctx.setLineDash([4,4]);
      const [a,b,c] = ceilingPath.map(p => project(p.x*baseRadius,p.y*ceilingGap,0));
      stroke(a,b,'#b9cbbe74');stroke(b,c,'#b9cbbe74');
      ctx.restore();
    }
    if(board.visible){
    ctx.beginPath();
    boardRim.forEach((corner,i) => {
      const p = project(corner.x * baseRadius, 0, corner.z * baseRadius);
      if (i === 0) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
    });
    ctx.closePath(); ctx.fillStyle='#d8e3d817'; ctx.fill(); ctx.strokeStyle='#c3d4caa8'; ctx.stroke();
    }
    const sprites = items.map(item => ({item, ...bodyPixels(item,false)})).sort((a,b) => b.z-a.z);
    if (threads.visible) for (const {item} of sprites) {
      stroke(project(item.x,0,item.z), project(item.x,-item.drop,item.z),item.id === selected ? '#e6cc83b0' : '#b2d2c840');
    }
    for (const {item,x,y,w,h,units} of sprites) {
      const t = types[item.type], isStar = t.shape.toLowerCase().includes('star');
      const color = new THREE.Color(t.color);
      const tint = v => '#' + color.clone().lerp(v > 0 ? new THREE.Color(0xffffff) : new THREE.Color(0x051b21), Math.abs(v)).getHexString();
      const elevation = Math.abs(camera.getWorldDirection(v3()).y);
      const projectedH = Math.sqrt(h * h * (1 - elevation * elevation) + w * w * elevation * elevation);
      const mount = mountHeight(item);
      const crown = project(item.x, -item.drop - mount * .81, item.z);
      const eye = project(item.x, -item.drop - mount * .39, item.z);
      const paintHanger = () => {
        ctx.beginPath();
        ctx.ellipse(eye.x,eye.y,mount * .39 * units,Math.max(.06,mount * .39 * (1-elevation) * units),0,0,TAU);
        ctx.lineWidth = Math.max(.6,mount * .1 * units);
        ctx.strokeStyle = '#cfdcd8';ctx.stroke();
        const capW = w * .22, capH = mount * .42 * units * (1-elevation) + capW * elevation;
        ctx.fillStyle = '#9caeae';
        ctx.fillRect(crown.x - capW/2,crown.y - capH/2,capW,capH);
      };
      ctx.save();
      paintHanger();
      ctx.translate(x,y);ctx.scale(w || 1,projectedH || 1);
      const grad=ctx.createRadialGradient(-.17,-.13,.01,0,.04,.55);
      grad.addColorStop(0,tint(.85)); grad.addColorStop(.21,tint(.38)); grad.addColorStop(.59,t.color);
      grad.addColorStop(.88,tint(-.6)); grad.addColorStop(1,tint(-.3));
      ctx.fillStyle=grad;
      ctx.beginPath();
      if (isStar) {
        for (let i=0;i<10;i++) {
          const a=i*Math.PI/5-Math.PI/2,r=i%2?.22:.5;
          const px=r*Math.cos(a), py=r*Math.sin(a);
          if (!i) ctx.moveTo(px,py); else ctx.lineTo(px,py);
        }
        ctx.closePath();
        if (t.shape === 'openStar') for(let i=9;i>=0;i--) {
          const a=i*Math.PI/5-Math.PI/2,r=i%2?.11:.25;
          if(i===9) ctx.moveTo(r*Math.cos(a),r*Math.sin(a)); else ctx.lineTo(r*Math.cos(a),r*Math.sin(a));
        }
      } else if (Object.hasOwn(flatContours,t.shape)) {
        flatContours[t.shape].forEach((p,i)=>{if(i===0)ctx.moveTo(p.x,-p.y);else ctx.lineTo(p.x,-p.y);});
        ctx.closePath();
      } else if (t.shape === 'gift') {
        ctx.rect(-.48,-.48,.96,.96);
      } else if (t.shape === 'bell') {
        ctx.moveTo(0,-.5);ctx.bezierCurveTo(.39,-.5,.19,.16,.5,.28);
        ctx.quadraticCurveTo(.52,.38,.09,.37);ctx.bezierCurveTo(.10,.53,-.10,.53,-.09,.37);
        ctx.quadraticCurveTo(-.52,.38,-.5,.28);ctx.bezierCurveTo(-.19,.16,-.39,-.5,0,-.5);
      } else if (t.shape === 'pinecone') {
        ctx.moveTo(0,-.5);ctx.bezierCurveTo(.65,-.48,.54,.22,0,.5);
        ctx.bezierCurveTo(-.54,.22,-.65,-.48,0,-.5);
      } else if (t.shape === 'icicle' || t.shape === 'finial') {
        ctx.moveTo(0,-.5); ctx.bezierCurveTo(.62,-.24,.55,-.08,0,.5); ctx.bezierCurveTo(-.55,-.08,-.62,-.24,0,-.5);
      } else ctx.ellipse(0,0,.5,.5,0,0,TAU);
      ctx.fill('evenodd');
      ctx.clip('evenodd');
      if (t.shape === 'gift') {
        ctx.fillStyle='#cedbd2'; ctx.fillRect(-.06,-.5,.12,1);ctx.fillRect(-.5,-.06,1,.12);
      } else if (t.shape === 'pinecone') {
        ctx.lineWidth=.024; ctx.strokeStyle=tint(-.45);
        for(let row=0;row<6;row++) {
          const y=-.41+row*.16;
          ctx.beginPath();
          for(let col=-3;col<=3;col++) {
            const x=col*.20+(row%2)*.10;
            ctx.moveTo(x,y);ctx.quadraticCurveTo(x+.1,y+.18,x+.20,y);
          }
          ctx.stroke();
        }
      }
      if (t.finish === 'glitter') {
        ctx.fillStyle='#efffff8a';
        for (let i=0; i<65; i++) {
          const px=Math.sin(i*123.7)*.49, py=Math.cos(i*51.3)*.49;
          ctx.fillRect(px,py,.014,.014);
        }
      }
      if (t.shape === 'ribbedBall' || t.shape === 'finial' || t.shape === 'ribbedStar') {
        ctx.lineWidth=.014; ctx.strokeStyle='#8191a2a0';
        for(let i=-5;i<=5;i++) {
          ctx.beginPath();ctx.moveTo(-.06,-.43);ctx.bezierCurveTo(i*.18,-.1,i*.14,.3,.08,.51);ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
  let measurement=null;
  let lastTime=0;
  function draw(time) {
    frame = 0;
    if(controls.autoRotate && host.clientWidth){
      controls.update(Math.min(.05,(time-lastTime)/1000));
      lastTime=time;
      invalidate();
    }
    if (!width || !height) return;
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    ceiling.visible = !measurement && ceilingGap > 0 && Math.abs(camera.getWorldDirection(v3()).y) < 0.96;
    const anchor = project(0,ceilingGap,0);
    ceilingLabel.style.display = ceiling.visible && anchor.z > -1 && anchor.z < 1 ? 'block' : 'none';
    ceilingLabel.style.left = anchor.x + 'px';
    ceilingLabel.style.top = anchor.y + 'px';
    ceilingLabel.style.transform = 'translate(-50%,calc(-100% - 4px))';
    if (renderer) renderer.render(scene,camera); else if (ctx) renderFallback();
    if(measurement){
      const {ruler}=measurement;
      // Use the visible silhouette for the ticks, but keep the physical height in the label.
      let top=Infinity,bottom=-Infinity,right=0;
      for(const item of items){
        const p=bodyPixels(item);
        top=Math.min(top,p.y-p.h/2);
        bottom=Math.max(bottom,p.y+p.h/2);
        right=Math.max(right,p.x+p.w/2);
      }
      ruler.hidden=top<0 || bottom>height || bottom-top<72 || Math.abs(camera.getWorldDirection(v3()).y)>.7;
      ruler.style.top=(top+host.offsetTop)+'px';
      ruler.style.height=(bottom-top)+'px';
      ruler.style.left=Math.min(host.parentElement.clientWidth-40,host.offsetLeft+right+Math.min(width*.14,72))+'px';
    }
    showMarker();
  }
  function invalidate() {if (!frame) frame = requestAnimationFrame(draw);}
  function resize() {
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = rect.width; height = rect.height;
    camera.aspect = width / height;
    if (renderer) renderer.setSize(width, height, false);
    else {
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    }
    if (items.length) reframe(); else camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  controls.addEventListener('change', invalidate);
  let down = null, pointers = new Set();
  function pointerDown(e) {
    pointers.add(e.pointerId);
    down = pointers.size === 1 && e.button === 0 ? {x:e.clientX,y:e.clientY,id:e.pointerId} : null;
    canvas.style.cursor = 'grabbing';
  }
  function pointerMove(e) {
    if (down && Math.hypot(e.clientX-down.x,e.clientY-down.y)>5) down=null;
  }
  function release(e) {
    pointers.delete(e.pointerId);
    canvas.style.cursor = pointers.size ? 'grabbing' : 'grab';
    if (!down || down.id !== e.pointerId || e.type !== 'pointerup') {down=null; return;}
    down=null;
    const rect = canvas.getBoundingClientRect(), x=e.clientX-rect.left, y=e.clientY-rect.top;
    const cast = new THREE.Raycaster();
    cast.setFromCamera(new THREE.Vector2(x/width*2-1,1-y/height*2),camera);
    scene.updateMatrixWorld(true);
    const hit = cast.intersectObjects(objects.children,true)[0];
    if(hit) onSelect(hit.object.userData.itemID);
  }
  canvas.addEventListener('pointerdown',pointerDown);
  canvas.addEventListener('pointermove',pointerMove);
  canvas.addEventListener('pointerup',release);
  canvas.addEventListener('pointercancel',release);
  return {
    update,
    light(a,b){
      key.color.setHex(a);
      rim.color.setHex(b);
      rim.intensity=3.6;
      invalidate();
    },
    spin(enabled){
      controls.autoRotate=enabled;
      controls.autoRotateSpeed=1.6;
      lastTime=performance.now();
      if(enabled)invalidate();
    },
    sample(active){
      board.visible=edge.visible=!active;
      controls.enableZoom=!active;
      canvas.setAttribute('aria-label',active?tr('Предпросмотр украшения в 3D'):editorLabel);
    },
    measure(next){
      measurement=next;
      gleams.clear();
      if(next)for(const item of items)if(item.id%7===1||item.id===2||item.id===27)glint(item);
      canvas.setAttribute('aria-label',next ? tr('Подвесная ёлка. Высота ')+next.ruler.textContent+tr('. Модель можно вращать.') : editorLabel);
      controls.enableZoom=!next;
      board.visible=edge.visible=!next;
      controls.minPolarAngle=next ? 1.24 : .008;
      controls.maxPolarAngle=next ? 1.78 : Math.PI*.83;
      invalidate();
    },
    reset() {view='perspective';reframe(true);},
    setView(next) {view=next;reframe(true);},
    zoom(factor) {
      if (!(factor>0)) return;
      const axis=camera.position.clone().sub(controls.target);
      axis.setLength(clamp(axis.length()/factor,controls.minDistance,controls.maxDistance));
      camera.position.copy(controls.target).add(axis);
      controls.update(); invalidate();
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect(); controls.dispose(); disposeLines(threads);
      for(const g of shapes.values()) g.dispose();
      for(const m of materials.values()) m.dispose();
      for(const x of [metal,cap,loop,ribbon,glitter,sparkGeometry,sparkMaterial,outline,edgeMaterial,ceilingGeometry,ceilingMaterial,grid.geometry,grid.material,board.geometry,board.material]) x.dispose();
      gleamMap.dispose();gleamMat.dispose();
      env?.dispose(); renderer?.dispose();
      canvas.remove(); marker.remove(); ceilingLabel.remove();
    }
  };
}
