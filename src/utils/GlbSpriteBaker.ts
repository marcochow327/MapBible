import {
    Box3, BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Material,
    Mesh, MeshStandardMaterial, Object3D, OrthographicCamera, Scene, SkinnedMesh, SphereGeometry,
    Texture, Vector3, WebGLRenderer
} from 'three';
import { createMeshoptGLTFLoader } from '../meshopt-gltf-loader.js';

const SIZE = 128;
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
    ctx.translate(64, 98);
    ctx.scale(28, 9);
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
        ctx.drawImage(mask.canvas, Math.cos(angle) * 1.75, Math.sin(angle) * 1.75);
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

export function bakeModelToSprites(url: string, fallback: () => Object3D = defaultPrimitive): Promise<SpriteFrames> {
    const existing = cache.get(url);
    if (existing) return existing;
    const pending = (async () => {
        let model: Object3D;
        try {
            model = (await createMeshoptGLTFLoader().loadAsync(url)).scene;
        } catch (error) {
            console.warn(`無法載入戰役模型 ${url}，改用簡化模型。`, error);
            model = fallback();
        }
        try {
            return renderModel(model);
        } finally {
            disposeModel(model);
        }
    })();
    cache.set(url, pending);
    void pending.catch(() => cache.delete(url));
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

function makeFigure(color: number) {
    const group = new Group();
    group.add(
        piece(new CylinderGeometry(.22, .36, .98, 7), color, 0, .62, 0),
        piece(new SphereGeometry(.21, 8, 6), 0xb88761, 0, 1.21, .03),
        piece(new CylinderGeometry(.18, .25, .13, 8), 0xd5bd90, 0, 1.35, .03),
        piece(new BoxGeometry(.48, .085, .27), 0xa18a6b, 0, .74, .05)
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
    figure.add(piece(new CylinderGeometry(.035, .035, 1.35, 6), 0x9b7545, .42, .68, .1));
    return figure;
}

export function makeMiriamPrimitive() {
    const figure = makeFigure(0x87515b);
    figure.add(piece(new SphereGeometry(.3, 8, 6), 0x49343a, 0, 1.22, -.08));
    return figure;
}

export function makeEgyptianFootPrimitive() {
    const figure = makeFigure(0x963f34);
    figure.add(piece(new BoxGeometry(.34, .48, .12), 0x8c704a, -.3, .7, .12),
        piece(new CylinderGeometry(.035, .035, 1.5, 6), 0xb79761, .38, .82, 0));
    return figure;
}

export function makeChariotPrimitive() {
    const group = new Group();
    const rider = makeFigure(0xa64b3a);
    rider.position.set(0, .36, -.38);
    group.add(rider, piece(new BoxGeometry(.9, .32, .66), 0x9a5d3d, 0, .4, -.43));
    for (const x of [-.48, .48]) {
        const wheel = piece(new CylinderGeometry(.31, .31, .12, 10), 0x40302a, x, .31, -.42);
        wheel.rotation.z = Math.PI / 2;
        const hub = piece(new CylinderGeometry(.10, .10, .14, 8), 0xc2a875, x, .31, -.42);
        hub.rotation.z = Math.PI / 2;
        group.add(wheel, hub);
    }
    const horse = piece(new SphereGeometry(.4, 9, 7), 0x79533d, 0, .65, .55);
    horse.scale.set(.69, .80, 1.55);
    group.add(horse, piece(new BoxGeometry(.22, .50, .23), 0x79533d, 0, .92, .82),
        piece(new BoxGeometry(.24, .23, .4), 0x896047, 0, 1.18, .98));
    for (const x of [-.15, .15]) for (const z of [.35, .77]) {
        group.add(piece(new BoxGeometry(.105, .55, .115), 0x684733, x, .3, z));
    }
    return group;
}

export function releaseSpriteBakerRenderer() {
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = undefined;
}
