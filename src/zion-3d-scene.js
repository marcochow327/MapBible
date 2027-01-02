import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createMeshoptGLTFLoader } from './meshopt-gltf-loader.js';
import {
    DEFAULT_PROP_HAND,
    HAND_PROP_SPECS,
    PROP_HANDS,
    PROP_REFERENCE_CHARACTER_HEIGHT
} from './props.js';
import { createCharacterHandRig } from './character-animation.js';

const ORIGIN_LAT = 31.7767;
const ORIGIN_LNG = 35.2345;
const METERS_PER_LAT = 111195;
const METERS_PER_LNG = 111195 * Math.cos((ORIGIN_LAT * Math.PI) / 180);
const WORLD_SCALE = 1 / 12; // 1 world unit = 12 meters -> 180 units = 2160m x 2160m
const TERRAIN_SIZE = 1200;
const TERRAIN_SEGMENTS = 96;
const CAMERA_FAR_PLANE = 2400;
const TERRAIN_SKIRT_SIZE = 12000;
const TERRAIN_SKIRT_SEGMENTS = 64;
const HORIZON_FOG_DENSITY = 0.0018;
const DESKTOP_CAMERA_MAX_DISTANCE = 135;
const MOBILE_CAMERA_MAX_DISTANCE = 300;
const CAMERA_MAX_DISTANCE = MOBILE_CAMERA_MAX_DISTANCE;
const CAMERA_MAX_POLAR_ANGLE = Math.PI * 0.36;
const CAMERA_PAN_TARGET_LIMIT = TERRAIN_SKIRT_SIZE / 2 - CAMERA_FAR_PLANE - CAMERA_MAX_DISTANCE - 100;
const TOUCH_BOTTOM_ROTATE_ZONE_HEIGHT_RATIO = 0.4;
const ZION_FOCUS_RELEASE_DISTANCE = 48;
const ZION_FOCUS_RELEASE_SPEED = 0.35;
const KIDRON_RIVER_Z_START = -88;
const KIDRON_RIVER_Z_END = 140;
const KIDRON_WATER_LEVEL_OFFSET = 0.72;
const KIDRON_WATER_VOLUME_DEPTH = 0.42;
const FACILITY_RIVER_CLEARANCE = 7;
const HOUSE_RIVER_CLEARANCE = 4;
const TREE_RIVER_CLEARANCE = 2.5;
const TERRAIN_PALETTE = {
    deepValley: new THREE.Color(0x698856),
    valley: new THREE.Color(0x88a468),
    slope: new THREE.Color(0xa6b67d),
    hillRock: new THREE.Color(0xd5c29e)
};
const LOCKED_FACILITY_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x7a7568, roughness: 0.92, metalness: 0.02 });
const LOCKED_FACILITY_POINTS_MATERIAL = new THREE.PointsMaterial({ color: 0x7a7568, size: 0.16 });
const UPGRADE_MARKER_STEM_GEOMETRY = new THREE.BoxGeometry(0.24, 0.9, 0.24);
const UPGRADE_MARKER_DOT_GEOMETRY = new THREE.SphereGeometry(0.2, 12, 10);
const UPGRADE_MARKER_MATERIAL = new THREE.MeshStandardMaterial({
    color: 0xffd21f,
    emissive: 0xffa900,
    emissiveIntensity: 0.65,
    roughness: 0.35,
    metalness: 0.08,
    toneMapped: false
});
const ELEMENT_BURST_GEOMETRY = new THREE.SphereGeometry(0.14, 6, 6);
let facilityGlowTexture = null;

const DEFAULT_CAMERA_POS = new THREE.Vector3(-130.382, 173.145, 209.100);
const DEFAULT_TARGET = new THREE.Vector3(-14.914, 8.796, -13.738);
const DESKTOP_DEFAULT_CAMERA_POS = new THREE.Vector3(8, 91, 93);
const DESKTOP_DEFAULT_TARGET = new THREE.Vector3(8, 6, -6);
const WORLD_UP = new THREE.Vector3(0, 1, 0);

export function getDefaultZionView(isDesktop = typeof window !== 'undefined' && window.innerWidth > 760) {
    const cameraPosition = isDesktop ? DESKTOP_DEFAULT_CAMERA_POS : DEFAULT_CAMERA_POS;
    const target = isDesktop ? DESKTOP_DEFAULT_TARGET : DEFAULT_TARGET;
    return {
        cameraPosition: cameraPosition.clone(),
        target: target.clone()
    };
}

export function getCameraMaxDistance(isDesktop = typeof window !== 'undefined' && window.innerWidth > 760) {
    return isDesktop ? DESKTOP_CAMERA_MAX_DISTANCE : MOBILE_CAMERA_MAX_DISTANCE;
}

export function getFigureFrontFocusPose(root) {
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, 1);
    forward.normalize();

    const target = new THREE.Vector3(root.position.x, root.position.y + 1.5, root.position.z);
    const cameraPosition = target.clone().addScaledVector(forward, 20);
    cameraPosition.y += 7;
    return { cameraPosition, target };
}

export function getZionTouchGestureAction(startY, canvasRect) {
    const rotateZoneTop = canvasRect.top +
        canvasRect.height * (1 - TOUCH_BOTTOM_ROTATE_ZONE_HEIGHT_RATIO);
    return startY >= rotateZoneTop ? 'rotate' : 'pan';
}

export function shouldReleaseZionFocus(distance, elapsedMs) {
    return distance >= ZION_FOCUS_RELEASE_DISTANCE &&
        distance / Math.max(elapsedMs, 1) >= ZION_FOCUS_RELEASE_SPEED;
}

function createCharacterSelectionMaterial(material) {
    if (!material?.isMeshStandardMaterial) return material;
    const highlightedMaterial = material.clone();
    const originalOnBeforeCompile = highlightedMaterial.onBeforeCompile;
    const originalProgramCacheKey = highlightedMaterial.customProgramCacheKey.bind(highlightedMaterial);
    highlightedMaterial.onBeforeCompile = function (shader, renderer) {
        originalOnBeforeCompile.call(this, shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <lights_fragment_maps>',
            `#include <lights_fragment_maps>
            float zionRimFacing = abs(dot(normalize(normal), normalize(vViewPosition)));
            float zionRimGlow = pow(1.0 - zionRimFacing, 2.0);
            totalEmissiveRadiance += vec3(1.0, 0.68, 0.06) * zionRimGlow * 2.2;`
        );
    };
    highlightedMaterial.customProgramCacheKey = () =>
        `${originalProgramCacheKey()}|zion-character-selection`;
    highlightedMaterial.needsUpdate = true;
    return highlightedMaterial;
}

function applyCharacterSelectionOutline(actor) {
    if (actor.selectionOriginalMaterials) return;
    const originalMaterials = new Map();
    const highlightedMaterials = new Map();
    const getHighlightedMaterial = material => {
        if (!material?.isMeshStandardMaterial) return material;
        if (!highlightedMaterials.has(material)) {
            highlightedMaterials.set(material, createCharacterSelectionMaterial(material));
        }
        return highlightedMaterials.get(material);
    };
    actor.rig.root.traverse(object => {
        if (!object.isMesh) return;
        const source = object.material;
        const highlighted = Array.isArray(source)
            ? source.map(getHighlightedMaterial)
            : getHighlightedMaterial(source);
        const unchanged = Array.isArray(source)
            ? highlighted.every((material, index) => material === source[index])
            : highlighted === source;
        if (unchanged) return;
        originalMaterials.set(object, source);
        object.material = highlighted;
    });
    actor.selectionOriginalMaterials = originalMaterials;
    actor.selectionOutlineMaterials = [...highlightedMaterials.values()];
}

function clearCharacterSelectionOutline(actor) {
    if (!actor.selectionOriginalMaterials) return;
    for (const [object, material] of actor.selectionOriginalMaterials) {
        object.material = material;
    }
    for (const material of actor.selectionOutlineMaterials || []) {
        material.dispose();
    }
    actor.selectionOriginalMaterials = null;
    actor.selectionOutlineMaterials = null;
}

export function getNextMurmurDelay(random = Math.random, focused = false) {
    return focused ? 2.5 + random() * 1.5 : 5 + random() * 2;
}

export function selectMurmurSpeakers(actors, random = Math.random, preferredActor = null) {
    const candidates = actors.filter(actor =>
        actor.bubbleEl && Array.isArray(actor.murmurs) && actor.murmurs.length > 0
    );
    const preferred = candidates.find(actor => actor === preferredActor);
    if (preferred) {
        const others = candidates.filter(actor => actor !== preferred);
        for (let index = others.length - 1; index > 0; index -= 1) {
            const swapIndex = Math.floor(random() * (index + 1));
            [others[index], others[swapIndex]] = [others[swapIndex], others[index]];
        }
        return [preferred, ...others.slice(0, 1)];
    }
    for (let index = candidates.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
    }
    return candidates.slice(0, 2);
}

const TEXTURE_PATHS = {
    limestone: {
        diff: '/asset/zion3d/textures/limestone_diff.jpg',
        nor: '/asset/zion3d/textures/limestone_nor.jpg',
        rough: '/asset/zion3d/textures/limestone_rough.jpg'
    },
    plaster: {
        diff: '/asset/zion3d/textures/plaster_diff.jpg',
        nor: '/asset/zion3d/textures/plaster_nor.jpg',
        rough: '/asset/zion3d/textures/plaster_rough.jpg'
    },
    terrain: {
        diff: '/asset/zion3d/textures/terrain_diff.jpg',
        nor: '/asset/zion3d/textures/terrain_nor.jpg',
        rough: '/asset/zion3d/textures/terrain_rough.jpg'
    },
    roof: {
        diff: '/asset/zion3d/textures/roof_diff.jpg',
        nor: '/asset/zion3d/textures/roof_nor.jpg',
        rough: '/asset/zion3d/textures/roof_rough.jpg'
    }
};

const CHARACTER_MODEL_PATHS = {
    aaron: '/asset/zion3d/characters/aaron.glb',
    abraham: '/asset/zion3d/characters/abraham.glb',
    adam: '/asset/zion3d/characters/adam.glb',
    daniel: '/asset/zion3d/characters/daniel.glb',
    david: '/asset/zion3d/characters/david.glb',
    deborah: '/asset/zion3d/characters/deborah.glb',
    elijah: '/asset/zion3d/characters/elijah.glb',
    elisha: '/asset/zion3d/characters/elisha.glb',
    esther: '/asset/zion3d/characters/esther.glb',
    eve: '/asset/zion3d/characters/eve.glb',
    ezekiel: '/asset/zion3d/characters/ezekiel.glb',
    ezra: '/asset/zion3d/characters/ezra.glb',
    gideon: '/asset/zion3d/characters/gideon.glb',
    isaac: '/asset/zion3d/characters/isaac.glb',
    isaiah: '/asset/zion3d/characters/isaiah.glb',
    jacob: '/asset/zion3d/characters/jacob.glb',
    jeremiah: '/asset/zion3d/characters/jeremiah.glb',
    job: '/asset/zion3d/characters/job.glb',
    john: '/asset/zion3d/characters/john.glb',
    john_baptist: '/asset/zion3d/characters/john_baptist.glb',
    jonah: '/asset/zion3d/characters/jonah.glb',
    joseph: '/asset/zion3d/characters/joseph.glb',
    joseph_carpenter: '/asset/zion3d/characters/joseph_carpenter.glb',
    joshua: '/asset/zion3d/characters/joshua.glb',
    luke: '/asset/zion3d/characters/luke.glb',
    mary: '/asset/zion3d/characters/mary.glb',
    mary_magdalene: '/asset/zion3d/characters/mary_magdalene.glb',
    matthew: '/asset/zion3d/characters/matthew.glb',
    miriam: '/asset/zion3d/characters/miriam.glb',
    moses: '/asset/zion3d/characters/moses.glb',
    nehemiah: '/asset/zion3d/characters/nehemiah.glb',
    noah: '/asset/zion3d/characters/noah.glb',
    paul: '/asset/zion3d/characters/paul.glb',
    peter: '/asset/zion3d/characters/peter.glb',
    ruth: '/asset/zion3d/characters/ruth.glb',
    samson: '/asset/zion3d/characters/samson.glb',
    samuel: '/asset/zion3d/characters/samuel.glb',
    sarah: '/asset/zion3d/characters/sarah.glb',
    solomon: '/asset/zion3d/characters/solomon.glb',
    timothy: '/asset/zion3d/characters/timothy.glb',
    villager_child: '/asset/zion3d/characters/villager_child.glb',
    villager_elder: '/asset/zion3d/characters/villager_elder.glb',
    villager_man: '/asset/zion3d/characters/villager_man.glb',
    villager_merchant: '/asset/zion3d/characters/villager_merchant.glb',
    villager_woman: '/asset/zion3d/characters/villager_woman.glb',
    cow: '/asset/zion3d/nature/cow.glb',
    donkey: '/asset/zion3d/nature/donkey.glb',
    dove: '/asset/zion3d/nature/dove.glb',
    sheep: '/asset/zion3d/nature/sheep.glb'
};

const VILLAGER_MODEL_KEYS = [
    'villager_man',
    'villager_woman',
    'villager_elder',
    'villager_child',
    'villager_merchant'
];

const NATURE_MODEL_PATHS = {
    olive_tree: '/asset/zion3d/nature/olive_tree.glb',
    olive_tree_2: '/asset/zion3d/nature/olive_tree_2.glb',
    cypress_tree: '/asset/zion3d/nature/cypress_tree.glb',
    palm_tree: '/asset/zion3d/nature/palm_tree.glb'
};

const PROP_MODEL_PATHS = {
    alabaster_jar: '/asset/zion3d/props/alabaster_jar.glb',
    balance: '/asset/zion3d/props/balance.glb',
    carpenter_mallet: '/asset/zion3d/props/carpenter_mallet.glb',
    censer: '/asset/zion3d/props/censer.glb',
    eden_fruit: '/asset/zion3d/props/eden_fruit.glb',
    flame: '/asset/zion3d/props/flame.glb',
    fish_net: '/asset/zion3d/props/fish_net.glb',
    harp: '/asset/zion3d/props/harp.glb',
    horn_oil: '/asset/zion3d/props/horn_oil.glb',
    keys: '/asset/zion3d/props/keys.glb',
    lamp: '/asset/zion3d/props/lamp.glb',
    medical_kit: '/asset/zion3d/props/medical_kit.glb',
    quill: '/asset/zion3d/props/quill.glb',
    scepter: '/asset/zion3d/props/scepter.glb',
    scroll: '/asset/zion3d/props/scroll.glb',
    sheaf: '/asset/zion3d/props/sheaf.glb',
    shield: '/asset/zion3d/props/shield.glb',
    sling: '/asset/zion3d/props/sling.glb',
    staff: '/asset/zion3d/props/staff.glb',
    star: '/asset/zion3d/props/star.glb',
    sword: '/asset/zion3d/props/sword.glb',
    tablets: '/asset/zion3d/props/tablets.glb',
    tambourine: '/asset/zion3d/props/tambourine.glb',
    trowel: '/asset/zion3d/props/trowel.glb',
    trumpet: '/asset/zion3d/props/trumpet.glb'
};

function getFigureProps(figure) {
    if (Array.isArray(figure?.props)) return figure.props;
    return figure?.prop
        ? [{ prop: figure.prop, hand: figure.propHand || DEFAULT_PROP_HAND }]
        : [];
}

const FIGURE_MODEL_MAP = {
    aaron: 'aaron',
    abraham: 'abraham',
    adam: 'adam',
    daniel: 'daniel',
    david: 'david',
    deborah: 'deborah',
    elijah: 'elijah',
    elisha: 'elisha',
    esther: 'esther',
    eve: 'eve',
    ezekiel: 'ezekiel',
    ezra: 'ezra',
    gideon: 'gideon',
    isaac: 'isaac',
    isaiah: 'isaiah',
    jacob: 'jacob',
    jeremiah: 'jeremiah',
    job: 'job',
    john: 'john',
    john_baptist: 'john_baptist',
    jonah: 'jonah',
    joseph: 'joseph',
    joseph_carpenter: 'joseph_carpenter',
    joshua: 'joshua',
    luke: 'luke',
    mary: 'mary',
    mary_magdalene: 'mary_magdalene',
    matthew: 'matthew',
    miriam: 'miriam',
    moses: 'moses',
    nehemiah: 'nehemiah',
    noah: 'noah',
    paul: 'paul',
    peter: 'peter',
    ruth: 'ruth',
    samson: 'samson',
    samuel: 'samuel',
    sarah: 'sarah',
    solomon: 'solomon',
    timothy: 'timothy'
};

const CUSTOM_GLB_FIGURES = new Set(Object.keys(FIGURE_MODEL_MAP));
const _animDeltaQuat = new THREE.Quaternion();
const _animDeltaQuat2 = new THREE.Quaternion();
const _tuckedShoulderDelta = new THREE.Quaternion();
const _tuckedElbowDelta = new THREE.Quaternion();
const TUCKED_CARRY_LIFT = { shoulderIn: 0.08, elbowBend: 0.21 };
const handPropCarryBasis = new THREE.Matrix4();
const handPropForward = new THREE.Vector3();
const handPropDown = new THREE.Vector3(0, -1, 0);
const handPropRight = new THREE.Vector3();
const handPropWorldAnchor = new THREE.Vector3();
const handPropRootRotation = new THREE.Quaternion();
const handPropHandRotation = new THREE.Quaternion();

function mirrorHandPropRotation(rotation, characterRightAxis) {
    const characterReflection = characterRightAxis === 'z'
        ? new THREE.Matrix4().makeScale(1, 1, -1)
        : new THREE.Matrix4().makeScale(-1, 1, 1);
    const propReflection = new THREE.Matrix4().makeScale(-1, 1, 1);
    const mirroredRotation = new THREE.Matrix4()
        .makeRotationFromQuaternion(rotation)
        .premultiply(characterReflection)
        .multiply(propReflection);
    return new THREE.Quaternion().setFromRotationMatrix(mirroredRotation);
}

export function updateHandPropTransform(rig) {
    const transforms = rig.handPropTransforms?.length
        ? rig.handPropTransforms
        : (rig.handPropTransform ? [rig.handPropTransform] : []);
    for (const transform of transforms) {
        const { mount, palmAnchor, position: [x, y, z], staffRotation, handSocket } = transform;
        rig.root.getWorldQuaternion(handPropRootRotation);
        handPropForward.set(0, 0, 1).applyQuaternion(handPropRootRotation);
        handPropForward.y = 0;
        handPropForward.normalize();
        handPropRight.crossVectors(handPropDown, handPropForward);

        handSocket.localToWorld(handPropWorldAnchor.copy(palmAnchor));
        handPropWorldAnchor
            .addScaledVector(handPropRight, x)
            .addScaledVector(handPropDown, -y)
            .addScaledVector(handPropForward, z);
        mount.position.copy(handSocket.worldToLocal(handPropWorldAnchor));
        if (staffRotation) {
            handPropCarryBasis.makeBasis(handPropDown, handPropForward, handPropRight);
            handPropRootRotation.setFromRotationMatrix(handPropCarryBasis).multiply(staffRotation);
            handSocket.getWorldQuaternion(handPropHandRotation);
            mount.quaternion.copy(handPropHandRotation.invert()).multiply(handPropRootRotation);
        }
    }
}

const ATMOSPHERE_MODES = [
    { id: 'auto', label: '🌤️ 自動天氣' },
    { id: 'dawn', label: '🌅 黎明' },
    { id: 'noon', label: '☀️ 正午' },
    { id: 'sunset', label: '🌇 黃昏' },
    { id: 'night', label: '🌙 夜晚' },
    { id: 'rain', label: '🌧️ 細雨' }
];

const AUTO_DAY_CYCLE_SECONDS = 160;
const AUTO_DAY_PHASE_SECONDS = AUTO_DAY_CYCLE_SECONDS / 4;
const AUTO_DAY_CYCLE_POINTS = [0.24, 0.48, 0.76, 0.96, 1.24];
const AUTO_RAIN_CHANCE = 7 / 365;

export function getAutoRainSchedule(random = Math.random) {
    return {
        shouldRain: random() < AUTO_RAIN_CHANCE,
        duration: 18 + random() * 12,
        interval: AUTO_DAY_CYCLE_SECONDS
    };
}

export function getAutoDayCycleTime(elapsedSeconds) {
    const elapsed = ((elapsedSeconds % AUTO_DAY_CYCLE_SECONDS) + AUTO_DAY_CYCLE_SECONDS) % AUTO_DAY_CYCLE_SECONDS;
    const phaseIndex = Math.floor(elapsed / AUTO_DAY_PHASE_SECONDS);
    const phaseProgress = (elapsed - phaseIndex * AUTO_DAY_PHASE_SECONDS) / AUTO_DAY_PHASE_SECONDS;
    const start = AUTO_DAY_CYCLE_POINTS[phaseIndex];
    const end = AUTO_DAY_CYCLE_POINTS[phaseIndex + 1];
    return (start + (end - start) * phaseProgress) % 1;
}

const CELESTIAL_TILT_RAD = THREE.MathUtils.degToRad(26);
const _atmoLightDir = new THREE.Vector3();
const _atmoColA = new THREE.Color();
const _atmoColB = new THREE.Color();
const _atmoFogCol = new THREE.Color();
const ATMO_WARM_COL = new THREE.Color(0xffbd7a);
const ATMO_NOON_COL = new THREE.Color(0xfff7e8);
const ATMO_MOON_COL = new THREE.Color(0xd2e4ff);
const ATMO_HEMI_NIGHT_COL = new THREE.Color(0x7c98cc);
const ATMO_HEMI_DAY_COL = new THREE.Color(0xfff9ed);
const ATMO_HEMI_RAIN_COL = new THREE.Color(0x8899aa);
const ATMO_GROUND_NIGHT_COL = new THREE.Color(0x526078);
const ATMO_GROUND_DAY_COL = new THREE.Color(0x7d8c68);
const ATMO_AMBIENT_NIGHT_COL = new THREE.Color(0x95b0e0);
const ATMO_AMBIENT_DAY_COL = new THREE.Color(0xfff8eb);
const ATMO_FOG_DAY_COL = new THREE.Color(0xd5ecf2);
const ATMO_FOG_SUNSET_COL = new THREE.Color(0xe6b992);
const ATMO_FOG_NIGHT_COL = new THREE.Color(0x2d436a);
const ATMO_FOG_RAIN_COL = new THREE.Color(0x8fa3b3);

const NIGHT_CYCLE_FRACTION = 0.20;
const DAY_CYCLE_FRACTION = 1 - NIGHT_CYCLE_FRACTION;
const DAY_CYCLE_START = NIGHT_CYCLE_FRACTION / 2;
const DAY_CYCLE_END = 1 - DAY_CYCLE_START;

export function getCelestialState(cycleTime) {
    const t = ((Number(cycleTime) || 0) % 1 + 1) % 1;
    let sunAngle;
    if (t >= DAY_CYCLE_START && t <= DAY_CYCLE_END) {
        sunAngle = ((t - DAY_CYCLE_START) / DAY_CYCLE_FRACTION) * Math.PI;
    } else {
        const nightProgress = (((t - DAY_CYCLE_END) + 1) % 1) / NIGHT_CYCLE_FRACTION;
        sunAngle = Math.PI + nightProgress * Math.PI;
    }
    const east = Math.cos(sunAngle);
    const up = Math.sin(sunAngle);
    const sunDir = {
        x: east,
        y: up * Math.cos(CELESTIAL_TILT_RAD),
        z: up * Math.sin(CELESTIAL_TILT_RAD)
    };
    const moonDir = {
        x: -sunDir.x,
        y: -sunDir.y,
        z: -sunDir.z
    };
    const elevationDeg = THREE.MathUtils.radToDeg(Math.asin(clamp(sunDir.y, -1, 1)));
    const dayFactor = smoothstep(-6, 18, elevationDeg);
    const nightFactor = 1 - dayFactor;
    const sunsetFactor = smoothstep(-10, 4, elevationDeg) * (1 - smoothstep(4, 22, elevationDeg));
    const sunWeight = smoothstep(0, 14, elevationDeg);
    const moonWeight = smoothstep(0, -14, elevationDeg);
    const turbidityBoost = smoothstep(22, 2, elevationDeg) * 2.5;

    return {
        sunDir,
        moonDir,
        elevationDeg,
        dayFactor,
        nightFactor,
        sunsetFactor,
        sunWeight,
        moonWeight,
        turbidityBoost
    };
}

export function latLngToZionXZ(lat, lng) {
    return {
        x: (lng - ORIGIN_LNG) * METERS_PER_LNG * WORLD_SCALE,
        z: -(lat - ORIGIN_LAT) * METERS_PER_LAT * WORLD_SCALE
    };
}

const FACILITY_LATLNG = {
    sanctuary: [31.7775, 35.2354],
    treasury: [31.7790, 35.2354],
    garden: [31.7725, 35.2345],
    grove: [31.7784, 35.2425],
    plaza: [31.7719, 35.2292],
    lumberyard: [31.7892, 35.2290],
    walls: [31.7759, 35.2244],
    village: [31.7789, 35.2298]
};

export const FACILITY_COORDS = Object.fromEntries(
    Object.entries(FACILITY_LATLNG).map(([id, [lat, lng]]) => [id, latLngToZionXZ(lat, lng)])
);

const WHOLE_CITY_WALL_XZ = [
    [31.7858616, 35.2243755],
    [31.7873562, 35.2357678],
    [31.7864532, 35.2375994],
    [31.7824, 35.2371],
    [31.7796, 35.2371],
    [31.776, 35.2367],
    [31.7742817, 35.2355684],
    [31.7726539, 35.2350578],
    [31.7708742, 35.2347004],
    [31.7695719, 35.2345217],
    [31.7693961, 35.2320441],
    [31.7693106, 35.2289615],
    [31.770678, 35.2271856],
    [31.7732, 35.2273],
    [31.7763465, 35.2273196],
    [31.7785374, 35.2258336],
    [31.7804598, 35.2246473],
    [31.7811597, 35.2236428],
    [31.7844915, 35.2226904],
    [31.7847406, 35.2238626]
].map(([lat, lng]) => latLngToZionXZ(lat, lng));

const TEMPLE_MOUNT_XZ = [
    [31.7796, 35.2340],
    [31.7796, 35.2371],
    [31.7760, 35.2367],
    [31.7762, 35.2342]
].map(([lat, lng]) => latLngToZionXZ(lat, lng));

const DAVID_CITY_WALL_XZ = [
    [31.7742295, 35.2355571],
    [31.7726997, 35.2350659],
    [31.7709393, 35.2347515],
    [31.7710044, 35.2340367],
    [31.771986, 35.2338417],
    [31.7735249, 35.2343463]
].map(([lat, lng]) => latLngToZionXZ(lat, lng));

const OLD_CITY_WALL_XZ = [
    [31.7804737, 35.2280523],
    [31.7816246, 35.2295753],
    [31.7826316, 35.2319257],
    [31.7836385, 35.2370966],
    [31.7760595, 35.2374761],
    [31.7757044, 35.2347403],
    [31.7749942, 35.234803],
    [31.7742663, 35.2330905],
    [31.7736449, 35.2320463],
    [31.7730413, 35.2305844],
    [31.7729703, 35.2276607],
    [31.7766343, 35.2275978],
    [31.7788593, 35.225119],
    [31.7808254, 35.2277514]
].map(([lat, lng]) => latLngToZionXZ(lat, lng));

const WALL_SEGMENT_MAX_LENGTH = 2.4;
const GATE_WALL_OPENING_HALF_WIDTH = 2.25;

function clampWallWestOfRiver(point) {
    if (point.z < KIDRON_RIVER_Z_START || point.z > KIDRON_RIVER_Z_END) return point;
    const maxX = getKidronWaterBankBounds(point.z).left - 2.2;
    return point.x > maxX ? { x: maxX, z: point.z } : point;
}

const CITY_BOUNDARIES_XZ = {
    wholeCity: WHOLE_CITY_WALL_XZ.map(clampWallWestOfRiver),
    davidCity: DAVID_CITY_WALL_XZ.map(clampWallWestOfRiver),
    oldCity: OLD_CITY_WALL_XZ.map(clampWallWestOfRiver)
};

function snapToWall(position, wallPoints, closed, endClearance = 0) {
    let nearest = null;
    let nearestDistanceSq = Infinity;

    const edgeCount = closed ? wallPoints.length : wallPoints.length - 1;
    for (let index = 0; index < edgeCount; index += 1) {
        const start = wallPoints[index];
        const end = wallPoints[(index + 1) % wallPoints.length];
        const dx = end.x - start.x;
        const dz = end.z - start.z;
        const lengthSq = dx * dx + dz * dz;
        const length = Math.sqrt(lengthSq);
        if (length <= 2 * endClearance) continue;
        const projection = clamp(
            ((position.x - start.x) * dx + (position.z - start.z) * dz) / lengthSq,
            0,
            1
        );
        const x = start.x + dx * projection;
        const z = start.z + dz * projection;
        const distanceSq = (position.x - x) ** 2 + (position.z - z) ** 2;

        if (distanceSq < nearestDistanceSq) {
            nearestDistanceSq = distanceSq;
            const wallDistance = clamp(projection * length, endClearance, length - endClearance);
            nearest = {
                x: start.x + dx * (wallDistance / length),
                z: start.z + dz * (wallDistance / length),
                rotY: Math.atan2(dx, dz) - Math.PI / 2,
                wallEdgeIndex: index,
                wallDistance
            };
        }
    }

    return nearest;
}

const { wholeCity, oldCity, davidCity } = CITY_BOUNDARIES_XZ;
const joinOuterWall = point => {
    const { x, z } = snapToWall(point, wholeCity, true);
    return { x, z };
};
const templeSouthWall = TEMPLE_MOUNT_XZ.slice(2);
const oldCitySouthJunction = snapToWall(oldCity[5], templeSouthWall, false);

// Keep area polygons closed, but render shared sides only on the outer perimeter.
export const CITY_WALL_PATHS_XZ = {
    wholeCity: { points: wholeCity, closed: true },
    oldCityNorth: {
        points: [joinOuterWall(oldCity[12]), oldCity[13], ...oldCity.slice(0, 3), joinOuterWall(oldCity[3])],
        closed: false
    },
    oldCitySouth: {
        points: [
            { x: oldCitySouthJunction.x, z: oldCitySouthJunction.z },
            ...oldCity.slice(5, 10),
            joinOuterWall(oldCity[10])
        ],
        closed: false
    },
    davidCity: {
        points: [wholeCity[8], ...davidCity.slice(3), wholeCity[6]],
        closed: false
    }
};

function getWallAnchorPosition(wallPoints, closed, edgeIndex, distance) {
    const edgeCount = closed ? wallPoints.length : wallPoints.length - 1;
    if (!Number.isInteger(edgeIndex) || edgeIndex < 0 || edgeIndex >= edgeCount) {
        throw new RangeError(`Invalid wall edge index: ${edgeIndex}`);
    }

    const start = wallPoints[edgeIndex];
    const end = wallPoints[(edgeIndex + 1) % wallPoints.length];
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const length = Math.hypot(dx, dz);
    const wallDistance = clamp(distance, GATE_WALL_OPENING_HALF_WIDTH, length - GATE_WALL_OPENING_HALF_WIDTH);
    const ratio = wallDistance / length;

    return {
        x: start.x + dx * ratio,
        z: start.z + dz * ratio,
        rotY: Math.atan2(dx, dz) - Math.PI / 2,
        wallEdgeIndex: edgeIndex,
        wallDistance
    };
}

export function getWallSpanIntervals(edgeLength, gateDistances, openingHalfWidth) {
    const openings = gateDistances
        .filter(Number.isFinite)
        .map(distance => [
            clamp(distance - openingHalfWidth, 0, edgeLength),
            clamp(distance + openingHalfWidth, 0, edgeLength)
        ])
        .filter(([start, end]) => end > start)
        .sort((a, b) => a[0] - b[0]);
    const spans = [];
    let cursor = 0;

    for (const [start, end] of openings) {
        if (start > cursor) spans.push([cursor, start]);
        cursor = Math.max(cursor, end);
    }

    if (cursor < edgeLength) spans.push([cursor, edgeLength]);
    return spans;
}

function createWallSpanGeometry(a, b, spanStart, spanEnd) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const edgeLength = Math.hypot(dx, dz);
    const spanLength = spanEnd - spanStart;
    const stations = Math.max(1, Math.ceil(spanLength / WALL_SEGMENT_MAX_LENGTH));
    const normalX = dz / edgeLength;
    const normalZ = -dx / edgeLength;
    const halfThickness = 0.475;
    const wallHeight = 2.35;
    const textureLength = 3.2;
    const widthUv = halfThickness * 2 / textureLength;
    const sections = [];

    for (let index = 0; index <= stations; index += 1) {
        const distance = spanStart + spanLength * index / stations;
        const ratio = distance / edgeLength;
        const centerX = a.x + dx * ratio;
        const centerZ = a.z + dz * ratio;
        const leftX = centerX + normalX * halfThickness;
        const leftZ = centerZ + normalZ * halfThickness;
        const rightX = centerX - normalX * halfThickness;
        const rightZ = centerZ - normalZ * halfThickness;
        const leftBottomY = getTerrainHeight(leftX, leftZ);
        const rightBottomY = getTerrainHeight(rightX, rightZ);

        sections.push({
            distance,
            leftBottom: [leftX, leftBottomY, leftZ],
            leftTop: [leftX, leftBottomY + wallHeight, leftZ],
            rightBottom: [rightX, rightBottomY, rightZ],
            rightTop: [rightX, rightBottomY + wallHeight, rightZ]
        });
    }

    const positions = [];
    const uvs = [];
    const indices = [];
    const addQuad = (vertices, coordinates) => {
        const firstIndex = positions.length / 3;
        for (let index = 0; index < vertices.length; index += 1) {
            positions.push(...vertices[index]);
            uvs.push(...coordinates[index]);
        }
        indices.push(
            firstIndex, firstIndex + 1, firstIndex + 2,
            firstIndex, firstIndex + 2, firstIndex + 3
        );
    };

    for (let index = 0; index < sections.length - 1; index += 1) {
        const start = sections[index];
        const end = sections[index + 1];
        const uStart = start.distance / textureLength;
        const uEnd = end.distance / textureLength;

        addQuad(
            [start.leftTop, start.rightTop, end.rightTop, end.leftTop],
            [[uStart, 0], [uStart, widthUv], [uEnd, widthUv], [uEnd, 0]]
        );
        addQuad(
            [start.leftBottom, start.leftTop, end.leftTop, end.leftBottom],
            [[uStart, 0], [uStart, 1], [uEnd, 1], [uEnd, 0]]
        );
        addQuad(
            [start.rightBottom, end.rightBottom, end.rightTop, start.rightTop],
            [[uStart, 0], [uEnd, 0], [uEnd, 1], [uStart, 1]]
        );
        addQuad(
            [start.leftBottom, end.leftBottom, end.rightBottom, start.rightBottom],
            [[uStart, 0], [uEnd, 0], [uEnd, widthUv], [uStart, widthUv]]
        );
    }

    const first = sections[0];
    const last = sections[sections.length - 1];
    const capUvs = [[0, 0], [widthUv, 0], [widthUv, 1], [0, 1]];
    addQuad(
        [first.leftBottom, first.rightBottom, first.rightTop, first.leftTop],
        capUvs
    );
    addQuad(
        [last.rightBottom, last.leftBottom, last.leftTop, last.rightTop],
        capUvs
    );

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}

export const CITY_SECTION_POLYGONS_XZ = {
    ...CITY_BOUNDARIES_XZ,
    templeMount: TEMPLE_MOUNT_XZ
};

// Approximate map anchors are snapped to the modeled perimeter for consistent wall openings.
const JERUSALEM_GATES = [
    { id: 'damascus', name: '大馬士革門/示劍門 (Damascus Gate)', latLng: [31.7825, 35.2304], wallId: 'oldCity', stoneColor: 0xd8c6a9, open: true, isAncient: false, desc: '北城牆主門，通往撒馬利亞與大馬士革大道。' },
    { id: 'herod', name: '希律門/花門 (Herod\'s Gate)', latLng: [31.7825, 35.2349], wallId: 'oldCity', stoneColor: 0xc9d3be, open: true, isAncient: false, desc: '北城牆東段的城門，通往穆斯林區。' },
    { id: 'lions', name: '獅子門/羊門 (Lions\' Gate)', latLng: [31.7808, 35.2370], wallId: 'oldCity', stoneColor: 0xc8d1d2, open: true, isAncient: false, desc: '東城牆入口，鄰近畢士大池，通往橄欖山方向。' },
    { id: 'golden', name: '金門/美門・古封閉門 (Golden Gate)', latLng: [31.7789, 35.2371], wallId: 'oldCity', stoneColor: 0xd9c69e, open: false, isAncient: true, desc: '東城牆面向橄欖山的古門，現已封閉。' },
    { id: 'huldah', name: '胡爾達門/古雙門 (Huldah Gates)', latLng: [31.7761, 35.2355], rotY: 0, stoneColor: 0xc7b5a0, open: true, isAncient: true, desc: '聖殿山南牆的古代入口，通往聖殿外院。' },
    { id: 'water', name: '古水門/基訓泉門 (Water Gate)', latLng: [31.7737, 35.2360], wallAnchor: { edgeIndex: 6, distance: 11.5 }, stoneColor: 0xd1c9ba, open: true, isAncient: true, desc: '大衛城東坡的古門，通往汲淪溪谷與基訓泉。' },
    { id: 'dung', name: '糞廠門 (Dung Gate)', latLng: [31.7746, 35.2348], wallAnchor: { edgeIndex: 2, distance: 23.25 }, wallId: 'oldCity', stoneColor: 0xc4c8b7, open: true, isAncient: false, desc: '南城牆東段的入口，靠近聖殿山與西羅亞池。' },
    { id: 'zion', name: '錫安門/大衛門 (Zion Gate)', latLng: [31.7739, 35.2295], wallId: 'oldCity', stoneColor: 0xd9bfb7, open: true, isAncient: false, desc: '南城牆西段的入口，通往錫安山與猶太區。' },
    { id: 'jaffa', name: '雅法門/希伯崙門 (Jaffa Gate)', latLng: [31.7765, 35.2275], wallId: 'oldCity', stoneColor: 0xc2c9b9, open: true, isAncient: false, desc: '西城牆主門，通往雅法與地中海沿岸。' },
    { id: 'new', name: '新門 (New Gate)', latLng: [31.7823, 35.2269], wallAnchor: { edgeIndex: 0, distance: 13.5 }, wallId: 'oldCity', stoneColor: 0xd9d0b9, open: true, isAncient: false, desc: '北城牆西段、靠近西北角，通往基督徒區。' }
].map(gate => {
    const position = latLngToZionXZ(...gate.latLng);
    if (gate.wallId !== 'oldCity' && gate.id !== 'water') return { ...gate, ...position };

    const wallPathId = ['lions', 'golden', 'jaffa', 'water'].includes(gate.id) ? 'wholeCity'
        : ['dung', 'zion'].includes(gate.id) ? 'oldCitySouth'
        : 'oldCityNorth';
    const { points, closed } = CITY_WALL_PATHS_XZ[wallPathId];
    const wallPosition = gate.wallAnchor
        ? getWallAnchorPosition(
            points,
            closed,
            gate.wallAnchor.edgeIndex,
            gate.wallAnchor.distance
        )
        : snapToWall(position, points, closed, GATE_WALL_OPENING_HALF_WIDTH);
    return {
        ...gate,
        wallPathId,
        ...wallPosition
    };
});

const OPEN_GATES = JERUSALEM_GATES.filter(g => g.open);

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

export function clampCameraPan(cameraPosition, target) {
    const x = clamp(target.x, -CAMERA_PAN_TARGET_LIMIT, CAMERA_PAN_TARGET_LIMIT);
    const z = clamp(target.z, -CAMERA_PAN_TARGET_LIMIT, CAMERA_PAN_TARGET_LIMIT);
    const dx = x - target.x;
    const dz = z - target.z;

    target.x = x;
    target.z = z;
    cameraPosition.x += dx;
    cameraPosition.z += dz;
}

export function focusCameraOnFacility(cameraPosition, target, facilityPosition, zoomFactor = 0.9) {
    const offset = cameraPosition.clone().sub(target).multiplyScalar(zoomFactor);
    target.copy(facilityPosition);
    cameraPosition.copy(target).add(offset);
}

export function getCompassRotation(viewDirection) {
    return (-Math.atan2(viewDirection.x, -viewDirection.z) * 180) / Math.PI;
}

export function isFacilityUpgradeReady(facility) {
    return Boolean(
        facility?.affordable &&
        facility.nextStageName &&
        (facility.id !== 'sanctuary' || facility.meetsMilestone)
    );
}

function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}

function setTerrainElevationColor(target, elevationMeters) {
    if (elevationMeters < 690) {
        target.copy(TERRAIN_PALETTE.deepValley).lerp(
            TERRAIN_PALETTE.valley,
            smoothstep(625, 690, elevationMeters)
        );
    } else if (elevationMeters < 750) {
        target.copy(TERRAIN_PALETTE.valley).lerp(
            TERRAIN_PALETTE.slope,
            smoothstep(690, 750, elevationMeters)
        );
    } else {
        target.copy(TERRAIN_PALETTE.slope).lerp(
            TERRAIN_PALETTE.hillRock,
            smoothstep(750, 825, elevationMeters)
        );
    }
    return target;
}

export function getTerrainElevationColor(elevationMeters) {
    return setTerrainElevationColor(new THREE.Color(), elevationMeters);
}

function pointInPolygonXZ(x, z, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].x;
        const zi = polygon[i].z;
        const xj = polygon[j].x;
        const zj = polygon[j].z;
        const intersect = ((zi > z) !== (zj > z)) &&
            (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function distanceToSegmentSq(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-8) return (px - ax) ** 2 + (pz - az) ** 2;
    const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
    const cx = ax + t * abx;
    const cz = az + t * abz;
    return (px - cx) ** 2 + (pz - cz) ** 2;
}

function minDistanceToPolygon(x, z, polygon) {
    let minSq = Infinity;
    for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        minSq = Math.min(minSq, distanceToSegmentSq(x, z, a.x, a.z, b.x, b.z));
    }
    return Math.sqrt(minSq);
}

function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };
}

export function getKidronCenterX(z) {
    return 32 - 0.14 * Math.max(z + 20, -20) - 4 * Math.sin(z * 0.035);
}

export function getKidronRiverHalfWidth(z) {
    const t = clamp((z - KIDRON_RIVER_Z_START) / (KIDRON_RIVER_Z_END - KIDRON_RIVER_Z_START), 0, 1);
    return 1.5 + Math.sin(t * Math.PI * 3) * 0.2 + t * 0.8;
}

export function isNearKidronRiver(x, z, clearance) {
    if (z < KIDRON_RIVER_Z_START - clearance || z > KIDRON_RIVER_Z_END + clearance) return false;
    const riverZ = clamp(z, KIDRON_RIVER_Z_START, KIDRON_RIVER_Z_END);
    const bounds = getKidronWaterBankBounds(riverZ);
    return x >= bounds.left - clearance && x <= bounds.right + clearance;
}

export function getFacilityPlacementCoord(coord) {
    const { x, z } = coord;
    if (z < KIDRON_RIVER_Z_START || z > KIDRON_RIVER_Z_END) return coord;

    const centerX = getKidronCenterX(z);
    const bounds = getKidronWaterBankBounds(z);
    const safeLeft = bounds.left - FACILITY_RIVER_CLEARANCE;
    const safeRight = bounds.right + FACILITY_RIVER_CLEARANCE;
    if (x < safeLeft || x > safeRight) return coord;

    return {
        x: x < centerX ? safeLeft : safeRight,
        z
    };
}

export function getElevationMeters(x, z) {
    let elev = 724;
    const oliveDX = (x - 68) / 28;
    const oliveDZ = (z + 6) / 48;
    elev += 102 * Math.exp(-(oliveDX * oliveDX + oliveDZ * oliveDZ * 0.65));

    const southOliveDX = (x - 56) / 24;
    const southOliveDZ = (z - 54) / 26;
    elev += 52 * Math.exp(-(southOliveDX * southOliveDX + southOliveDZ * southOliveDZ));

    const zionDX = (x + 34) / 30;
    const zionDZ = (z - 10) / 36;
    elev += 44 * Math.exp(-(zionDX * zionDX + zionDZ * zionDZ));

    const nwDX = (x + 56) / 28;
    const nwDZ = (z + 36) / 28;
    elev += 42 * Math.exp(-(nwDX * nwDX + nwDZ * nwDZ));

    const kidronCenterX = getKidronCenterX(z);
    const distKidron = Math.abs(x - kidronCenterX);
    const kidronCarve = Math.exp(-(distKidron * distKidron) / (15 * 15));
    const northToSouthDrop = smoothstep(-75, 78, z);
    elev -= (44 + 48 * northToSouthDrop) * kidronCarve;

    const hinWestDist = Math.abs(x + 69) + Math.max(0, z - 44) * 0.4;
    const hinWestCarve = Math.exp(-(hinWestDist * hinWestDist) / (15 * 15)) * smoothstep(-35, 38, z);
    const hinSouthZ = 58 + 0.14 * (x + 20);
    const hinSouthDist = Math.abs(z - hinSouthZ);
    const hinSouthCarve = Math.exp(-(hinSouthDist * hinSouthDist) / (15 * 15)) *
        smoothstep(-78, -45, x) * (1 - smoothstep(14, 34, x));
    elev -= (42 * hinWestCarve + 72 * hinSouthCarve);

    const tyroCenterX = -4 + 0.08 * Math.max(z, 0);
    const tyroDist = Math.abs(x - tyroCenterX);
    const tyroCarve = Math.exp(-(tyroDist * tyroDist) / (11 * 11)) * smoothstep(-35, 50, z);
    elev -= 24 * tyroCarve;

    const ophelDX = (x - 8) / 11;
    const ophelDZ = (z - 18) / 20;
    elev += 20 * Math.exp(-(ophelDX * ophelDX + ophelDZ * ophelDZ));

    elev += Math.sin(x * 0.09) * Math.cos(z * 0.08) * 2.4;

    const tmDist = minDistanceToPolygon(x, z, TEMPLE_MOUNT_XZ);
    const insideTM = pointInPolygonXZ(x, z, TEMPLE_MOUNT_XZ);
    const tmBlend = insideTM ? 1 : Math.exp(-(tmDist * tmDist) / (5.5 * 5.5));
    elev = elev * (1 - tmBlend) + 743 * tmBlend;

    return elev;
}

export function getTerrainHeight(x, z) {
    return (getElevationMeters(x, z) - 700) * 0.08 + 7.5;
}

const PASTURE_ZONES = [
    { minX: -136, maxX: -112, minZ: -22, maxZ: 46 },
    { minX: 72, maxX: 100, minZ: -55, maxZ: 45 },
    { minX: -54, maxX: 42, minZ: -132, maxZ: -112 },
    { minX: -42, maxX: 47, minZ: 72, maxZ: 102 }
];

// Undo the baked prop-export tilt, then face the animal along the scene's +Z axis.
const GROUND_ANIMAL_POSES = {
    cow: {
        height: 2.15, pitch: 46, roll: 20.9, yaw: 42, legTop: 0.72, legWidth: 0.30,
        hooves: [[-0.33, -0.78], [0.21, -0.81], [-0.30, 0.46], [0.19, 0.45]]
    },
    sheep: {
        height: 1.45, pitch: -17.2, roll: 19.6, yaw: 38, legTop: 0.36, legWidth: 0.20,
        hooves: [[-0.14, -0.54], [0.17, -0.56], [-0.15, 0.26], [0.15, 0.26]]
    },
    donkey: {
        height: 2, pitch: 17.5, roll: -8.4, yaw: -41, legTop: 0.64, legWidth: 0.24,
        hooves: [[-0.15, -0.57], [0.23, -0.58], [-0.14, 0.27], [0.23, 0.27]]
    }
};
const GROUND_WALK_PHASES = [0, 0.5, 0.75, 0.25];

export function createGroundAnimalModel(scene, kind, useBakedAnimation = false) {
    const { height, pitch, roll, yaw, hooves, legTop, legWidth } = GROUND_ANIMAL_POSES[kind];
    const model = new THREE.Group();
    const facing = new THREE.Group();
    const corrected = new THREE.Group();
    corrected.rotation.set(THREE.MathUtils.degToRad(pitch), 0, THREE.MathUtils.degToRad(roll));
    corrected.add(SkeletonUtils.clone(scene));
    facing.rotation.y = THREE.MathUtils.degToRad(yaw);
    facing.add(corrected);

    facing.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(facing, true);
    if (box.isEmpty() || !Number.isFinite(box.max.y - box.min.y)) {
        console.error('[Zion3D] Ground animal has invalid model bounds', { kind });
        return null;
    }
    const center = box.getCenter(new THREE.Vector3());
    const scale = height / Math.max(box.max.y - box.min.y, 0.3);
    facing.scale.setScalar(scale);
    facing.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    if (!useBakedAnimation) {
        facing.updateMatrixWorld(true);
        const body = new THREE.Bone();
        const legs = hooves.map(([x, z]) => {
            const bone = new THREE.Bone();
            bone.position.set(x, 0, z);
            body.add(bone);
            return bone;
        });
        model.add(body);
        model.updateMatrixWorld(true);
        const skeleton = new THREE.Skeleton([body, ...legs]);
        // The exported meshes are static. Weight the hooves fully and blend into the rigid body at the joints.
        facing.traverse(node => {
            if (!node.isMesh) return;
            const geometry = node.geometry.clone();
            const sourcePositions = node.geometry.getAttribute('position');
            const positions = new Float32Array(sourcePositions.count * 3);
            for (let i = 0; i < sourcePositions.count; i++) {
                positions[i * 3] = sourcePositions.getX(i);
                positions[i * 3 + 1] = sourcePositions.getY(i);
                positions[i * 3 + 2] = sourcePositions.getZ(i);
            }
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geometry.applyMatrix4(node.matrixWorld);
            const points = geometry.attributes.position;
            const indices = new Uint16Array(points.count * 4);
            const weights = new Float32Array(points.count * 4);
            for (let i = 0; i < points.count; i++) {
                const x = points.getX(i);
                const y = points.getY(i);
                const z = points.getZ(i);
                let nearest = 0;
                let distance = Infinity;
                hooves.forEach(([hx, hz], leg) => {
                    const d = Math.hypot(x - hx, z - hz);
                    if (d < distance) {
                        nearest = leg;
                        distance = d;
                    }
                });
                const legWeight = (1 - smoothstep(legTop * 0.23, legTop, y)) *
                    (1 - smoothstep(legWidth * 0.65, legWidth, distance));
                indices[i * 4 + 1] = nearest + 1;
                weights[i * 4] = 1 - legWeight;
                weights[i * 4 + 1] = legWeight;
            }
            geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
            geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
            const mesh = new THREE.SkinnedMesh(geometry, node.material);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            model.add(mesh);
            mesh.bind(skeleton);
            geometry.computeBoundingSphere();
            mesh.boundingSphere = geometry.boundingSphere.clone();
            mesh.boundingSphere.radius += 0.6;
        });
        model.userData.groundWalk = { hooves, legs, height };
        return model;
    }
    model.add(facing);
    model.traverse(node => {
        if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
        }
    });
    return model;
}

export function animateGroundAnimalWalk(model, root, speed, clockTime, phase) {
    const { hooves, legs, height } = model.userData.groundWalk;
    const cycleTime = (0.48 + height * 0.22) / Math.sqrt(Math.max(1, speed / 0.8));
    const stance = 0.62;
    const travel = speed * cycleTime * stance;
    const yaw = root.rotation.y;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    for (let i = 0; i < legs.length; i++) {
        const [x, z] = hooves[i];
        // Lateral four-beat walk: hind, fore on the same side, then the opposite pair.
        const t = (clockTime / cycleTime + phase / (2 * Math.PI) + GROUND_WALK_PHASES[i]) % 1;
        const swing = (t - stance) / (1 - stance);
        const offset = t < stance ? travel * (0.5 - t / stance) : travel * (smoothstep(0, 1, swing) - 0.5);
        const lift = t < stance ? 0 : Math.sin(Math.PI * swing) ** 2 * height * 0.075;
        const footZ = z + offset;
        const ground = getTerrainSurfaceHeight(root.position.x + x * cos + footZ * sin,
            root.position.z - x * sin + footZ * cos);
        legs[i].position.set(x, clamp(ground - root.position.y, -0.18, 0.18) + lift, footZ);
        legs[i].rotation.x = t < stance ? 0 : Math.sin(2 * Math.PI * swing) * 0.17;
    }
}

export function getPastureAnimalPlacements() {
    const random = seededRandom(8537);
    const cityWalls = [WHOLE_CITY_WALL_XZ, DAVID_CITY_WALL_XZ, OLD_CITY_WALL_XZ];
    const facilitySpots = Object.values(FACILITY_COORDS).map(getFacilityPlacementCoord);
    const placements = [];
    const animalKinds = Array.from({ length: 16 }, (_, index) => index % 3 === 0 ? 'cow' : 'sheep');

    animalKinds.forEach((kind, index) => {
        const zone = PASTURE_ZONES[Math.floor(index / 4)];
        for (let attempt = 0; attempt < 600; attempt += 1) {
            const x = zone.minX + random() * (zone.maxX - zone.minX);
            const z = zone.minZ + random() * (zone.maxZ - zone.minZ);
            if (getElevationMeters(x, z) < 635) continue;
            if (cityWalls.some(polygon =>
                pointInPolygonXZ(x, z, polygon) || minDistanceToPolygon(x, z, polygon) < 6
            )) continue;
            if (isNearKidronRiver(x, z, 10)) continue;
            if (facilitySpots.some(spot => Math.hypot(x - spot.x, z - spot.z) < 8)) continue;
            if (placements.some(animal => Math.hypot(x - animal.x, z - animal.z) < 4.5)) continue;

            placements.push({
                kind,
                x,
                z,
                heading: random() * Math.PI * 2,
                phase: random() * Math.PI * 2
            });
            break;
        }
    });

    return placements;
}

export function updatePastureAnimal(animal, clockTime) {
    const { x, z, heading, phase, kind } = animal.placement;
    // Stay within the clearance reserved around each pasture placement.
    const radius = kind === 'cow' ? 2 : 1.55;
    const speed = kind === 'cow' ? 0.60 : 0.72;
    const angle = heading + clockTime * speed / radius;
    const nx = x + Math.sin(angle) * radius;
    const nz = z + Math.cos(angle) * radius;
    animal.root.position.set(nx, getTerrainSurfaceHeight(nx, nz), nz);
    animal.root.rotation.y = angle + Math.PI / 2;

    if (animal.isGlb) {
        animateGroundAnimalWalk(animal.model, animal.root, speed, clockTime, phase);
        return;
    }
    const stride = clockTime * speed * 9 + phase;
    animal.headPivot.rotation.x = 0.08 + Math.sin(stride * 0.5) * 0.08;
    animal.tail.rotation.x = Math.sin(stride) * 0.16;
    animal.legs.forEach((leg, index) => {
        const diagonal = index === 0 || index === 3 ? 1 : -1;
        leg.rotation.x = Math.sin(stride) * diagonal * 0.24;
    });
}

export function getTerrainSurfaceHeight(x, z) {
    const halfSize = TERRAIN_SIZE / 2;
    const step = TERRAIN_SIZE / TERRAIN_SEGMENTS;
    const maxGridCoordinate = TERRAIN_SEGMENTS - 1e-6;
    const gridX = clamp((x + halfSize) / step, 0, maxGridCoordinate);
    const gridZ = clamp((z + halfSize) / step, 0, maxGridCoordinate);
    const cellX = Math.floor(gridX);
    const cellZ = Math.floor(gridZ);
    const u = gridX - cellX;
    const v = gridZ - cellZ;
    const x0 = -halfSize + cellX * step;
    const z0 = -halfSize + cellZ * step;
    const lowerLeft = getTerrainHeight(x0, z0);
    const lowerRight = getTerrainHeight(x0 + step, z0);
    const upperLeft = getTerrainHeight(x0, z0 + step);
    const upperRight = getTerrainHeight(x0 + step, z0 + step);
    return v >= u
        ? (1 - v) * lowerLeft + (v - u) * upperLeft + u * upperRight
        : (1 - u) * lowerLeft + (u - v) * lowerRight + v * upperRight;
}

export function getKidronWaterSurfaceHeight(z) {
    return getTerrainSurfaceHeight(getKidronCenterX(z), z) + KIDRON_WATER_LEVEL_OFFSET;
}

export function getKidronWaterBankBounds(z) {
    const centerX = getKidronCenterX(z);
    const surfaceY = getKidronWaterSurfaceHeight(z);
    const findBank = direction => {
        let inside = centerX;
        let outside = centerX + direction * 32;
        for (let i = 0; i < 18; i++) {
            const mid = (inside + outside) * 0.5;
            if (getTerrainSurfaceHeight(mid, z) < surfaceY) inside = mid;
            else outside = mid;
        }
        return (inside + outside) * 0.5;
    };
    return {
        left: findBank(-1),
        right: findBank(1),
        surfaceY
    };
}

function sampleKidronWaterStation(stations, z) {
    const position = clamp(
        (z - KIDRON_RIVER_Z_START) / (KIDRON_RIVER_Z_END - KIDRON_RIVER_Z_START),
        0,
        1
    ) * (stations.length - 1);
    const index = Math.min(Math.floor(position), stations.length - 2);
    const t = position - index;
    const start = stations[index];
    const end = stations[index + 1];
    return {
        left: start.left + (end.left - start.left) * t,
        right: start.right + (end.right - start.right) * t,
        surfaceY: start.surfaceY + (end.surfaceY - start.surfaceY) * t
    };
}

export function getTerrainNormal(x, z) {
    const sampleStep = 0.5;
    const slopeX = (getTerrainHeight(x + sampleStep, z) - getTerrainHeight(x - sampleStep, z)) / (sampleStep * 2);
    const slopeZ = (getTerrainHeight(x, z + sampleStep) - getTerrainHeight(x, z - sampleStep)) / (sampleStep * 2);
    return new THREE.Vector3(-slopeX, 1, -slopeZ).normalize();
}

export function alignToTerrainNormal(object, x, z, heading = 0) {
    const alignment = new THREE.Quaternion().setFromUnitVectors(WORLD_UP, getTerrainNormal(x, z));
    if (heading) {
        alignment.multiply(new THREE.Quaternion().setFromAxisAngle(WORLD_UP, heading));
    }
    object.quaternion.copy(alignment);
}

function resolveFacilityWorldPos(id) {
    const coord = getFacilityPlacementCoord(FACILITY_COORDS[id] || { x: 0, z: 0 });
    return { x: coord.x, y: getTerrainHeight(coord.x, coord.z), z: coord.z };
}

function getElementBurstColor(element) {
    switch (element) {
        case 'water': return 0x4fc3f7;
        case 'fire': return 0xff7043;
        case 'music': return 0xffd54f;
        case 'light': return 0xfff59d;
        case 'vision': return 0xce93d8;
        case 'rock': return 0x90a4ae;
        case 'wind': return 0xa5d6a7;
        case 'heaven': return 0xb2ebf2;
        case 'starlight': return 0xffe082;
        default: return 0xffffff;
    }
}

function createSoftGlowTexture(innerRgba, outerRgba) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
        grad.addColorStop(0, innerRgba);
        grad.addColorStop(0.45, outerRgba);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createFlowingWaterTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const waterGradient = ctx.createLinearGradient(0, 0, canvas.width, 0);
        waterGradient.addColorStop(0, '#1b4955');
        waterGradient.addColorStop(0.2, '#286773');
        waterGradient.addColorStop(0.52, '#347b82');
        waterGradient.addColorStop(0.82, '#286773');
        waterGradient.addColorStop(1, '#1b4955');
        ctx.fillStyle = waterGradient;
        ctx.fillRect(0, 0, 128, 256);
        for (let i = 0; i < 18; i++) {
            const x = (i * 41) % 128;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.bezierCurveTo(
                x + Math.sin(i * 1.7) * 18,
                72,
                x + Math.cos(i * 0.9) * 16,
                176,
                x + Math.sin(i * 2.3) * 12,
                256
            );
            ctx.strokeStyle = i % 3 === 0
                ? 'rgba(220, 245, 239, 0.3)'
                : 'rgba(119, 190, 190, 0.24)';
            ctx.lineWidth = 1.5 + (i % 3) * 1.1;
            ctx.stroke();
        }
        const rippleRandom = seededRandom(9921);
        for (let i = 0; i < 28; i++) {
            const x = rippleRandom() * canvas.width;
            const y = rippleRandom() * canvas.height;
            ctx.beginPath();
            ctx.ellipse(
                x,
                y,
                3 + rippleRandom() * 8,
                0.6 + rippleRandom() * 1.2,
                Math.sin(i * 0.8) * 0.12,
                0,
                Math.PI * 2
            );
            ctx.strokeStyle = 'rgba(205, 235, 228, 0.14)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
        }
        for (let i = 0; i < 38; i++) {
            const x = (i * 53) % 126;
            const y = (i * 71) % 252;
            ctx.fillStyle = 'rgba(219, 241, 232, 0.22)';
            ctx.beginPath();
            ctx.ellipse(x, y, 1 + (i % 3) * 0.45, 2.4 + (i % 4), -0.18, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createCloudShadowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.clearRect(0, 0, 256, 256);
        const blobs = [
            [62, 68, 52], [182, 54, 46], [126, 152, 62],
            [42, 198, 42], [210, 192, 50], [164, 114, 38]
        ];
        for (const [cx, cy, r] of blobs) {
            const g = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
            g.addColorStop(0, 'rgba(20, 32, 48, 0.34)');
            g.addColorStop(1, 'rgba(20, 32, 48, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
}

function createPropMesh(prop, element) {
    const group = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.8 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf6bd60, metalness: 0.65, roughness: 0.28 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xc6c0b5, metalness: 0.65, roughness: 0.32 });
    const fruitMat = new THREE.MeshStandardMaterial({ color: 0x9d302e, roughness: 0.65 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x9a7957, roughness: 0.9 });
    const glowColor = getElementBurstColor(element);
    const glowMat = new THREE.MeshStandardMaterial({
        color: glowColor,
        emissive: glowColor,
        emissiveIntensity: 0.85,
        roughness: 0.25
    });

    if (prop === 'staff' || prop === 'keys') {
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 1.5, 6), darkMat);
        staff.position.set(0, 0.35, 0);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), glowMat);
        tip.position.set(0, 1.12, 0);
        group.add(staff, tip);
    } else if (prop === 'flame' || prop === 'lamp' || prop === 'star') {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), goldMat);
        rod.position.set(0, 0.15, 0);
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), glowMat);
        orb.position.set(0, 0.65, 0);
        group.add(rod, orb);
    } else if (prop === 'harp') {
        const frame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 6, 12, Math.PI * 1.35), goldMat);
        frame.position.set(0, 0.1, 0.08);
        group.add(frame);
    } else if (prop === 'scroll') {
        const scroll = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8),
            new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.7 })
        );
        scroll.rotation.z = Math.PI / 3;
        group.add(scroll);
    } else if (prop === 'balance') {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.72, 8), goldMat);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), goldMat);
        beam.rotation.z = Math.PI / 2;
        beam.position.y = 0.31;
        const leftPan = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.025, 10), goldMat);
        const rightPan = leftPan.clone();
        leftPan.position.set(-0.2, 0.02, 0);
        rightPan.position.set(0.2, 0.02, 0);
        group.add(post, beam, leftPan, rightPan);
    } else if (prop === 'eden_fruit') {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), fruitMat);
        fruit.scale.set(1, 0.9, 0.95);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.12, 6), darkMat);
        stem.position.y = 0.2;
        group.add(fruit, stem);
    } else if (prop === 'fish_net') {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.68, 6), darkMat);
        handle.position.y = -0.15;
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 6, 14), darkMat);
        hoop.position.y = 0.24;
        const net = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), clothMat);
        net.position.y = 0.22;
        group.add(handle, hoop, net);
    } else if (prop === 'medical_kit') {
        const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.2), clothMat);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.025), fruitMat);
        const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.025), fruitMat);
        cross.position.z = 0.115;
        crossBar.position.z = 0.115;
        group.add(caseMesh, cross, crossBar);
    } else if (prop === 'sling') {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 6, 12, Math.PI * 1.5), clothMat);
        loop.rotation.z = Math.PI / 2;
        const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), darkMat);
        pouch.position.y = -0.12;
        group.add(loop, pouch);
    } else if (prop === 'sword') {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.7, 0.025), metalMat);
        blade.position.y = 0.32;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.045, 0.06), goldMat);
        guard.position.y = -0.05;
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 8), darkMat);
        handle.position.y = -0.18;
        group.add(blade, guard, handle);
    } else if (prop === 'trowel') {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.28, 8), darkMat);
        handle.position.y = -0.18;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 4), metalMat);
        blade.position.y = 0.08;
        blade.rotation.y = Math.PI / 4;
        group.add(handle, blade);
    }
    return group;
}

function curlHandMesh(mesh, hand, along, inward, forearmLength) {
    const joint = mesh.skeleton.bones.indexOf(hand);
    if (joint < 0) return;
    const handJoints = new Set();
    hand.traverse(bone => {
        const index = mesh.skeleton.bones.indexOf(bone);
        if (index >= 0) handJoints.add(index);
    });
    // Work in bind-pose hand space so even rigs without finger bones can hold the pose as they walk.
    const bindToHand = mesh.skeleton.boneInverses[joint].clone().multiply(mesh.bindMatrix);
    const handToBind = bindToHand.clone().invert();
    const hinge = along.clone().multiplyScalar(forearmLength * 0.47);
    const axis = new THREE.Vector3().crossVectors(along, inward).normalize();
    const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
    const geometry = mesh.geometry.clone();
    const point = new THREE.Vector3();
    const toHandNormal = new THREE.Matrix3().getNormalMatrix(bindToHand);
    const toBindNormal = new THREE.Matrix3().getNormalMatrix(handToBind);
    let changed = false;
    for (let i = 0; i < position.count; i++) {
        let weight = 0;
        for (let slot = 0; slot < 4; slot++) {
            if (handJoints.has(skinIndex.getComponent(i, slot))) weight += skinWeight.getComponent(i, slot);
        }
        if (weight < 0.5) continue;
        point.fromBufferAttribute(position, i).applyMatrix4(bindToHand).sub(hinge);
        const curl = smoothstep(0, forearmLength * 0.33, point.dot(along)) * weight * 1.32;
        if (curl === 0) continue;
        point.applyAxisAngle(axis, curl).add(hinge).applyMatrix4(handToBind);
        geometry.attributes.position.setXYZ(i, point.x, point.y, point.z);
        if (normal) {
            point.fromBufferAttribute(normal, i).applyMatrix3(toHandNormal).applyAxisAngle(axis, curl)
                .applyMatrix3(toBindNormal).normalize();
            geometry.attributes.normal.setXYZ(i, point.x, point.y, point.z);
        }
        changed = true;
    }
    if (!changed) {
        geometry.dispose();
        return;
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    mesh.geometry = geometry;
    mesh.boundingBox = null;
    mesh.boundingSphere = null;
}

export function attachHandPropModel(rig, propId, templateGltf, hand = DEFAULT_PROP_HAND, propScale = 1) {
    const spec = HAND_PROP_SPECS[propId];
    if (!PROP_HANDS.includes(hand)) {
        console.error('[Zion3D] Hand prop has invalid hand side', { propId, hand });
        return null;
    }
    const handSocket = rig?.handSockets?.[hand] || (hand === 'R' ? rig?.handSocket : null);
    const gripFrame = rig?.gripFrames?.[hand] || (hand === 'R' ? rig?.gripFrame : null);
    const forearm = rig?.bones?.[`LowerArm.${hand}`];
    if (!handSocket || !templateGltf?.scene || !spec) {
        if (hand === 'L' && rig && !handSocket) {
            console.error('[Zion3D] Character model has no left-hand bone for prop', { propId });
        }
        return null;
    }

    const prop = templateGltf.scene.clone(true);
    const mount = new THREE.Group();
    mount.name = `${propId}-${hand}-hand-mount`;
    mount.add(prop);
    prop.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(prop, true);
    if (bounds.isEmpty()) {
        console.error('[Zion3D] Hand prop has no renderable bounds', { propId });
        return null;
    }

    const dimensions = bounds.getSize(new THREE.Vector3());
    const maxDimension = Math.max(dimensions.x, dimensions.y, dimensions.z);
    if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
        console.error('[Zion3D] Hand prop has invalid dimensions', { propId, dimensions });
        return null;
    }

    const characterScale = Math.max(rig.normScale || 1, 0.001);
    const fitScale = spec.size * propScale / (maxDimension * characterScale);
    const grip = new THREE.Vector3(...spec.grip).multiply(dimensions)
        .add(bounds.getCenter(new THREE.Vector3()));
    const mirror = hand === 'L' ? -1 : 1;
    const rightCarryRotation = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
            spec.pitch ?? 0,
            spec.yaw ?? 0,
            spec.roll ?? 0,
            'YXZ'
        )
    );
    const carryRotation = hand === 'L'
        ? mirrorHandPropRotation(rightCarryRotation, 'x')
        : rightCarryRotation.clone();
    const wristRotation = handSocket.getWorldQuaternion(new THREE.Quaternion());
    const characterRotation = rig.root.getWorldQuaternion(new THREE.Quaternion());
    const gripAxis = spec.tucked && gripFrame
        ? new THREE.Vector3().crossVectors(gripFrame.along, gripFrame.inward).normalize().multiplyScalar(mirror)
        : null;
    if (gripAxis) {
        const { along } = gripFrame;
        const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(characterRotation)
            .applyQuaternion(wristRotation.clone().invert());
        forward.addScaledVector(along, -forward.dot(along)).normalize();
        const twist = Math.atan2(new THREE.Vector3().crossVectors(gripAxis, forward).dot(along),
            gripAxis.dot(forward));
        // Turn the palm toward the waist so the prop runs front to back.
        handSocket.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(along, twist));
        rig.tuckedHandRests = rig.tuckedHandRests || {};
        rig.tuckedHandRests[hand] = handSocket.quaternion.clone();
        rig.tuckedHandRest = rig.tuckedHandRests[hand];
        rig.tuckedHandSide = hand;
        handSocket.getWorldQuaternion(wristRotation);
    }
    if (forearm) {
        // Continue a short way past the wrist joint toward the center of the palm.
        const elbow = forearm.getWorldPosition(new THREE.Vector3());
        const forearmInHand = handSocket.worldToLocal(elbow).negate();
        mount.position.copy(forearmInHand).multiplyScalar(0.13);
        if (spec.wrap && gripFrame) {
            const { along, inward, length } = gripFrame;
            mount.position.copy(along).multiplyScalar(length * 0.44)
                .addScaledVector(inward, length * 0.28);
            rig.root.traverse(node => {
                if (node.isSkinnedMesh) curlHandMesh(node, handSocket, along, inward, length);
            });
        }
    }
    prop.position.sub(grip);
    mount.scale.set(fitScale * mirror, fitScale, fitScale);
    mount.quaternion.copy(wristRotation.invert()).multiply(characterRotation).multiply(carryRotation);
    if (gripAxis) {
        // The long axis (+Y) runs across the palm, not down the forearm.
        mount.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), gripAxis).multiply(carryRotation);
    }
    mount.traverse(node => {
        if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
        }
    });

    handSocket.add(mount);
    rig.holdingHand = hand;
    const rightStaffRotation = spec.staffTilt === undefined ? null
        : new THREE.Quaternion()
            .setFromAxisAngle(new THREE.Vector3(0, 0, 1), spec.staffTilt)
            .multiply(rightCarryRotation);
    // Staff carry coordinates map local Z to character-right, unlike the default mount's local X.
    const staffRotation = hand === 'L' && rightStaffRotation
        ? mirrorHandPropRotation(rightStaffRotation, 'z')
        : rightStaffRotation;
    const handPropTransform = staffRotation || spec.position.some(offset => offset !== 0)
        ? {
            mount,
            palmAnchor: mount.position.clone(),
            position: [
                spec.position[0] * mirror * propScale,
                spec.position[1] * propScale,
                spec.position[2] * propScale
            ],
            staffRotation,
            handSocket
        }
        : null;
    if (handPropTransform) {
        rig.handPropTransforms = rig.handPropTransforms || [];
        rig.handPropTransforms.push(handPropTransform);
        if (!rig.handPropTransform) rig.handPropTransform = handPropTransform;
        updateHandPropTransform(rig);
    }
    return mount;
}

function createHeadgearMesh(headgear, accentColor, element) {
    const group = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf6bd60, metalness: 0.65, roughness: 0.28 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor || '#f6bd60', roughness: 0.65 });
    const glowColor = getElementBurstColor(element);
    const glowMat = new THREE.MeshStandardMaterial({
        color: glowColor,
        emissive: glowColor,
        emissiveIntensity: 0.9,
        roughness: 0.25
    });

    if (headgear === 'crown') {
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.135, 0.11, 12), goldMat);
        crown.position.y = 0.205;
        group.add(crown);
    } else if (headgear === 'halo_robe') {
        // No floating halo on special characters; keep clean silhouette
    } else if (headgear === 'keffiyeh' || headgear === 'turban') {
        const scarfMat = new THREE.MeshStandardMaterial({ color: 0x8ebbb3, roughness: 0.65, side: THREE.DoubleSide });
        const cap = new THREE.Mesh(
            new THREE.SphereGeometry(0.228, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
            scarfMat
        );
        cap.position.y = 0.025;
        const drapeGeo = new THREE.CylinderGeometry(0.21, 0.27, 0.44, 20, 1, true, Math.PI * 0.55, Math.PI * 0.9);
        const drape = new THREE.Mesh(drapeGeo, scarfMat);
        drape.position.set(0, -0.17, -0.02);
        const braidMat = new THREE.MeshStandardMaterial({ color: 0xa67346, roughness: 0.62 });
        const beadGeo = new THREE.SphereGeometry(0.03, 10, 8);
        for (let i = 0; i < 18; i++) {
            const a = (i / 18) * Math.PI * 2;
            const bead = new THREE.Mesh(beadGeo, braidMat);
            bead.position.set(Math.cos(a) * 0.225, 0.095 + Math.sin(a * 9) * 0.007, Math.sin(a) * 0.225);
            group.add(bead);
        }
        group.add(cap, drape);
    }
    return group;
}

let proceduralCharGeos = null;
function getProceduralCharGeos() {
    if (proceduralCharGeos) return proceduralCharGeos;
    proceduralCharGeos = {
        leg: new THREE.CylinderGeometry(0.065, 0.055, 0.56, 8),
        sandalSole: new THREE.CylinderGeometry(0.072, 0.076, 0.036, 8),
        footSkin: new THREE.SphereGeometry(0.056, 8, 6),
        sandalStrap: new THREE.TorusGeometry(0.054, 0.012, 5, 8),
        lowerRobe: new THREE.CylinderGeometry(0.165, 0.29, 0.56, 12, 1),
        chest: new THREE.CylinderGeometry(0.20, 0.165, 0.48, 12, 1),
        sash: new THREE.CylinderGeometry(0.178, 0.178, 0.11, 12),
        beltRing: new THREE.TorusGeometry(0.182, 0.022, 6, 12),
        cloak: new THREE.CylinderGeometry(0.175, 0.30, 0.64, 10, 1, true, Math.PI * 0.62, Math.PI * 0.76),
        head: new THREE.SphereGeometry(0.215, 12, 10),
        ear: new THREE.SphereGeometry(0.036, 6, 5),
        eye: new THREE.SphereGeometry(0.025, 6, 6),
        glint: new THREE.SphereGeometry(0.0075, 4, 4),
        brow: new THREE.CapsuleGeometry(0.011, 0.042, 3, 5),
        nose: new THREE.SphereGeometry(0.026, 6, 5),
        beard: new THREE.SphereGeometry(0.145, 10, 8),
        mustache: new THREE.CapsuleGeometry(0.022, 0.068, 3, 6),
        hairCap: new THREE.SphereGeometry(0.186, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        topWave: new THREE.SphereGeometry(0.085, 8, 6),
        sideLock: new THREE.SphereGeometry(0.068, 8, 6),
        backHairFemale: new THREE.SphereGeometry(0.185, 10, 8),
        backHairMale: new THREE.SphereGeometry(0.16, 10, 8),
        shoulder: new THREE.SphereGeometry(0.068, 8, 6),
        upperArm: new THREE.CylinderGeometry(0.058, 0.052, 0.21, 8),
        elbow: new THREE.SphereGeometry(0.052, 8, 6),
        forearm: new THREE.CylinderGeometry(0.052, 0.046, 0.21, 8),
        cuff: new THREE.CylinderGeometry(0.056, 0.052, 0.045, 8),
        hand: new THREE.SphereGeometry(0.054, 8, 6)
    };
    return proceduralCharGeos;
}

// Fallback procedural articulated character (renders immediately before GLBs finish downloading or on Low quality)
function buildProceduralCharacterRig(figure, isVillager = false, villagerIndex = 0) {
    const geos = getProceduralCharGeos();
    const root = new THREE.Group();
    const scale = isVillager ? 1.55 : 1.95;
    root.scale.setScalar(scale);

    const robePalette = ['#9c6644', '#6b705c', '#7f4f24', '#4a5759', '#b08968', '#52796f', '#8d5b4c'];
    const robeColor = isVillager
        ? robePalette[villagerIndex % robePalette.length]
        : (figure.robeColor || '#6d3b47');
    const accentColor = isVillager ? '#e9d8a6' : (figure.accentColor || '#f6bd60');

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c6a0, roughness: 0.62 });
    const robeMat = new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.68 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.78 });
    const eyeGlossMat = new THREE.MeshStandardMaterial({ color: 0x1a1515, roughness: 0.12, metalness: 0.1 });
    const eyeHighlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.11, 0.62, 0);
    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.11, 0.62, 0);

    const buildFoot = () => {
        const footGroup = new THREE.Group();
        const sole = new THREE.Mesh(geos.sandalSole, darkMat);
        sole.scale.set(0.95, 1, 1.45);
        sole.position.set(0, -0.58, 0.04);
        const toes = new THREE.Mesh(geos.footSkin, skinMat);
        toes.scale.set(0.92, 0.55, 1.35);
        toes.position.set(0, -0.548, 0.045);
        const strap = new THREE.Mesh(geos.sandalStrap, darkMat);
        strap.rotation.y = Math.PI / 2;
        strap.position.set(0, -0.535, 0.05);
        footGroup.add(sole, toes, strap);
        return footGroup;
    };

    const leftLegMesh = new THREE.Mesh(geos.leg, darkMat);
    leftLegMesh.position.y = -0.28;
    leftLegPivot.add(leftLegMesh, buildFoot());

    const rightLegMesh = new THREE.Mesh(geos.leg, darkMat);
    rightLegMesh.position.y = -0.28;
    rightLegPivot.add(rightLegMesh, buildFoot());
    root.add(leftLegPivot, rightLegPivot);

    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.62, 0);

    const lowerRobe = new THREE.Mesh(geos.lowerRobe, robeMat);
    lowerRobe.position.y = 0.06;
    lowerRobe.castShadow = true;
    const chest = new THREE.Mesh(geos.chest, robeMat);
    chest.position.y = 0.45;
    chest.castShadow = true;
    const sash = new THREE.Mesh(geos.sash, accentMat);
    sash.position.y = 0.28;
    const beltRing = new THREE.Mesh(geos.beltRing, darkMat);
    beltRing.rotation.x = Math.PI / 2;
    beltRing.position.y = 0.28;
    torsoGroup.add(lowerRobe, chest, sash, beltRing);

    let cloakPivot = null;
    if (!isVillager) {
        cloakPivot = new THREE.Group();
        cloakPivot.position.set(0, 0.65, -0.02);
        const cloakMat = new THREE.MeshStandardMaterial({
            color: accentColor,
            roughness: 0.78,
            side: THREE.DoubleSide
        });
        const cloakMesh = new THREE.Mesh(geos.cloak, cloakMat);
        cloakMesh.position.y = -0.32;
        cloakMesh.castShadow = true;
        cloakPivot.add(cloakMesh);
        torsoGroup.add(cloakPivot);
    }

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.84, 0);
    const head = new THREE.Mesh(geos.head, skinMat);
    head.castShadow = true;
    headGroup.add(head);

    const leftEar = new THREE.Mesh(geos.ear, skinMat);
    leftEar.scale.set(0.6, 1.1, 0.8);
    leftEar.position.set(-0.205, 0.0, -0.01);
    const rightEar = new THREE.Mesh(geos.ear, skinMat);
    rightEar.scale.set(0.6, 1.1, 0.8);
    rightEar.position.set(0.205, 0.0, -0.01);
    headGroup.add(leftEar, rightEar);

    const elderIds = new Set(['abraham', 'moses', 'elijah', 'isaiah', 'daniel', 'paul', 'peter']);
    const femaleIds = new Set(['ruth', 'esther', 'mary', 'deborah', 'miriam']);
    const figId = String(figure?.id || '').toLowerCase();
    const isElder = !isVillager ? elderIds.has(figId) : villagerIndex % 3 === 0;
    const isFemale = !isVillager ? femaleIds.has(figId) : villagerIndex % 3 === 2;
    const hairColor = isElder ? 0xdad5cc : 0x4a3222;
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 });

    const leftEye = new THREE.Mesh(geos.eye, eyeGlossMat);
    leftEye.position.set(-0.072, 0.02, 0.195);
    const leftGlint = new THREE.Mesh(geos.glint, eyeHighlightMat);
    leftGlint.position.set(-0.064, 0.03, 0.215);
    const rightEye = new THREE.Mesh(geos.eye, eyeGlossMat);
    rightEye.position.set(0.072, 0.02, 0.195);
    const rightGlint = new THREE.Mesh(geos.glint, eyeHighlightMat);
    rightGlint.position.set(0.08, 0.03, 0.215);

    const leftBrow = new THREE.Mesh(geos.brow, hairMat);
    leftBrow.rotation.z = Math.PI / 2 + 0.08;
    leftBrow.position.set(-0.072, 0.068, 0.195);
    const rightBrow = new THREE.Mesh(geos.brow, hairMat);
    rightBrow.rotation.z = Math.PI / 2 - 0.08;
    rightBrow.position.set(0.072, 0.068, 0.195);

    const nose = new THREE.Mesh(geos.nose, skinMat);
    nose.position.set(0, -0.005, 0.214);
    headGroup.add(leftEye, leftGlint, rightEye, rightGlint, leftBrow, rightBrow, nose);

    if (!isFemale && (!isVillager || villagerIndex % 2 === 0)) {
        const beard = new THREE.Mesh(geos.beard, hairMat);
        beard.scale.set(1.05, 1.32, 0.85);
        beard.position.set(0, -0.145, 0.115);
        const leftMustache = new THREE.Mesh(geos.mustache, hairMat);
        leftMustache.rotation.z = Math.PI / 2 - 0.35;
        leftMustache.position.set(-0.045, -0.045, 0.195);
        const rightMustache = new THREE.Mesh(geos.mustache, hairMat);
        rightMustache.rotation.z = Math.PI / 2 + 0.35;
        rightMustache.position.set(0.045, -0.045, 0.195);
        headGroup.add(beard, leftMustache, rightMustache);
    }

    const hairCap = new THREE.Mesh(geos.hairCap, hairMat);
    hairCap.rotation.x = -0.34;
    hairCap.position.set(0, 0.045, -0.028);

    const topWave = new THREE.Mesh(geos.topWave, hairMat);
    topWave.scale.set(1.35, 0.72, 1.1);
    topWave.position.set(0, 0.165, 0.02);

    const leftSideLock = new THREE.Mesh(geos.sideLock, hairMat);
    leftSideLock.scale.set(0.75, isFemale ? 1.85 : 1.15, 0.9);
    leftSideLock.position.set(-0.155, isFemale ? -0.04 : 0.01, -0.02);
    const rightSideLock = new THREE.Mesh(geos.sideLock, hairMat);
    rightSideLock.scale.set(0.75, isFemale ? 1.85 : 1.15, 0.9);
    rightSideLock.position.set(0.155, isFemale ? -0.04 : 0.01, -0.02);

    const backHair = new THREE.Mesh(isFemale ? geos.backHairFemale : geos.backHairMale, hairMat);
    backHair.scale.set(1.05, isFemale ? 1.4 : 1.0, 0.85);
    backHair.position.set(0, isFemale ? -0.08 : -0.01, -0.065);
    headGroup.add(hairCap, topWave, leftSideLock, rightSideLock, backHair);

    if (!isVillager) {
        headGroup.add(createHeadgearMesh(figure.headgear, accentColor, figure.element));
    }
    torsoGroup.add(headGroup);

    const buildArm = (side) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.215, 0.64, 0);
        const shoulder = new THREE.Mesh(geos.shoulder, robeMat);
        const upperArm = new THREE.Mesh(geos.upperArm, robeMat);
        upperArm.position.y = -0.105;
        const elbow = new THREE.Mesh(geos.elbow, robeMat);
        elbow.position.y = -0.21;
        const forearmGroup = new THREE.Group();
        forearmGroup.position.set(0, -0.21, 0);
        forearmGroup.rotation.x = -0.18;
        const forearm = new THREE.Mesh(geos.forearm, robeMat);
        forearm.position.y = -0.105;
        const cuff = new THREE.Mesh(geos.cuff, accentMat);
        cuff.position.y = -0.19;
        const hand = new THREE.Mesh(geos.hand, skinMat);
        hand.position.y = -0.235;
        forearmGroup.add(forearm, cuff, hand);
        pivot.add(shoulder, upperArm, elbow, forearmGroup);
        return pivot;
    };

    const leftArmPivot = buildArm(-1);
    const rightArmPivot = buildArm(1);

    const figureProps = getFigureProps(figure);
    if (!isVillager) {
        for (const { prop, hand } of figureProps) {
            const propMesh = createPropMesh(prop, figure.element);
            propMesh.position.set(0, -0.43, 0.11);
            if (hand === 'L') propMesh.scale.x = -1;
            (hand === 'L' ? leftArmPivot : rightArmPivot).add(propMesh);
        }
    }
    if (!isVillager && (figure.id === 'moses' || figureProps.some(({ prop }) => prop === 'staff'))) {
        const tabletShape = new THREE.Shape();
        tabletShape.moveTo(-0.075, -0.085);
        tabletShape.lineTo(0.075, -0.085);
        tabletShape.lineTo(0.075, 0.055);
        tabletShape.absarc(0.0375, 0.055, 0.0375, 0, Math.PI, false);
        tabletShape.absarc(-0.0375, 0.055, 0.0375, 0, Math.PI, false);
        tabletShape.closePath();
        const tabletGeo = new THREE.ExtrudeGeometry(tabletShape, {
            depth: 0.026,
            bevelEnabled: true,
            bevelThickness: 0.006,
            bevelSize: 0.006,
            bevelSegments: 3
        });
        const tabletMat = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.68 });
        const tablet = new THREE.Mesh(tabletGeo, tabletMat);
        tablet.position.set(0, -0.4, 0.11);
        tablet.rotation.y = 0.22;
        leftArmPivot.add(tablet);
    }

    torsoGroup.add(leftArmPivot, rightArmPivot);
    root.add(torsoGroup);

    return {
        isGlb: false,
        root,
        torsoGroup,
        headGroup,
        cloakPivot,
        leftLegPivot,
        rightLegPivot,
        leftArmPivot,
        rightArmPivot
    };
}

// Build rigged Quaternius CC0 GLB humanoid with biblical robe tint, headgear & hand prop
function buildGlbCharacterRig(templateGltf, figure, isVillager = false, villagerIndex = 0) {
    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(templateGltf.scene);
    cloned.traverse(node => {
        if (node.isMesh) {
            node.boundingBox = null;
            node.boundingSphere = null;
        }
    });
    cloned.updateMatrixWorld(true);

    // Measure height in skinned world space and normalize to Jerusalem world scale
    const box = new THREE.Box3().setFromObject(cloned);
    const height = Math.max(box.max.y - box.min.y, 0.5);
    const targetHeight = isVillager ? 3.05 : PROP_REFERENCE_CHARACTER_HEIGHT;
    const normScale = targetHeight / height;
    cloned.scale.setScalar(normScale);
    cloned.position.y = -box.min.y * normScale;
    cloned.updateMatrixWorld(true);

    const robePalette = ['#9c6644', '#6b705c', '#7f4f24', '#4a5759', '#b08968', '#52796f', '#8d5b4c'];
    const robeColor = new THREE.Color(
        isVillager ? robePalette[villagerIndex % robePalette.length] : (figure.robeColor || '#6d3b47')
    );
    const accentColor = new THREE.Color(isVillager ? '#e9d8a6' : (figure.accentColor || '#f6bd60'));

    const bones = {};
    let hasCustomTexture = false;
    cloned.traverse(node => {
        if (node.isBone) {
            bones[node.name] = node;
            const dotted = node.name.replace(
                /(UpperArm|LowerArm|UpperLeg|LowerLeg|Hand|Foot|Shoulder|Toes)(L|R)$/,
                '$1.$2'
            );
            if (dotted !== node.name && !bones[dotted]) {
                bones[dotted] = node;
            }
        }
        if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
            const srcMats = Array.isArray(node.material) ? node.material : [node.material];
            const nextMats = srcMats.map(m => {
                if (!m) return m;
                const mat = m.clone();
                const hasBakedMap = Boolean(mat.map);
                if (hasBakedMap) {
                    hasCustomTexture = true;
                    if (mat.color) mat.color.setHex(0xffffff);
                    mat.roughness = mat.roughnessMap ? 0.92 : clamp(mat.roughness ?? 0.78, 0.55, 0.9);
                    mat.metalness = mat.metalnessMap ? 0.15 : 0.04;
                    if (mat.emissive) {
                        mat.emissive.setHex(0x000000);
                        mat.emissiveIntensity = 0;
                    }
                    return mat;
                }
                const mName = (mat.name || '').toLowerCase();
                // Preserve skin, eyes, eyebrows, hair, metal; gently tint garments to keep sculpted detail
                const keepOriginal = /skin|eye|brow|hair|beard|moustache|gold|metal/.test(mName);
                if (!keepOriginal && mat.color) {
                    if (/vest|accent|yellow|light|red|white|beige/.test(mName)) {
                        mat.color.lerp(accentColor, 0.45);
                    } else {
                        mat.color.lerp(robeColor, 0.52);
                    }
                }
                mat.roughness = clamp((mat.roughness ?? 0.65), 0.38, 0.78);
                mat.metalness = /gold|metal/.test(mName) ? 0.65 : 0.05;
                if (mat.emissive) {
                    mat.emissive.copy(mat.color || new THREE.Color(0x222222));
                    mat.emissiveIntensity = 0.06;
                }
                return mat;
            });
            node.material = Array.isArray(node.material) ? nextMats : nextMats[0];
        }
    });

    // Save rest pose quaternions & character-space local rotation axes so procedural walk/idle never drifts or twists off-axis
    const restRot = {};
    const restQuat = {};
    const localAxisX = {};
    const localAxisY = {};
    const localAxisZ = {};
    const worldQuat = new THREE.Quaternion();
    const invWorldQuat = new THREE.Quaternion();
    for (const key of ['Hips', 'Head', 'UpperArm.L', 'LowerArm.L', 'UpperArm.R', 'LowerArm.R', 'UpperLeg.L', 'LowerLeg.L', 'UpperLeg.R', 'LowerLeg.R', 'Foot.L', 'Foot.R']) {
        const bone = bones[key];
        if (!bone) continue;
        restRot[key] = bone.rotation.clone();
        restQuat[key] = bone.quaternion.clone();
        bone.getWorldQuaternion(worldQuat);
        invWorldQuat.copy(worldQuat).invert();
        localAxisX[key] = new THREE.Vector3(1, 0, 0).applyQuaternion(invWorldQuat).normalize();
        localAxisY[key] = new THREE.Vector3(0, 1, 0).applyQuaternion(invWorldQuat).normalize();
        localAxisZ[key] = new THREE.Vector3(0, 0, 1).applyQuaternion(invWorldQuat).normalize();
    }
    const hipsBaseY = bones.Hips ? bones.Hips.position.y : 0;

    // Attach biblical prop only for legacy untextured models; custom Chibi Clay GLBs use handSocket for prop GLBs
    if (!hasCustomTexture && !isVillager && figure) {
        for (const { prop, hand } of getFigureProps(figure)) {
            if (bones[`Hand.${hand}`]) continue;
            const propMesh = createPropMesh(prop, figure.element);
            propMesh.scale.setScalar(hand === 'L' ? -0.95 : 0.95);
            propMesh.position.set(hand === 'L' ? -0.45 : 0.45, targetHeight * 0.42, 0.24);
            root.add(propMesh);
        }
    }

    root.add(cloned);
    const { handSockets, gripFrames, handSocket, gripFrame } = createCharacterHandRig(bones);
    return {
        isGlb: true,
        hasCustomTexture,
        root,
        bones,
        restRot,
        restQuat,
        localAxisX,
        localAxisY,
        localAxisZ,
        hipsBaseY,
        normScale,
        armDropAngle: hasCustomTexture ? 0.38 : 0,
        handSocket: handSocket || null,
        gripFrame,
        handSockets,
        gripFrames
    };
}

function buildFacilityMesh(id, level, maxLevel, sanctuaryLevel = 0, sharedMats = {}) {
    const group = new THREE.Group();
    const finishFacility = () => {
        const buildingBounds = new THREE.Box3();
        group.traverse(object => {
            if (object.isMesh && object.name !== 'facility-glow-ring') {
                buildingBounds.expandByObject(object);
            }
        });
        group.userData.buildingTopY = buildingBounds.isEmpty() ? 3 : buildingBounds.max.y;

        const glowTexture = facilityGlowTexture || (() => {
            const canvas = document.createElement('canvas');
            canvas.width = 128;
            canvas.height = 128;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Unable to create the facility glow texture');
            const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 62);
            gradient.addColorStop(0, 'rgba(255, 222, 128, 0.45)');
            gradient.addColorStop(0.28, 'rgba(255, 195, 75, 0.24)');
            gradient.addColorStop(0.58, 'rgba(255, 172, 50, 0.08)');
            gradient.addColorStop(0.82, 'rgba(255, 160, 40, 0.015)');
            gradient.addColorStop(1, 'rgba(255, 160, 40, 0)');
            context.fillStyle = gradient;
            context.fillRect(0, 0, 128, 128);
            facilityGlowTexture = new THREE.CanvasTexture(canvas);
            facilityGlowTexture.colorSpace = THREE.SRGBColorSpace;
            return facilityGlowTexture;
        })();
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
            map: glowTexture,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthTest: false,
            depthWrite: false,
            toneMapped: false
        }));
        glow.name = 'facility-glow';
        const isSanctuary = id === 'sanctuary';
        glow.position.y = isSanctuary ? 4.5 : 3.0;
        glow.scale.setScalar(isSanctuary ? 32 : 24);
        glow.renderOrder = 2;
        group.add(glow);

        const halo = new THREE.Mesh(
            new THREE.TorusGeometry(isSanctuary ? 7.3 : 4.15, 0.1, 8, 48),
            new THREE.MeshBasicMaterial({
                color: 0xffc763,
                transparent: true,
                opacity: 0.86,
                depthWrite: false,
                toneMapped: false
            })
        );
        halo.name = 'facility-glow-ring';
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.48;
        group.add(halo);
        return group;
    };
    const stoneMat = sharedMats.limestone || new THREE.MeshStandardMaterial({ color: 0xe3d5be, roughness: 0.85 });
    const darkStoneMat = sharedMats.trim || new THREE.MeshStandardMaterial({ color: 0xb0a18d, roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4b942, metalness: 0.72, roughness: 0.24 });
    const roofMat = sharedMats.roof || new THREE.MeshStandardMaterial({ color: 0xa44a3f, roughness: 0.84 });
    const waterMat = sharedMats.water || new THREE.MeshStandardMaterial({
        color: 0x3ba8d8,
        emissive: 0x134b68,
        emissiveIntensity: 0.35,
        roughness: 0.14,
        metalness: 0.35
    });
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.86 });

    const landmarkScale = id === 'sanctuary' ? 1.85 : 1.75;

    if (id === 'sanctuary') {
        const sLevel = sanctuaryLevel;
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.0, 9.2), stoneMat);
        plinth.position.y = 0.4;
        plinth.receiveShadow = true;
        plinth.castShadow = true;
        group.add(plinth);

        if (sLevel === 0) {
            const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7, 1), darkStoneMat);
            rock.scale.set(1.5, 0.55, 1.3);
            rock.position.y = 1.1;
            const tent = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.2, 4), new THREE.MeshStandardMaterial({ color: 0xc2956e, roughness: 0.9 }));
            tent.rotation.y = Math.PI / 4;
            tent.position.y = 2.1;
            tent.castShadow = true;
            group.add(rock, tent);
        } else if (sLevel === 1) {
            const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 3.6), woodMat);
            cabin.position.y = 2.0;
            cabin.castShadow = true;
            const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.8, 4), roofMat);
            roof.rotation.y = Math.PI / 4;
            roof.position.y = 3.9;
            roof.castShadow = true;
            group.add(cabin, roof);
        } else if (sLevel === 2) {
            const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.8, 4.6), stoneMat);
            body.position.y = 2.3;
            body.castShadow = true;
            const dome = new THREE.Mesh(new THREE.SphereGeometry(1.8, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), darkStoneMat);
            dome.position.y = 3.7;
            dome.castShadow = true;
            group.add(body, dome);
        } else if (sLevel === 3) {
            const court = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 5.6), stoneMat);
            court.position.y = 2.5;
            court.castShadow = true;
            for (let i = -2; i <= 2; i += 2) {
                const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.1, 10), goldMat);
                col.position.set(i * 1.1, 2.5, 2.9);
                group.add(col);
            }
            const roof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.5, 6.0), darkStoneMat);
            roof.position.y = 4.35;
            group.add(court, roof);
        } else {
            const mainHall = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.8, 5.8), stoneMat);
            mainHall.position.y = 2.8;
            mainHall.castShadow = true;
            const goldDome = new THREE.Mesh(new THREE.SphereGeometry(2.35, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), goldMat);
            goldDome.position.y = 4.6;
            goldDome.castShadow = true;
            const spire = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.4, 8), goldMat);
            spire.position.y = 7.2;
            for (let xOff = -2.6; xOff <= 2.6; xOff += 1.3) {
                const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 3.8, 10), goldMat);
                col.position.set(xOff, 2.8, 3.05);
                group.add(col);
            }
            group.add(mainHall, goldDome, spire);
        }
        return finishFacility();
    }

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.45, 16), darkStoneMat);
    pad.position.y = 0.25;
    pad.receiveShadow = true;
    group.add(pad);

    const inner = new THREE.Group();
    inner.scale.setScalar(landmarkScale);
    group.add(inner);

    if (id === 'garden') {
        const poolRadius = 1.5 + level * 0.15;
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(poolRadius, poolRadius + 0.1, 0.25, 32), waterMat);
        pool.position.y = 0.25;
        pool.receiveShadow = true;
        inner.add(pool);
        const poolSurface = new THREE.Mesh(new THREE.CircleGeometry(poolRadius - 0.08, 32), waterMat);
        poolSurface.rotation.x = -Math.PI / 2;
        poolSurface.position.y = 0.38;
        inner.add(poolSurface);
        const basinRim = new THREE.Mesh(
            new THREE.RingGeometry(poolRadius - 0.08, poolRadius + 0.14, 32),
            stoneMat
        );
        basinRim.rotation.x = -Math.PI / 2;
        basinRim.position.y = 0.39;
        basinRim.receiveShadow = true;
        inner.add(basinRim);
        const fountainHeight = 0.8 + level * 0.35;
        const fountain = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, fountainHeight, 16), stoneMat);
        fountain.position.y = 0.65;
        fountain.castShadow = true;
        inner.add(fountain);
        const fountainTop = fountain.position.y + fountainHeight / 2;
        const jetMaterial = new THREE.MeshBasicMaterial({
            color: 0x9beaff,
            transparent: true,
            opacity: 0.82,
            depthWrite: false
        });
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.12, 0.58, 12), jetMaterial);
        jet.position.y = fountainTop + 0.29;
        inner.add(jet);
        const sprayCount = 18;
        const sprayPositions = new Float32Array(sprayCount * 3);
        const sprayPhases = [];
        for (let i = 0; i < sprayCount; i++) sprayPhases.push(i / sprayCount);
        const sprayGeometry = new THREE.BufferGeometry();
        sprayGeometry.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3));
        const sprayPoints = new THREE.Points(
            sprayGeometry,
            new THREE.PointsMaterial({
                color: 0xd7f8ff,
                size: 0.16,
                transparent: true,
                opacity: 0.88,
                depthWrite: false
            })
        );
        inner.add(sprayPoints);
        const rippleRings = [0, 0.5].map(phase => {
            const material = new THREE.MeshBasicMaterial({
                color: 0xa5efff,
                transparent: true,
                opacity: 0.48,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 24), material);
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.395;
            inner.add(ring);
            return { mesh: ring, phase };
        });
        group.userData.fountainRig = { jet, fountainTop, sprayPoints, sprayPhases, rippleRings };
        for (let i = 0; i < 2 + level; i++) {
            const angle = (i / (2 + level)) * Math.PI * 2;
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 6), woodMat);
            trunk.position.set(Math.cos(angle) * 1.4, 0.6, Math.sin(angle) * 1.4);
            const crown = new THREE.Mesh(new THREE.SphereGeometry(0.48, 8, 8), treeMat);
            crown.position.set(Math.cos(angle) * 1.4, 1.25, Math.sin(angle) * 1.4);
            crown.castShadow = true;
            inner.add(trunk, crown);
        }
    } else if (id === 'grove') {
        const press = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.65, 12), darkStoneMat);
        press.position.y = 0.5;
        press.castShadow = true;
        inner.add(press);
        if (level >= 2) {
            const roof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.95, 6), woodMat);
            roof.position.y = 1.45;
            inner.add(roof);
        }
        const treeCount = 3 + level * 2;
        for (let i = 0; i < treeCount; i++) {
            const a = (i / treeCount) * Math.PI * 2 + 0.3;
            const r = 1.15 + (i % 2) * 0.45;
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.85, 6), woodMat);
            trunk.position.set(Math.cos(a) * r, 0.55, Math.sin(a) * r);
            const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), new THREE.MeshStandardMaterial({ color: 0x628b48, roughness: 0.88 }));
            leaves.position.set(Math.cos(a) * r, 1.2, Math.sin(a) * r);
            leaves.castShadow = true;
            inner.add(trunk, leaves);
        }
    } else if (id === 'lumberyard') {
        const hall = new THREE.Mesh(new THREE.BoxGeometry(1.9 + level * 0.2, 1.1 + level * 0.2, 1.4), woodMat);
        hall.position.set(-0.2, 0.75 + level * 0.1, 0);
        hall.castShadow = true;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.95, 4), roofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(-0.2, 1.65 + level * 0.2, 0);
        inner.add(hall, roof);
        for (let s = 0; s < 2 + level; s++) {
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.2, 8), woodMat);
            log.rotation.z = Math.PI / 2;
            log.position.set(0.85, 0.35 + (s % 2) * 0.26, -0.5 + Math.floor(s / 2) * 0.35);
            inner.add(log);
        }
    } else if (id === 'village') {
        const hall = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 1.8), stoneMat);
        hall.position.set(-0.35, 1.1, 0);
        hall.castShadow = true;
        const hallRoof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.15, 4), roofMat);
        hallRoof.rotation.y = Math.PI / 4;
        hallRoof.position.set(-0.35, 2.55, 0);
        hallRoof.castShadow = true;
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.9, 0.12), woodMat);
        door.position.set(-0.35, 0.75, 0.92);
        const cottage = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.2), darkStoneMat);
        cottage.position.set(1.45, 0.8, -0.25);
        cottage.castShadow = true;
        const cottageRoof = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.8, 4), roofMat);
        cottageRoof.rotation.y = Math.PI / 4;
        cottageRoof.position.set(1.45, 1.75, -0.25);
        cottageRoof.castShadow = true;
        inner.add(hall, hallRoof, door, cottage, cottageRoof);
    } else if (id === 'walls') {
        const leftTower = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.7 + level * 0.35, 0.95), stoneMat);
        leftTower.position.set(-0.95, 1.0 + level * 0.15, 0);
        leftTower.castShadow = true;
        const rightTower = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.7 + level * 0.35, 0.95), stoneMat);
        rightTower.position.set(0.95, 1.0 + level * 0.15, 0);
        rightTower.castShadow = true;
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 0.7), darkStoneMat);
        bridge.position.set(0, 1.35 + level * 0.2, 0);
        inner.add(leftTower, rightTower, bridge);
    } else if (id === 'plaza') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.4, 8), stoneMat);
        base.position.y = 0.35;
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.3 + level * 0.25, 8), level >= 2 ? goldMat : stoneMat);
        pillar.position.y = 1.05;
        pillar.castShadow = true;
        const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.75, 6), roofMat);
        canopy.position.set(-0.8, 1.35, 0.6);
        inner.add(base, pillar, canopy);
    } else if (id === 'treasury') {
        const vault = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35 + level * 0.28, 1.75), stoneMat);
        vault.position.y = 0.85 + level * 0.14;
        vault.castShadow = true;
        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(0.85, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
            level >= 1 ? goldMat : darkStoneMat
        );
        dome.position.y = 1.55 + level * 0.28;
        inner.add(vault, dome);
    }

    return finishFacility();
}

class Zion3DSceneController {
    constructor() {
        this.sceneEl = null;
        this.canvas = null;
        this.renderer = null;
        this.scene = null;
        this.camera = null;
        this.controls = null;
        this.rafId = 0;
        this.targetFps = window.mapBibleSettings?.getSettings?.().graphicsFps || 30;

        this.quality = 'medium';
        this.worldGroup = null;
        this.facilityGroups = new Map();
        this.facilityHitboxes = [];
        this.redRoofHouses = [];
        this.figureActors = [];
        this.selectedFigureActor = null;
        this.villagerActors = [];
        this.donkeyActors = [];
        this.pastureAnimals = [];
        this.particleSystems = [];
        this.swayingTrees = [];
        this.birds = [];
        this.riverWaterStations = [];
        this.riverFlowPoints = null;
        this.riverFlowData = [];
        this.nightLampSprites = [];
        this.nightPointLights = [];
        this.windowGlowMat = null;
        this.holyLightSprite = null;
        this.holyPointLight = null;
        this.dustPoints = null;
        this.rainLines = null;
        this.waterFlowTex = null;
        this.cloudShadowMesh = null;
        this.starField = null;

        this.sky = null;
        this.pmremGenerator = null;
        this.envTarget = null;
        this.sunLight = null;
        this.hemiLight = null;
        this.fillLight = null;
        this.ambientLight = null;

        // Shared PBR materials upgraded asynchronously when textures finish downloading
        this.sharedMats = {};
        this.riverSurfaceMaterial = null;
        this.pbrTextures = {};
        this.pbrLoaded = false;
        this.pbrDetailLoaded = false;
        this.pbrLoadPromise = null;
        this.glbTemplates = {};
        this.glbLoadingPromises = new Map();
        this.pendingCharacterKeys = new Set();
        this.characterLoadBatch = null;
        this.glbLoaded = false;
        this.characterLoader = null;
        this.natureTemplates = {};
        this.natureLoadPromise = null;
        this.natureLoaded = false;
        this.treeGroup = null;
        this.treeSpecs = [];

        // Atmosphere & day/night state (cycleTime 0..1: 0.22=dawn, 0.5=noon, 0.78=sunset, 0.95=night)
        this.atmosphereModeIndex = 0;
        this.cycleTime = 0.48;
        this.autoDayElapsed = AUTO_DAY_PHASE_SECONDS;
        this.rainIntensity = 0;
        this.autoRainTimer = AUTO_DAY_CYCLE_SECONDS;
        this.autoRainRemaining = 0;
        this.lastEnvUpdateTime = -100;
        this.lastEnvAtmosphereId = null;

        this.raycaster = new THREE.Raycaster();
        this.pointerDownPos = { x: 0, y: 0 };
        this.pointer = new THREE.Vector2();
        this.touchGesture = null;

        this.selectedFacilityId = null;
        this.selectedFigureActor = null;
        this.murmurLayer = null;
        this.murmurCooldown = getNextMurmurDelay();
        this.defaultView = null;
        this.compassNeedle = null;
        this.compassDirection = new THREE.Vector3();
        this.inspectorEl = null;
        this.landmarkDialog = null;
        this.recruitDialog = null;
        this.gateDialog = null;
        this.gateNoticeTimer = null;
        this.gatePress = null;

        this.lastSignature = '';
        this.lastFrameTime = performance.now();
        this.clockTime = 0;
        this.particleSpawnTimer = 0;

        this.isTransitioning = false;
        this.enteringFromTop = false;
        this.enterStartTime = 0;
        this.exitAnimActive = false;
        this.exitAnimStartTime = 0;
        this.exitStartCamPos = new THREE.Vector3();
        this.exitStartTarget = new THREE.Vector3();
        this.focusAnim = null;
        this.transitionCooldownUntil = 0;

        this.idleDisposeTimer = null;
        this.disposed = false;
        this.animate = this.animate.bind(this);
        this.handleResize = this.handleResize.bind(this);
        this.onSettingsChanged = this.onSettingsChanged.bind(this);
        this.onProgressOpened = this.onProgressOpened.bind(this);
        this.onProgressClosed = this.onProgressClosed.bind(this);
        this.onVisibilityChange = this.onVisibilityChange.bind(this);
        this.onWindowPointerUp = this.onWindowPointerUp.bind(this);
        this.onWindowPointerCancel = this.onWindowPointerCancel.bind(this);
        this.onProgressRendered = this.onProgressRendered.bind(this);
        this.onContextLost = this.onContextLost.bind(this);
        this.onContextRestored = this.onContextRestored.bind(this);
        this.onCanvasPointerDown = null;
        this.onCanvasPointerUp = null;
    }

    resolveQuality() {
        return window.mapBibleSettings?.getEffectiveGraphicsQuality?.() || 'medium';
    }

    init() {
        const sceneEl = document.getElementById('progressVillageScene');
        if (!sceneEl) return false;
        if (this.sceneEl === sceneEl && this.renderer) return true;
        this.cancelIdleTeardown();
        this.disposed = false;

        this.sceneEl = sceneEl;
        this.sceneEl.classList.add('has-zion-3d');
        this.quality = this.resolveQuality();
        this.ensureOverlayElements();

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: this.quality !== 'low',
            powerPreference: 'high-performance'
        });
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 0.82;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xd5ecf2);
        this.scene.environmentIntensity = 0.1;
        this.scene.fog = new THREE.FogExp2(0xd5ecf2, HORIZON_FOG_DENSITY);

        this.defaultView = getDefaultZionView();
        this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, CAMERA_FAR_PLANE);
        this.camera.position.copy(this.defaultView.cameraPosition);

        this.controls = new OrbitControls(this.camera, this.canvas);
        this.controls.addEventListener('start', () => {
            this.focusAnim = null;
        });
        this.controls.target.copy(this.defaultView.target);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.09;
        this.controls.rotateSpeed = 0.65;
        this.controls.zoomSpeed = 0.85;
        this.controls.enablePan = true;
        this.controls.screenSpacePanning = false;
        this.controls.touches = {
            ONE: THREE.TOUCH.PAN,
            TWO: THREE.TOUCH.DOLLY_ROTATE
        };
        if (this.canvas?.style) {
            this.canvas.style.touchAction = 'none';
        }
        this.controls.minDistance = 12;
        this.controls.maxDistance = getCameraMaxDistance();
        this.controls.maxPolarAngle = CAMERA_MAX_POLAR_ANGLE;
        if (this.focusAnim) {
            const elapsed = performance.now() - this.focusAnim.startTime;
            const t = clamp(elapsed / this.focusAnim.duration, 0, 1);
            const ease = 1 - Math.pow(1 - t, 3);
            this.camera.position.lerpVectors(this.focusAnim.startCamPos, this.focusAnim.endCamPos, ease);
            this.controls.target.lerpVectors(this.focusAnim.startTarget, this.focusAnim.endTarget, ease);
            if (t >= 1) {
                this.focusAnim = null;
            }
        } else if (this.followedActor?.rig?.root) {
            const p = this.followedActor.rig.root.position;
            const desiredTargetX = p.x;
            const desiredTargetY = p.y + 1.5;
            const desiredTargetZ = p.z;
            const dx = desiredTargetX - this.controls.target.x;
            const dy = desiredTargetY - this.controls.target.y;
            const dz = desiredTargetZ - this.controls.target.z;
            this.controls.target.set(desiredTargetX, desiredTargetY, desiredTargetZ);
            this.camera.position.x += dx;
            this.camera.position.y += dy;
            this.camera.position.z += dz;
        }

        this.controls.update();
        clampCameraPan(this.camera.position, this.controls.target);

        this.initSharedMaterials();
        this.buildSkyAndLights();
        this.worldGroup = new THREE.Group();
        this.scene.add(this.worldGroup);
        this.buildJerusalemTerrain();
        this.buildOldCityArchitecture();
        this.buildPastureAnimals();
        this.buildAmbientLifeAndWeather();
        this.applyQualityProfile(this.quality);

        this.bindCanvasEvents();
        this.handleResize();
        this.syncFromProgressState(true);
        this.renderer.render(this.scene, this.camera);
        this.sceneEl.classList.add('is-3d-ready');

        this.syncAnimationLoop();
        return true;
    }

    initSharedMaterials() {
        this.sharedMats = {
            terrain: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.92,
                metalness: 0.02
            }),
            limestone: new THREE.MeshStandardMaterial({
                color: 0xe2d3b5,
                roughness: 0.88,
                metalness: 0.02
            }),
            trim: new THREE.MeshStandardMaterial({
                color: 0xc5b18f,
                roughness: 0.9,
                metalness: 0.02
            }),
            plaster: new THREE.MeshStandardMaterial({
                color: 0xf1e5cf,
                roughness: 0.85,
                metalness: 0.02
            }),
            roof: new THREE.MeshStandardMaterial({
                color: 0xb86649,
                roughness: 0.82,
                metalness: 0.04
            }),
            water: new THREE.MeshPhysicalMaterial({
                color: 0x45b3e0,
                map: (this.waterFlowTex = createFlowingWaterTexture()),
                emissive: 0x0f3c54,
                emissiveIntensity: 0.12,
                roughness: 0.18,
                metalness: 0.04,
                clearcoat: 0.78,
                clearcoatRoughness: 0.14
            }),
            waterVolume: new THREE.MeshStandardMaterial({
                color: 0x173f4a,
                roughness: 1,
                metalness: 0,
                envMapIntensity: 0,
                side: THREE.DoubleSide
            })
        };
        this.riverSurfaceMaterial = this.sharedMats.water.clone();
        this.riverSurfaceMaterial.color.setHex(0x84a8a6);
        this.riverSurfaceMaterial.emissive.setHex(0x0b2427);
        this.riverSurfaceMaterial.emissiveIntensity = 0.065;
        this.riverSurfaceMaterial.roughness = 1;
        this.riverSurfaceMaterial.metalness = 0;
        this.riverSurfaceMaterial.clearcoat = 0;
        this.riverSurfaceMaterial.clearcoatRoughness = 1;
        this.riverSurfaceMaterial.envMapIntensity = 0;
        this.riverSurfaceMaterial.reflectivity = 0;
        this.riverSurfaceMaterial.specularIntensity = 0;
        this.windowGlowMat = new THREE.MeshStandardMaterial({
            color: 0x3a2d21,
            emissive: 0xffb347,
            emissiveIntensity: 0,
            roughness: 0.4
        });
    }

    ensureOverlayElements() {
        const canvasHost = this.sceneEl.querySelector('#progressZion3DCanvas');
        if (canvasHost) {
            canvasHost.style.pointerEvents = 'none';
            canvasHost.style.display = 'none';
        }
        let canvas = this.sceneEl.querySelector('#zion3dCanvas');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'zion3dCanvas';
            canvas.className = 'zion-3d-canvas';
            canvas.style.position = 'absolute';
            canvas.style.inset = '0';
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.style.display = 'block';
            canvas.style.zIndex = '1';
            canvas.style.touchAction = 'none';
            this.sceneEl.prepend(canvas);
        }
        this.canvas = canvas;

        let murmurLayer = this.sceneEl.querySelector('#zionMurmurLayer, .zion-murmur-layer');
        if (!murmurLayer) {
            murmurLayer = document.createElement('div');
            murmurLayer.id = 'zionMurmurLayer';
            murmurLayer.className = 'zion-murmur-layer';
            murmurLayer.setAttribute('aria-hidden', 'true');
            this.sceneEl.appendChild(murmurLayer);
        }
        this.murmurLayer = murmurLayer;

        this.compassNeedle = document.getElementById('zionCompassNeedle');

        let inspector = this.sceneEl.querySelector('#zionFacilityInspector, .zion-facility-inspector');
        if (!inspector) {
            inspector = document.createElement('aside');
            inspector.id = 'zionFacilityInspector';
            inspector.className = 'zion-facility-inspector';
            inspector.hidden = true;
            this.sceneEl.appendChild(inspector);
        }
        this.inspectorEl = inspector;

        this.landmarkDialog = document.getElementById('zionLandmarkDialog');
        if (this.landmarkDialog && !this.landmarkDialog.dataset.zionBound) {
            this.landmarkDialog.dataset.zionBound = '1';
            document.getElementById('zionLandmarkDialogClose')?.addEventListener('click', () => {
                this.landmarkDialog.close();
            });
            this.landmarkDialog.addEventListener('click', event => {
                if (event.target === this.landmarkDialog) this.landmarkDialog.close();
            });
            this.landmarkDialog.addEventListener('close', () => {
                const selectedGroup = this.facilityGroups.get(this.selectedFacilityId);
                const selectionRing = selectedGroup?.getObjectByName('facility-selection-ring');
                if (selectionRing) selectedGroup.remove(selectionRing);
                this.selectedFacilityId = null;
                document.querySelectorAll('.is-selected-facility').forEach(element => {
                    element.classList.remove('is-selected-facility');
                });
                const grid = document.getElementById('progressLandmarksGrid');
                if (grid) {
                    grid.dataset.focusFacilityId = '';
                    grid.querySelectorAll('.progress-landmark-card').forEach(card => {
                        card.hidden = false;
                    });
                }
            });
        }

        this.recruitDialog = document.getElementById('zionRecruitDialog');
        if (this.recruitDialog && !this.recruitDialog.dataset.zionBound) {
            this.recruitDialog.dataset.zionBound = '1';
            document.getElementById('zionRecruitDialogClose')?.addEventListener('click', () => {
                this.recruitDialog.close();
            });
        }

        this.gateDialog = document.getElementById('zionGateDialog');
        if (this.gateDialog && !this.gateDialog.dataset.zionBound) {
            this.gateDialog.dataset.zionBound = '1';
            document.getElementById('zionGateDialogClose')?.addEventListener('click', () => {
                this.closeGateNotice();
            });
            this.gateDialog.addEventListener('close', () => {
                clearTimeout(this.gateNoticeTimer);
                this.gateNoticeTimer = null;
                this.gatePress = null;
            });
        }

        const resetBtn = document.getElementById('zionCompass');
        if (resetBtn && !resetBtn.dataset.zionBound) {
            resetBtn.dataset.zionBound = '1';
            resetBtn.addEventListener('click', () => {
                window.mapBibleAudio?.playSfx?.('click');
                this.resetNorth();
            });
        }

        const atmosBtn = document.getElementById('zionAtmosphereToggle');
        if (atmosBtn && !atmosBtn.dataset.zionBound) {
            atmosBtn.dataset.zionBound = '1';
            atmosBtn.addEventListener('click', () => {
                window.mapBibleAudio?.playSfx?.('click');
                this.atmosphereModeIndex = (this.atmosphereModeIndex + 1) % ATMOSPHERE_MODES.length;
                const mode = ATMOSPHERE_MODES[this.atmosphereModeIndex];
                atmosBtn.textContent = mode.label;
                this.lastEnvUpdateTime = -100;
        this.lastEnvAtmosphereId = null;
            });
        }

        const legacyWalkers = document.getElementById('progressVillagerWalkers');
        if (legacyWalkers) {
            legacyWalkers.hidden = true;
            legacyWalkers.style.display = 'none';
        }
        Array.from(this.sceneEl.children).forEach(child => {
            if (!(child instanceof HTMLElement || child instanceof SVGElement)) return;
            const id = child.id || '';
            const cls = typeof child.className === 'string' ? child.className : '';
            if (
                id === 'zion3dCanvas' ||
                id === 'zionMurmurLayer' ||
                id === 'zionFacilityInspector' ||
                id === 'zionCompassRose' ||
                cls.includes('zion-') ||
                cls.includes('progress-village-meta')
            ) {
                return;
            }
            if (
                child.tagName.toLowerCase() === 'svg' ||
                /house|rock|sun|cloud|tree|sky|hill|walker/i.test(`${id} ${cls}`)
            ) {
                child.style.display = 'none';
            }
        });
    }

    buildSkyAndLights() {
        this.sky = new Sky();
        this.sky.scale.setScalar(1800);
        const skyUniforms = this.sky.material.uniforms;
        skyUniforms.turbidity.value = 3.2;
        skyUniforms.rayleigh.value = 1.1;
        skyUniforms.mieCoefficient.value = 0.0014;
        skyUniforms.mieDirectionalG.value = 0.965;
        this.scene.add(this.sky);

        this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        this.pmremGenerator.compileEquirectangularShader();

        this.hemiLight = new THREE.HemisphereLight(0xfff7e6, 0x6f7e5c, 0.72);
        this.scene.add(this.hemiLight);

        this.sunLight = new THREE.DirectionalLight(0xfff2d6, 1.05);
        this.sunLight.position.set(140, 180, 110);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.width = 2048;
        this.sunLight.shadow.mapSize.height = 2048;
        this.sunLight.shadow.camera.near = 40;
        this.sunLight.shadow.camera.far = 480;
        const d = 92;
        this.sunLight.shadow.camera.left = -d;
        this.sunLight.shadow.camera.right = d;
        this.sunLight.shadow.camera.top = d;
        this.sunLight.shadow.camera.bottom = -d;
        this.sunLight.shadow.bias = -0.0012;
        this.sunLight.shadow.normalBias = 0.08;
        this.scene.add(this.sunLight);

        this.fillLight = new THREE.DirectionalLight(0xb8dcf5, 0.42);
        this.fillLight.position.set(-85, 65, -75);
        this.scene.add(this.fillLight);

        this.ambientLight = new THREE.AmbientLight(0x88a4d4, 0.2);
        this.scene.add(this.ambientLight);

        // Starfield dome visible during twilight & night
        const starCount = 420;
        const starPos = new Float32Array(starCount * 3);
        const rand = seededRandom(9911);
        for (let i = 0; i < starCount; i++) {
            const theta = rand() * Math.PI * 2;
            const phi = Math.acos(0.18 + rand() * 0.82);
            const r = 680;
            starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
            starPos[i * 3 + 1] = r * Math.cos(phi);
            starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
        const starMat = new THREE.PointsMaterial({
            color: 0xfff8e7,
            size: 2.6,
            transparent: true,
            opacity: 0,
            fog: false,
            depthWrite: false
        });
        this.starField = new THREE.Points(starGeo, starMat);
        this.scene.add(this.starField);
    }

    applyQualityProfile(tier) {
        this.quality = tier;
        if (!this.renderer) return;

        const maxDpr = tier === 'high' ? 2 : (tier === 'medium' ? 1.5 : 1);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

        const enableShadows = tier !== 'low';
        this.renderer.shadowMap.enabled = enableShadows;
        if (this.sunLight) {
            this.sunLight.castShadow = enableShadows;
            const mapSize = tier === 'high' ? 2048 : 1024;
            if (this.sunLight.shadow.mapSize.width !== mapSize) {
                this.sunLight.shadow.mapSize.set(mapSize, mapSize);
                this.sunLight.shadow.map?.dispose();
                this.sunLight.shadow.map = null;
            }
        }

        // High quality uses direct WebGLRenderer with 2048px soft shadows & detail normal maps
        if (this.dustPoints) this.dustPoints.visible = tier !== 'low';
        if (this.cloudShadowMesh) this.cloudShadowMesh.visible = tier !== 'low';

        this.applyPbrTexturesToMaterials();
        this.handleResize();

        if (tier !== 'low') {
            if (!this.pbrLoaded || (tier === 'high' && !this.pbrDetailLoaded)) {
                void this.loadPbrTexturesInBackground();
            }
            if (!this.natureLoaded) void this.loadNatureModelsInBackground();
            this.syncFromProgressState(true);
        } else {
            this.syncFromProgressState(true);
        }
    }

    async loadPbrTexturesInBackground() {
        const needsDiffuse = !this.pbrLoaded;
        const needsDetail = this.quality === 'high' && !this.pbrDetailLoaded;
        if (!needsDiffuse && !needsDetail) return;
        if (this.pbrLoadPromise) {
            await this.pbrLoadPromise;
            if (this.quality === 'high' && !this.pbrDetailLoaded) {
                await this.loadPbrTexturesInBackground();
            }
            return;
        }

        const loader = new THREE.TextureLoader();
        const maxAniso = this.renderer ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) : 4;
        const loadDetails = this.quality === 'high';

        const loadOne = (url, isColor, repeatX, repeatY) => new Promise((resolve) => {
            loader.load(
                url,
                (tex) => {
                    tex.wrapS = THREE.RepeatWrapping;
                    tex.wrapT = THREE.RepeatWrapping;
                    tex.repeat.set(repeatX, repeatY);
                    tex.anisotropy = maxAniso;
                    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
                    resolve(tex);
                },
                undefined,
                () => resolve(null)
            );
        });

        const repeats = {
            limestone: [2, 1.5],
            plaster: [1.5, 1.5],
            terrain: [16, 16],
            roof: [2, 2]
        };

        const loadPromise = Promise.all(
            Object.entries(TEXTURE_PATHS).map(async ([key, paths]) => {
                const [rx, ry] = repeats[key];
                const existing = this.pbrTextures[key] || {};
                const [diff, nor, rough] = await Promise.all([
                    existing.diff ? Promise.resolve(existing.diff) : loadOne(paths.diff, true, rx, ry),
                    loadDetails && !existing.nor ? loadOne(paths.nor, false, rx, ry) : Promise.resolve(existing.nor || null),
                    loadDetails && !existing.rough ? loadOne(paths.rough, false, rx, ry) : Promise.resolve(existing.rough || null)
                ]);
                return [key, { diff, nor, rough }];
            })
        );
        this.pbrLoadPromise = loadPromise;
        let entries;
        try {
            entries = await loadPromise;
        } finally {
            this.pbrLoadPromise = null;
        }

        let anyLoaded = false;
        for (const [key, maps] of entries) {
            if (maps.diff) anyLoaded = true;
            this.pbrTextures[key] = maps;
        }
        if (anyLoaded) this.pbrLoaded = true;
        if (loadDetails) this.pbrDetailLoaded = true;
        this.applyPbrTexturesToMaterials();
        if (this.quality === 'high' && !loadDetails && !this.pbrDetailLoaded) {
            await this.loadPbrTexturesInBackground();
        }
    }

    applyPbrTexturesToMaterials() {
        const useDiff = this.quality !== 'low' && this.pbrLoaded;
        const useDetailMaps = this.quality === 'high' && this.pbrLoaded;

        const bind = (mat, pack, normalScale = 0.75) => {
            if (!mat || !pack) return;
            mat.map = useDiff ? (pack.diff || null) : null;
            mat.normalMap = useDetailMaps ? (pack.nor || null) : null;
            mat.normalScale?.set(normalScale, normalScale);
            mat.roughnessMap = useDetailMaps ? (pack.rough || null) : null;
            mat.needsUpdate = true;
        };

        bind(this.sharedMats.limestone, this.pbrTextures.limestone, 0.85);
        bind(this.sharedMats.trim, this.pbrTextures.limestone, 0.9);
        bind(this.sharedMats.plaster, this.pbrTextures.plaster, 0.55);
        bind(this.sharedMats.terrain, this.pbrTextures.terrain, 0.65);
        bind(this.sharedMats.roof, this.pbrTextures.roof, 0.8);

        // Use bright warm neutral tint when PBR diffuse maps are active so Jerusalem stone isn't darkened
        if (useDiff) {
            this.sharedMats.limestone.color.setHex(0xfff7e8);
            this.sharedMats.trim.color.setHex(0xf2e4cc);
            this.sharedMats.plaster.color.setHex(0xfffaf0);
            this.sharedMats.roof.color.setHex(0xf5e2d8);
        } else {
            this.sharedMats.limestone.color.setHex(0xe2d3b5);
            this.sharedMats.trim.color.setHex(0xc5b18f);
            this.sharedMats.plaster.color.setHex(0xf1e5cf);
            this.sharedMats.roof.color.setHex(0xb86649);
        }
    }

    getProtectedResources() {
        const protectedGeometries = new Set([
            UPGRADE_MARKER_STEM_GEOMETRY,
            UPGRADE_MARKER_DOT_GEOMETRY,
            ELEMENT_BURST_GEOMETRY,
            ...Object.values(proceduralCharGeos || {})
        ]);
        const protectedMaterials = new Set([
            LOCKED_FACILITY_MATERIAL,
            LOCKED_FACILITY_POINTS_MATERIAL,
            UPGRADE_MARKER_MATERIAL,
            this.riverSurfaceMaterial,
            this.windowGlowMat,
            ...Object.values(this.sharedMats || {})
        ]);
        for (const tpl of [...Object.values(this.glbTemplates || {}), ...Object.values(this.natureTemplates || {})]) {
            tpl?.scene?.traverse?.((node) => {
                if (!node.isMesh) return;
                if (node.geometry) protectedGeometries.add(node.geometry);
                const mats = Array.isArray(node.material) ? node.material : [node.material];
                for (const m of mats) if (m) protectedMaterials.add(m);
            });
        }
        return { protectedGeometries, protectedMaterials };
    }

    disposeObjectSubtree(root, fullDispose = false) {
        if (!root) return;
        const { protectedGeometries, protectedMaterials } = fullDispose
            ? { protectedGeometries: new Set(), protectedMaterials: new Set() }
            : this.getProtectedResources();
        root.traverse((node) => {
            if (node.isSkinnedMesh) node.skeleton.dispose();
            if (node.geometry && !protectedGeometries.has(node.geometry)) {
                node.geometry.dispose();
            }
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            for (const mat of mats) {
                if (!mat || protectedMaterials.has(mat)) continue;
                if (fullDispose) {
                    for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
                        mat[key]?.dispose?.();
                    }
                }
                mat.dispose?.();
            }
        });
    }

    getNeededCharacterKeys(figures = null) {
        if (this.quality === 'low') return [];
        const activeFigures = figures || window.mapBibleProgress?.getBiblicalFigures?.() || [];
        const keys = new Set(['donkey', 'cow', 'sheep', 'dove', ...VILLAGER_MODEL_KEYS]);
        for (const figure of activeFigures) {
            if (!figure?.unlocked) continue;
            const modelKey = FIGURE_MODEL_MAP[figure.id];
            if (modelKey && CUSTOM_GLB_FIGURES.has(figure.id) && CHARACTER_MODEL_PATHS[modelKey]) {
                keys.add(modelKey);
            }
            for (const { prop } of getFigureProps(figure)) {
                if (PROP_MODEL_PATHS[prop]) keys.add(prop);
            }
        }
        return Array.from(keys);
    }

    async ensureCharacterModelsLoaded(keys) {
        if (this.quality === 'low') return;
        const queue = this.pendingCharacterKeys;
        for (const key of keys) {
            if ((CHARACTER_MODEL_PATHS[key] || PROP_MODEL_PATHS[key]) &&
                !this.glbTemplates[key] && !this.glbLoadingPromises.has(key)) queue.add(key);
        }
        if (this.characterLoadBatch) return this.characterLoadBatch;
        if (queue.size === 0) return;

        if (!this.characterLoader) {
            this.characterLoader = createMeshoptGLTFLoader();
        }
        const loader = this.characterLoader;
        const maxConcurrency = 2;

        const loadKey = (key) => {
            if (this.glbTemplates[key]) return Promise.resolve(this.glbTemplates[key]);
            if (this.glbLoadingPromises.has(key)) return this.glbLoadingPromises.get(key);
            const url = CHARACTER_MODEL_PATHS[key] || PROP_MODEL_PATHS[key];
            const promise = new Promise((resolve) => {
                loader.load(url, (gltf) => resolve(gltf), undefined, (error) => {
                    console.error('[Zion3D] Failed to load model', { key, url, error });
                    resolve(null);
                });
            }).then((gltf) => {
                if (this.pendingCharacterKeys !== queue) return null;
                this.glbLoadingPromises.delete(key);
                if (gltf) {
                    this.glbTemplates[key] = gltf;
                    this.glbLoaded = true;
                    if (key === 'donkey') {
                        this.spawnAnimatedDonkeys();
                    } else if (key === 'cow' || key === 'sheep') {
                        this.rebuildPastureAnimalsWithGlb();
                    } else if (key === 'dove') {
                        this.rebuildBirdsWithGlb();
                    } else {
                        this.updateCharacterActorsForModelKey(key);
                    }
                }
                return gltf;
            });
            this.glbLoadingPromises.set(key, promise);
            return promise;
        };

        const batch = Promise.resolve().then(async () => {
            while (this.pendingCharacterKeys === queue && this.quality !== 'low' && queue.size) {
                const primary = Array.from(queue).filter(key => CHARACTER_MODEL_PATHS[key]);
                const next = (primary.length ? primary : Array.from(queue)).slice(0, maxConcurrency);
                for (const key of next) queue.delete(key);
                await Promise.all(next.map(loadKey));
            }
        }).finally(() => {
            if (this.characterLoadBatch === batch) this.characterLoadBatch = null;
        });
        this.characterLoadBatch = batch;
        return batch;
    }

    async loadCharacterModelsInBackground() {
        await this.ensureCharacterModelsLoaded(this.getNeededCharacterKeys());
    }

    async loadNatureModelsInBackground() {
        if (this.natureLoaded) return;
        if (this.natureLoadPromise) return this.natureLoadPromise;
        const loader = createMeshoptGLTFLoader();
        this.natureLoadPromise = Promise.all(
            Object.entries(NATURE_MODEL_PATHS).map(([key, url]) => new Promise((resolve) => {
                loader.load(url, gltf => resolve([key, gltf]), undefined, () => resolve([key, null]));
            }))
        ).then((entries) => {
            let count = 0;
            for (const [key, gltf] of entries) {
                if (gltf) {
                    this.natureTemplates[key] = gltf;
                    count++;
                }
            }
            if (count > 0) {
                this.natureLoaded = true;
                this.rebuildTrees();
            }
        }).finally(() => {
            this.natureLoadPromise = null;
        });
        return this.natureLoadPromise;
    }

    spawnAnimatedDonkeys() {
        const donkeyGltf = this.glbTemplates.donkey;
        if (!donkeyGltf || !this.worldGroup || this.donkeyActors.length > 0 || this.quality === 'low') return;

        const gateChoices = [OPEN_GATES[0], OPEN_GATES[2], OPEN_GATES[7]].filter(Boolean);
        gateChoices.forEach((gate, i) => {
            const walkClip = donkeyGltf.animations?.find(c => /walk/i.test(c.name)) || donkeyGltf.animations?.[0];
            const model = createGroundAnimalModel(donkeyGltf.scene, 'donkey', Boolean(walkClip));
            if (!model) return;

            const root = new THREE.Group();
            root.add(model);
            const dirX = Math.sin(gate.rotY);
            const dirZ = Math.cos(gate.rotY);
            const span = 13 + i * 2;
            const startPoint = { x: gate.x - dirX * span, z: gate.z - dirZ * span };
            const endPoint = { x: gate.x + dirX * span, z: gate.z + dirZ * span };
            const routeT = (i * 0.33 + 0.15) % 1;
            const routeDir = i % 2 === 0 ? 1 : -1;
            const x = THREE.MathUtils.lerp(startPoint.x, endPoint.x, routeT);
            const z = THREE.MathUtils.lerp(startPoint.z, endPoint.z, routeT);
            root.position.set(x, getTerrainSurfaceHeight(x, z), z);
            root.rotation.y = Math.atan2(dirX * routeDir, dirZ * routeDir);
            this.worldGroup.add(root);

            let mixer = null;
            if (walkClip) {
                mixer = new THREE.AnimationMixer(model);
                const action = mixer.clipAction(walkClip);
                action.timeScale = 0.85;
                action.play();
            }

            this.donkeyActors.push({
                root,
                model,
                mixer,
                startPoint,
                endPoint,
                routeT,
                routeDir,
                speed: (1 + i * 0.12) / (span * 2),
                walkSpeed: 1 + i * 0.12,
                phase: i * 1.4
            });
        });
    }

    rebuildPastureAnimalsWithGlb() {
        if (!this.worldGroup || this.quality === 'low') return;
        this.pastureAnimals = this.pastureAnimals.map(animal => {
            const gltf = this.glbTemplates[animal.kind];
            if (!gltf || animal.isGlb) return animal;
            const model = createGroundAnimalModel(gltf.scene, animal.kind);
            if (!model) return animal;
            this.worldGroup.remove(animal.root);
            this.disposeObjectSubtree(animal.root);

            const root = new THREE.Group();
            root.add(model);
            const nextAnimal = { root, model, isGlb: true, kind: animal.kind, placement: animal.placement };
            updatePastureAnimal(nextAnimal, this.clockTime);
            this.worldGroup.add(root);
            return nextAnimal;
        });
    }

    rebuildBirdsWithGlb() {
        const doveGltf = this.glbTemplates.dove;
        if (!doveGltf || !this.worldGroup || this.quality === 'low') return;
        for (const b of this.birds) {
            if (b.isGlb) continue;
            if (b.leftWing) b.root.remove(b.leftWing);
            if (b.rightWing) b.root.remove(b.rightWing);
            const model = SkeletonUtils.clone(doveGltf.scene);
            const box = new THREE.Box3().setFromObject(model);
            const w = Math.max(box.max.x - box.min.x, 0.3);
            const s = 1.6 / w;
            model.scale.setScalar(s);
            model.traverse(n => {
                if (n.isMesh) {
                    n.castShadow = true;
                }
            });
            b.root.add(model);
            b.model = model;
            b.baseScale = s;
            b.isGlb = true;
        }
    }

    buildJerusalemTerrain() {
        const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
        geo.rotateX(-Math.PI / 2);

        const pos = geo.attributes.position;
        const colors = new Float32Array(pos.count * 3);

        const limestoneColor = new THREE.Color(0xe6d7b9);
        const cityPlazaColor = new THREE.Color(0xefe3cb);
        const tmp = new THREE.Color();

        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const elevM = getElevationMeters(x, z);
            pos.setY(i, (elevM - 700) * 0.08 + 7.5);

            const insideCity = pointInPolygonXZ(x, z, WHOLE_CITY_WALL_XZ) ||
                pointInPolygonXZ(x, z, DAVID_CITY_WALL_XZ) ||
                pointInPolygonXZ(x, z, OLD_CITY_WALL_XZ);
            const insideTM = pointInPolygonXZ(x, z, TEMPLE_MOUNT_XZ);

            if (insideTM) {
                tmp.copy(cityPlazaColor);
            } else if (insideCity) {
                tmp.copy(limestoneColor).lerp(
                    TERRAIN_PALETTE.hillRock,
                    clamp((elevM - 730) / 40, 0, 0.45)
                );
            } else {
                setTerrainElevationColor(tmp, elevM);
            }

            const jerichoX = 37 - 0.04 * z;
            if (Math.abs(x - jerichoX) < 1.35 && z > -75 && z < 65) {
                tmp.lerp(cityPlazaColor, 0.55);
            }

            colors[i * 3] = tmp.r;
            colors[i * 3 + 1] = tmp.g;
            colors[i * 3 + 2] = tmp.b;
        }

        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        const mesh = new THREE.Mesh(geo, this.sharedMats.terrain);
        mesh.receiveShadow = true;
        this.worldGroup.add(mesh);

        const skirtGeo = new THREE.PlaneGeometry(
            TERRAIN_SKIRT_SIZE,
            TERRAIN_SKIRT_SIZE,
            TERRAIN_SKIRT_SEGMENTS,
            TERRAIN_SKIRT_SEGMENTS
        );
        skirtGeo.rotateX(-Math.PI / 2);
        const sPos = skirtGeo.attributes.position;
        const sColors = new Float32Array(sPos.count * 3);
        const halfInner = TERRAIN_SIZE * 0.5;
        const halfSkirt = TERRAIN_SKIRT_SIZE * 0.5;
        for (let i = 0; i < sPos.count; i++) {
            const x = sPos.getX(i);
            const z = sPos.getZ(i);
            const edgeDist = Math.max(Math.abs(x) - halfInner, Math.abs(z) - halfInner);
            const elevM = getElevationMeters(
                clamp(x, -halfInner, halfInner),
                clamp(z, -halfInner, halfInner)
            );
            const rollingHills = edgeDist > 0
                ? (Math.sin(x * 0.016) * Math.cos(z * 0.015) * 28 + Math.sin((x - z) * 0.008) * 16) * smoothstep(0, 220, edgeDist)
                : 0;
            const seamDrop = 18;
            const yOffset = edgeDist <= 0 ? -seamDrop : -seamDrop * (1 - smoothstep(0, 80, edgeDist));
            sPos.setY(i, (elevM + rollingHills - 700) * 0.08 + 7.5 + yOffset);

            const totalM = elevM + rollingHills;
            setTerrainElevationColor(tmp, totalM);
            sColors[i * 3] = tmp.r;
            sColors[i * 3 + 1] = tmp.g;
            sColors[i * 3 + 2] = tmp.b;
        }
        skirtGeo.setAttribute('color', new THREE.BufferAttribute(sColors, 3));
        skirtGeo.computeVertexNormals();
        const skirtMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.94,
            metalness: 0.02
        });
        const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
        skirtMesh.receiveShadow = false;
        this.worldGroup.add(skirtMesh);

        // Fill the low terrain contour with a volumetric water body.
        const zStart = KIDRON_RIVER_Z_START;
        const zEnd = KIDRON_RIVER_Z_END;
        const waterSteps = Math.ceil((zEnd - zStart) / 1.5);
        const crossSections = 9;
        const surfaceVerts = [];
        const surfaceUvs = [];
        const surfaceIndices = [];
        const bottomVerts = [];
        const volumeIndices = [];
        const stations = [];
        for (let i = 0; i <= waterSteps; i++) {
            const t = i / waterSteps;
            const z = zStart + (zEnd - zStart) * t;
            const bounds = getKidronWaterBankBounds(z);
            stations.push({ z, ...bounds });
            for (let j = 0; j < crossSections; j++) {
                const u = j / (crossSections - 1);
                const x = bounds.left + (bounds.right - bounds.left) * u;
                const surfaceY = bounds.surfaceY + Math.sin(z * 0.3 + x * 0.17) * 0.012;
                const bottomY = Math.min(getTerrainSurfaceHeight(x, z), bounds.surfaceY) - KIDRON_WATER_VOLUME_DEPTH;
                surfaceVerts.push(x, surfaceY, z);
                surfaceUvs.push(u, t * 18);
                bottomVerts.push(x, bottomY, z);
                if (i < waterSteps && j < crossSections - 1) {
                    const a = i * crossSections + j;
                    const b = a + 1;
                    const c = a + crossSections;
                    const d = c + 1;
                    surfaceIndices.push(a, c, b, b, c, d);
                    volumeIndices.push(a, b, c, b, d, c);
                }
            }
        }
        const volumeVerts = [...bottomVerts];
        const surfaceVertexCount = surfaceVerts.length / 3;
        for (let i = 0; i < surfaceVertexCount; i++) {
            volumeVerts.push(...surfaceVerts.slice(i * 3, i * 3 + 3));
        }
        const topOffset = surfaceVertexCount;
        for (let i = 0; i < waterSteps; i++) {
            for (const edge of [0, crossSections - 1]) {
                const topA = topOffset + i * crossSections + edge;
                const topB = topA + crossSections;
                const bottomA = i * crossSections + edge;
                const bottomB = bottomA + crossSections;
                volumeIndices.push(bottomA, topA, bottomB, topA, topB, bottomB);
            }
        }
        const volumeGeo = new THREE.BufferGeometry();
        volumeGeo.setAttribute('position', new THREE.Float32BufferAttribute(volumeVerts, 3));
        volumeGeo.setIndex(volumeIndices);
        volumeGeo.computeVertexNormals();
        const volumeMesh = new THREE.Mesh(volumeGeo, this.sharedMats.waterVolume);
        this.worldGroup.add(volumeMesh);

        const surfaceGeo = new THREE.BufferGeometry();
        surfaceGeo.setAttribute('position', new THREE.Float32BufferAttribute(surfaceVerts, 3));
        surfaceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(surfaceUvs, 2));
        surfaceGeo.setIndex(surfaceIndices);
        surfaceGeo.computeVertexNormals();
        const surfaceMesh = new THREE.Mesh(surfaceGeo, this.riverSurfaceMaterial);
        surfaceMesh.receiveShadow = true;
        this.worldGroup.add(surfaceMesh);

        this.riverWaterStations = stations;
        const foamCount = 132;
        const foamPositions = new Float32Array(foamCount * 3);
        const foamRandom = seededRandom(4455);
        this.riverFlowData = [];
        for (let i = 0; i < foamCount; i++) {
            const z = zStart + foamRandom() * (zEnd - zStart);
            const edgeFoam = foamRandom() < 0.62;
            const nearLeftBank = foamRandom() < 0.5;
            const across = edgeFoam
                ? (nearLeftBank ? 0.04 + foamRandom() * 0.16 : 0.8 + foamRandom() * 0.16)
                : 0.18 + foamRandom() * 0.64;
            const station = sampleKidronWaterStation(stations, z);
            foamPositions[i * 3] = station.left + (station.right - station.left) * across;
            foamPositions[i * 3 + 1] = station.surfaceY + 0.035;
            foamPositions[i * 3 + 2] = z;
            this.riverFlowData.push({
                z,
                across,
                speed: 1.8 + foamRandom() * 2.2
            });
        }
        const foamGeo = new THREE.BufferGeometry();
        foamGeo.setAttribute('position', new THREE.BufferAttribute(foamPositions, 3));
        this.riverFlowPoints = new THREE.Points(
            foamGeo,
            new THREE.PointsMaterial({
                color: 0xd8f7ff,
                size: 0.14,
                transparent: true,
                opacity: 0.52,
                depthWrite: false
            })
        );
        this.worldGroup.add(this.riverFlowPoints);
    }

    buildOldCityArchitecture() {
        const wallMat = this.sharedMats.limestone;
        const trimMat = this.sharedMats.trim;
        const houseMat = this.sharedMats.plaster;
        const roofTerMat = this.sharedMats.roof;
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.9 });
        const oliveLeafMat = new THREE.MeshStandardMaterial({ color: 0x5f8545, roughness: 0.86 });
        const cypressMat = new THREE.MeshStandardMaterial({ color: 0x3f6938, roughness: 0.85 });
        const torchGlowTex = createSoftGlowTexture('rgba(255, 225, 140, 0.95)', 'rgba(255, 145, 40, 0.45)');
        const holyGlowTex = createSoftGlowTexture('rgba(255, 245, 190, 0.9)', 'rgba(255, 200, 90, 0.32)');

        // 1. Old City, Lower City & New City (Bezetha) Perimeter Walls
        for (const [id, { points, closed }] of Object.entries(CITY_WALL_PATHS_XZ)) {
            const wallGates = JERUSALEM_GATES.filter(gate => gate.wallPathId === id);
            const edgeCount = closed ? points.length : points.length - 1;
            for (let i = 0; i < edgeCount; i++) {
                const a = points[i];
                const b = points[(i + 1) % points.length];
                const dx = b.x - a.x;
                const dz = b.z - a.z;
                const length = Math.hypot(dx, dz);
                if (length < 0.001) continue;
                const gateDistances = wallGates
                    .filter(gate => gate.wallEdgeIndex === i)
                    .map(gate => gate.wallDistance);
                const wallSpans = getWallSpanIntervals(
                    length,
                    gateDistances,
                    GATE_WALL_OPENING_HALF_WIDTH
                );

                for (const [spanStart, spanEnd] of wallSpans) {
                    const wall = new THREE.Mesh(
                        createWallSpanGeometry(a, b, spanStart, spanEnd),
                        wallMat
                    );
                    wall.castShadow = true;
                    wall.receiveShadow = true;
                    this.worldGroup.add(wall);
                }

                if ((closed || i > 0) && !wallGates.some(g => Math.hypot(a.x - g.x, a.z - g.z) < 2.5)) {
                    const towerY = getTerrainHeight(a.x, a.z);
                    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.2, 2.0), trimMat);
                    tower.position.set(a.x, towerY + 1.45, a.z);
                    alignToTerrainNormal(tower, a.x, a.z);
                    tower.castShadow = true;
                    tower.receiveShadow = true;
                    this.worldGroup.add(tower);
                }
            }
        }

        // 1b. Jerusalem Gatehouses + Night Torch Lamps
        const gateStoneMaterials = new Map(JERUSALEM_GATES.map(gate => [
            gate.id,
            new THREE.MeshStandardMaterial({ color: gate.stoneColor, roughness: 0.9 })
        ]));
        const sealedArchMat = new THREE.MeshStandardMaterial({ color: 0x8d7b60, roughness: 0.95 });
        const goldAccentMat = new THREE.MeshStandardMaterial({ color: 0xe6b655, metalness: 0.55, roughness: 0.32 });
        const roadMat = new THREE.MeshStandardMaterial({ color: 0xd6c4a3, roughness: 0.95 });

        for (const gate of JERUSALEM_GATES) {
            const gGroup = new THREE.Group();
            const gy = getTerrainHeight(gate.x, gate.z);
            const mat = gateStoneMaterials.get(gate.id);

            const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 3.3, 1.55), mat);
            leftPillar.position.set(-1.7, 1.55, 0);
            leftPillar.castShadow = true;
            leftPillar.receiveShadow = true;

            const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 3.3, 1.55), mat);
            rightPillar.position.set(1.7, 1.55, 0);
            rightPillar.castShadow = true;
            rightPillar.receiveShadow = true;

            const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.95, 1.45), mat);
            lintel.position.set(0, 2.75, 0);
            lintel.castShadow = true;

            const archTrim = new THREE.Mesh(
                new THREE.TorusGeometry(0.95, 0.16, 6, 12, Math.PI),
                gate.id === 'golden' ? goldAccentMat : mat
            );
            archTrim.position.set(0, 1.45, 0.65);

            // Warm gate torch glow sprite (illuminates automatically at dusk/night)
            const lampMat = new THREE.SpriteMaterial({
                map: torchGlowTex,
                blending: THREE.AdditiveBlending,
                transparent: true,
                opacity: 0,
                depthWrite: false
            });
            const lampSprite = new THREE.Sprite(lampMat);
            lampSprite.position.set(0, 3.55, 0.4);
            lampSprite.scale.set(1.45, 1.45, 1);
            gGroup.add(leftPillar, rightPillar, lintel, archTrim, lampSprite);
            this.nightLampSprites.push(lampSprite);

            if (!gate.open) {
                const sealBlock = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.35, 0.75), sealedArchMat);
                sealBlock.position.set(0, 1.15, 0);
                gGroup.add(sealBlock);
            } else {
                const threshold = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 4.6), roadMat);
                threshold.position.set(0, 0.05, 0);
                threshold.receiveShadow = true;
                gGroup.add(threshold);
            }

            gGroup.position.set(gate.x, gy, gate.z);
            alignToTerrainNormal(gGroup, gate.x, gate.z, gate.rotY);
            this.worldGroup.add(gGroup);

            const gateHitbox = new THREE.Mesh(
                new THREE.BoxGeometry(4.8, 3.8, 2.6),
                new THREE.MeshBasicMaterial({ visible: false })
            );
            gateHitbox.position.set(gate.x, gy + 1.8, gate.z);
            gateHitbox.rotation.y = gate.rotY;
            gateHitbox.userData = { gateInfo: gate, pos: new THREE.Vector3(gate.x, gy + 1.5, gate.z) };
            this.worldGroup.add(gateHitbox);
            this.facilityHitboxes.push(gateHitbox);
        }

        // 2. Temple Mount Retaining Wall + Holy Light Aura
        for (let i = 0; i < TEMPLE_MOUNT_XZ.length; i++) {
            if (i === 1) continue; // The eastern side already follows the outer perimeter.
            const a = TEMPLE_MOUNT_XZ[i];
            const b = TEMPLE_MOUNT_XZ[(i + 1) % TEMPLE_MOUNT_XZ.length];
            const mx = (a.x + b.x) * 0.5;
            const mz = (a.z + b.z) * 0.5;
            const len = Math.hypot(b.x - a.x, b.z - a.z);
            const ang = Math.atan2(b.x - a.x, b.z - a.z);
            const y = getTerrainHeight(mx, mz);
            const tmWall = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.6, len + 0.4), trimMat);
            tmWall.position.set(mx, y - 0.1, mz);
            alignToTerrainNormal(tmWall, mx, mz, ang);
            tmWall.castShadow = true;
            tmWall.receiveShadow = true;
            this.worldGroup.add(tmWall);
        }

        const sancPos = resolveFacilityWorldPos('sanctuary');
        this.holyLightSprite = new THREE.Sprite(
            new THREE.SpriteMaterial({
                map: holyGlowTex,
                blending: THREE.AdditiveBlending,
                transparent: true,
                opacity: 0.38,
                depthWrite: false
            })
        );
        this.holyLightSprite.position.set(sancPos.x, sancPos.y + 7.2, sancPos.z);
        this.holyLightSprite.scale.set(7.5, 7.5, 1);
        this.worldGroup.add(this.holyLightSprite);

        this.holyPointLight = new THREE.PointLight(0xffd27d, 0, 52, 1.5);
        this.holyPointLight.position.set(sancPos.x, sancPos.y + 8.5, sancPos.z);
        this.worldGroup.add(this.holyPointLight);

        // 3. Batched Jerusalem Old City Houses (4 varied Mediterranean archetypes)
        const rand = seededRandom(7741);
        const facilitySpots = Object.values(FACILITY_COORDS).map(getFacilityPlacementCoord);
        const archMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.9 });
        const woodBeamMat = new THREE.MeshStandardMaterial({ color: 0x7b5230, roughness: 0.85 });
        const houseBuckets = new Map();
        const pushStaticHouseMesh = (mesh) => {
            const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
            mesh.geometry.dispose();
            if (!g.attributes.normal) g.computeVertexNormals();
            if (!g.attributes.uv) {
                const count = g.attributes.position.count;
                g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
            }
            for (const attr of Object.keys(g.attributes)) {
                if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
                    g.deleteAttribute(attr);
                }
            }
            g.applyMatrix4(mesh.matrixWorld);
            const bucket = houseBuckets.get(mesh.material) || [];
            bucket.push(g);
            houseBuckets.set(mesh.material, bucket);
        };
        let placedHouses = 0;
        let attempts = 0;

        while (placedHouses < 185 && attempts < 1800) {
            attempts++;
            const x = -60 + rand() * 112;
            const z = -78 + rand() * 135;
            const insideWall = pointInPolygonXZ(x, z, WHOLE_CITY_WALL_XZ) ||
                pointInPolygonXZ(x, z, DAVID_CITY_WALL_XZ) ||
                pointInPolygonXZ(x, z, OLD_CITY_WALL_XZ);
            const isSilwan = x > 14 && x < 46 && z > 8 && z < 48 && getElevationMeters(x, z) > 665;
            if (!insideWall && !isSilwan) continue;
            if (pointInPolygonXZ(x, z, TEMPLE_MOUNT_XZ)) continue;
            if (minDistanceToPolygon(x, z, WHOLE_CITY_WALL_XZ) < 2.6) continue;
            if (minDistanceToPolygon(x, z, DAVID_CITY_WALL_XZ) < 2.2) continue;
            if (minDistanceToPolygon(x, z, OLD_CITY_WALL_XZ) < 2.2) continue;
            if (minDistanceToPolygon(x, z, TEMPLE_MOUNT_XZ) < 2.8) continue;
            if (isNearKidronRiver(x, z, HOUSE_RIVER_CLEARANCE)) continue;
            if (facilitySpots.some(fp => Math.hypot(x - fp.x, z - fp.z) < 6.4)) continue;
            if (Math.abs(x + 12) < 1.8 || Math.abs(z + 10) < 1.6) continue;

            const y = getTerrainHeight(x, z);
            const style = placedHouses % 4;
            const w = 1.8 + rand() * 1.3;
            const d = 1.8 + rand() * 1.3;
            const h = (style === 1 ? 1.85 : 1.25) + rand() * 0.85;

            const house = new THREE.Group();
            const wallUseMat = style === 2 ? wallMat : houseMat;
            const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallUseMat);
            body.position.y = h * 0.5;
            house.add(body);

            // Stone plinth & cornice parapet rim
            const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.24, d + 0.16), trimMat);
            plinth.position.y = 0.12;
            const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.18, d + 0.12), trimMat);
            parapet.position.y = h + 0.08;
            house.add(plinth, parapet);

            // Arched doorway on front facade
            const doorH = Math.min(0.75, h * 0.52);
            const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, doorH, 0.08), archMat);
            door.position.set(0, doorH * 0.5 + 0.12, d * 0.5 + 0.02);
            const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 10, 1, false, 0, Math.PI), archMat);
            doorArch.rotation.z = Math.PI / 2;
            doorArch.rotation.y = Math.PI / 2;
            doorArch.position.set(0, doorH + 0.12, d * 0.5 + 0.02);
            house.add(door, doorArch);

            // Warm lit upper windows
            const winL = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.34), this.windowGlowMat);
            winL.position.set(-w * 0.28, h * 0.68, d * 0.5 + 0.02);
            house.add(winL);
            if (w > 2.2) {
                const winR = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.34), this.windowGlowMat);
                winR.position.set(w * 0.28, h * 0.68, d * 0.5 + 0.02);
                house.add(winR);
            }

            let redRoofPitch = null;
            if (style === 0) {
                // High-poly limestone dome + chimney
                const dome = new THREE.Mesh(
                    new THREE.SphereGeometry(Math.min(w, d) * 0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
                    houseMat
                );
                dome.position.y = h + 0.12;
                const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.55, 8), trimMat);
                chimney.position.set(w * 0.3, h + 0.32, -d * 0.28);
                house.add(dome, chimney);
            } else if (style === 1) {
                // Two-story stepped terrace + external stone stairs
                const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.72, d * 0.62), wallMat);
                upper.position.set(-w * 0.12, h + 0.45, -d * 0.12);
                const upperDome = new THREE.Mesh(
                    new THREE.SphereGeometry(Math.min(w, d) * 0.24, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55),
                    houseMat
                );
                upperDome.position.set(-w * 0.12, h + 0.8, -d * 0.12);
                const stair = new THREE.Mesh(new THREE.BoxGeometry(0.38, h * 0.65, 0.65), trimMat);
                stair.position.set(w * 0.5 + 0.18, h * 0.32, 0);
                house.add(upper, upperDome, stair);
            } else if (style === 2) {
                // Wooden pergola / porch awning
                for (let b = -1; b <= 1; b++) {
                    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, d * 0.45), woodBeamMat);
                    beam.position.set(b * (w * 0.3), h + 0.15, d * 0.45);
                    house.add(beam);
                }
            } else {
                // Terracotta pitched roof accent (kept individual so villager count toggles visibility)
                redRoofPitch = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 0.65, 4), roofTerMat);
                redRoofPitch.rotation.y = Math.PI / 4;
                redRoofPitch.position.y = h + 0.44;
                redRoofPitch.castShadow = true;
                house.add(redRoofPitch);

                const hitbox = new THREE.Mesh(
                    new THREE.CylinderGeometry(2.2, 2.2, 3.2, 8),
                    new THREE.MeshBasicMaterial({ visible: false })
                );
                hitbox.position.set(x, y + 1.4, z);
                hitbox.userData = { redRoofHouse: true, pos: new THREE.Vector3(x, y + 1.2, z) };
                this.worldGroup.add(hitbox);
                this.facilityHitboxes.push(hitbox);
                this.redRoofHouses.push({
                    pitch: redRoofPitch,
                    hitbox,
                    distFromCenter: Math.hypot(x - DEFAULT_TARGET.x, z - DEFAULT_TARGET.z)
                });
            }

            house.position.set(x, y - 0.12, z);
            const heading = (placedHouses % 4) * (Math.PI / 2) + (rand() * 0.24 - 0.12);
            alignToTerrainNormal(house, x, z, heading);
            house.updateMatrixWorld(true);

            if (redRoofPitch) {
                const pitchWorld = redRoofPitch.matrixWorld.clone();
                house.remove(redRoofPitch);
                redRoofPitch.position.set(0, 0, 0);
                redRoofPitch.rotation.set(0, 0, 0);
                redRoofPitch.scale.set(1, 1, 1);
                redRoofPitch.applyMatrix4(pitchWorld);
                this.worldGroup.add(redRoofPitch);
            }

            for (const child of house.children) {
                if (child.isMesh) pushStaticHouseMesh(child);
            }
            placedHouses++;
        }
        for (const [mat, geoms] of houseBuckets.entries()) {
            const merged = mergeGeometries(geoms, false);
            for (const g of geoms) g.dispose();
            if (!merged) continue;
            const batchMesh = new THREE.Mesh(merged, mat);
            batchMesh.castShadow = mat !== this.windowGlowMat && mat !== archMat;
            batchMesh.receiveShadow = mat === wallMat || mat === houseMat || mat === trimMat;
            this.worldGroup.add(batchMesh);
        }
        this.redRoofHouses.sort((a, b) => a.distFromCenter - b.distFromCenter);

        // 4. Collect Olive, Cypress & Palm Tree placements (upgraded to high-poly GLB trees when loaded)
        this.treeSpecs = [];
        let placedTrees = 0;
        let treeAttempts = 0;
        while (placedTrees < 135 && treeAttempts < 950) {
            treeAttempts++;
            const x = -80 + rand() * 165;
            const z = -75 + rand() * 150;
            if (pointInPolygonXZ(x, z, WHOLE_CITY_WALL_XZ) ||
                pointInPolygonXZ(x, z, DAVID_CITY_WALL_XZ) ||
                pointInPolygonXZ(x, z, OLD_CITY_WALL_XZ)) continue;

            const elev = getElevationMeters(x, z);
            if (isNearKidronRiver(x, z, TREE_RIVER_CLEARANCE)) continue;
            const onOlivesOrValley = (x > 22 && x < 84 && z > -65 && z < 65) ||
                (z > 32 && z < 76 && x > -62 && x < 35) ||
                (x < -58 && z > -40 && z < 55);
            if (!onOlivesOrValley && rand() > 0.22) continue;
            if (elev < 632) continue;
            if (facilitySpots.some(fp => Math.hypot(x - fp.x, z - fp.z) < 5.5)) continue;

            const kindRoll = rand();
            const kind = kindRoll > 0.85 ? 'palm_tree' : (kindRoll > 0.58 ? 'cypress_tree' : (kindRoll > 0.28 ? 'olive_tree' : 'olive_tree_2'));
            this.treeSpecs.push({
                x,
                y: getTerrainHeight(x, z) - 0.08,
                z,
                kind,
                scale: 0.9 + rand() * 0.7,
                rotY: rand() * Math.PI * 2,
                phase: rand() * Math.PI * 2,
                amp: 0.025 + rand() * 0.022
            });
            placedTrees++;
        }
        this.rebuildTrees();
    }

    rebuildTrees() {
        if (!this.worldGroup) return;
        if (this.treeGroup) {
            this.worldGroup.remove(this.treeGroup);
            this.disposeObjectSubtree(this.treeGroup);
        }
        this.treeGroup = new THREE.Group();
        this.swayingTrees = [];

        const useGlbTrees = this.natureLoaded && this.quality !== 'low';
        const dummy = new THREE.Object3D();
        const instanceMat = new THREE.Matrix4();
        const meshMat = new THREE.Matrix4();

        if (useGlbTrees) {
            const groupedSpecs = new Map();
            for (const spec of this.treeSpecs) {
                const gltf = this.natureTemplates[spec.kind];
                if (!gltf) continue;
                const bucket = groupedSpecs.get(spec.kind) || [];
                bucket.push(spec);
                groupedSpecs.set(spec.kind, bucket);
            }

            for (const [kind, specs] of groupedSpecs.entries()) {
                const gltf = this.natureTemplates[kind];
                gltf.scene.updateMatrixWorld(true);
                const box = new THREE.Box3().setFromObject(gltf.scene);
                const h = Math.max(box.max.y - box.min.y, 0.5);
                const baseTargetH = (kind === 'cypress_tree' || kind === 'palm_tree') ? 4.2 : 3.1;

                const subMeshes = [];
                gltf.scene.traverse(n => {
                    if (n.isMesh && n.geometry) subMeshes.push(n);
                });

                for (const subMesh of subMeshes) {
                    const instanced = new THREE.InstancedMesh(subMesh.geometry, subMesh.material, specs.length);
                    instanced.castShadow = this.quality === 'high';
                    instanced.receiveShadow = true;

                    for (let i = 0; i < specs.length; i++) {
                        const spec = specs[i];
                        const s = (baseTargetH * spec.scale) / h;
                        dummy.position.set(spec.x, spec.y - box.min.y * s, spec.z);
                        dummy.rotation.set(0, spec.rotY, 0);
                        dummy.scale.setScalar(s);
                        dummy.updateMatrix();
                        meshMat.multiplyMatrices(dummy.matrix, subMesh.matrixWorld);
                        instanced.setMatrixAt(i, meshMat);
                    }
                    instanced.instanceMatrix.needsUpdate = true;
                    instanced.computeBoundingSphere();
                    this.treeGroup.add(instanced);
                }
            }
        } else if (this.treeSpecs.length > 0) {
            const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.9 });
            const oliveLeafMat = new THREE.MeshStandardMaterial({ color: 0x5f8545, roughness: 0.86 });
            const cypressMat = new THREE.MeshStandardMaterial({ color: 0x3f6938, roughness: 0.85 });
            const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.95, 6);
            const canopyGeo = new THREE.IcosahedronGeometry(0.52, 0);

            const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, this.treeSpecs.length);
            const oliveSpecs = this.treeSpecs.filter(s => s.kind !== 'cypress_tree');
            const cypressSpecs = this.treeSpecs.filter(s => s.kind === 'cypress_tree');
            const oliveInst = oliveSpecs.length > 0
                ? new THREE.InstancedMesh(canopyGeo, oliveLeafMat, oliveSpecs.length * 3)
                : null;
            const cypressInst = cypressSpecs.length > 0
                ? new THREE.InstancedMesh(canopyGeo, cypressMat, cypressSpecs.length * 3)
                : null;

            this.treeSpecs.forEach((spec, idx) => {
                dummy.position.set(spec.x, spec.y + 0.45 * spec.scale, spec.z);
                dummy.rotation.set(0, spec.rotY, 0);
                dummy.scale.setScalar(spec.scale);
                dummy.updateMatrix();
                trunkInst.setMatrixAt(idx, dummy.matrix);
            });
            trunkInst.instanceMatrix.needsUpdate = true;
            this.treeGroup.add(trunkInst);

            const fillCanopies = (specs, inst) => {
                if (!inst) return;
                let ptr = 0;
                for (const spec of specs) {
                    const cosR = Math.cos(spec.rotY);
                    const sinR = Math.sin(spec.rotY);
                    for (let c = 0; c < 3; c++) {
                        const lx = (c - 1) * 0.25 * spec.scale;
                        const ly = (1.15 + c * 0.28) * spec.scale;
                        const puffScale = (0.55 - c * 0.1) * spec.scale / 0.52;
                        dummy.position.set(spec.x + lx * cosR, spec.y + ly, spec.z - lx * sinR);
                        dummy.rotation.set(0, spec.rotY, 0);
                        dummy.scale.setScalar(puffScale);
                        dummy.updateMatrix();
                        instanceMat.copy(dummy.matrix);
                        inst.setMatrixAt(ptr++, instanceMat);
                    }
                }
                inst.instanceMatrix.needsUpdate = true;
                this.treeGroup.add(inst);
            };
            fillCanopies(oliveSpecs, oliveInst);
            fillCanopies(cypressSpecs, cypressInst);
        }
        this.worldGroup.add(this.treeGroup);
    }

    buildPastureAnimals() {
        this.pastureAnimals = [];
        const materials = {
            cowCoat: new THREE.MeshStandardMaterial({ color: 0xf0eadc, roughness: 0.92 }),
            cowPatch: new THREE.MeshStandardMaterial({ color: 0x463b32, roughness: 0.95 }),
            sheepWool: new THREE.MeshStandardMaterial({ color: 0xe7ddc7, roughness: 1 }),
            sheepFace: new THREE.MeshStandardMaterial({ color: 0x6a5546, roughness: 0.95 }),
            muzzle: new THREE.MeshStandardMaterial({ color: 0xb99b7d, roughness: 0.95 }),
            leg: new THREE.MeshStandardMaterial({ color: 0x59483a, roughness: 0.95 }),
            hoof: new THREE.MeshStandardMaterial({ color: 0x342d28, roughness: 0.96 }),
            horn: new THREE.MeshStandardMaterial({ color: 0xd8c8a9, roughness: 0.9 }),
            earInner: new THREE.MeshStandardMaterial({ color: 0xc98d82, roughness: 0.95 })
        };
        const sphereGeometry = new THREE.SphereGeometry(1, 10, 8);
        const legGeometry = new THREE.CylinderGeometry(0.055, 0.075, 0.58, 6);
        const hoofGeometry = new THREE.CylinderGeometry(0.08, 0.09, 0.12, 6);
        const hornGeometry = new THREE.ConeGeometry(0.07, 0.24, 6);

        for (const placement of getPastureAnimalPlacements()) {
            const isCow = placement.kind === 'cow';
            const root = new THREE.Group();
            const body = new THREE.Group();
            root.add(body);

            const torso = new THREE.Mesh(
                sphereGeometry,
                isCow ? materials.cowCoat : materials.sheepWool
            );
            torso.position.y = 0.94;
            torso.scale.set(isCow ? 0.66 : 0.68, isCow ? 0.48 : 0.54, isCow ? 0.98 : 0.82);
            torso.castShadow = true;
            body.add(torso);

            if (isCow) {
                for (const [x, y, z, sx, sy, sz] of [
                    [-0.39, 1.04, 0.25, 0.19, 0.2, 0.27],
                    [0.39, 0.88, -0.3, 0.18, 0.22, 0.28],
                    [-0.2, 1.23, -0.45, 0.2, 0.12, 0.18]
                ]) {
                    const patch = new THREE.Mesh(sphereGeometry, materials.cowPatch);
                    patch.position.set(x, y, z);
                    patch.scale.set(sx, sy, sz);
                    body.add(patch);
                }
            } else {
                for (const [x, y, z, scale] of [
                    [-0.38, 0.98, 0.28, 0.29],
                    [0.38, 0.98, 0.28, 0.29],
                    [-0.38, 0.96, -0.3, 0.29],
                    [0.38, 0.96, -0.3, 0.29],
                    [0, 1.28, 0.05, 0.31],
                    [0, 1.25, -0.37, 0.3]
                ]) {
                    const fleece = new THREE.Mesh(sphereGeometry, materials.sheepWool);
                    fleece.position.set(x, y, z);
                    fleece.scale.setScalar(scale);
                    fleece.castShadow = true;
                    body.add(fleece);
                }
            }

            const legs = [];
            for (const x of [-0.34, 0.34]) {
                for (const z of [-0.55, 0.48]) {
                    const leg = new THREE.Mesh(legGeometry, materials.leg);
                    leg.position.set(x, 0.3, z);
                    leg.castShadow = true;
                    const hoof = new THREE.Mesh(hoofGeometry, materials.hoof);
                    hoof.position.y = -0.31;
                    leg.add(hoof);
                    body.add(leg);
                    legs.push(leg);
                }
            }

            const headPivot = new THREE.Group();
            headPivot.position.set(0, 0.98, isCow ? 0.75 : 0.68);
            body.add(headPivot);
            const head = new THREE.Mesh(
                sphereGeometry,
                isCow ? materials.cowCoat : materials.sheepFace
            );
            head.position.set(0, 0.03, 0.17);
            head.scale.set(isCow ? 0.28 : 0.23, 0.29, 0.3);
            head.castShadow = true;
            headPivot.add(head);

            const muzzle = new THREE.Mesh(sphereGeometry, materials.muzzle);
            muzzle.position.set(0, -0.08, 0.39);
            muzzle.scale.set(isCow ? 0.2 : 0.13, 0.13, 0.16);
            headPivot.add(muzzle);

            for (const side of [-1, 1]) {
                const ear = new THREE.Mesh(sphereGeometry, materials.earInner);
                ear.position.set(side * (isCow ? 0.3 : 0.25), 0.13, 0.08);
                ear.scale.set(0.14, 0.07, 0.21);
                ear.rotation.z = side * 0.28;
                headPivot.add(ear);

                if (isCow) {
                    const horn = new THREE.Mesh(hornGeometry, materials.horn);
                    horn.position.set(side * 0.19, 0.31, 0.08);
                    horn.rotation.z = side * 0.45;
                    headPivot.add(horn);
                }
            }

            const tail = new THREE.Group();
            tail.position.set(0, 1.02, -0.78);
            body.add(tail);
            const tailMesh = new THREE.Mesh(legGeometry, materials.cowPatch);
            tailMesh.scale.set(0.48, 0.68, 0.48);
            tailMesh.rotation.x = -Math.PI / 2;
            tail.position.y -= 0.08;
            tail.position.z -= 0.1;
            tail.add(tailMesh);

            const animal = { root, headPivot, tail, legs, placement, kind: placement.kind };
            updatePastureAnimal(animal, this.clockTime);
            this.worldGroup.add(root);
            this.pastureAnimals.push(animal);
        }
    }

    buildAmbientLifeAndWeather() {
        const rand = seededRandom(3344);

        // 1. Soaring Doves / Birds circling above Temple Mount & Mount of Olives
        const wingMat = new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.6, side: THREE.DoubleSide });
        this.birds = [];
        for (let i = 0; i < 8; i++) {
            const bird = new THREE.Group();
            const leftWing = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.24), wingMat);
            leftWing.position.x = -0.32;
            const rightWing = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.24), wingMat);
            rightWing.position.x = 0.32;
            bird.add(leftWing, rightWing);
            this.worldGroup.add(bird);
            this.birds.push({
                root: bird,
                leftWing,
                rightWing,
                centerX: i < 5 ? 8 : 54,
                centerZ: i < 5 ? -10 : -12,
                radius: 16 + rand() * 22,
                altitude: 25 + rand() * 14,
                angle: rand() * Math.PI * 2,
                speed: 0.22 + rand() * 0.14,
                flapPhase: rand() * Math.PI * 2
            });
        }

        // 2. Warm floating dust motes in sunlight
        const dustCount = 180;
        const dustPos = new Float32Array(dustCount * 3);
        for (let i = 0; i < dustCount; i++) {
            dustPos[i * 3] = (rand() - 0.5) * 140;
            dustPos[i * 3 + 1] = 8 + rand() * 24;
            dustPos[i * 3 + 2] = (rand() - 0.5) * 140;
        }
        const dustGeo = new THREE.BufferGeometry();
        dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
        this.dustPoints = new THREE.Points(
            dustGeo,
            new THREE.PointsMaterial({
                color: 0xfff0c8,
                size: 0.42,
                transparent: true,
                opacity: 0.42,
                depthWrite: false
            })
        );
        this.worldGroup.add(this.dustPoints);

        // 3. Gentle cloud-passing sunlight modulation (no floating quad obscuring the sky)
        this.cloudShadowMesh = null;

        // 4. Gentle Jerusalem Rain Streaks
        const rainCount = 420;
        const rainPos = new Float32Array(rainCount * 6);
        for (let i = 0; i < rainCount; i++) {
            const rx = (rand() - 0.5) * 150;
            const ry = 4 + rand() * 55;
            const rz = (rand() - 0.5) * 150;
            rainPos[i * 6] = rx;
            rainPos[i * 6 + 1] = ry;
            rainPos[i * 6 + 2] = rz;
            rainPos[i * 6 + 3] = rx - 0.25;
            rainPos[i * 6 + 4] = ry - 2.1;
            rainPos[i * 6 + 5] = rz;
        }
        const rainGeo = new THREE.BufferGeometry();
        rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        this.rainLines = new THREE.LineSegments(
            rainGeo,
            new THREE.LineBasicMaterial({
                color: 0xc8e4f5,
                transparent: true,
                opacity: 0,
                depthWrite: false
            })
        );
        this.rainLines.visible = false;
        this.worldGroup.add(this.rainLines);
    }

    updateAtmosphere(dt) {
        const mode = ATMOSPHERE_MODES[this.atmosphereModeIndex]?.id || 'auto';
        let targetRain = 0;

        if (mode !== 'rain') {
            this.autoRainTimer -= dt;
            if (this.autoRainTimer <= 0 && this.autoRainRemaining <= 0) {
                const schedule = getAutoRainSchedule();
                if (schedule.shouldRain) this.autoRainRemaining = schedule.duration;
                this.autoRainTimer = schedule.interval;
            }
            if (this.autoRainRemaining > 0) {
                this.autoRainRemaining -= dt;
                targetRain = 0.78;
            }
        }

        if (mode === 'auto') {
            this.autoDayElapsed = (this.autoDayElapsed + dt) % AUTO_DAY_CYCLE_SECONDS;
            this.cycleTime = getAutoDayCycleTime(this.autoDayElapsed);
        } else {
            let targetCycleTime = this.cycleTime;
            if (mode === 'dawn') {
                targetCycleTime = 0.12;
            } else if (mode === 'noon') {
                targetCycleTime = 0.50;
            } else if (mode === 'sunset') {
                targetCycleTime = 0.88;
            } else if (mode === 'night') {
                targetCycleTime = 0.00;
            } else if (mode === 'rain') {
                targetCycleTime = 0.42;
                targetRain = 1.0;
            }
            let diff = targetCycleTime - this.cycleTime;
            if (diff > 0.5) diff -= 1;
            if (diff < -0.5) diff += 1;
            this.cycleTime = (this.cycleTime + diff * Math.min(1, dt * 2.5) + 1) % 1;
        }

        if (mode === 'rain') targetRain = 1.0;
        this.rainIntensity += (targetRain - this.rainIntensity) * Math.min(1, dt * 2.2);

        // Continuous 360-degree tilted sun/moon orbit with zero-intensity horizon handoff
        const {
            sunDir,
            moonDir,
            elevationDeg,
            dayFactor,
            sunsetFactor,
            nightFactor,
            sunWeight,
            moonWeight,
            turbidityBoost
        } = getCelestialState(this.cycleTime);

        if (this.sky) {
            const u = this.sky.material.uniforms;
            u.sunPosition.value.set(sunDir.x, sunDir.y, sunDir.z);
            u.turbidity.value = 3.0 + this.rainIntensity * 6.5 + turbidityBoost;
            u.rayleigh.value = clamp(0.85 + smoothstep(-6, 26, elevationDeg) * 0.65 - this.rainIntensity * 0.45, 0.3, 1.7);
            u.mieCoefficient.value = 0.0012 + sunsetFactor * 0.0014;
            u.mieDirectionalG.value = 0.965;
        }

        if (this.sunLight) {
            if (elevationDeg >= 0) {
                _atmoLightDir.set(sunDir.x, Math.max(sunDir.y, 0.08), sunDir.z).normalize().multiplyScalar(260);
                this.sunLight.position.copy(_atmoLightDir);
                const cloudMod = 0.94 + Math.sin(this.clockTime * 0.22) * 0.06;
                this.sunLight.color.copy(ATMO_NOON_COL).lerp(ATMO_WARM_COL, sunsetFactor * 0.72);
                this.sunLight.intensity = sunWeight * (0.55 + dayFactor * 0.85) * cloudMod * (1 - this.rainIntensity * 0.32);
            } else {
                _atmoLightDir.set(moonDir.x, Math.max(moonDir.y, 0.08), moonDir.z).normalize().multiplyScalar(260);
                this.sunLight.position.copy(_atmoLightDir);
                this.sunLight.color.copy(ATMO_MOON_COL);
                this.sunLight.intensity = moonWeight * 1.15 * (1 - this.rainIntensity * 0.35);
            }
        }

        if (this.hemiLight) {
            _atmoColA.copy(ATMO_HEMI_NIGHT_COL).lerp(ATMO_HEMI_DAY_COL, dayFactor);
            _atmoColB.copy(ATMO_GROUND_NIGHT_COL).lerp(ATMO_GROUND_DAY_COL, dayFactor);
            if (this.rainIntensity > 0) _atmoColA.lerp(ATMO_HEMI_RAIN_COL, this.rainIntensity * 0.5);
            this.hemiLight.color.copy(_atmoColA);
            this.hemiLight.groundColor.copy(_atmoColB);
            this.hemiLight.intensity = 0.92 - dayFactor * 0.14;
        }

        if (this.fillLight) {
            this.fillLight.intensity = 0.72 - dayFactor * 0.28;
        }
        if (this.ambientLight) {
            this.ambientLight.color.copy(ATMO_AMBIENT_NIGHT_COL).lerp(ATMO_AMBIENT_DAY_COL, dayFactor);
            this.ambientLight.intensity = 0.88 * nightFactor + 0.32 * dayFactor;
        }

        if (this.scene.fog) {
            _atmoFogCol
                .copy(ATMO_FOG_NIGHT_COL)
                .lerp(ATMO_FOG_DAY_COL, dayFactor)
                .lerp(ATMO_FOG_SUNSET_COL, sunsetFactor * 0.45)
                .lerp(ATMO_FOG_RAIN_COL, this.rainIntensity * 0.65);
            this.scene.fog.color.copy(_atmoFogCol);
            this.scene.fog.density = HORIZON_FOG_DENSITY + this.rainIntensity * 0.003 + nightFactor * 0.0005;
        }

        // Keep Sky IBL subtle so noon limestone never clips while domes still reflect sky light
        this.scene.environmentIntensity = 0.06 + nightFactor * 0.14;
        const pmremInterval = this.quality === 'high' ? 25 : Infinity;
        const atmosphereSwitched = this.lastEnvAtmosphereId !== mode;
        const shouldRefreshPmrem = this.pmremGenerator && this.sky && this.quality !== 'low' && (
            !this.envTarget
            || atmosphereSwitched
            || (this.clockTime - this.lastEnvUpdateTime > pmremInterval)
        );
        if (shouldRefreshPmrem) {
            this.lastEnvUpdateTime = this.clockTime;
            this.lastEnvAtmosphereId = mode;
            const oldTarget = this.envTarget;
            this.envTarget = this.pmremGenerator.fromScene(this.sky, 0.04);
            this.scene.environment = this.envTarget.texture;
            if (oldTarget) oldTarget.dispose();
        }

        // Night stars, warm windows, gate torches & Temple Mount holy light
        if (this.starField) {
            this.starField.material.opacity = clamp(nightFactor * 0.88 * (1 - this.rainIntensity), 0, 0.88);
        }
        const lampGlow = clamp(nightFactor * 0.85 + sunsetFactor * 0.35, 0, 1);
        if (this.windowGlowMat) {
            this.windowGlowMat.emissiveIntensity = lampGlow * 0.85;
        }
        for (const sprite of this.nightLampSprites) {
            const flicker = 0.92 + Math.sin(this.clockTime * 7.5 + sprite.id) * 0.08;
            sprite.material.opacity = lampGlow * 0.38 * flicker;
        }
        if (this.holyLightSprite) {
            const pulse = 0.94 + Math.sin(this.clockTime * 2.1) * 0.06;
            this.holyLightSprite.material.opacity = (0.06 + lampGlow * 0.16) * pulse;
        }
        if (this.holyPointLight) {
            this.holyPointLight.intensity = 0.4 + lampGlow * 3.2;
        }

        // Update rain streaks
        if (this.rainLines) {
            const showRain = this.rainIntensity > 0.05 && this.quality !== 'low';
            this.rainLines.visible = showRain;
            if (showRain) {
                this.rainLines.material.opacity = this.rainIntensity * 0.55;
                const pos = this.rainLines.geometry.attributes.position;
                const drop = dt * 44;
                for (let i = 0; i < pos.count; i += 2) {
                    let y0 = pos.getY(i) - drop;
                    let y1 = pos.getY(i + 1) - drop;
                    if (y0 < 2) {
                        y0 += 56;
                        y1 += 56;
                    }
                    pos.setY(i, y0);
                    pos.setY(i + 1, y1);
                }
                pos.needsUpdate = true;
            }
        }

        // Drifting cloud shadows
        if (this.cloudShadowMesh && this.cloudShadowMesh.visible) {
            const map = this.cloudShadowMesh.material.map;
            if (map) {
                map.offset.x = (map.offset.x + dt * 0.012) % 1;
                map.offset.y = (map.offset.y + dt * 0.005) % 1;
            }
            this.cloudShadowMesh.material.opacity = clamp((0.34 + this.rainIntensity * 0.35) * dayFactor, 0, 0.72);
        }
    }

    syncFromProgressState(force = false) {
        if (!this.worldGroup) return;
        const progress = window.mapBibleProgress;
        if (!progress) return;

        const sanctuary = progress.getSanctuaryState?.() || { level: 0 };
        const sanctuaryLevel = Number(sanctuary.level ?? sanctuary.houseLevel ?? 0) || 0;
        const landmarks = progress.getLandmarks?.() || [];
        const figures = progress.getBiblicalFigures?.() || [];
        const snapshot = progress.getSnapshot?.() || { villagers: 1 };

        const unlockedIds = figures.filter(f => f.unlocked).map(f => f.id).sort();
        const sig = JSON.stringify({
            houseLevel: sanctuaryLevel,
            landmarks: landmarks.map(l => `${l.id}:${l.level}`),
            villagers: snapshot.villagers || 1,
            figures: unlockedIds,
            quality: this.quality
        });

        if (this.quality !== 'low') {
            void this.ensureCharacterModelsLoaded(this.getNeededCharacterKeys(figures));
        }

        if (!force && sig === this.lastSignature) {
            this.updateUpgradeIndicators(sanctuary, landmarks);
            return;
        }
        this.lastSignature = sig;

        this.rebuildFacilities(sanctuaryLevel, landmarks);
        this.rebuildCharacters(figures, snapshot.villagers || 1);
        this.updateUpgradeIndicators(sanctuary, landmarks);
    }

    updateUpgradeIndicators(sanctuary, landmarks) {
        const readiness = new Map([
            ['sanctuary', isFacilityUpgradeReady({ ...sanctuary, id: 'sanctuary' })],
            ...landmarks.map(landmark => [landmark.id, isFacilityUpgradeReady(landmark)])
        ]);

        for (const [facilityId, facilityGroup] of this.facilityGroups) {
            const marker = facilityGroup.getObjectByName('upgrade-ready-marker');
            if (!readiness.get(facilityId)) {
                if (marker) facilityGroup.remove(marker);
                continue;
            }
            if (marker) continue;

            const indicator = new THREE.Group();
            indicator.name = 'upgrade-ready-marker';
            const stem = new THREE.Mesh(UPGRADE_MARKER_STEM_GEOMETRY, UPGRADE_MARKER_MATERIAL);
            stem.position.y = 0.62;
            stem.castShadow = true;
            const dot = new THREE.Mesh(UPGRADE_MARKER_DOT_GEOMETRY, UPGRADE_MARKER_MATERIAL);
            dot.position.y = 0.08;
            dot.castShadow = true;
            indicator.add(stem, dot);

            const buildingTopY = Number(facilityGroup.userData.buildingTopY);
            const baseY = (Number.isFinite(buildingTopY) ? buildingTopY : 3) + 0.58;
            indicator.position.y = baseY;
            indicator.userData.baseY = baseY;
            indicator.userData.phase = Array.from(facilityId)
                .reduce((sum, character) => sum + character.charCodeAt(0), 0) * 0.17;
            facilityGroup.add(indicator);
        }
    }

    rebuildFacilities(sanctuaryLevel, landmarks) {
        for (const group of this.facilityGroups.values()) {
            this.worldGroup.remove(group);
            this.disposeObjectSubtree(group);
        }
        this.facilityGroups.clear();
        this.facilityHitboxes = this.facilityHitboxes.filter(hitbox => !hitbox.userData.facilityId);

        const items = [
            { id: 'sanctuary', level: sanctuaryLevel, maxLevel: 4, sanctuaryLevel },
            { id: 'village', level: 0, maxLevel: 0, sanctuaryLevel },
            ...landmarks.map(l => ({ id: l.id, level: l.level || 0, maxLevel: l.maxLevel || 3, sanctuaryLevel }))
        ];

        for (const item of items) {
            const pos = resolveFacilityWorldPos(item.id);
            const meshGroup = buildFacilityMesh(item.id, item.level, item.maxLevel, item.sanctuaryLevel, this.sharedMats);
            meshGroup.position.set(pos.x, pos.y, pos.z);
            alignToTerrainNormal(meshGroup, pos.x, pos.z);
            meshGroup.userData.facilityId = item.id;

            const hitRadius = item.id === 'sanctuary' ? 7.5 : 5.5;
            const hitbox = new THREE.Mesh(
                new THREE.SphereGeometry(hitRadius, 12, 10),
                new THREE.MeshBasicMaterial({ visible: false })
            );
            hitbox.position.set(0, 2.2, 0);
            hitbox.userData = { facilityId: item.id };
            meshGroup.add(hitbox);
            this.facilityHitboxes.push(hitbox);

            if (this.selectedFacilityId === item.id) {
                const ring = new THREE.Mesh(
                    new THREE.RingGeometry(hitRadius * 0.72, hitRadius * 0.85, 28),
                    new THREE.MeshBasicMaterial({ color: 0xf6bd60, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
                );
                ring.name = 'facility-selection-ring';
                ring.rotation.x = -Math.PI / 2;
                ring.position.y = 0.25;
                meshGroup.add(ring);
            }

            this.worldGroup.add(meshGroup);
            this.facilityGroups.set(item.id, meshGroup);
        }
    }

    createFigureRig(figure, index) {
        const modelKey = FIGURE_MODEL_MAP[figure.id];
        const templateGltf = (this.quality !== 'low' && CUSTOM_GLB_FIGURES.has(figure.id) && modelKey)
            ? this.glbTemplates[modelKey]
            : null;
        const rig = templateGltf
            ? buildGlbCharacterRig(templateGltf, figure, false, index)
            : buildProceduralCharacterRig(figure, false, index);
        const propAttachments = templateGltf
            ? getFigureProps(figure)
                .filter(({ prop, hand }) => this.glbTemplates[prop] && HAND_PROP_SPECS[prop] && PROP_HANDS.includes(hand))
                .map(({ prop, hand }) => ({ prop, hand, template: this.glbTemplates[prop] }))
            : [];
        rig.holdingProps = propAttachments.map(({ prop, hand }) => ({
            hand,
            spec: HAND_PROP_SPECS[prop]
        }));
        if (rig.holdingProps.some(({ hand }) => rig.handSockets?.[hand])) {
            this.animateCharacterRig(rig, 0, false);
        }
        for (const { prop, hand, template } of propAttachments) {
            if (!attachHandPropModel(rig, prop, template, hand)) {
                rig.holdingProps = rig.holdingProps.filter(holding => holding.hand !== hand);
            }
        }
        return rig;
    }

    replaceActorRig(actor, rig) {
        const previousRoot = actor.rig.root;
        rig.root.position.copy(previousRoot.position);
        rig.root.rotation.copy(previousRoot.rotation);
        clearCharacterSelectionOutline(actor);
        this.worldGroup.add(rig.root);
        this.worldGroup.remove(previousRoot);
        actor.rig = rig;
        this.animateCharacterRig(
            rig,
            actor.walkPhase || 0,
            actor.routeMode === 'gate' || !(actor.idlePause > 0)
        );
        this.disposeObjectSubtree(previousRoot);
        if (actor === this.selectedFigureActor) applyCharacterSelectionOutline(actor);
    }

    updateCharacterActorsForModelKey(key) {
        if (!this.worldGroup || this.quality === 'low') return;
        this.figureActors.forEach(actor => {
            const modelKey = FIGURE_MODEL_MAP[actor.figure.id];
            const modelLoaded = modelKey === key;
            const propLoaded = getFigureProps(actor.figure)
                .some(({ prop }) => prop === key && Boolean(this.glbTemplates[modelKey]));
            if (!modelLoaded && !propLoaded) return;
            this.replaceActorRig(actor, this.createFigureRig(actor.figure, actor.figureIndex));
        });
        this.villagerActors.forEach(actor => {
            if (actor.villagerKey !== key) return;
            const rig = buildGlbCharacterRig(this.glbTemplates[key], null, true, actor.villagerIndex);
            this.replaceActorRig(actor, rig);
        });
    }

    rebuildCharacters(figures, villagerCount) {
        for (const actor of [...this.figureActors, ...this.villagerActors]) {
            this.worldGroup.remove(actor.rig.root);
            clearCharacterSelectionOutline(actor);
            this.disposeObjectSubtree(actor.rig.root);
            actor.bubbleEl?.remove();
            actor.namePopupEl?.remove();
            actor.nameLabelEl?.remove();
        }
        this.figureActors = [];
        this.selectedFigureActor = null;
        this.villagerActors = [];
        if (this.murmurLayer) this.murmurLayer.replaceChildren();

        const unlockedFigures = figures.filter(f => f.unlocked);

        unlockedFigures.forEach((figure, index) => {
            const home = resolveFacilityWorldPos(figure.homeFacility || 'sanctuary');
            const rig = this.createFigureRig(figure, index);

            const patrolRadius = (4.5 + (index % 4) * 1.1) * 1.5;
            const startAngle = (index * 2.1) % (Math.PI * 2);
            const startX = home.x + Math.cos(startAngle) * patrolRadius;
            const startZ = home.z + Math.sin(startAngle) * patrolRadius;
            rig.root.position.set(startX, getTerrainSurfaceHeight(startX, startZ), startZ);
            this.worldGroup.add(rig.root);

            const bubbleEl = document.createElement('button');
            bubbleEl.type = 'button';
            bubbleEl.className = 'zion-murmur-bubble is-hero';
            bubbleEl.dataset.figureId = figure.id;
            const murmurs = Array.isArray(figure.murmurs) && figure.murmurs.length > 0
                ? figure.murmurs
                : [`「${figure.quote}」`];
            const titleEl = document.createElement('strong');
            titleEl.textContent = `${figure.icon} ${figure.name}`;
            const textEl = document.createElement('span');
            textEl.textContent = murmurs[0];
            bubbleEl.replaceChildren(titleEl, textEl);
            bubbleEl.addEventListener('click', (event) => {
                event.stopPropagation();
                window.mapBibleAudio?.playSfx?.('click');
                this.inspectFigure(figure.id);
            });
            this.murmurLayer?.appendChild(bubbleEl);

            const namePopupEl = document.createElement('button');
            namePopupEl.type = 'button';
            namePopupEl.className = 'zion-murmur-bubble zion-character-name-popup';
            namePopupEl.dataset.figureId = figure.id;
            namePopupEl.textContent = `${figure.icon} ${figure.name}`;
            namePopupEl.setAttribute('aria-label', `Focus ${figure.name}`);
            namePopupEl.addEventListener('click', (event) => {
                event.stopPropagation();
                window.mapBibleAudio?.playSfx?.('click');
                this.inspectFigure(figure.id);
            });
            this.murmurLayer?.appendChild(namePopupEl);

            const nameLabelEl = document.createElement('div');
            nameLabelEl.className = 'zion-character-name-label';
            nameLabelEl.textContent = figure.name;
            nameLabelEl.setAttribute('aria-hidden', 'true');
            this.murmurLayer?.appendChild(nameLabelEl);

            this.figureActors.push({
                type: 'figure',
                figure,
                figureIndex: index,
                rig,
                home,
                patrolRadius,
                angle: startAngle,
                speed: 0.24 + (index % 3) * 0.05,
                walkPhase: index * 1.4,
                idlePause: 0,
                murmurs,
                murmurIndex: 0,
                murmurVisible: false,
                bubbleEl,
                namePopupEl,
                nameLabelEl,
                selectionOriginalMaterials: null,
                selectionOutlineMaterials: null
            });
        });

        const count = Math.min(Math.max(villagerCount || 1, 1), 14);
        this.redRoofHouses.forEach((item, idx) => {
            const active = idx < count;
            item.pitch.visible = active;
            item.hitbox.visible = active;
        });
        const totalWalkers = Math.max(count, OPEN_GATES.length);
        for (let i = 0; i < totalWalkers; i++) {
            const gate = OPEN_GATES[i % OPEN_GATES.length];
            const villagerKey = VILLAGER_MODEL_KEYS[i % VILLAGER_MODEL_KEYS.length];
            const villagerGltf = this.quality !== 'low' ? this.glbTemplates[villagerKey] : null;
            const rig = villagerGltf
                ? buildGlbCharacterRig(villagerGltf, null, true, i)
                : buildProceduralCharacterRig(null, true, i);

            const dirX = Math.sin(gate.rotY);
            const dirZ = Math.cos(gate.rotY);
            const span = 9.5 + (i % 3) * 2.5;
            const startPoint = { x: gate.x - dirX * span, z: gate.z - dirZ * span };
            const endPoint = { x: gate.x + dirX * span, z: gate.z + dirZ * span };
            const initialPhase = (i * 0.37) % 1;
            const sx = startPoint.x + (endPoint.x - startPoint.x) * initialPhase;
            const sz = startPoint.z + (endPoint.z - startPoint.z) * initialPhase;
            rig.root.position.set(sx, getTerrainHeight(sx, sz), sz);
            this.worldGroup.add(rig.root);

            this.villagerActors.push({
                type: 'villager',
                routeMode: 'gate',
                villagerKey,
                villagerIndex: i,
                rig,
                startPoint,
                endPoint,
                routeT: initialPhase,
                routeDir: i % 2 === 0 ? 1 : -1,
                speed: 0.085 + (i % 3) * 0.018,
                walkPhase: i * 0.9
            });
        }
    }

    animateCharacterRig(rig, phase, isMoving = true) {
        if (rig.isGlb) {
            const { bones, restQuat, localAxisX, localAxisY, localAxisZ, hipsBaseY, normScale, hasCustomTexture } = rig;
            const swing = isMoving ? Math.sin(phase) : 0;
            const oppSwing = isMoving ? Math.sin(phase + Math.PI) : 0;
            const kneeL = isMoving ? Math.max(0, Math.cos(phase)) * 0.45 : 0;
            const kneeR = isMoving ? Math.max(0, -Math.cos(phase)) * 0.45 : 0;
            const applyAxis = (key, axes, angle) => {
                const bone = bones[key];
                const baseQ = restQuat?.[key];
                const axis = axes?.[key];
                if (!bone || !baseQ || !axis) return;
                _animDeltaQuat.setFromAxisAngle(axis, angle);
                bone.quaternion.copy(baseQ).multiply(_animDeltaQuat);
            };
            const applyArmPose = (key, pitchX, dropZ) => {
                const bone = bones[key];
                const baseQ = restQuat?.[key];
                const axX = localAxisX?.[key];
                const axZ = localAxisZ?.[key];
                if (!bone || !baseQ || !axX) return;
                _animDeltaQuat.setFromAxisAngle(axX, pitchX);
                bone.quaternion.copy(baseQ).multiply(_animDeltaQuat);
                if (axZ && dropZ) {
                    _animDeltaQuat2.setFromAxisAngle(axZ, dropZ);
                    bone.quaternion.multiply(_animDeltaQuat2);
                }
            };

            if (hasCustomTexture) {
                const targetDrop = isMoving ? 0.24 : 0.40;
                rig.armDropAngle = (rig.armDropAngle ?? targetDrop) + (targetDrop - (rig.armDropAngle ?? targetDrop)) * 0.14;
            }
            const idleArmSway = hasCustomTexture && !isMoving ? Math.sin(this.clockTime * 1.8) * 0.025 : 0;
            const armDrop = (hasCustomTexture ? (rig.armDropAngle ?? 0) : 0) + idleArmSway;

            applyAxis('UpperLeg.L', localAxisX, swing * 0.42);
            applyAxis('UpperLeg.R', localAxisX, oppSwing * 0.42);
            applyAxis('LowerLeg.L', localAxisX, kneeL);
            applyAxis('LowerLeg.R', localAxisX, kneeR);
            const holdingProps = rig.holdingProps
                || (rig.holdingProp ? [{ hand: rig.holdingHand === 'L' ? 'L' : 'R', spec: rig.holdingProp }] : []);
            for (const side of PROP_HANDS) {
                const sideSwing = side === 'L' ? oppSwing : swing;
                const shoulderIn = side === 'L' ? -1 : 1;
                const upperArmKey = `UpperArm.${side}`;
                const lowerArmKey = `LowerArm.${side}`;
                const holdingProp = holdingProps.find(holding => holding.hand === side);
                if (holdingProp) {
                    const tucked = holdingProp.spec?.tucked;
                    applyArmPose(upperArmKey,
                        tucked ? -0.04 + sideSwing * 0.06 : -0.13 + sideSwing * 0.11,
                        shoulderIn * (tucked ? 0.25 : 0.20));
                    applyAxis(lowerArmKey, localAxisX,
                        -(holdingProp.spec?.elbow ?? 0.31) - sideSwing * 0.07);
                } else {
                    applyArmPose(upperArmKey, sideSwing * (side === 'L' ? 0.34 : 0.30),
                        side === 'L' ? -armDrop : 0);
                    const swingAmount = side === 'L'
                        ? 0.10 + Math.max(0, -sideSwing) * 0.18
                        : 0.12 + Math.max(0, -sideSwing) * 0.16;
                    applyAxis(lowerArmKey, localAxisX, -(isMoving ? swingAmount : 0.06));
                }
                const tuckedHandRest = rig.tuckedHandRests?.[side]
                    || (rig.tuckedHandSide === side ? rig.tuckedHandRest : null);
                const upperArm = bones[upperArmKey];
                const forearm = bones[lowerArmKey];
                const handSocket = rig.handSockets?.[side] || (side === 'R' ? rig.handSocket : null);
                if (holdingProp?.spec?.tucked && tuckedHandRest
                    && upperArm && forearm?.parent === upperArm && handSocket?.parent === forearm) {
                    _tuckedShoulderDelta.setFromAxisAngle(localAxisZ[upperArmKey], shoulderIn * TUCKED_CARRY_LIFT.shoulderIn);
                    _tuckedElbowDelta.setFromAxisAngle(localAxisX[lowerArmKey], -TUCKED_CARRY_LIFT.elbowBend);
                    upperArm.quaternion.multiply(_tuckedShoulderDelta);
                    handSocket.quaternion.copy(tuckedHandRest)
                        .premultiply(forearm.quaternion)
                        .premultiply(_tuckedShoulderDelta.invert());
                    forearm.quaternion.multiply(_tuckedElbowDelta);
                    handSocket.quaternion.premultiply(_animDeltaQuat.copy(forearm.quaternion).invert());
                }
            }
            if (bones.Hips) {
                const invScale = 1 / (normScale || 1);
                bones.Hips.position.y = hipsBaseY + (isMoving ? Math.abs(Math.sin(phase)) * 0.045 : Math.sin(this.clockTime * 2) * 0.015) * invScale;
                applyAxis('Hips', localAxisY, isMoving ? swing * 0.08 : 0);
            }
            applyAxis('Head', localAxisY, Math.sin(phase * 0.35) * 0.16);
            if (rig.handPropTransform) updateHandPropTransform(rig);
            return;
        }

        const stride = isMoving ? Math.sin(phase) * 0.52 : 0;
        rig.leftLegPivot.rotation.x = stride;
        rig.rightLegPivot.rotation.x = -stride;
        rig.leftArmPivot.rotation.x = -stride * 0.65;
        rig.rightArmPivot.rotation.x = stride * 0.65;
        rig.torsoGroup.position.y = 0.62 + (isMoving ? Math.abs(Math.sin(phase)) * 0.04 : 0);
        rig.headGroup.rotation.y = Math.sin(phase * 0.45) * 0.14;
        if (rig.cloakPivot) {
            rig.cloakPivot.rotation.x = isMoving
                ? 0.14 + Math.abs(Math.sin(phase)) * 0.16
                : 0.05 + Math.sin(this.clockTime * 1.4) * 0.03;
            rig.cloakPivot.rotation.z = isMoving ? Math.sin(phase) * 0.06 : 0;
        }
    }

    spawnElementBurst(actor) {
        if (!this.worldGroup || this.particleSystems.length > 40) return;
        const element = actor.figure?.element;
        if (!element) return;

        const color = getElementBurstColor(element);
        const worldOrigin = actor.rig.root.position.clone().add(new THREE.Vector3(0, 2.3, 0));
        const particles = [];
        const baseMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
        const burstGroup = new THREE.Group();
        burstGroup.position.copy(worldOrigin);

        for (let i = 0; i < 6; i++) {
            const m = new THREE.Mesh(ELEMENT_BURST_GEOMETRY, i === 0 ? baseMat : baseMat.clone());
            const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
            const speed = 0.8 + Math.random() * 1.1;
            particles.push({
                mesh: m,
                vx: Math.cos(a) * speed,
                vy: element === 'water' ? 2.4 + Math.random() * 1.2 : 1.4 + Math.random() * 1.3,
                vz: Math.sin(a) * speed,
                gravity: element === 'water' ? -4.2 : -0.6
            });
            burstGroup.add(m);
        }

        this.worldGroup.add(burstGroup);
        this.particleSystems.push({ group: burstGroup, particles, age: 0, maxAge: 1.05 });
    }

    getGateAtClientPoint(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;

        this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hit = this.raycaster.intersectObjects(this.facilityHitboxes, false)[0];
        return hit?.object?.userData?.gateInfo ? hit.object.userData : null;
    }

    showGateNotice(gate) {
        if (!this.gateDialog) return;

        clearTimeout(this.gateNoticeTimer);
        this.gateNoticeTimer = null;
        const titleEl = document.getElementById('zionGateTitle');
        const descEl = document.getElementById('zionGateDesc');
        if (titleEl) titleEl.textContent = `⛩️ ${gate.name}`;
        if (descEl) descEl.textContent = gate.desc || '';
        if (!this.gateDialog.open) this.gateDialog.show();
    }

    scheduleGateNoticeDismiss() {
        if (!this.gateDialog?.open) return;
        clearTimeout(this.gateNoticeTimer);
        this.gateNoticeTimer = window.setTimeout(() => {
            this.gateNoticeTimer = null;
            if (this.gateDialog?.open) this.gateDialog.close();
        }, 5000);
    }

    closeGateNotice() {
        clearTimeout(this.gateNoticeTimer);
        this.gateNoticeTimer = null;
        this.gatePress = null;
        if (this.gateDialog?.open) this.gateDialog.close();
    }

    finishGateNoticePress(event) {
        if (this.gatePress?.pointerId !== event.pointerId) return;
        const { target } = this.gatePress;
        this.gatePress = null;
        const distance = Math.hypot(
            event.clientX - this.pointerDownPos.x,
            event.clientY - this.pointerDownPos.y
        );
        if (distance > 6 || event.type === 'pointercancel') {
            this.closeGateNotice();
        } else {
            this.scheduleGateNoticeDismiss();
            return target;
        }
    }

    onSettingsChanged(event) {
        const nextQuality = event.detail?.effectiveGraphicsQuality || this.resolveQuality();
        if (nextQuality !== this.quality) {
            this.applyQualityProfile(nextQuality);
        }
        const nextFps = Number(event.detail?.graphicsFps);
        if (Number.isFinite(nextFps) && nextFps > 0) this.targetFps = nextFps;
    }

    onProgressOpened() {
        this.cancelIdleTeardown();
        this.syncAnimationLoop();
    }

    onProgressClosed() {
        this.syncAnimationLoop();
        this.scheduleIdleTeardown();
    }

    onVisibilityChange() {
        this.syncAnimationLoop();
    }

    onWindowPointerUp(event) {
        this.finishGateNoticePress(event);
    }

    onWindowPointerCancel(event) {
        this.finishGateNoticePress(event);
    }

    onProgressRendered() {
        this.syncFromProgressState(false);
    }

    onContextLost(event) {
        event.preventDefault();
        if (this.rafId) cancelAnimationFrame(this.rafId);
        this.rafId = 0;
    }

    onContextRestored() {
        this.lastEnvUpdateTime = -100;
        this.lastEnvAtmosphereId = null;
        this.syncAnimationLoop();
    }

    cancelIdleTeardown() {
        if (this.idleDisposeTimer !== null) {
            window.clearTimeout(this.idleDisposeTimer);
            this.idleDisposeTimer = null;
        }
    }

    scheduleIdleTeardown() {
        if (typeof window === 'undefined') return;
        const tier = window.mapBibleSettings?.detectDeviceTier?.();
        if (tier === 'high') return;
        this.cancelIdleTeardown();
        this.idleDisposeTimer = window.setTimeout(() => {
            this.idleDisposeTimer = null;
            if (!this.isSceneVisible()) {
                this.dispose();
            }
        }, 45_000);
    }

    dispose() {
        this.cancelIdleTeardown();
        this.storyVisibilityObserver?.disconnect();
        if (this.rafId) cancelAnimationFrame(this.rafId);
        this.rafId = 0;

        if (typeof window !== 'undefined') {
            window.removeEventListener('resize', this.handleResize);
            window.removeEventListener('mapbible:settings-changed', this.onSettingsChanged);
            window.removeEventListener('mapbible:progress-mode-opened', this.onProgressOpened);
            window.removeEventListener('mapbible:progress-mode-closed', this.onProgressClosed);
            window.removeEventListener('pointerup', this.onWindowPointerUp);
            window.removeEventListener('pointercancel', this.onWindowPointerCancel);
            window.removeEventListener('pointermove', this.onZionTouchGesturePointerMove);
            window.removeEventListener('pointerup', this.onZionTouchGesturePointerUp);
            window.removeEventListener('pointercancel', this.onZionTouchGesturePointerUp);
            window.removeEventListener('mapbible:reading-progress-rendered', this.onProgressRendered);
        }
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.onVisibilityChange);
        }
        if (this.canvas) {
            this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
            this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
            if (this.onZionTouchGesturePointerDown) {
                this.canvas.removeEventListener('pointerdown', this.onZionTouchGesturePointerDown, true);
            }
            if (this.onCanvasPointerDown) this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
            if (this.onCanvasPointerUp) this.canvas.removeEventListener('pointerup', this.onCanvasPointerUp);
        }

        this.controls?.dispose?.();
        this.controls = null;
        this.envTarget?.dispose?.();
        this.envTarget = null;
        this.pmremGenerator?.dispose?.();
        this.pmremGenerator = null;
        this.waterFlowTex?.dispose?.();
        this.waterFlowTex = null;

        for (const pack of Object.values(this.pbrTextures || {})) {
            pack?.diff?.dispose?.();
            pack?.nor?.dispose?.();
            pack?.rough?.dispose?.();
        }
        this.pbrTextures = {};

        for (const tpl of [...Object.values(this.glbTemplates || {}), ...Object.values(this.natureTemplates || {})]) {
            if (tpl?.scene) this.disposeObjectSubtree(tpl.scene, true);
        }
        this.glbTemplates = {};
        this.natureTemplates = {};
        this.glbLoadingPromises.clear();
        this.pendingCharacterKeys = new Set();
        this.characterLoadBatch = null;

        if (this.worldGroup) {
            this.disposeObjectSubtree(this.worldGroup, true);
        }
        if (this.sky) {
            this.sky.geometry?.dispose?.();
            this.sky.material?.dispose?.();
        }
        for (const mat of Object.values(this.sharedMats || {})) {
            mat?.dispose?.();
        }
        this.sharedMats = {};
        this.riverSurfaceMaterial?.dispose?.();
        this.riverSurfaceMaterial = null;
        this.windowGlowMat?.dispose?.();
        this.windowGlowMat = null;

        this.murmurLayer?.replaceChildren?.();
        this.facilityGroups.clear();
        this.facilityHitboxes = [];
        this.redRoofHouses = [];
        this.figureActors = [];
        this.villagerActors = [];
        this.donkeyActors = [];
        this.pastureAnimals = [];
        this.particleSystems = [];
        this.swayingTrees = [];
        this.birds = [];
        this.nightLampSprites = [];

        this.pbrLoaded = false;
        this.pbrDetailLoaded = false;
        this.glbLoaded = false;
        this.natureLoaded = false;
        this.lastSignature = '';

        this.renderer?.dispose?.();
        this.renderer = null;
        this.scene = null;
        this.camera = null;
        this.worldGroup = null;
        this.treeGroup = null;
        this.sky = null;
        this.disposed = true;
        this.sceneEl?.classList.remove('has-zion-3d', 'is-3d-ready');
    }

    bindCanvasEvents() {
        window.addEventListener('resize', this.handleResize);
        window.addEventListener('mapbible:settings-changed', this.onSettingsChanged);
        window.addEventListener('mapbible:progress-mode-opened', this.onProgressOpened);
        window.addEventListener('mapbible:progress-mode-closed', this.onProgressClosed);
        document.addEventListener('visibilitychange', this.onVisibilityChange);
        this.storyPanel = document.getElementById('zionPanelMinigames');
        if (this.storyPanel) {
            this.storyVisibilityObserver = new MutationObserver(() => this.syncAnimationLoop());
            this.storyVisibilityObserver.observe(this.storyPanel, { attributeFilter: ['hidden'] });
        }
        this.canvas.addEventListener('webglcontextlost', this.onContextLost);
        this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);

        this.onZionTouchGesturePointerDown = (event) => {
            if (event.pointerType !== 'touch') return;
            this.controls.touches.ONE = THREE.TOUCH.PAN;
            if (!event.isPrimary) {
                if (this.touchGesture) {
                    this.touchGesture.multiTouch = true;
                    this.touchGesture.action = 'pan';
                }
                return;
            }
            const rect = this.canvas.getBoundingClientRect();
            this.touchGesture = {
                pointerId: event.pointerId,
                startY: event.clientY,
                lastX: event.clientX,
                lastY: event.clientY,
                action: getZionTouchGestureAction(event.clientY, rect),
                multiTouch: false
            };
        };
        this.onZionTouchGesturePointerMove = (event) => {
            const gesture = this.touchGesture;
            if (!gesture || gesture.multiTouch || gesture.pointerId !== event.pointerId) return;
            const deltaX = event.clientX - gesture.lastX;
            const deltaY = event.clientY - gesture.lastY;
            gesture.lastX = event.clientX;
            gesture.lastY = event.clientY;
            if (gesture.action !== 'rotate') return;
            this.controls.pan(
                -deltaX * this.controls.panSpeed,
                -deltaY * this.controls.panSpeed
            );
            this.controls.rotateLeft(
                deltaX * 2 * Math.PI * this.controls.rotateSpeed / this.canvas.clientHeight
            );
        };
        this.onZionTouchGesturePointerUp = (event) => {
            if (this.touchGesture?.pointerId === event.pointerId) {
                this.touchGesture = null;
            }
        };
        this.canvas.addEventListener('pointerdown', this.onZionTouchGesturePointerDown, true);
        window.addEventListener('pointermove', this.onZionTouchGesturePointerMove);
        window.addEventListener('pointerup', this.onZionTouchGesturePointerUp);
        window.addEventListener('pointercancel', this.onZionTouchGesturePointerUp);

        this.onCanvasPointerDown = (event) => {
            this.pointerDownPos = { x: event.clientX, y: event.clientY };
            this.pointerDownTime = performance.now();
            if (!event.isPrimary || event.button !== 0) return;
            const target = this.getGateAtClientPoint(event.clientX, event.clientY);
            if (target) {
                this.gatePress = { pointerId: event.pointerId, target };
                this.showGateNotice(target.gateInfo);
            }
        };
        this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
        window.addEventListener('pointerup', this.onWindowPointerUp);
        window.addEventListener('pointercancel', this.onWindowPointerCancel);

        this.onCanvasPointerUp = (event) => {
            const dist = Math.hypot(
                event.clientX - this.pointerDownPos.x,
                event.clientY - this.pointerDownPos.y
            );
            const elapsedMs = Math.max(1, performance.now() - (this.pointerDownTime || performance.now()));
            if (
                (this.followedActor || this.selectedFigureActor || this.selectedFacilityId) &&
                shouldReleaseZionFocus(dist, elapsedMs)
            ) {
                this.clearFocusedSelection();
            }
            const gateTarget = this.finishGateNoticePress(event);
            if (dist > 6) return;

            if (gateTarget) {
                window.mapBibleAudio?.playSfx?.('click');
                const gatePos = gateTarget.pos;
                if (this.controls && gatePos) {
                    const endCamPos = this.camera.position.clone();
                    const endTarget = this.controls.target.clone();
                    focusCameraOnFacility(endCamPos, endTarget, gatePos, 0.9);
                    clampCameraPan(endCamPos, endTarget);
                    this.focusAnim = {
                        startCamPos: this.camera.position.clone(),
                        startTarget: this.controls.target.clone(),
                        endCamPos,
                        endTarget,
                        startTime: performance.now(),
                        duration: 650
                    };
                }

                if (this.landmarkDialog?.open) this.landmarkDialog.close();
                if (this.recruitDialog?.open) this.recruitDialog.close();
                window.mapBibleSettings?.closeZionPanels?.();
                return;
            }

            const rect = this.canvas.getBoundingClientRect();
            this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            this.raycaster.setFromCamera(this.pointer, this.camera);
            const figureActor = this.pickFigureActorAtPointer();
            if (figureActor) {
                if (this.selectedFigureActor === figureActor) {
                    if (this.followedActor !== figureActor) this.inspectFigure(figureActor.figure.id);
                } else {
                    this.selectFigureActor(figureActor);
                }
                return;
            }
            const hits = this.raycaster.intersectObjects(this.facilityHitboxes, false);
            if (hits.length > 0 && hits[0].object?.userData?.redRoofHouse) {
                window.mapBibleAudio?.playSfx?.('click');
                const housePos = hits[0].object.userData.pos;
                if (this.controls && housePos) {
                    const endCamPos = this.camera.position.clone();
                    const endTarget = this.controls.target.clone();
                    focusCameraOnFacility(endCamPos, endTarget, housePos, 0.9);
                    clampCameraPan(endCamPos, endTarget);
                    this.focusAnim = {
                        startCamPos: this.camera.position.clone(),
                        startTarget: this.controls.target.clone(),
                        endCamPos,
                        endTarget,
                        startTime: performance.now(),
                        duration: 650
                    };
                }
                if (this.landmarkDialog?.open) this.landmarkDialog.close();
                window.mapBibleSettings?.closeZionPanels?.();
                if (this.recruitDialog) {
                    window.requestAnimationFrame(() => {
                        if (!this.recruitDialog.open) this.recruitDialog.show();
                    });
                }
                return;
            }
            if (hits.length > 0 && hits[0].object?.userData?.facilityId) {
                if (this.recruitDialog?.open) this.recruitDialog.close();
                this.closeGateNotice();
                window.mapBibleAudio?.playSfx?.('click');
                this.inspectFacility(hits[0].object.userData.facilityId);
                return;
            }

            if (this.recruitDialog?.open) this.recruitDialog.close();
            this.closeGateNotice();

            if (this.selectedFacilityId) {
                const buildPanel = document.getElementById('zionPanelBuild');
                if (buildPanel && !buildPanel.hidden) {
                    window.mapBibleSettings?.closeZionPanels?.();
                }
                if (this.landmarkDialog?.open) {
                    this.landmarkDialog.close();
                } else {
                    const selectedGroup = this.facilityGroups.get(this.selectedFacilityId);
                    const selectionRing = selectedGroup?.getObjectByName('facility-selection-ring');
                    if (selectionRing) selectedGroup.remove(selectionRing);
                    this.selectedFacilityId = null;
                }
            }
        };
        this.canvas.addEventListener('pointerup', this.onCanvasPointerUp);

        window.addEventListener('mapbible:reading-progress-rendered', this.onProgressRendered);
    }

    pickFigureActorAtPointer() {
        if (!this.camera) return null;
        const actorRoots = this.figureActors.flatMap(actor => {
            actor.rig.root.updateMatrixWorld(true);
            return actor.rig.root.children;
        });
        const hits = this.raycaster.intersectObjects(actorRoots, true);
        for (const hit of hits) {
            let object = hit.object;
            while (object) {
                const actor = this.figureActors.find(candidate => candidate.rig.root === object);
                if (actor) return actor;
                object = object.parent;
            }
        }
        return null;
    }

    selectFigureActor(actor) {
        if (this.selectedFigureActor && this.selectedFigureActor !== actor) {
            this.selectedFigureActor.namePopupEl?.classList.remove('is-visible');
            this.selectedFigureActor.nameLabelEl?.classList.remove('is-visible');
            clearCharacterSelectionOutline(this.selectedFigureActor);
            this.followedActor = null;
        }

        const previousGroup = this.facilityGroups.get(this.selectedFacilityId);
        const previousRing = previousGroup?.getObjectByName('facility-selection-ring');
        if (previousRing) previousGroup.remove(previousRing);
        document.querySelectorAll('.is-selected-facility').forEach(element => {
            element.classList.remove('is-selected-facility');
        });
        this.selectedFacilityId = null;
        this.selectedFigureActor = actor;
        actor.murmurVisible = false;
        actor.bubbleEl?.classList.remove('is-visible');
        this.murmurCooldown = 0;
        actor.namePopupEl?.classList.add('is-visible');
        actor.nameLabelEl?.classList.remove('is-visible');

        applyCharacterSelectionOutline(actor);
    }

    clearFocusedSelection() {
        this.followedActor = null;
        this.focusAnim = null;
        if (this.selectedFigureActor) {
            this.selectedFigureActor.murmurVisible = false;
            this.selectedFigureActor.bubbleEl?.classList.remove('is-visible');
            this.selectedFigureActor.namePopupEl?.classList.remove('is-visible');
            this.selectedFigureActor.nameLabelEl?.classList.remove('is-visible');
            clearCharacterSelectionOutline(this.selectedFigureActor);
            this.selectedFigureActor = null;
        }

        const selectedGroup = this.facilityGroups.get(this.selectedFacilityId);
        const selectionRing = selectedGroup?.getObjectByName('facility-selection-ring');
        if (selectionRing) selectedGroup.remove(selectionRing);
        if (this.selectedFacilityId) {
            this.landmarkDialog?.close?.();
            this.recruitDialog?.close?.();
            document.querySelectorAll('.is-selected-facility').forEach(element => {
                element.classList.remove('is-selected-facility');
            });
        }
        this.selectedFacilityId = null;
    }

    isSceneVisible() {
        const container = document.getElementById('readingProgressContainer');
        return document.visibilityState !== 'hidden' && this.storyPanel?.hidden !== false &&
            Boolean(container?.classList.contains('active'));
    }

    syncAnimationLoop() {
        if (!this.renderer) return;
        if (!this.isSceneVisible()) {
            if (this.rafId) cancelAnimationFrame(this.rafId);
            this.rafId = 0;
            return;
        }
        if (this.rafId) return;
        this.lastFrameTime = performance.now();
        this.rafId = requestAnimationFrame(this.animate);
    }

    handleResize() {
        if (!this.sceneEl || !this.renderer || !this.camera) return;
        const width = Math.max(this.sceneEl.clientWidth || window.innerWidth, 320);
        const height = Math.max(this.sceneEl.clientHeight || window.innerHeight, 240);
        if (this.controls) this.controls.maxDistance = getCameraMaxDistance();
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height, false);
    }

    resetNorth() {
        if (!this.camera || !this.controls) return;
        const offset = this.camera.position.clone().sub(this.controls.target);
        const horizDist = Math.hypot(offset.x, offset.z);
        const endTarget = this.controls.target.clone();
        const endCamPos = new THREE.Vector3(
            endTarget.x,
            this.camera.position.y,
            endTarget.z + horizDist
        );
        clampCameraPan(endCamPos, endTarget);
        this.focusAnim = {
            startCamPos: this.camera.position.clone(),
            startTarget: this.controls.target.clone(),
            endCamPos,
            endTarget,
            startTime: performance.now(),
            duration: 450
        };
    }

    resetCamera() {
        if (!this.camera || !this.controls) return;
        this.defaultView = getDefaultZionView();
        this.focusAnim = null;
        const dampingEnabled = this.controls.enableDamping;
        this.controls.enableDamping = false;
        this.controls.update();
        this.camera.position.copy(this.defaultView.cameraPosition);
        this.controls.target.copy(this.defaultView.target);
        this.controls.update();
        this.controls.enableDamping = dampingEnabled;
        clampCameraPan(this.camera.position, this.controls.target);
    }

    inspectFacility(facilityId) {
        if (!this.facilityGroups.has(facilityId)) return;
        this.followedActor = null;
        if (this.selectedFigureActor) {
            this.selectedFigureActor.namePopupEl?.classList.remove('is-visible');
            this.selectedFigureActor.nameLabelEl?.classList.remove('is-visible');
            clearCharacterSelectionOutline(this.selectedFigureActor);
            this.selectedFigureActor = null;
        }
        const zoomFactor = this.selectedFacilityId ? 1 : 0.9;
        const previousGroup = this.facilityGroups.get(this.selectedFacilityId);
        const previousRing = previousGroup?.getObjectByName('facility-selection-ring');
        if (previousRing) previousGroup.remove(previousRing);
        this.selectedFacilityId = facilityId;
        const group = this.facilityGroups.get(facilityId);
        if (!group.children.some(child => child.name === 'facility-selection-ring')) {
            const hitRadius = facilityId === 'sanctuary' ? 7.5 : 5.5;
            const ring = new THREE.Mesh(
                new THREE.RingGeometry(hitRadius * 0.72, hitRadius * 0.85, 28),
                new THREE.MeshBasicMaterial({
                    color: 0xf6bd60,
                    side: THREE.DoubleSide,
                    transparent: true,
                    opacity: 0.9,
                    toneMapped: false
                })
            );
            ring.name = 'facility-selection-ring';
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.25;
            group.add(ring);
        }
        const pos = resolveFacilityWorldPos(facilityId);
        if (this.controls) {
            const endCamPos = this.camera.position.clone();
            const endTarget = this.controls.target.clone();
            focusCameraOnFacility(
                endCamPos,
                endTarget,
                new THREE.Vector3(pos.x, pos.y + 2.2, pos.z),
                zoomFactor
            );
            clampCameraPan(endCamPos, endTarget);
            this.focusAnim = {
                startCamPos: this.camera.position.clone(),
                startTarget: this.controls.target.clone(),
                endCamPos,
                endTarget,
                startTime: performance.now(),
                duration: 650
            };
        }

        document.querySelectorAll('.is-selected-facility').forEach(element => {
            element.classList.remove('is-selected-facility');
        });
        const landmarksGrid = document.getElementById('progressLandmarksGrid');
        if (facilityId !== 'sanctuary') {
            window.mapBibleSettings?.closeZionPanels?.();
        }
        if (facilityId === 'sanctuary') {
            if (this.landmarkDialog?.open) this.landmarkDialog.close();
            if (landmarksGrid) landmarksGrid.dataset.focusFacilityId = '';
            const buildPanel = document.getElementById('zionPanelBuild');
            if (buildPanel?.hidden) window.mapBibleSettings?.openZionPanel?.('build');
            const focusTarget = document.querySelector('.zion-sanctuary-box[data-facility-id="sanctuary"]');
            focusTarget?.classList.add('is-selected-facility');
            if (focusTarget) {
                window.requestAnimationFrame(() => {
                    const panelBody = focusTarget.closest('#zionPanelBuild')?.querySelector('.zion-panel-body');
                    if (!panelBody) return;
                    const panelRect = panelBody.getBoundingClientRect();
                    const targetRect = focusTarget.getBoundingClientRect();
                    const scrollOffset = targetRect.top - panelRect.top -
                        (panelBody.clientHeight - targetRect.height) / 2;
                    panelBody.scrollTo({
                        top: panelBody.scrollTop + scrollOffset,
                        behavior: 'smooth'
                    });
                });
            }
            return;
        }

        if (facilityId === 'village') {
            if (this.landmarkDialog?.open) this.landmarkDialog.close();
            if (this.recruitDialog) {
                window.requestAnimationFrame(() => {
                    if (!this.recruitDialog.open) this.recruitDialog.show();
                });
            }
            return;
        }

        if (!landmarksGrid || !this.landmarkDialog) return;
        landmarksGrid.dataset.focusFacilityId = facilityId;
        let selectedCard = null;
        landmarksGrid.querySelectorAll('.progress-landmark-card').forEach(card => {
            const selected = card.dataset.facilityId === facilityId;
            card.hidden = !selected;
            card.classList.toggle('is-selected-facility', selected);
            if (selected) selectedCard = card;
        });
        if (!selectedCard) return;
        window.requestAnimationFrame(() => {
            if (!this.landmarkDialog.open) this.landmarkDialog.show();
            selectedCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
    }

    inspectFigure(figureId) {
        const progress = window.mapBibleProgress;
        const figures = progress?.getBiblicalFigures?.() || [];
        const figure = figures.find(f => f.id === figureId);
        if (!figure || !this.inspectorEl) return;

        const actor = this.figureActors.find(a => a.figure.id === figureId);
        if (actor) this.selectFigureActor(actor);
        this.followedActor = actor || null;
        if (actor && this.controls && this.camera) {
            const { cameraPosition: endCamPos, target: endTarget } = getFigureFrontFocusPose(actor.rig.root);
            clampCameraPan(endCamPos, endTarget);
            this.focusAnim = {
                startCamPos: this.camera.position.clone(),
                startTarget: this.controls.target.clone(),
                endCamPos,
                endTarget,
                startTime: performance.now(),
                duration: 1100
            };
        }

        const murmurList = Array.isArray(figure.murmurs) ? figure.murmurs : [];
        const latestMurmur = murmurList[Math.floor(Math.random() * Math.max(murmurList.length, 1))] || figure.quote;

        this.inspectorEl.replaceChildren();
        const header = document.createElement('div');
        header.className = 'zion-inspector-header';
        const titleEl = document.createElement('strong');
        titleEl.textContent = `${figure.icon} ${figure.name} · ${figure.title}`;
        header.appendChild(titleEl);
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'zion-inspector-close';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => {
            this.inspectorEl.hidden = true;
        });
        header.appendChild(closeBtn);

        const body = document.createElement('p');
        body.className = 'zion-inspector-desc';
        body.textContent = `${latestMurmur}（常駐於「${figure.mapPlace}」對應聖城地標）`;

        const statsEl = document.createElement('div');
        statsEl.className = 'progress-figure-stats';
        if (figure.stats) {
            [
                ['faith', '✨ 信心', figure.stats.faith],
                ['wisdom', '📖 智慧', figure.stats.wisdom],
                ['courage', '🛡️ 勇氣', figure.stats.courage],
                ['compassion', '🕊️ 慈愛', figure.stats.compassion]
            ].forEach(([key, label, rawVal]) => {
                const val = Math.min(100, Math.max(0, Number(rawVal) || 0));
                const item = document.createElement('div');
                item.className = `progress-figure-stat-bar is-${key}`;

                const head = document.createElement('div');
                head.className = 'progress-figure-stat-head';
                const nameSpan = document.createElement('span');
                nameSpan.textContent = String(label);
                const valSpan = document.createElement('strong');
                valSpan.textContent = String(val);
                head.append(nameSpan, valSpan);

                const track = document.createElement('div');
                track.className = 'progress-figure-stat-track';
                const fill = document.createElement('span');
                fill.className = 'progress-figure-stat-fill';
                fill.style.width = `${val}%`;
                track.appendChild(fill);

                item.append(head, track);
                statsEl.appendChild(item);
            });
        }

        const actions = document.createElement('div');
        actions.className = 'zion-inspector-actions';

        const readBtn = document.createElement('button');
        readBtn.type = 'button';
        readBtn.textContent = `📖 ${figure.book} ${figure.chapter}章`;
        readBtn.addEventListener('click', () => {
            window.jumpToBible?.(figure.book, figure.chapter, 1);
        });

        const bioBtn = document.createElement('button');
        bioBtn.type = 'button';
        bioBtn.textContent = '📜 查看生平';
        bioBtn.addEventListener('click', () => {
            window.openFigureBio?.(figure.bioPersonId || figure.bioName);
        });

        actions.append(readBtn, bioBtn);
        this.inspectorEl.append(header, body, statsEl, actions);
        this.inspectorEl.hidden = false;
    }

    renderFacilityInspector(facilityId) {
        if (!this.inspectorEl) return;
        const progress = window.mapBibleProgress;
        if (!progress) return;

        this.inspectorEl.replaceChildren();

        if (facilityId === 'sanctuary') {
            const sanctuary = progress.getSanctuaryState?.();
            if (!sanctuary) return;
            const stageName = sanctuary.name || sanctuary.currentStageName || '聖城會所';
            const stageLevel = Number(sanctuary.level ?? sanctuary.houseLevel ?? 0) || 0;
            const milestoneText = sanctuary.requiredChapters
                ? `需讀滿 ${sanctuary.requiredChapters} 章`
                : '最高階段已達成';

            const header = document.createElement('div');
            header.className = 'zion-inspector-header';
            const titleEl = document.createElement('strong');
            titleEl.textContent = `🏛️ 聖殿山中心 · ${stageName}`;
            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'zion-inspector-close';
            closeBtn.textContent = '×';
            closeBtn.addEventListener('click', () => {
                this.selectedFacilityId = null;
                this.inspectorEl.hidden = true;
                this.syncFromProgressState(true);
            });
            header.append(titleEl, closeBtn);

            const level = document.createElement('p');
            level.className = 'zion-inspector-meta';
            level.textContent = `等級 ${stageLevel} / ${sanctuary.maxLevel} · 已讀 ${sanctuary.completedCount} 章（${milestoneText}）`;

            const desc = document.createElement('p');
            desc.className = 'zion-inspector-desc';
            desc.textContent = sanctuary.description;

            const upgradeBtn = document.createElement('button');
            upgradeBtn.type = 'button';
            upgradeBtn.className = 'zion-inspector-upgrade';
            upgradeBtn.textContent = sanctuary.nextStageName
                ? `升級至「${sanctuary.nextStageName}」`
                : '✨ 已建成金色聖殿';
            upgradeBtn.disabled = !sanctuary.affordable || !sanctuary.meetsMilestone || !sanctuary.nextStageName;
            upgradeBtn.addEventListener('click', () => {
                progress.upgradeHouse?.();
            });

            this.inspectorEl.append(header, level, desc, upgradeBtn);
            this.inspectorEl.hidden = false;
            return;
        }

        const landmark = (progress.getLandmarks?.() || []).find(l => l.id === facilityId);
        if (!landmark) return;

        const header = document.createElement('div');
        header.className = 'zion-inspector-header';
        const titleEl = document.createElement('strong');
        titleEl.textContent = `${landmark.icon} ${landmark.name}`;
        header.appendChild(titleEl);
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'zion-inspector-close';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => {
            this.selectedFacilityId = null;
            this.inspectorEl.hidden = true;
            this.syncFromProgressState(true);
        });
        header.appendChild(closeBtn);

        const level = document.createElement('p');
        level.className = 'zion-inspector-meta';
        level.textContent = `${landmark.resourceBadge} · Lv.${landmark.level}/${landmark.maxLevel}（${landmark.currentStageName}）`;

        const bonus = document.createElement('p');
        bonus.className = 'zion-inspector-desc';
        bonus.textContent = landmark.bonusLabel;

        const upgradeBtn = document.createElement('button');
        upgradeBtn.type = 'button';
        upgradeBtn.className = 'zion-inspector-upgrade';
        upgradeBtn.textContent = landmark.nextStageName
            ? `升級至「${landmark.nextStageName}」`
            : '✨ 已達最高等級';
        upgradeBtn.disabled = !landmark.affordable || !landmark.nextStageName;
        upgradeBtn.addEventListener('click', () => {
            progress.upgradeLandmark?.(landmark.id);
        });

        this.inspectorEl.append(header, level, bonus, upgradeBtn);
        this.inspectorEl.hidden = false;
    }

    transitionToMap() {
        if (this.isTransitioning) return;
        this.isTransitioning = true;
        this.enteringFromTop = false;
        this.transitionCooldownUntil = Date.now() + 2000;

        this.exitAnimActive = true;
        this.exitAnimStartTime = performance.now();
        this.exitStartCamPos.copy(this.camera.position);
        this.exitStartTarget.copy(this.controls.target);

        const container = document.getElementById('readingProgressContainer');
        if (container) container.classList.add('zion-zoom-fade-out');

        window.setTimeout(() => {
            this.exitAnimActive = false;
            this.isTransitioning = false;
            if (typeof window.changeMode === 'function') {
                window.changeMode('default', null, {
                    skipFlyTo: true,
                    center: [ORIGIN_LAT, ORIGIN_LNG],
                    zoom: 15,
                    instant: true
                });
            }
            if (container) container.classList.remove('zion-zoom-fade-out');
            this.resetCamera();
        }, 420);
    }

    animateEnterFromTop() {
        if (!this.camera || !this.controls) return;
        this.defaultView = getDefaultZionView();
        this.isTransitioning = false;
        this.exitAnimActive = false;
        this.transitionCooldownUntil = Date.now() + 2000;
        this.enteringFromTop = true;
        this.enterStartTime = performance.now();

        this.camera.position.set(
            this.defaultView.target.x,
            138,
            this.defaultView.target.z + 28
        );
        this.controls.target.copy(this.defaultView.target);
        this.controls.update();
    }

    updateMurmursAndCompass(dt) {
        if (this.compassNeedle && this.camera) {
            const viewDirection = this.camera.getWorldDirection(this.compassDirection);
            const rotation = getCompassRotation(viewDirection);
            this.compassNeedle.style.transform = `rotate(${rotation}deg)`;
        }

        if (!this.murmurLayer || !this.camera || !this.sceneEl) return;
        const w = this.sceneEl.clientWidth || window.innerWidth;
        const h = this.sceneEl.clientHeight || window.innerHeight;
        const tmpVec = new THREE.Vector3();
        const projectedFigures = this.figureActors.map(actor => {
            tmpVec.copy(actor.rig.root.position);
            tmpVec.y += 4.4;
            tmpVec.project(this.camera);

            const headOnScreen = tmpVec.z > -1 && tmpVec.z < 1 &&
                tmpVec.x > -0.9 && tmpVec.x < 0.9 && tmpVec.y > -0.82 && tmpVec.y < 0.85;
            return {
                actor,
                headOnScreen,
                sx: (tmpVec.x * 0.5 + 0.5) * w,
                sy: (-tmpVec.y * 0.5 + 0.5) * h
            };
        });
        const visibleActors = projectedFigures
            .filter(({ actor, headOnScreen }) => headOnScreen && actor.bubbleEl)
            .map(({ actor }) => actor);
        const hasVisibleMurmur = visibleActors.some(actor => actor.murmurVisible);
        this.murmurCooldown -= dt;
        if (this.murmurCooldown <= 0 || (visibleActors.length > 0 && !hasVisibleMurmur)) {
            this.figureActors.forEach(actor => {
                actor.murmurVisible = false;
            });
            const preferredSpeaker = visibleActors.includes(this.selectedFigureActor)
                ? this.selectedFigureActor
                : null;
            selectMurmurSpeakers(visibleActors, Math.random, preferredSpeaker).forEach(actor => {
                actor.murmurIndex = (actor.murmurIndex + 1) % actor.murmurs.length;
                actor.murmurVisible = true;
                const span = actor.bubbleEl.querySelector('span');
                if (span) span.textContent = actor.murmurs[actor.murmurIndex];
            });
            this.murmurCooldown = getNextMurmurDelay(Math.random, Boolean(this.selectedFigureActor));
        }

        projectedFigures.forEach(({ actor, headOnScreen, sx, sy }) => {
            if (headOnScreen) {
                actor.namePopupEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
                if (actor === this.selectedFigureActor && actor !== this.followedActor && !actor.murmurVisible) {
                    actor.namePopupEl.classList.add('is-visible');
                } else {
                    actor.namePopupEl.classList.remove('is-visible');
                }
                if (actor.bubbleEl && actor.murmurVisible) {
                    actor.bubbleEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
                    actor.bubbleEl.classList.add('is-visible');
                } else {
                    actor.bubbleEl?.classList.remove('is-visible');
                }
            } else {
                actor.namePopupEl.classList.remove('is-visible');
                actor.bubbleEl?.classList.remove('is-visible');
            }

            tmpVec.copy(actor.rig.root.position);
            tmpVec.y += 0.2;
            tmpVec.project(this.camera);
            const feetOnScreen = tmpVec.z > -1 && tmpVec.z < 1 &&
                tmpVec.x > -0.9 && tmpVec.x < 0.9 && tmpVec.y > -0.9 && tmpVec.y < 0.9;
            if (feetOnScreen && actor === this.followedActor) {
                const sx = (tmpVec.x * 0.5 + 0.5) * w;
                const sy = (-tmpVec.y * 0.5 + 0.5) * h;
                actor.nameLabelEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, 0)`;
                actor.nameLabelEl.classList.add('is-visible');
            } else {
                actor.nameLabelEl.classList.remove('is-visible');
            }
        });
    }

    updateWalkingActor(actor, dt) {
        let nx;
        let nz;
        if (actor.routeMode === 'gate') {
            actor.routeT += dt * actor.speed * actor.routeDir;
            if (actor.routeT >= 1) {
                actor.routeT = 1;
                actor.routeDir = -1;
            } else if (actor.routeT <= 0) {
                actor.routeT = 0;
                actor.routeDir = 1;
            }
            actor.walkPhase += dt * 6.5;
            nx = actor.startPoint.x + (actor.endPoint.x - actor.startPoint.x) * actor.routeT;
            nz = actor.startPoint.z + (actor.endPoint.z - actor.startPoint.z) * actor.routeT;
        } else {
            if (actor.idlePause && actor.idlePause > 0) {
                actor.idlePause = Math.max(0, actor.idlePause - dt);
                this.animateCharacterRig(actor.rig, actor.walkPhase, false);
                return;
            }
            if (!actor.wanderTarget) {
                const angle = Math.random() * Math.PI * 2;
                const radius = 3.5 + Math.random() * (actor.patrolRadius * 1.6);
                actor.wanderTarget = {
                    x: actor.home.x + Math.cos(angle) * radius,
                    z: actor.home.z + Math.sin(angle) * radius
                };
            }
            const toX = actor.wanderTarget.x - actor.rig.root.position.x;
            const toZ = actor.wanderTarget.z - actor.rig.root.position.z;
            const dist = Math.hypot(toX, toZ);
            const walkSpeed = Math.max(1.1, actor.speed * 5.2);
            if (dist <= 0.35) {
                actor.wanderTarget = null;
                actor.idlePause = 0.8 + Math.random() * 1.4;
                this.animateCharacterRig(actor.rig, actor.walkPhase, false);
                return;
            }
            const step = Math.min(dist, walkSpeed * dt);
            nx = actor.rig.root.position.x + (toX / dist) * step;
            nz = actor.rig.root.position.z + (toZ / dist) * step;
            actor.walkPhase += dt * (walkSpeed * 4.2);
        }

        const dx = nx - actor.rig.root.position.x;
        const dz = nz - actor.rig.root.position.z;
        actor.rig.root.position.set(nx, getTerrainSurfaceHeight(nx, nz), nz);
        if (Math.hypot(dx, dz) > 0.0001) {
            actor.rig.root.rotation.y = Math.atan2(dx, dz);
        }
        this.animateCharacterRig(actor.rig, actor.walkPhase, true);
    }

    animate() {
        this.rafId = 0;
        if (!this.isSceneVisible()) return;

        const now = performance.now();
        const elapsed = now - this.lastFrameTime;
        if (elapsed < 1000 / this.targetFps) {
            this.rafId = requestAnimationFrame(this.animate);
            return;
        }
        this.rafId = requestAnimationFrame(this.animate);
        const dt = Math.min(elapsed / 1000, 0.05);
        this.lastFrameTime = now;
        this.clockTime += dt;

        if (this.enteringFromTop) {
            const t = clamp((now - this.enterStartTime) / 850, 0, 1);
            const eased = 1 - Math.pow(1 - t, 3);
            const highPos = new THREE.Vector3(
                this.defaultView.target.x,
                138,
                this.defaultView.target.z + 28
            );
            this.camera.position.lerpVectors(highPos, this.defaultView.cameraPosition, eased);
            this.controls.target.copy(this.defaultView.target);
            if (t >= 1) this.enteringFromTop = false;
        } else if (this.exitAnimActive) {
            const t = clamp((now - this.exitAnimStartTime) / 420, 0, 1);
            const eased = t * t;
            const targetPos = new THREE.Vector3(
                this.defaultView.target.x,
                148,
                this.defaultView.target.z + 20
            );
            this.camera.position.lerpVectors(this.exitStartCamPos, targetPos, eased);
            this.controls.target.lerpVectors(this.exitStartTarget, this.defaultView.target, eased);
        }

        this.updateAtmosphere(dt);

        // Animate biblical figures & gate-crossing villagers
        for (const actor of this.figureActors) this.updateWalkingActor(actor, dt);
        for (const actor of this.villagerActors) this.updateWalkingActor(actor, dt);

        // Animate donkeys walking through gates
        for (const d of this.donkeyActors) {
            d.routeT += dt * d.speed * d.routeDir;
            if (d.routeT >= 1) {
                d.routeT = 1;
                d.routeDir = -1;
            } else if (d.routeT <= 0) {
                d.routeT = 0;
                d.routeDir = 1;
            }
            const nx = d.startPoint.x + (d.endPoint.x - d.startPoint.x) * d.routeT;
            const nz = d.startPoint.z + (d.endPoint.z - d.startPoint.z) * d.routeT;
            const dx = nx - d.root.position.x;
            const dz = nz - d.root.position.z;
            d.root.position.set(nx, getTerrainSurfaceHeight(nx, nz), nz);
            if (Math.hypot(dx, dz) > 0.0001) {
                d.root.rotation.y = Math.atan2(dx, dz);
            }
            if (d.mixer) d.mixer.update(dt);
            else animateGroundAnimalWalk(d.model, d.root, d.walkSpeed, this.clockTime, d.phase);
        }

        for (const animal of this.pastureAnimals) updatePastureAnimal(animal, this.clockTime);

        // Swaying trees in breeze
        const windBoost = 1 + this.rainIntensity * 1.4;
        for (const t of this.swayingTrees) {
            t.canopy.rotation.z = Math.sin(this.clockTime * 1.6 + t.phase) * t.amp * windBoost;
            t.canopy.rotation.x = Math.cos(this.clockTime * 1.15 + t.phase) * t.amp * 0.6 * windBoost;
        }

        // Physics-driven Kidron river flow: droplets accelerate downhill with slope & splash on rapids
        if (this.waterFlowTex) {
            this.waterFlowTex.offset.y = (this.waterFlowTex.offset.y - dt * 0.72) % 1;
        }
        if (this.sharedMats.water) {
            this.sharedMats.water.emissiveIntensity = 0.18 + Math.sin(this.clockTime * 1.8) * 0.05;
            if (this.riverSurfaceMaterial) {
                this.riverSurfaceMaterial.emissiveIntensity =
                    0.065 + Math.sin(this.clockTime * 1.8) * 0.012;
            }
        }
        if (this.riverFlowPoints && this.riverWaterStations.length > 1) {
            const flowPosition = this.riverFlowPoints.geometry.attributes.position;
            for (let i = 0; i < this.riverFlowData.length; i++) {
                const particle = this.riverFlowData[i];
                const zNext = Math.min(particle.z + 1, KIDRON_RIVER_Z_END);
                const downhill = Math.max(
                    0,
                    getKidronWaterSurfaceHeight(particle.z) - getKidronWaterSurfaceHeight(zNext)
                );
                particle.z += particle.speed * (1 + downhill * 10) * dt;
                if (particle.z > KIDRON_RIVER_Z_END) {
                    particle.z = KIDRON_RIVER_Z_START +
                        (particle.z - KIDRON_RIVER_Z_END);
                }
                const station = sampleKidronWaterStation(this.riverWaterStations, particle.z);
                flowPosition.setXYZ(
                    i,
                    station.left + (station.right - station.left) * particle.across,
                    station.surfaceY + 0.035,
                    particle.z
                );
            }
            flowPosition.needsUpdate = true;
        }
        for (const group of this.facilityGroups.values()) {
            const upgradeMarker = group.getObjectByName('upgrade-ready-marker');
            if (upgradeMarker) {
                upgradeMarker.position.y = upgradeMarker.userData.baseY +
                    Math.sin(this.clockTime * 1.8 + upgradeMarker.userData.phase) * 0.3;
            }
            const rig = group.userData.fountainRig;
            if (!rig) continue;
            rig.jet.scale.y = 0.92 + Math.sin(this.clockTime * 5.5) * 0.08;
            const spray = rig.sprayPoints.geometry.attributes.position;
            for (let i = 0; i < rig.sprayPhases.length; i++) {
                const t = (this.clockTime * 0.9 + rig.sprayPhases[i]) % 1;
                const angle = i * 2.399 + this.clockTime * 0.45;
                const radius = 0.04 + t * 0.28;
                spray.setXYZ(
                    i,
                    Math.cos(angle) * radius,
                    rig.fountainTop + 0.56 + t * 0.38 - t * t * 0.68,
                    Math.sin(angle) * radius
                );
            }
            spray.needsUpdate = true;
            for (const ripple of rig.rippleRings) {
                const t = (this.clockTime * 0.72 + ripple.phase) % 1;
                ripple.mesh.scale.setScalar(0.7 + t * 1.45);
                ripple.mesh.material.opacity = (1 - t) * 0.48;
            }
        }
        // Soaring doves / birds
        for (const b of this.birds) {
            b.angle += dt * b.speed;
            b.flapPhase += dt * 11;
            const bx = b.centerX + Math.cos(b.angle) * b.radius;
            const bz = b.centerZ + Math.sin(b.angle) * b.radius;
            const by = b.altitude + Math.sin(this.clockTime * 0.8 + b.angle) * 1.8;
            const dx = bx - b.root.position.x;
            const dz = bz - b.root.position.z;
            b.root.position.set(bx, by, bz);
            if (Math.hypot(dx, dz) > 0.001) b.root.rotation.y = Math.atan2(dx, dz);
            if (b.isGlb && b.model) {
                b.root.rotation.z = Math.sin(b.flapPhase * 0.22) * 0.16;
                b.model.scale.y = (b.baseScale || 1) * (1 + Math.sin(b.flapPhase) * 0.08);
            } else if (b.leftWing && b.rightWing) {
                const flap = Math.sin(b.flapPhase) * 0.52;
                b.leftWing.rotation.z = flap;
                b.rightWing.rotation.z = -flap;
            }
        }

        // Gentle drifting sun-dust motes
        if (this.dustPoints && this.dustPoints.visible) {
            this.dustPoints.rotation.y += dt * 0.015;
            this.dustPoints.position.y = Math.sin(this.clockTime * 0.6) * 0.6;
        }

        // Periodic elemental VFX bursts around apostles & prophets
        this.particleSpawnTimer += dt;
        if (this.particleSpawnTimer >= 0.75 && this.figureActors.length > 0) {
            this.particleSpawnTimer = 0;
            const idx = Math.floor(Math.random() * this.figureActors.length);
            this.spawnElementBurst(this.figureActors[idx]);
        }

        for (let i = this.particleSystems.length - 1; i >= 0; i--) {
            const sys = this.particleSystems[i];
            sys.age += dt;
            const alpha = clamp(1 - sys.age / sys.maxAge, 0, 1);
            for (const p of sys.particles) {
                p.vy += p.gravity * dt;
                p.mesh.position.x += p.vx * dt;
                p.mesh.position.y += p.vy * dt;
                p.mesh.position.z += p.vz * dt;
                p.mesh.material.opacity = alpha * 0.92;
            }
            if (sys.age >= sys.maxAge) {
                this.worldGroup.remove(sys.group);
                for (const p of sys.particles) {
                    p.mesh.material?.dispose?.();
                }
                this.particleSystems.splice(i, 1);
            }
        }

        if (this.focusAnim) {
            const elapsed = performance.now() - this.focusAnim.startTime;
            const t = clamp(elapsed / this.focusAnim.duration, 0, 1);
            const ease = 1 - Math.pow(1 - t, 3);
            this.camera.position.lerpVectors(this.focusAnim.startCamPos, this.focusAnim.endCamPos, ease);
            this.controls.target.lerpVectors(this.focusAnim.startTarget, this.focusAnim.endTarget, ease);
            if (t >= 1) {
                this.focusAnim = null;
            }
        } else if (this.followedActor?.rig?.root) {
            const p = this.followedActor.rig.root.position;
            const desiredTargetX = p.x;
            const desiredTargetY = p.y + 1.5;
            const desiredTargetZ = p.z;
            const dx = desiredTargetX - this.controls.target.x;
            const dy = desiredTargetY - this.controls.target.y;
            const dz = desiredTargetZ - this.controls.target.z;
            this.controls.target.set(desiredTargetX, desiredTargetY, desiredTargetZ);
            this.camera.position.x += dx;
            this.camera.position.y += dy;
            this.camera.position.z += dz;
        }

        this.controls.update();
        clampCameraPan(this.camera.position, this.controls.target);
        this.updateMurmursAndCompass(dt);

        this.renderer.render(this.scene, this.camera);
    }

    getDebugInfo() {
        return {
            terrainSize: TERRAIN_SIZE,
            terrainSkirtSize: TERRAIN_SKIRT_SIZE,
            cameraFarPlane: CAMERA_FAR_PLANE,
            cameraMaxDistance: getCameraMaxDistance(),
            cameraMaxPolarAngle: CAMERA_MAX_POLAR_ANGLE,
            cameraDefaultElevation: this.defaultView
                ? this.defaultView.cameraPosition.y - this.defaultView.target.y
                : DEFAULT_CAMERA_POS.y - DEFAULT_TARGET.y,
            cameraPanTargetLimit: CAMERA_PAN_TARGET_LIMIT,
            targetFps: this.targetFps,
            fogDensity: this.scene?.fog?.density ?? HORIZON_FOG_DENSITY,
            quality: this.quality,
            pbrLoaded: this.pbrLoaded,
            glbLoaded: this.glbLoaded,
            loadedCharacterModels: Object.keys(this.glbTemplates).filter(key => CHARACTER_MODEL_PATHS[key]).length,
            natureLoaded: this.natureLoaded,
            atmosphereMode: ATMOSPHERE_MODES[this.atmosphereModeIndex]?.id || 'auto',
            cycleTime: this.cycleTime,
            rainIntensity: this.rainIntensity,
            focusedFigureId: this.selectedFigureActor?.figure.id || null,
            murmurCooldown: this.murmurCooldown,
            activeMurmurFigureIds: this.figureActors
                .filter(actor => actor.murmurVisible)
                .map(actor => actor.figure.id),
            originLatLng: [ORIGIN_LAT, ORIGIN_LNG],
            facilityCoords: FACILITY_COORDS,
            gates: JERUSALEM_GATES.map(({
                id,
                wallId,
                x,
                z,
                stoneColor,
                wallPathId,
                wallEdgeIndex,
                wallDistance
            }) => ({
                id,
                wallId,
                x,
                z,
                stoneColor,
                wallPathId,
                wallEdgeIndex,
                wallDistance
            })),
            figureCount: this.figureActors.length,
            villagerCount: this.villagerActors.length,
            donkeyCount: this.donkeyActors.length,
            pastureAnimalCount: this.pastureAnimals.length,
            pastureCowCount: this.pastureAnimals.filter(animal => animal.kind === 'cow').length,
            pastureSheepCount: this.pastureAnimals.filter(animal => animal.kind === 'sheep').length,
            birdCount: this.birds.length,
            cameraDistance: this.controls ? this.controls.getDistance() : 0,
            cameraPos: this.camera ? this.camera.position.toArray() : [],
            target: this.controls ? this.controls.target.toArray() : []
        };
    }
}

const controller = new Zion3DSceneController();

export function ensureZion3DScene() {
    const initialized = controller.init();
    if (initialized) controller.handleResize();
    return initialized;
}

window.mapBibleZion3D = {
    ensure: ensureZion3DScene,
    sync: () => controller.syncFromProgressState(true),
    resetCamera: () => controller.resetCamera(),
    inspectFacility: (id) => controller.inspectFacility(id),
    inspectFigure: (id) => controller.inspectFigure(id),
    setAtmosphere: (modeId) => {
        const idx = ATMOSPHERE_MODES.findIndex(m => m.id === modeId);
        if (idx >= 0) {
            controller.atmosphereModeIndex = idx;
            controller.lastEnvUpdateTime = -10;
            const btn = document.getElementById('zionAtmosphereToggle');
            if (btn) btn.textContent = ATMOSPHERE_MODES[idx].label;
        }
    },
    setQuality: (tier) => controller.applyQualityProfile(tier),
    transitionToMap: () => controller.transitionToMap(),
    animateEnterFromTop: () => controller.animateEnterFromTop(),
    dispose: () => controller.dispose(),
    latLngToZionXZ,
    getTerrainHeight,
    getDebugInfo: () => controller.getDebugInfo()
};
