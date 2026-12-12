import {
    Box3, BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Material,
    Mesh, MeshStandardMaterial, Object3D, OrthographicCamera, Quaternion, Scene, SkinnedMesh,
    SphereGeometry, Texture, Vector3, WebGLRenderer
} from 'three';
import { createMeshoptGLTFLoader } from '../meshopt-gltf-loader.js';
import { HAND_PROP_SPECS, PROP_REFERENCE_CHARACTER_HEIGHT } from '../props.js';

const SIZE = 192;
const S = SIZE / 128;
const directions = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 };
export type SpriteDirection = keyof typeof directions;
export type SpriteFrames = Record<SpriteDirection, HTMLCanvasElement>;
const cache = new Map<string, Promise<SpriteFrames>>();
let renderer: WebGLRenderer | undefined;

function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('無法建立精靈圖畫布。');
    return { canvas, ctx };
}

function bakeFrame(source: HTMLCanvasElement, mask: ReturnType<typeof surface>) {
    const { canvas, ctx } = surface();
    const shadow = ctx.createRadialGradient(0, 0, .1, 0, 0, 1);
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
    mask.ctx.fillStyle = '#302522';
    mask.ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        ctx.drawImage(mask.canvas, Math.cos(angle) * 1.75 * S, Math.sin(angle) * 1.75 * S);
    }
    ctx.drawImage(source, 0, 0);
    return canvas;
}

function disposeModel(model: Object3D) {
    const materials = new Set<Material>();
    const geometries = new Set<Mesh['geometry']>();
    const textures = new Set<Texture>();
    const images = new Set<ImageBitmap>();
    model.traverse(node => {
        if (!(node instanceof Mesh)) return;
        geometries.add(node.geometry);
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
        if (node instanceof SkinnedMesh) node.skeleton.dispose();
    });
    for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
        material.dispose();
    }
    for (const geometry of geometries) geometry.dispose();
    for (const texture of textures) {
        if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) images.add(texture.image);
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
    const extent = Math.max(1.58, radius * 1.22, 1 + radius * .78);
    const scene = new Scene();
    scene.add(pivot, new HemisphereLight(0xfff0d9, 0x675749, 2.1));
    const sun = new DirectionalLight(0xffdfad, 2.7);
    sun.position.set(-4, 7, 5);
    scene.add(sun);
    const camera = new OrthographicCamera(-extent, extent, extent, -extent, .01, 30);
    const pitch = 50 * Math.PI / 180;
    camera.position.set(0, 1 + 8 * Math.sin(pitch), 8 * Math.cos(pitch));
    camera.lookAt(0, 1, 0);
    const offscreen = renderer ??= new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    offscreen.setSize(SIZE, SIZE, false);
    offscreen.setClearColor(new Color(0), 0);
    const mask = surface();
    const frame = (direction: SpriteDirection) => {
        pivot.rotation.y = directions[direction];
        offscreen.render(scene, camera);
        return bakeFrame(offscreen.domElement, mask);
    };
    return { down: frame('down'), right: frame('right'), up: frame('up'), left: frame('left') };
}

function collectBones(model: Object3D): Record<string, Object3D> {
    const bones: Record<string, Object3D> = {};
    model.traverse(node => {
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

    await Promise.all(props.slice(0, 2).map(async (propName, idx) => {
        if (!propName) return;
        const hand = bones[`Hand.${hands[idx]}`];
        if (!hand) return;
        try {
            const propScene = (await loader.loadAsync(`${propBaseUrl}${propName}.glb`)).scene;
            const propBounds = new Box3().setFromObject(propScene);
            const propSize = propBounds.getSize(new Vector3());
            const maxDim = Math.max(propSize.x, propSize.y, propSize.z) || 1;
            const spec = (HAND_PROP_SPECS as Record<string, {
                size?: number; grip?: number[]; staffTilt?: number;
                pitch?: number; yaw?: number; roll?: number;
            }>)[propName];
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
            console.warn(`無法載入戰役道具 ${propName}.glb`, error);
        }
    }));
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
    const cacheKey = (Array.isArray(source) ? source.join('|') : source) + (props?.length ? `#${props.join(',')}` : '') + '#v2';
    const existing = cache.get(cacheKey);
    if (existing) return existing;
    const pending = (async () => {
        let model: Object3D;
        try {
            if (Array.isArray(source)) {
                const loader = createMeshoptGLTFLoader();
                const scenes = await Promise.all(source.map(url => loader.loadAsync(url).then(gltf => gltf.scene)));
                const group = new Group();
                const offsets: [number, number, number][] = [[.25, 0, .24], [-.31, 0, -.19]];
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

export function bakePrimitiveToSprites(cacheKey: string, factory: () => Object3D): Promise<SpriteFrames> {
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
    figure.add(piece(new CylinderGeometry(.035, .035, 1.42, 6), 0x8c653e, .42, .71, .1));
    return figure;
}

function piece(geometry: Mesh['geometry'], color: number, x: number, y: number, z: number) {
    const node = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: .88 }));
    node.position.set(x, y, z);
    return node;
}

function makeFigure(color: number, skin = 0xb88761) {
    const group = new Group();
    // Legs & sandals
    for (const x of [-.11, .11]) {
        group.add(
            piece(new CylinderGeometry(.085, .075, .42, 8), skin, x, .22, 0),
            piece(new BoxGeometry(.13, .06, .2), 0x4b382c, x, .03, .03)
        );
    }
    // Torso & belt
    group.add(
        piece(new CylinderGeometry(.21, .28, .68, 10), color, 0, .74, 0),
        piece(new CylinderGeometry(.23, .23, .09, 10), 0xa18a6b, 0, .66, .01),
        // I-pose arms at sides
        piece(new CylinderGeometry(.065, .055, .48, 8), skin, -.28, .76, .02),
        piece(new CylinderGeometry(.065, .055, .48, 8), skin, .28, .76, .02),
        // Head & standardized face (eyes, brow, nose)
        piece(new SphereGeometry(.21, 12, 10), skin, 0, 1.24, .02),
        piece(new BoxGeometry(.05, .035, .03), 0x2a201b, -.075, 1.26, .21),
        piece(new BoxGeometry(.05, .035, .03), 0x2a201b, .075, 1.26, .21),
        piece(new BoxGeometry(.18, .025, .03), 0x3b2c23, 0, 1.30, .21),
        piece(new BoxGeometry(.045, .07, .05), 0xa67450, 0, 1.22, .22),
        // Hair/headband base
        piece(new CylinderGeometry(.19, .23, .12, 10), 0xd5bd90, 0, 1.38, .01)
    );
    return group;
}

export function makeCivilianPrimitive() {
    const group = new Group();
    const front = makeFigure(0x59778c);
    const rear = makeFigure(0x9a794f);
    front.position.set(.25, 0, .24);
    rear.position.set(-.31, 0, -.19);
    group.add(front, rear);
    return group;
}

export function makeAaronPrimitive() {
    const figure = makeFigure(0x706448);
    figure.add(piece(new CylinderGeometry(.035, .035, 1.35, 6), 0x9b7545, .36, .68, .06));
    return figure;
}

export function makeMiriamPrimitive() {
    const figure = makeFigure(0x87515b);
    figure.add(piece(new SphereGeometry(.28, 10, 8), 0x49343a, 0, 1.24, -.07));
    return figure;
}

export function makeEgyptianFootPrimitive() {
    const figure = makeFigure(0x963f34, 0xb07c54);
    figure.add(
        // Gold collar & nemes headdress
        piece(new CylinderGeometry(.23, .26, .08, 10), 0xd6b05c, 0, 1.04, .01),
        piece(new CylinderGeometry(.16, .25, .24, 10), 0x2f3b52, 0, 1.40, -.02),
        piece(new BoxGeometry(.36, .05, .24), 0xd6b05c, 0, 1.34, .02),
        // Shield on left arm & spear in right hand
        piece(new BoxGeometry(.32, .52, .08), 0x8c704a, -.36, .74, .12),
        piece(new BoxGeometry(.22, .38, .09), 0xd6b05c, -.36, .74, .13),
        piece(new CylinderGeometry(.032, .032, 1.56, 8), 0xb79761, .36, .84, .06),
        piece(new CylinderGeometry(.01, .06, .18, 6), 0xd9dde2, .36, 1.66, .06)
    );
    return figure;
}

export function makeChariotPrimitive() {
    const group = new Group();
    const rider = makeFigure(0xa64b3a, 0xb07c54);
    rider.add(
        piece(new CylinderGeometry(.23, .26, .08, 10), 0xd6b05c, 0, 1.04, .01),
        piece(new CylinderGeometry(.16, .24, .22, 10), 0x2f3b52, 0, 1.40, -.02),
        piece(new CylinderGeometry(.03, .03, 1.45, 8), 0xb79761, .34, .82, .06)
    );
    rider.position.set(0, .34, -.38);
    group.add(
        rider,
        piece(new BoxGeometry(.92, .36, .66), 0x9a5d3d, 0, .42, -.43),
        piece(new BoxGeometry(.96, .07, .70), 0xd6b05c, 0, .61, -.43),
        // Chariot pole
        piece(new BoxGeometry(.08, .08, 1.15), 0x7b4c30, 0, .34, .15)
    );
    for (const x of [-.50, .50]) {
        const wheel = piece(new CylinderGeometry(.32, .32, .11, 14), 0x40302a, x, .32, -.42);
        wheel.rotation.z = Math.PI / 2;
        const hub = piece(new CylinderGeometry(.11, .11, .14, 10), 0xc2a875, x, .32, -.42);
        hub.rotation.z = Math.PI / 2;
        group.add(wheel, hub);
    }
    const horse = piece(new SphereGeometry(.38, 12, 10), 0x79533d, 0, .66, .55);
    horse.scale.set(.68, .78, 1.52);
    group.add(
        horse,
        piece(new BoxGeometry(.22, .48, .24), 0x79533d, 0, .94, .84),
        piece(new BoxGeometry(.22, .22, .38), 0x896047, 0, 1.18, 1.00),
        // Mane & tail
        piece(new BoxGeometry(.08, .38, .12), 0x2d211b, 0, 1.02, .74),
        piece(new CylinderGeometry(.05, .02, .42, 6), 0x2d211b, 0, .58, .02)
    );
    for (const x of [-.15, .15]) for (const z of [.35, .77]) {
        group.add(piece(new CylinderGeometry(.055, .045, .56, 8), 0x684733, x, .28, z));
    }
    return group;
}

export function releaseSpriteBakerRenderer() {
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = undefined;
}
