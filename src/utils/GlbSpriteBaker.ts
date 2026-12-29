import {
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  Quaternion,
  Scene,
  SkinnedMesh,
  SphereGeometry,
  Texture,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createMeshoptGLTFLoader } from '../meshopt-gltf-loader.js';
import { HAND_PROP_SPECS, PROP_REFERENCE_CHARACTER_HEIGHT } from '../props.js';

const SIZE = 144;
const S = SIZE / 128;
const directions = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 };
export type SpriteDirection = keyof typeof directions;
export type SpriteAnimation = 'idle' | 'walk';
export type SpriteFrames = Record<SpriteDirection, HTMLCanvasElement> & {
  animations?: Record<SpriteAnimation, Record<SpriteDirection, HTMLCanvasElement[]>>;
};
const cache = new Map<string, Promise<SpriteFrames>>();
let renderer: WebGLRenderer | undefined;
const ANIMATION_FRAMES = 8;

function surface() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('無法建立精靈圖畫布。');
  return { canvas, ctx };
}

function bakeFrame(source: HTMLCanvasElement, mask: ReturnType<typeof surface>) {
  const { canvas, ctx } = surface();
  const shadow = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  shadow.addColorStop(0, '#19171690');
  shadow.addColorStop(1, '#19171600');
  ctx.save();
  ctx.translate(64 * S, 98 * S);
  ctx.scale(28 * S, 9 * S);
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();

  mask.ctx.globalCompositeOperation = 'source-over';
  mask.ctx.clearRect(0, 0, SIZE, SIZE);
  mask.ctx.drawImage(source, 0, 0);
  mask.ctx.globalCompositeOperation = 'source-in';
  mask.ctx.fillStyle = '#1e1612';
  mask.ctx.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    ctx.drawImage(mask.canvas, Math.cos(angle) * 2.1 * S, Math.sin(angle) * 2.1 * S);
  }
  ctx.filter = 'saturate(1.14) contrast(1.06)';
  ctx.drawImage(source, 0, 0);
  ctx.filter = 'none';
  return canvas;
}

function disposeModel(model: Object3D) {
  const materials = new Set<Material>();
  const geometries = new Set<Mesh['geometry']>();
  const textures = new Set<Texture>();
  const images = new Set<ImageBitmap>();
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material])
      materials.add(material);
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap)
      images.add(texture.image);
    texture.dispose();
  }
  for (const image of images) image.close();
}

function renderModel(model: Object3D): SpriteFrames {
  const bounds = new Box3().setFromObject(model);
  const size = bounds.getSize(new Vector3());
  if (!Number.isFinite(size.y) || size.y <= 0) throw new Error('模型沒有有效的立體範圍。');
  const center = bounds.getCenter(new Vector3());
  const pivot = new Group();
  const translated = new Group();
  translated.position.set(-center.x, -bounds.min.y, -center.z);
  translated.add(model);
  pivot.add(translated);
  pivot.scale.setScalar(2 / size.y);
  const radius = Math.hypot(size.x, size.z) / size.y;
  const extent = Math.max(1.58, radius * 1.22, 1 + radius * 0.78);
  const scene = new Scene();
  scene.add(pivot, new HemisphereLight(0xfff0d9, 0x675749, 2.1));
  const sun = new DirectionalLight(0xffdfad, 2.7);
  sun.position.set(-4, 7, 5);
  const rim = new DirectionalLight(0xc9dcf4, 1.15);
  rim.position.set(4, 4, -5);
  scene.add(sun, rim);
  const camera = new OrthographicCamera(-extent, extent, extent, -extent, 0.01, 30);
  const pitch = (50 * Math.PI) / 180;
  camera.position.set(0, 1 + 8 * Math.sin(pitch), 8 * Math.cos(pitch));
  camera.lookAt(0, 1, 0);
  const offscreen = (renderer ??= new WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  }));
  offscreen.setSize(SIZE, SIZE, false);
  offscreen.setClearColor(new Color(0), 0);
  const mask = surface();
  const frame = (direction: SpriteDirection) => {
    pivot.rotation.y = directions[direction];
    offscreen.render(scene, camera);
    return bakeFrame(offscreen.domElement, mask);
  };
  const poseBones: Record<string, Object3D[]> = {};
  const animatedBoneNames = [
    'UpperLeg.L',
    'UpperLeg.R',
    'LowerLeg.L',
    'LowerLeg.R',
    'UpperArm.L',
    'UpperArm.R',
    'LowerArm.L',
    'LowerArm.R',
    'Chest',
    'Hips',
  ];
  model.traverse((node) => {
    if (animatedBoneNames.includes(node.name)) (poseBones[node.name] ??= []).push(node);
  });
  if (!Object.keys(poseBones).length) {
    return {
      down: frame('down'),
      right: frame('right'),
      up: frame('up'),
      left: frame('left'),
    };
  }
  const restPose = new Map(
    Object.values(poseBones)
      .flat()
      .map((bone) => [
        bone,
        { quaternion: bone.quaternion.clone(), position: bone.position.clone() },
      ])
  );
  const animatePose = (kind: SpriteAnimation, phase: number) => {
    for (const [bone, rest] of restPose) {
      bone.quaternion.copy(rest.quaternion);
      bone.position.copy(rest.position);
    }
    if (kind === 'idle') {
      const breath = Math.sin(phase) * 0.012;
      for (const chest of poseBones.Chest ?? []) chest.rotation.x += breath;
      for (const hips of poseBones.Hips ?? []) hips.position.y += Math.sin(phase * 2) * 0.012;
      return;
    }
    const stride = Math.sin(phase);
    for (const side of ['L', 'R'] as const) {
      const sign = side === 'L' ? 1 : -1;
      for (const bone of poseBones[`UpperLeg.${side}`] ?? [])
        bone.rotation.x += stride * sign * 0.34;
      for (const bone of poseBones[`LowerLeg.${side}`] ?? [])
        bone.rotation.x += Math.max(0, -stride * sign) * 0.48;
      for (const bone of poseBones[`UpperArm.${side}`] ?? [])
        bone.rotation.x -= stride * sign * 0.2;
      for (const bone of poseBones[`LowerArm.${side}`] ?? [])
        bone.rotation.x -= Math.max(0, stride * sign) * 0.12;
    }
    for (const chest of poseBones.Chest ?? []) chest.rotation.z += Math.sin(phase * 2) * 0.025;
    for (const hips of poseBones.Hips ?? [])
      hips.position.y += Math.max(0, Math.cos(phase * 2)) * 0.035;
  };
  const directionsToAnimate: SpriteDirection[] = ['down', 'right', 'up', 'left'];
  const animations = {
    idle: {} as Record<SpriteDirection, HTMLCanvasElement[]>,
    walk: {} as Record<SpriteDirection, HTMLCanvasElement[]>,
  };
  for (const direction of directionsToAnimate) {
    animations.idle[direction] = [];
    animations.walk[direction] = [];
    pivot.rotation.y = directions[direction];
    for (let i = 0; i < ANIMATION_FRAMES; i++) {
      const phase = (i / ANIMATION_FRAMES) * Math.PI * 2;
      animatePose('idle', phase);
      offscreen.render(scene, camera);
      animations.idle[direction].push(bakeFrame(offscreen.domElement, mask));
      animatePose('walk', phase);
      offscreen.render(scene, camera);
      animations.walk[direction].push(bakeFrame(offscreen.domElement, mask));
    }
  }
  const staticFrames = {
    down: animations.idle.down[0],
    right: animations.idle.right[0],
    up: animations.idle.up[0],
    left: animations.idle.left[0],
  };
  return { ...staticFrames, animations };
}

function collectBones(model: Object3D): Record<string, Object3D> {
  const bones: Record<string, Object3D> = {};
  model.traverse((node) => {
    if (!node.name) return;
    bones[node.name] = node;
    const dotted = node.name.replace(
      /(UpperArm|LowerArm|UpperLeg|LowerLeg|Hand|Foot|Shoulder|Toes)(L|R)$/,
      '$1.$2'
    );
    if (dotted !== node.name && !bones[dotted]) {
      bones[dotted] = node;
    }
  });
  return bones;
}

function applyIPose(model: Object3D) {
  const bones = collectBones(model);
  if (!bones['UpperArm.L'] || !bones['UpperArm.R']) {
    console.warn(`找不到手臂骨骼以套用 I-pose：${model.name || 'unnamed'}`);
  }
  model.updateMatrixWorld(true);
  const v1 = new Vector3();
  const v2 = new Vector3();
  const parentWorldQ = new Quaternion();
  const qDelta = new Quaternion();

  for (const side of ['L', 'R'] as const) {
    const upper = bones[`UpperArm.${side}`];
    const lower = bones[`LowerArm.${side}`];
    const hand = bones[`Hand.${side}`];
    if (upper && lower && upper.parent) {
      upper.getWorldPosition(v1);
      lower.getWorldPosition(v2);
      const dir = v2.sub(v1).normalize();
      const targetDir = new Vector3(side === 'L' ? 0.14 : -0.14, -1, 0.06).normalize();
      if (dir.lengthSq() > 0.001) {
        qDelta.setFromUnitVectors(dir, targetDir);
        upper.parent.getWorldQuaternion(parentWorldQ);
        const localDelta = parentWorldQ.clone().invert().multiply(qDelta).multiply(parentWorldQ);
        upper.quaternion.premultiply(localDelta);
        upper.updateMatrixWorld(true);
      }
    }
    if (lower && hand && lower.parent) {
      lower.getWorldPosition(v1);
      hand.getWorldPosition(v2);
      const dir = v2.sub(v1).normalize();
      const targetDir = new Vector3(side === 'L' ? 0.08 : -0.08, -0.96, 0.25).normalize();
      if (dir.lengthSq() > 0.001) {
        qDelta.setFromUnitVectors(dir, targetDir);
        lower.parent.getWorldQuaternion(parentWorldQ);
        const localDelta = parentWorldQ.clone().invert().multiply(qDelta).multiply(parentWorldQ);
        lower.quaternion.premultiply(localDelta);
        lower.updateMatrixWorld(true);
      }
    }
  }
}

async function attachProps(model: Object3D, props: string[], propBaseUrl: string) {
  if (!props.length) return;
  const bones = collectBones(model);
  const bounds = new Box3().setFromObject(model);
  const charHeight = bounds.getSize(new Vector3()).y || 1;
  const loader = createMeshoptGLTFLoader();
  const hands: ('R' | 'L')[] = ['R', 'L'];

  await Promise.all(
    props.slice(0, 2).map(async (propName, idx) => {
      if (!propName) return;
      const hand = bones[`Hand.${hands[idx]}`];
      if (!hand) return;
      try {
        const propScene = (await loader.loadAsync(`${propBaseUrl}${propName}.glb`)).scene;
        const propBounds = new Box3().setFromObject(propScene);
        const propSize = propBounds.getSize(new Vector3());
        const maxDim = Math.max(propSize.x, propSize.y, propSize.z) || 1;
        const spec = (
          HAND_PROP_SPECS as Record<
            string,
            {
              size?: number;
              grip?: number[];
              staffTilt?: number;
              pitch?: number;
              yaw?: number;
              roll?: number;
            }
          >
        )[propName];
        const targetSize = ((spec?.size ?? 1.0) / PROP_REFERENCE_CHARACTER_HEIGHT) * charHeight;
        const scale = targetSize / maxDim;
        const propCenter = propBounds.getCenter(new Vector3());
        const grip = spec?.grip ?? [0, 0, 0];
        const gripPoint = new Vector3(
          propCenter.x + grip[0] * propSize.x,
          propCenter.y + grip[1] * propSize.y,
          propCenter.z + grip[2] * propSize.z
        );
        const wrapper = new Group();
        propScene.position.set(-gripPoint.x, -gripPoint.y, -gripPoint.z);
        wrapper.add(propScene);
        wrapper.scale.setScalar(scale);
        // Convert world-space upright orientation into the hand bone's local space
        hand.updateMatrixWorld(true);
        const handWorldQ = hand.getWorldQuaternion(new Quaternion());
        wrapper.quaternion.copy(handWorldQ).invert();
        if (propName !== 'staff') {
          if (spec?.staffTilt) wrapper.rotateX(spec.staffTilt);
          if (spec?.pitch) wrapper.rotateX(spec.pitch);
          if (spec?.yaw) wrapper.rotateY(spec.yaw);
          if (spec?.roll) wrapper.rotateZ(spec.roll);
        }
        hand.add(wrapper);
      } catch (error) {
        // 道具 GLB 缺席時以程式生成簡化道具（手杖／法版／香爐／鈴鼓）
        const mat = (color: number) => new MeshStandardMaterial({ color, roughness: 0.8 });
        const prop = new Group();
        if (propName === 'staff') {
          const rod = new Mesh(new CylinderGeometry(0.03, 0.04, 1.6, 8), mat(0x8a5a34));
          rod.position.y = 0.8;
          prop.add(rod);
        } else if (propName === 'tablets') {
          for (const dx of [-0.16, 0.16]) {
            const slab = new Mesh(new BoxGeometry(0.3, 0.42, 0.07), mat(0x9a8f7d));
            slab.position.set(dx, 0.21, 0);
            prop.add(slab);
          }
        } else if (propName === 'censer') {
          const bowl = new Mesh(new CylinderGeometry(0.16, 0.09, 0.14, 10), mat(0xc9a227));
          bowl.position.y = 0.1;
          prop.add(bowl);
          const chain = new Mesh(new CylinderGeometry(0.015, 0.015, 0.3, 6), mat(0x8a6a1a));
          chain.position.y = 0.3;
          prop.add(chain);
        } else if (propName === 'tambourine') {
          const ring = new Mesh(new TorusGeometry(0.17, 0.035, 8, 20), mat(0xb5763a));
          ring.position.y = 0.17;
          prop.add(ring);
        }
        if (prop.children.length) {
          const spec = (HAND_PROP_SPECS as Record<string, { size?: number }>)[propName];
          const targetSize = ((spec?.size ?? 1.0) / PROP_REFERENCE_CHARACTER_HEIGHT) * charHeight;
          prop.scale.setScalar(targetSize);
          hand.updateMatrixWorld(true);
          prop.quaternion.copy(hand.getWorldQuaternion(new Quaternion())).invert();
          hand.add(prop);
        } else console.warn(`無法載入戰役道具 ${propName}.glb`, error);
      }
    })
  );
}

function normalizeFormationMember(member: Object3D) {
  applyIPose(member);
  const bounds = new Box3().setFromObject(member);
  const size = bounds.getSize(new Vector3());
  if (!Number.isFinite(size.y) || size.y <= 0) throw new Error('模型沒有有效的立體範圍。');
  const center = bounds.getCenter(new Vector3());
  const wrapper = new Group();
  const translated = new Group();
  translated.position.set(-center.x, -bounds.min.y, -center.z);
  translated.add(member);
  wrapper.add(translated);
  wrapper.scale.setScalar(1.35 / size.y);
  return wrapper;
}

export function bakeModelToSprites(
  source: string | string[],
  fallback: () => Object3D = defaultPrimitive,
  props?: string[],
  propBaseUrl = ''
): Promise<SpriteFrames> {
  const cacheKey =
    (Array.isArray(source) ? source.join('|') : source) +
    (props?.length ? `#${props.join(',')}` : '') +
    '#v2';
  const existing = cache.get(cacheKey);
  if (existing) return existing;
  const pending = (async () => {
    let model: Object3D;
    try {
      if (Array.isArray(source)) {
        const loader = createMeshoptGLTFLoader();
        const scenes = await Promise.all(
          source.map((url) => loader.loadAsync(url).then((gltf) => gltf.scene))
        );
        const group = new Group();
        const offsets: [number, number, number][] = [
          [0.25, 0, 0.24],
          [-0.31, 0, -0.19],
        ];
        scenes.forEach((scene, index) => {
          const member = normalizeFormationMember(scene);
          const [x, y, z] = offsets[index] ?? [0, 0, 0];
          member.position.set(x, y, z);
          group.add(member);
        });
        model = group;
      } else {
        model = (await createMeshoptGLTFLoader().loadAsync(source)).scene;
        applyIPose(model);
        if (props?.length && propBaseUrl) {
          await attachProps(model, props, propBaseUrl);
        }
      }
    } catch (error) {
      console.warn(`無法載入戰役模型 ${cacheKey}，改用簡化模型。`, error);
      model = fallback();
    }
    try {
      return renderModel(model);
    } finally {
      disposeModel(model);
    }
  })();
  cache.set(cacheKey, pending);
  void pending.catch(() => cache.delete(cacheKey));
  return pending;
}

export function bakePrimitiveToSprites(
  cacheKey: string,
  factory: () => Object3D
): Promise<SpriteFrames> {
  const existing = cache.get(cacheKey);
  if (existing) return existing;
  const pending = (async () => {
    const model = factory();
    try {
      return renderModel(model);
    } finally {
      disposeModel(model);
    }
  })();
  cache.set(cacheKey, pending);
  void pending.catch(() => cache.delete(cacheKey));
  return pending;
}

function defaultPrimitive() {
  const figure = makeFigure(0x527087);
  figure.add(piece(new CylinderGeometry(0.035, 0.035, 1.42, 6), 0x8c653e, 0.42, 0.71, 0.1));
  return figure;
}

function piece(geometry: Mesh['geometry'], color: number, x: number, y: number, z: number) {
  const node = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.88 }));
  node.position.set(x, y, z);
  return node;
}

function makeFigure(color: number, skin = 0xb88761) {
  const group = new Group();
  // Legs & sandals
  for (const x of [-0.11, 0.11]) {
    group.add(
      piece(new CylinderGeometry(0.085, 0.075, 0.42, 8), skin, x, 0.22, 0),
      piece(new BoxGeometry(0.13, 0.06, 0.2), 0x4b382c, x, 0.03, 0.03)
    );
  }
  // Torso & belt
  group.add(
    piece(new CylinderGeometry(0.21, 0.28, 0.68, 10), color, 0, 0.74, 0),
    piece(new CylinderGeometry(0.23, 0.23, 0.09, 10), 0xa18a6b, 0, 0.66, 0.01),
    // I-pose arms at sides
    piece(new CylinderGeometry(0.065, 0.055, 0.48, 8), skin, -0.28, 0.76, 0.02),
    piece(new CylinderGeometry(0.065, 0.055, 0.48, 8), skin, 0.28, 0.76, 0.02),
    // Head & standardized face (eyes, brow, nose)
    piece(new SphereGeometry(0.21, 12, 10), skin, 0, 1.24, 0.02),
    piece(new BoxGeometry(0.05, 0.035, 0.03), 0x2a201b, -0.075, 1.26, 0.21),
    piece(new BoxGeometry(0.05, 0.035, 0.03), 0x2a201b, 0.075, 1.26, 0.21),
    piece(new BoxGeometry(0.18, 0.025, 0.03), 0x3b2c23, 0, 1.3, 0.21),
    piece(new BoxGeometry(0.045, 0.07, 0.05), 0xa67450, 0, 1.22, 0.22),
    // Hair/headband base
    piece(new CylinderGeometry(0.19, 0.23, 0.12, 10), 0xd5bd90, 0, 1.38, 0.01)
  );
  return group;
}

export function makeCivilianPrimitive() {
  const group = new Group();
  const front = makeFigure(0x59778c);
  const rear = makeFigure(0x9a794f);
  front.position.set(0.25, 0, 0.24);
  rear.position.set(-0.31, 0, -0.19);
  group.add(front, rear);
  return group;
}

export function makeAaronPrimitive() {
  const figure = makeFigure(0x706448);
  figure.add(piece(new CylinderGeometry(0.035, 0.035, 1.35, 6), 0x9b7545, 0.36, 0.68, 0.06));
  return figure;
}

export function makeMiriamPrimitive() {
  const figure = makeFigure(0x87515b);
  figure.add(piece(new SphereGeometry(0.28, 10, 8), 0x49343a, 0, 1.24, -0.07));
  return figure;
}

export function makeEgyptianFootPrimitive() {
  const figure = makeFigure(0x963f34, 0xb07c54);
  figure.add(
    // Gold collar & nemes headdress
    piece(new CylinderGeometry(0.23, 0.26, 0.08, 10), 0xd6b05c, 0, 1.04, 0.01),
    piece(new CylinderGeometry(0.16, 0.25, 0.24, 10), 0x2f3b52, 0, 1.4, -0.02),
    piece(new BoxGeometry(0.36, 0.05, 0.24), 0xd6b05c, 0, 1.34, 0.02),
    // Shield on left arm & spear in right hand
    piece(new BoxGeometry(0.32, 0.52, 0.08), 0x8c704a, -0.36, 0.74, 0.12),
    piece(new BoxGeometry(0.22, 0.38, 0.09), 0xd6b05c, -0.36, 0.74, 0.13),
    piece(new CylinderGeometry(0.032, 0.032, 1.56, 8), 0xb79761, 0.36, 0.84, 0.06),
    piece(new CylinderGeometry(0.01, 0.06, 0.18, 6), 0xd9dde2, 0.36, 1.66, 0.06)
  );
  return figure;
}

export function makeChariotPrimitive() {
  const group = new Group();
  const rider = makeFigure(0xa64b3a, 0xb07c54);
  rider.add(
    piece(new CylinderGeometry(0.23, 0.26, 0.08, 10), 0xd6b05c, 0, 1.04, 0.01),
    piece(new CylinderGeometry(0.16, 0.24, 0.22, 10), 0x2f3b52, 0, 1.4, -0.02),
    piece(new CylinderGeometry(0.03, 0.03, 1.45, 8), 0xb79761, 0.34, 0.82, 0.06)
  );
  rider.position.set(0, 0.34, -0.38);
  group.add(
    rider,
    piece(new BoxGeometry(0.92, 0.36, 0.66), 0x9a5d3d, 0, 0.42, -0.43),
    piece(new BoxGeometry(0.96, 0.07, 0.7), 0xd6b05c, 0, 0.61, -0.43),
    // Chariot pole
    piece(new BoxGeometry(0.08, 0.08, 1.15), 0x7b4c30, 0, 0.34, 0.15)
  );
  for (const x of [-0.5, 0.5]) {
    const wheel = piece(new CylinderGeometry(0.32, 0.32, 0.11, 14), 0x40302a, x, 0.32, -0.42);
    wheel.rotation.z = Math.PI / 2;
    const hub = piece(new CylinderGeometry(0.11, 0.11, 0.14, 10), 0xc2a875, x, 0.32, -0.42);
    hub.rotation.z = Math.PI / 2;
    group.add(wheel, hub);
  }
  const horse = piece(new SphereGeometry(0.38, 12, 10), 0x79533d, 0, 0.66, 0.55);
  horse.scale.set(0.68, 0.78, 1.52);
  group.add(
    horse,
    piece(new BoxGeometry(0.22, 0.48, 0.24), 0x79533d, 0, 0.94, 0.84),
    piece(new BoxGeometry(0.22, 0.22, 0.38), 0x896047, 0, 1.18, 1.0),
    // Mane & tail
    piece(new BoxGeometry(0.08, 0.38, 0.12), 0x2d211b, 0, 1.02, 0.74),
    piece(new CylinderGeometry(0.05, 0.02, 0.42, 6), 0x2d211b, 0, 0.58, 0.02)
  );
  for (const x of [-0.15, 0.15])
    for (const z of [0.35, 0.77]) {
      group.add(piece(new CylinderGeometry(0.055, 0.045, 0.56, 8), 0x684733, x, 0.28, z));
    }
  return group;
}

export function releaseSpriteBakerRenderer() {
  renderer?.dispose();
  renderer?.forceContextLoss();
  renderer = undefined;
}
