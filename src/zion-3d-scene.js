import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const ORIGIN_LAT = 31.7767;
const ORIGIN_LNG = 35.2345;
const METERS_PER_LAT = 111195;
const METERS_PER_LNG = 111195 * Math.cos((ORIGIN_LAT * Math.PI) / 180);
const WORLD_SCALE = 1 / 12; // 1 world unit = 12 meters -> 180 units = 2160m x 2160m
const TERRAIN_SIZE = 180;
const TERRAIN_SEGMENTS = 96;

const DEFAULT_CAMERA_POS = new THREE.Vector3(-4, 38, 56);
const DEFAULT_TARGET = new THREE.Vector3(4, 7, -4);
const ZOOM_OUT_THRESHOLD = 124;

export function latLngToZionXZ(lat, lng) {
    return {
        x: (lng - ORIGIN_LNG) * METERS_PER_LNG * WORLD_SCALE,
        z: -(lat - ORIGIN_LAT) * METERS_PER_LAT * WORLD_SCALE
    };
}

// True-scale facility placements matching biblical & historical Jerusalem geography
const FACILITY_LATLNG = {
    sanctuary: [31.7781, 35.2354],  // 聖殿山 / 摩利亞山 (743m)
    treasury: [31.7788, 35.2369],   // 聖殿金庫 / 畢士大北側 (734m)
    garden: [31.7731, 35.2364],     // 活水花園 / 汲淪溪・基訓泉・西羅亞池南谷 (662m)
    grove: [31.7784, 35.2425],      // 橄欖園 / 客西馬尼與橄欖山西麓 (752m)
    plaza: [31.7726, 35.2292],      // 他連得市集與錫安山廣場 (764m)
    lumberyard: [31.7772, 35.2278], // 利巴嫩香柏木坊 / 雅法門與上城西側 (762m)
    walls: [31.7819, 35.2314]       // 大馬士革門與北面城牆防禦要塞 (754m)
};

export const FACILITY_COORDS = Object.fromEntries(
    Object.entries(FACILITY_LATLNG).map(([id, [lat, lng]]) => [id, latLngToZionXZ(lat, lng)])
);

// Old City wall vertices from Jerusalem OpenStreetMap/Topo reference
const OLD_CITY_WALL_LATLNG = [
    [31.7816, 35.2304], // Damascus Gate
    [31.7825, 35.2349], // Herod's Gate
    [31.7824, 35.2392], // NE Corner (Stork Tower)
    [31.7808, 35.2390], // Lions' Gate
    [31.7789, 35.2371], // Golden Gate / Temple Mount E
    [31.7760, 35.2367], // Temple Mount SE Corner
    [31.7746, 35.2348], // Dung Gate
    [31.7729, 35.2295], // Zion Gate
    [31.7732, 35.2273], // SW Corner
    [31.7765, 35.2275], // Jaffa Gate
    [31.7804, 35.2266]  // New Gate / NW Corner
];

const TEMPLE_MOUNT_CORNERS_LATLNG = [
    [31.7796, 35.2340], // NW
    [31.7796, 35.2371], // NE
    [31.7760, 35.2367], // SE
    [31.7762, 35.2342]  // SW
];

const OLD_CITY_WALL_XZ = OLD_CITY_WALL_LATLNG.map(([lat, lng]) => latLngToZionXZ(lat, lng));
const TEMPLE_MOUNT_XZ = TEMPLE_MOUNT_CORNERS_LATLNG.map(([lat, lng]) => latLngToZionXZ(lat, lng));

// Historic & ancient Jerusalem Gates (open gates have real wall openings & walkable passages)
const JERUSALEM_GATES = [
    { id: 'damascus', name: '大馬士革門', latLng: [31.7816, 35.2304], rotY: 0, open: true, isAncient: false },
    { id: 'herod', name: '希律門', latLng: [31.7825, 35.2349], rotY: 0.08, open: true, isAncient: false },
    { id: 'lions', name: '獅子門（羊門）', latLng: [31.7808, 35.2390], rotY: Math.PI / 2, open: true, isAncient: false },
    { id: 'golden', name: '金門（美門・古封閉門）', latLng: [31.7789, 35.2371], rotY: Math.PI / 2, open: false, isAncient: true },
    { id: 'huldah', name: '胡爾達門（古雙門）', latLng: [31.7761, 35.2355], rotY: 0, open: true, isAncient: true },
    { id: 'water', name: '古水門（基訓泉門）', latLng: [31.7737, 35.2360], rotY: Math.PI / 2.2, open: true, isAncient: true },
    { id: 'dung', name: '糞廠門', latLng: [31.7746, 35.2348], rotY: 0.35, open: true, isAncient: false },
    { id: 'zion', name: '錫安門', latLng: [31.7729, 35.2295], rotY: -0.25, open: true, isAncient: false },
    { id: 'jaffa', name: '雅法門', latLng: [31.7765, 35.2275], rotY: Math.PI / 2, open: true, isAncient: false },
    { id: 'new', name: '新門', latLng: [31.7804, 35.2266], rotY: -Math.PI / 4, open: true, isAncient: false }
].map(gate => ({
    ...gate,
    ...latLngToZionXZ(gate.latLng[0], gate.latLng[1])
}));

const OPEN_GATES = JERUSALEM_GATES.filter(g => g.open);

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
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

/**
 * Jerusalem Elevation Model in meters -> world Y:
 * Base elevation ~715m. Converts elevation above 700m into scene Y so
 * Kidron Valley (615-690m) sinks realistically between Moriah (743m),
 * Mount Zion (765m), and Mount of Olives (826m).
 */
export function getElevationMeters(x, z) {
    let elev = 724;

    // 1. Mount of Olives (East ridge, up to ~826m)
    const oliveDX = (x - 68) / 28;
    const oliveDZ = (z + 6) / 48;
    const oliveRidge = Math.exp(-(oliveDX * oliveDX + oliveDZ * oliveDZ * 0.65));
    elev += 102 * oliveRidge;

    // Southern Offence Ridge / Ras el-Amud shoulder
    const southOliveDX = (x - 56) / 24;
    const southOliveDZ = (z - 54) / 26;
    elev += 52 * Math.exp(-(southOliveDX * southOliveDX + southOliveDZ * southOliveDZ));

    // 2. Mount Zion & Western Hill ridge (762m-772m)
    const zionDX = (x + 34) / 30;
    const zionDZ = (z - 10) / 36;
    elev += 44 * Math.exp(-(zionDX * zionDX + zionDZ * zionDZ));

    // Northwestern Christian/New Gate shoulder (~765m)
    const nwDX = (x + 56) / 28;
    const nwDZ = (z + 36) / 28;
    elev += 42 * Math.exp(-(nwDX * nwDX + nwDZ * nwDZ));

    // 3. Kidron Valley (deep gorge between Temple Mount/Ophel and Mount of Olives)
    // Curves from (36, -85) past Gethsemane (34, -12) down to En-Rogel (18, 72)
    const kidronCenterX = 32 - 0.14 * Math.max(z + 20, -20) - 4 * Math.sin(z * 0.035);
    const distKidron = Math.abs(x - kidronCenterX);
    const kidronCarve = Math.exp(-(distKidron * distKidron) / (15 * 15));
    const northToSouthDrop = smoothstep(-75, 78, z); // drops 695m N -> 615m S
    elev -= (44 + 48 * northToSouthDrop) * kidronCarve;

    // 4. Hinnom Valley (curves around West outside Jaffa Gate -> South below Mt Zion -> En-Rogel)
    const hinWestDist = Math.abs(x + 69) + Math.max(0, z - 44) * 0.4;
    const hinWestCarve = Math.exp(-(hinWestDist * hinWestDist) / (15 * 15)) * smoothstep(-35, 38, z);
    const hinSouthZ = 58 + 0.14 * (x + 20);
    const hinSouthDist = Math.abs(z - hinSouthZ);
    const hinSouthCarve = Math.exp(-(hinSouthDist * hinSouthDist) / (15 * 15)) *
        smoothstep(-78, -45, x) * (1 - smoothstep(14, 34, x));
    elev -= (42 * hinWestCarve + 72 * hinSouthCarve);

    // 5. Tyropoeon Valley subtle depression separating Western Hill from Ophel/Temple Mount
    const tyroCenterX = -4 + 0.08 * Math.max(z, 0);
    const tyroDist = Math.abs(x - tyroCenterX);
    const tyroCarve = Math.exp(-(tyroDist * tyroDist) / (11 * 11)) * smoothstep(-35, 50, z);
    elev -= 24 * tyroCarve;

    // 6. Ophel & City of David spur sloping south from Temple Mount to Pool of Siloam
    const ophelDX = (x - 8) / 11;
    const ophelDZ = (z - 18) / 20;
    elev += 20 * Math.exp(-(ophelDX * ophelDX + ophelDZ * ophelDZ));

    // Gentle organic undulation outside flattened Temple Mount
    elev += Math.sin(x * 0.09) * Math.cos(z * 0.08) * 2.4;

    // 7. Flatten Temple Mount esplanade cleanly at 743m
    const tmDist = minDistanceToPolygon(x, z, TEMPLE_MOUNT_XZ);
    const insideTM = pointInPolygonXZ(x, z, TEMPLE_MOUNT_XZ);
    const tmBlend = insideTM ? 1 : Math.exp(-(tmDist * tmDist) / (5.5 * 5.5));
    elev = elev * (1 - tmBlend) + 743 * tmBlend;

    return elev;
}

export function getTerrainHeight(x, z) {
    const meters = getElevationMeters(x, z);
    return (meters - 700) * 0.08 + 7.5;
}

function getFacilityTargetWorldPos(id) {
    const coord = FACILITY_COORDS[id] || { x: 0, z: 0 };
    return {
        x: coord.x,
        y: getTerrainHeight(coord.x, coord.z),
        z: coord.z
    };
}

function resolveFacilityWorldPos(id) {
    return getFacilityTargetWorldPos(id);
}

// Element burst particles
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

function buildArticulatedCharacterMesh(figure, isVillager = false, villagerIndex = 0) {
    const root = new THREE.Group();
    const scale = isVillager ? 1.55 : 1.95;
    root.scale.setScalar(scale);

    const robePalette = ['#9c6644', '#6b705c', '#7f4f24', '#4a5759', '#b08968', '#52796f', '#8d5b4c'];
    const robeColor = isVillager
        ? robePalette[villagerIndex % robePalette.length]
        : (figure.robeColor || '#6d3b47');
    const accentColor = isVillager ? '#e9d8a6' : (figure.accentColor || '#f6bd60');

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfb18b, roughness: 0.72 });
    const robeMat = new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.82 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.88 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf6bd60, metalness: 0.55, roughness: 0.35 });
    const glowMat = new THREE.MeshStandardMaterial({
        color: getElementBurstColor(figure?.element),
        emissive: getElementBurstColor(figure?.element),
        emissiveIntensity: 0.55,
        roughness: 0.3
    });

    // Legs (pivoted at hip y=0.62)
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.11, 0.62, 0);
    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.11, 0.62, 0);

    const legGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.56, 8);
    const footGeo = new THREE.BoxGeometry(0.12, 0.08, 0.2);

    const leftLegMesh = new THREE.Mesh(legGeo, darkMat);
    leftLegMesh.position.y = -0.28;
    const leftFoot = new THREE.Mesh(footGeo, darkMat);
    leftFoot.position.set(0, -0.56, 0.04);
    leftLegPivot.add(leftLegMesh, leftFoot);

    const rightLegMesh = new THREE.Mesh(legGeo, darkMat);
    rightLegMesh.position.y = -0.28;
    const rightFoot = new THREE.Mesh(footGeo, darkMat);
    rightFoot.position.set(0, -0.56, 0.04);
    rightLegPivot.add(rightLegMesh, rightFoot);

    root.add(leftLegPivot, rightLegPivot);

    // Torso & tunic
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.62, 0);

    const lowerRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.28, 0.54, 10), robeMat);
    lowerRobe.position.y = 0.06;
    lowerRobe.castShadow = true;
    torsoGroup.add(lowerRobe);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.48, 10), robeMat);
    chest.position.y = 0.45;
    chest.castShadow = true;
    torsoGroup.add(chest);

    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.12, 10), accentMat);
    sash.position.y = 0.28;
    torsoGroup.add(sash);

    // Mantle / shoulder cloak for apostles & prophets
    if (!isVillager) {
        const mantle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.12), accentMat);
        mantle.position.set(0, 0.44, -0.14);
        mantle.rotation.x = 0.12;
        mantle.castShadow = true;
        torsoGroup.add(mantle);
    }

    // Head group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.86, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), skinMat);
    head.castShadow = true;
    headGroup.add(head);

    // Headgear variants
    const headgear = isVillager ? (villagerIndex % 2 === 0 ? 'keffiyeh' : 'none') : figure.headgear;
    if (headgear === 'keffiyeh' || headgear === 'traveler') {
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.13, 10), accentMat);
        wrap.position.y = 0.06;
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.024, 6, 14), darkMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.08;
        headGroup.add(wrap, band);
    } else if (headgear === 'crown') {
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.12, 8), goldMat);
        crown.position.y = 0.17;
        headGroup.add(crown);
    } else if (headgear === 'turban' || headgear === 'sash_cap') {
        const turban = new THREE.Mesh(new THREE.SphereGeometry(0.195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), accentMat);
        turban.position.y = 0.05;
        headGroup.add(turban);
    } else if (headgear === 'beard_hood' || headgear === 'wild_mantle') {
        const beard = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0xd9d9d9, roughness: 0.9 }));
        beard.rotation.x = Math.PI;
        beard.position.set(0, -0.13, 0.11);
        const hood = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), robeMat);
        hood.position.set(0, 0.04, -0.02);
        headGroup.add(beard, hood);
    } else if (headgear === 'halo_robe') {
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 16), glowMat);
        halo.rotation.x = Math.PI / 2.4;
        halo.position.set(0, 0.25, -0.04);
        headGroup.add(halo);
    } else {
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.182, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), darkMat);
        hair.position.set(0, 0.03, -0.02);
        headGroup.add(hair);
    }
    torsoGroup.add(headGroup);

    // Arms (pivoted at shoulder y=0.64)
    const armGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.44, 8);
    const handGeo = new THREE.SphereGeometry(0.055, 8, 8);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.26, 0.64, 0);
    const leftArmMesh = new THREE.Mesh(armGeo, robeMat);
    leftArmMesh.position.y = -0.2;
    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.y = -0.43;
    leftArmPivot.add(leftArmMesh, leftHand);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.26, 0.64, 0);
    const rightArmMesh = new THREE.Mesh(armGeo, robeMat);
    rightArmMesh.position.y = -0.2;
    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.y = -0.43;
    rightArmPivot.add(rightArmMesh, rightHand);

    // Character props held in right/left hand
    let propTipOffset = new THREE.Vector3(0, -0.43, 0.1);
    if (!isVillager) {
        const prop = figure.prop;
        if (prop === 'staff' || prop === 'keys') {
            const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 1.35, 6), darkMat);
            staff.position.set(0, -0.1, 0.08);
            const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), glowMat);
            tip.position.set(0, 0.58, 0.08);
            rightArmPivot.add(staff, tip);
            propTipOffset.set(0, 0.58, 0.08);
        } else if (prop === 'flame' || prop === 'lamp' || prop === 'star') {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.85, 6), goldMat);
            rod.position.set(0, -0.18, 0.1);
            const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
            orb.position.set(0, 0.28, 0.1);
            rightArmPivot.add(rod, orb);
            propTipOffset.set(0, 0.28, 0.1);
        } else if (prop === 'harp') {
            const frame = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 6, 12, Math.PI * 1.35), goldMat);
            frame.position.set(-0.08, -0.34, 0.16);
            rightArmPivot.add(frame);
        } else if (prop === 'scroll') {
            const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8), new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.7 }));
            scroll.rotation.z = Math.PI / 3;
            scroll.position.set(0, -0.42, 0.1);
            rightArmPivot.add(scroll);
        }
    }

    torsoGroup.add(leftArmPivot, rightArmPivot);
    root.add(torsoGroup);

    // Subtle ground halo ring for named figures so players spot them effortlessly across the large city
    if (!isVillager) {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.42, 20),
            new THREE.MeshBasicMaterial({
                color: getElementBurstColor(figure.element),
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.58
            })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        root.add(ring);
    }

    return {
        root,
        torsoGroup,
        headGroup,
        leftLegPivot,
        rightLegPivot,
        leftArmPivot,
        rightArmPivot,
        propTipOffset
    };
}

function buildFacilityMesh(id, level, maxLevel, sanctuaryLevel = 0) {
    const group = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe3d5be, roughness: 0.85 });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0xb0a18d, roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4b942, metalness: 0.65, roughness: 0.3 });
    const waterMat = new THREE.MeshStandardMaterial({
        color: 0x3ba8d8,
        emissive: 0x134b68,
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.25
    });
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.86 });

    // Landmark scale factor for clear readability across 180-unit Jerusalem
    const landmarkScale = id === 'sanctuary' ? 1.85 : 1.75;

    if (id === 'sanctuary') {
        const sLevel = sanctuaryLevel;
        // Temple Mount inner platform plinth
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.0, 9.2), stoneMat);
        plinth.position.y = 0.4;
        plinth.receiveShadow = true;
        plinth.castShadow = true;
        group.add(plinth);

        if (sLevel === 0) {
            // Simple tent / tabernacle rock shelter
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
            const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.8, 4), new THREE.MeshStandardMaterial({ color: 0x9c4a35, roughness: 0.8 }));
            roof.rotation.y = Math.PI / 4;
            roof.position.y = 3.9;
            roof.castShadow = true;
            group.add(cabin, roof);
        } else if (sLevel === 2) {
            const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.8, 4.6), stoneMat);
            body.position.y = 2.3;
            body.castShadow = true;
            const dome = new THREE.Mesh(new THREE.SphereGeometry(1.8, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), darkStoneMat);
            dome.position.y = 3.7;
            dome.castShadow = true;
            group.add(body, dome);
        } else if (sLevel === 3) {
            const court = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 5.6), stoneMat);
            court.position.y = 2.5;
            court.castShadow = true;
            for (let i = -2; i <= 2; i += 2) {
                const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.1, 8), goldMat);
                col.position.set(i * 1.1, 2.5, 2.9);
                group.add(col);
            }
            const roof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.5, 6.0), darkStoneMat);
            roof.position.y = 4.35;
            group.add(court, roof);
        } else {
            // 金色聖殿 / Temple Mount Sanctuary
            const mainHall = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.8, 5.8), stoneMat);
            mainHall.position.y = 2.8;
            mainHall.castShadow = true;
            const goldDome = new THREE.Mesh(new THREE.SphereGeometry(2.35, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), goldMat);
            goldDome.position.y = 4.6;
            goldDome.castShadow = true;
            const spire = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.4, 8), goldMat);
            spire.position.y = 7.2;
            for (let xOff = -2.6; xOff <= 2.6; xOff += 1.3) {
                const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 3.8, 8), goldMat);
                col.position.set(xOff, 2.8, 3.05);
                group.add(col);
            }
            group.add(mainHall, goldDome, spire);
        }
        return group;
    }

    // Pad for each city facility
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.45, 14), darkStoneMat);
    pad.position.y = 0.15;
    pad.receiveShadow = true;
    group.add(pad);

    const inner = new THREE.Group();
    inner.scale.setScalar(landmarkScale);
    group.add(inner);

    if (id === 'garden') {
        // Siloam / Gihon spring basin + trees
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.5 + level * 0.15, 1.6 + level * 0.15, 0.25, 16), waterMat);
        pool.position.y = 0.25;
        inner.add(pool);
        const fountain = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 0.8 + level * 0.35, 10), stoneMat);
        fountain.position.y = 0.65;
        fountain.castShadow = true;
        inner.add(fountain);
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
        // Mount of Olives olive orchard + stone press mill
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
        // Cedar workshop + timber stacks
        const hall = new THREE.Mesh(new THREE.BoxGeometry(1.9 + level * 0.2, 1.1 + level * 0.2, 1.4), woodMat);
        hall.position.set(-0.2, 0.75 + level * 0.1, 0);
        hall.castShadow = true;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.95, 4), new THREE.MeshStandardMaterial({ color: 0xa44a3f, roughness: 0.85 }));
        roof.rotation.y = Math.PI / 4;
        roof.position.set(-0.2, 1.65 + level * 0.2, 0);
        inner.add(hall, roof);
        for (let s = 0; s < 2 + level; s++) {
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.2, 8), woodMat);
            log.rotation.z = Math.PI / 2;
            log.position.set(0.85, 0.35 + (s % 2) * 0.26, -0.5 + Math.floor(s / 2) * 0.35);
            inner.add(log);
        }
    } else if (id === 'walls') {
        // Damascus Gate Twin Watchtowers & Arch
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
        // Mount Zion Market Canopy & Menorah Pillar
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.4, 8), stoneMat);
        base.position.y = 0.35;
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.3 + level * 0.25, 8), level >= 2 ? goldMat : stoneMat);
        pillar.position.y = 1.05;
        pillar.castShadow = true;
        const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.75, 6), new THREE.MeshStandardMaterial({ color: 0xc97b63, roughness: 0.85 }));
        canopy.position.set(-0.8, 1.35, 0.6);
        inner.add(base, pillar, canopy);
    } else if (id === 'treasury') {
        // Vault & Golden Menorah Hall
        const vault = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35 + level * 0.28, 1.75), stoneMat);
        vault.position.y = 0.85 + level * 0.14;
        vault.castShadow = true;
        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(0.85, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
            level >= 1 ? goldMat : darkStoneMat
        );
        dome.position.y = 1.55 + level * 0.28;
        inner.add(vault, dome);
    }

    return group;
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

        this.worldGroup = null;
        this.facilityGroups = new Map();
        this.facilityHitboxes = [];
        this.figureActors = [];
        this.villagerActors = [];
        this.particleSystems = [];

        this.raycaster = new THREE.Raycaster();
        this.pointerDownPos = { x: 0, y: 0 };
        this.pointer = new THREE.Vector2();

        this.selectedFacilityId = null;
        this.murmurLayer = null;
        this.compassNeedle = null;
        this.inspectorEl = null;

        this.lastSignature = '';
        this.lastFrameTime = performance.now();
        this.clockTime = 0;
        this.particleSpawnTimer = 0;

        // 3D <-> 2D seamless transition state
        this.isTransitioning = false;
        this.enteringFromTop = false;
        this.enterStartTime = 0;
        this.exitAnimActive = false;
        this.exitAnimStartTime = 0;
        this.exitStartCamPos = new THREE.Vector3();
        this.exitStartTarget = new THREE.Vector3();
        this.transitionCooldownUntil = 0;

        this.animate = this.animate.bind(this);
        this.handleResize = this.handleResize.bind(this);
    }

    init() {
        const sceneEl = document.getElementById('progressVillageScene');
        if (!sceneEl) return false;
        if (this.sceneEl === sceneEl && this.renderer) return true;

        this.sceneEl = sceneEl;
        this.sceneEl.classList.add('has-zion-3d', 'is-3d-ready');
        this.ensureOverlayElements();

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.08;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xd5ecf2);
        this.scene.fog = new THREE.Fog(0xd5ecf2, 110, 260);

        this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 420);
        this.camera.position.copy(DEFAULT_CAMERA_POS);

        this.controls = new OrbitControls(this.camera, this.canvas);
        this.controls.target.copy(DEFAULT_TARGET);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.075;
        this.controls.enablePan = true;
        this.controls.screenSpacePanning = false;
        this.controls.minDistance = 12;
        this.controls.maxDistance = 135;
        this.controls.maxPolarAngle = Math.PI * 0.455;
        this.controls.update();

        this.buildLights();
        this.worldGroup = new THREE.Group();
        this.scene.add(this.worldGroup);
        this.buildJerusalemTerrain();
        this.buildOldCityArchitecture();

        this.bindCanvasEvents();
        this.handleResize();
        this.syncFromProgressState(true);

        if (!this.rafId) {
            this.lastFrameTime = performance.now();
            this.rafId = requestAnimationFrame(this.animate);
        }
        return true;
    }

    ensureOverlayElements() {
        // Mount <canvas> INSIDE #progressZion3DCanvas so the empty host div never blocks pointer/wheel events
        const canvasHost = this.sceneEl.querySelector('#progressZion3DCanvas');
        let canvas = this.sceneEl.querySelector('#zion3dCanvas');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'zion3dCanvas';
            canvas.className = 'zion-3d-canvas-el';
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.style.display = 'block';
            canvas.style.touchAction = 'none';
            if (canvasHost) {
                canvasHost.replaceChildren(canvas);
                canvasHost.style.pointerEvents = 'auto';
            } else {
                canvas.className = 'zion-3d-canvas';
                this.sceneEl.prepend(canvas);
            }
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

        this.compassNeedle = document.querySelector('#zionCompassRose .zion-compass-needle, .zion-compass-needle');

        let inspector = this.sceneEl.querySelector('#zionFacilityInspector, .zion-facility-inspector');
        if (!inspector) {
            inspector = document.createElement('aside');
            inspector.id = 'zionFacilityInspector';
            inspector.className = 'zion-facility-inspector';
            inspector.hidden = true;
            this.sceneEl.appendChild(inspector);
        }
        this.inspectorEl = inspector;

        const resetBtn = document.getElementById('zionResetCamera');
        if (resetBtn && !resetBtn.dataset.zionBound) {
            resetBtn.dataset.zionBound = '1';
            resetBtn.addEventListener('click', () => {
                window.mapBibleAudio?.playSfx?.('click');
                this.resetCamera();
            });
        }

        // Hide legacy 2D SVG/emoji village visuals so they don't overlap the 3D Jerusalem terrain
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

    buildLights() {
        const hemi = new THREE.HemisphereLight(0xfff7e6, 0x6f7e5c, 0.85);
        this.scene.add(hemi);

        const sun = new THREE.DirectionalLight(0xfff2d6, 1.55);
        sun.position.set(62, 88, 52);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 2048;
        sun.shadow.mapSize.height = 2048;
        sun.shadow.camera.near = 10;
        sun.shadow.camera.far = 260;
        const d = 88;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
        sun.shadow.bias = -0.0005;
        this.scene.add(sun);

        const fill = new THREE.DirectionalLight(0xc2e2f5, 0.42);
        fill.position.set(-55, 42, -48);
        this.scene.add(fill);
    }

    buildJerusalemTerrain() {
        const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
        geo.rotateX(-Math.PI / 2);

        const pos = geo.attributes.position;
        const colors = new Float32Array(pos.count * 3);

        const limestoneColor = new THREE.Color(0xdfd1b4);
        const hillRockColor = new THREE.Color(0xd2c09d);
        const cityPlazaColor = new THREE.Color(0xe7dcc6);
        const valleyGreenColor = new THREE.Color(0x7c9860);
        const oliveSlopeColor = new THREE.Color(0x98aa72);
        const deepValleyColor = new THREE.Color(0x5e7c4d);
        const tmp = new THREE.Color();

        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const elevM = getElevationMeters(x, z);
            const y = (elevM - 700) * 0.08 + 7.5;
            pos.setY(i, y);

            const insideCity = pointInPolygonXZ(x, z, OLD_CITY_WALL_XZ);
            const insideTM = pointInPolygonXZ(x, z, TEMPLE_MOUNT_XZ);

            if (insideTM) {
                tmp.copy(cityPlazaColor);
            } else if (insideCity) {
                tmp.copy(limestoneColor).lerp(hillRockColor, clamp((elevM - 730) / 40, 0, 0.45));
            } else if (elevM < 690) {
                tmp.copy(deepValleyColor).lerp(valleyGreenColor, smoothstep(625, 690, elevM));
            } else if (elevM < 750) {
                tmp.copy(valleyGreenColor).lerp(oliveSlopeColor, smoothstep(690, 750, elevM));
            } else {
                tmp.copy(oliveSlopeColor).lerp(hillRockColor, smoothstep(750, 825, elevM));
            }

            // Road ribbons along Kidron / Jericho road and West Hebron road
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

        const terrainMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.02
        });
        const mesh = new THREE.Mesh(geo, terrainMat);
        mesh.receiveShadow = true;
        this.worldGroup.add(mesh);

        // Kidron / Gihon water ribbon & En-Rogel / Siloam pool hint
        const waterMat = new THREE.MeshStandardMaterial({
            color: 0x3b9ec9,
            emissive: 0x154d66,
            emissiveIntensity: 0.25,
            roughness: 0.2
        });
        for (let z = -10; z <= 68; z += 5) {
            const x = 32 - 0.14 * Math.max(z + 20, -20) - 4 * Math.sin(z * 0.035);
            const y = getTerrainHeight(x, z) + 0.06;
            const streamSeg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 5.4), waterMat);
            streamSeg.position.set(x, y, z);
            this.worldGroup.add(streamSeg);
        }
    }

    buildOldCityArchitecture() {
        const wallMat = new THREE.MeshStandardMaterial({ color: 0xdccaa8, roughness: 0.88 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0xc2af8d, roughness: 0.9 });
        const houseMat = new THREE.MeshStandardMaterial({ color: 0xefe3cb, roughness: 0.86 });
        const domeHouseMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.8 });
        const roofTerMat = new THREE.MeshStandardMaterial({ color: 0xba6b4f, roughness: 0.84 });
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.9 });
        const oliveLeafMat = new THREE.MeshStandardMaterial({ color: 0x5f8545, roughness: 0.86 });
        const cypressMat = new THREE.MeshStandardMaterial({ color: 0x3f6938, roughness: 0.85 });

        // 1. Old City Perimeter Wall with real arched openings at each open Jerusalem Gate
        for (let i = 0; i < OLD_CITY_WALL_XZ.length; i++) {
            const a = OLD_CITY_WALL_XZ[i];
            const b = OLD_CITY_WALL_XZ[(i + 1) % OLD_CITY_WALL_XZ.length];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const length = Math.hypot(dx, dz);
            const angle = Math.atan2(dx, dz);

            const segments = Math.max(4, Math.round(length / 3.2));
            for (let s = 0; s < segments; s++) {
                const t0 = s / segments;
                const t1 = (s + 1) / segments;
                const mx = a.x + dx * ((t0 + t1) * 0.5);
                const mz = a.z + dz * ((t0 + t1) * 0.5);

                // Leave clear walkable gap where an open gate stands
                const nearGate = JERUSALEM_GATES.some(
                    g => Math.hypot(mx - g.x, mz - g.z) < 2.6
                );
                if (nearGate) continue;

                const segLen = length / segments + 0.3;
                const baseY = getTerrainHeight(mx, mz);

                const wallSeg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.35, segLen), wallMat);
                wallSeg.position.set(mx, baseY + 1.0, mz);
                wallSeg.rotation.y = angle;
                wallSeg.castShadow = true;
                wallSeg.receiveShadow = true;
                this.worldGroup.add(wallSeg);
            }

            // Corner watchtower only if not already a gatehouse
            const isGateCorner = JERUSALEM_GATES.some(g => Math.hypot(a.x - g.x, a.z - g.z) < 2.5);
            if (!isGateCorner) {
                const towerY = getTerrainHeight(a.x, a.z);
                const tower = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.2, 2.0), trimMat);
                tower.position.set(a.x, towerY + 1.45, a.z);
                tower.castShadow = true;
                tower.receiveShadow = true;
                this.worldGroup.add(tower);
            }
        }

        // 1b. Jerusalem Gatehouses (historic & ancient gates with open archways for residents)
        const ancientStoneMat = new THREE.MeshStandardMaterial({ color: 0xb9a17a, roughness: 0.92 });
        const sealedArchMat = new THREE.MeshStandardMaterial({ color: 0x8d7b60, roughness: 0.95 });
        const goldAccentMat = new THREE.MeshStandardMaterial({ color: 0xe6b655, metalness: 0.45, roughness: 0.4 });
        const roadMat = new THREE.MeshStandardMaterial({ color: 0xd6c4a3, roughness: 0.95 });

        for (const gate of JERUSALEM_GATES) {
            const gGroup = new THREE.Group();
            const gy = getTerrainHeight(gate.x, gate.z);
            const mat = gate.isAncient ? ancientStoneMat : trimMat;

            // Flanking twin gate bastions leaving a 2.1-unit wide central passage
            const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 3.3, 1.55), mat);
            leftPillar.position.set(-1.7, 1.55, 0);
            leftPillar.castShadow = true;
            leftPillar.receiveShadow = true;

            const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 3.3, 1.55), mat);
            rightPillar.position.set(1.7, 1.55, 0);
            rightPillar.castShadow = true;
            rightPillar.receiveShadow = true;

            // Overhead stone lintel & crenellations (passage beneath is 2.25 units tall)
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.95, 1.45), mat);
            lintel.position.set(0, 2.75, 0);
            lintel.castShadow = true;

            const archTrim = new THREE.Mesh(
                new THREE.TorusGeometry(0.95, 0.16, 6, 12, Math.PI),
                gate.id === 'golden' ? goldAccentMat : wallMat
            );
            archTrim.position.set(0, 1.45, 0.65);

            gGroup.add(leftPillar, rightPillar, lintel, archTrim);

            // Sealed historic Golden Gate has recessed double-arch stonework
            if (!gate.open) {
                const sealBlock = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.35, 0.75), sealedArchMat);
                sealBlock.position.set(0, 1.15, 0);
                gGroup.add(sealBlock);
            } else {
                // Stone threshold paving through the open gate
                const threshold = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 4.6), roadMat);
                threshold.position.set(0, 0.05, 0);
                threshold.receiveShadow = true;
                gGroup.add(threshold);
            }

            gGroup.position.set(gate.x, gy, gate.z);
            gGroup.rotation.y = gate.rotY;
            this.worldGroup.add(gGroup);
        }

        // 2. Temple Mount Retaining Wall (Western Wall / Eastern Wall plinth)
        for (let i = 0; i < TEMPLE_MOUNT_XZ.length; i++) {
            const a = TEMPLE_MOUNT_XZ[i];
            const b = TEMPLE_MOUNT_XZ[(i + 1) % TEMPLE_MOUNT_XZ.length];
            const mx = (a.x + b.x) * 0.5;
            const mz = (a.z + b.z) * 0.5;
            const len = Math.hypot(b.x - a.x, b.z - a.z);
            const ang = Math.atan2(b.x - a.x, b.z - a.z);
            const y = getTerrainHeight(mx, mz);
            const tmWall = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.6, len + 0.4), trimMat);
            tmWall.position.set(mx, y - 0.1, mz);
            tmWall.rotation.y = ang;
            tmWall.castShadow = true;
            tmWall.receiveShadow = true;
            this.worldGroup.add(tmWall);
        }

        // 3. Old City Quarters & Silwan Limestone Houses (excluding Temple Mount & facility pads)
        const rand = seededRandom(7741);
        const facilitySpots = Object.values(FACILITY_COORDS);
        let placedHouses = 0;
        let attempts = 0;

        while (placedHouses < 145 && attempts < 1400) {
            attempts++;
            const x = -60 + rand() * 112;
            const z = -52 + rand() * 98;
            const insideWall = pointInPolygonXZ(x, z, OLD_CITY_WALL_XZ);
            const isSilwan = x > 14 && x < 46 && z > 8 && z < 48 && getElevationMeters(x, z) > 665;
            if (!insideWall && !isSilwan) continue;
            if (pointInPolygonXZ(x, z, TEMPLE_MOUNT_XZ)) continue;
            if (minDistanceToPolygon(x, z, OLD_CITY_WALL_XZ) < 2.6) continue;
            if (minDistanceToPolygon(x, z, TEMPLE_MOUNT_XZ) < 2.8) continue;

            const tooCloseToFacility = facilitySpots.some(
                fp => Math.hypot(x - fp.x, z - fp.z) < 6.4
            );
            if (tooCloseToFacility) continue;

            // Keep central Cardo / Via Dolorosa walkways fairly clear
            if (Math.abs(x + 12) < 1.8 || Math.abs(z + 10) < 1.6) continue;

            const y = getTerrainHeight(x, z);
            const w = 1.6 + rand() * 1.4;
            const d = 1.6 + rand() * 1.4;
            const h = 1.15 + rand() * 1.15;

            const house = new THREE.Group();
            const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rand() > 0.3 ? houseMat : domeHouseMat);
            body.position.y = h * 0.5;
            body.castShadow = true;
            body.receiveShadow = true;
            house.add(body);

            if (rand() > 0.42) {
                const dome = new THREE.Mesh(
                    new THREE.SphereGeometry(Math.min(w, d) * 0.34, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
                    domeHouseMat
                );
                dome.position.y = h;
                house.add(dome);
            } else if (rand() > 0.65) {
                const pitch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.28, d * 0.9), roofTerMat);
                pitch.position.y = h + 0.14;
                house.add(pitch);
            }

            house.position.set(x, y - 0.12, z);
            house.rotation.y = rand() * 0.4 - 0.2;
            this.worldGroup.add(house);
            placedHouses++;
        }

        // 4. Olive & Cypress trees across Mount of Olives, Kidron Valley, and Hinnom slopes
        let placedTrees = 0;
        let treeAttempts = 0;
        while (placedTrees < 130 && treeAttempts < 900) {
            treeAttempts++;
            const x = -80 + rand() * 165;
            const z = -75 + rand() * 150;
            if (pointInPolygonXZ(x, z, OLD_CITY_WALL_XZ)) continue;

            const elev = getElevationMeters(x, z);
            const onOlivesOrValley = (x > 22 && x < 84 && z > -65 && z < 65) ||
                (z > 32 && z < 76 && x > -62 && x < 35) ||
                (x < -58 && z > -40 && z < 55);
            if (!onOlivesOrValley && rand() > 0.22) continue;
            if (elev < 632) continue;

            const nearFacility = facilitySpots.some(fp => Math.hypot(x - fp.x, z - fp.z) < 5.5);
            if (nearFacility) continue;

            const y = getTerrainHeight(x, z);
            const tree = new THREE.Group();
            const isCypress = rand() > 0.62;
            const scale = 0.85 + rand() * 0.75;

            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.16 * scale, 0.95 * scale, 6), trunkMat);
            trunk.position.y = 0.45 * scale;
            tree.add(trunk);

            if (isCypress) {
                const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55 * scale, 2.3 * scale, 7), cypressMat);
                cone.position.y = 1.6 * scale;
                cone.castShadow = true;
                tree.add(cone);
            } else {
                const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 * scale, 1), oliveLeafMat);
                crown.scale.set(1.15, 0.85, 1.15);
                crown.position.y = 1.15 * scale;
                crown.castShadow = true;
                tree.add(crown);
            }

            tree.position.set(x, y - 0.08, z);
            this.worldGroup.add(tree);
            placedTrees++;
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
            figures: unlockedIds
        });

        if (!force && sig === this.lastSignature) {
            if (this.selectedFacilityId) this.renderFacilityInspector(this.selectedFacilityId);
            return;
        }
        this.lastSignature = sig;

        this.rebuildFacilities(sanctuaryLevel, landmarks);
        this.rebuildCharacters(figures, snapshot.villagers || 1);
        if (this.selectedFacilityId) this.renderFacilityInspector(this.selectedFacilityId);
    }

    rebuildFacilities(sanctuaryLevel, landmarks) {
        for (const group of this.facilityGroups.values()) {
            this.worldGroup.remove(group);
        }
        this.facilityGroups.clear();
        this.facilityHitboxes = [];

        const items = [
            { id: 'sanctuary', level: sanctuaryLevel, maxLevel: 4, sanctuaryLevel },
            ...landmarks.map(l => ({ id: l.id, level: l.level || 0, maxLevel: l.maxLevel || 3, sanctuaryLevel }))
        ];

        for (const item of items) {
            const pos = resolveFacilityWorldPos(item.id);
            const meshGroup = buildFacilityMesh(item.id, item.level, item.maxLevel, item.sanctuaryLevel);
            meshGroup.position.set(pos.x, pos.y, pos.z);
            meshGroup.userData = { facilityId: item.id };

            // Invisible generous picking collider so clicking landmarks in zoomed view is reliable
            const hitRadius = item.id === 'sanctuary' ? 7.5 : 5.5;
            const hitbox = new THREE.Mesh(
                new THREE.SphereGeometry(hitRadius, 12, 10),
                new THREE.MeshBasicMaterial({ visible: false })
            );
            hitbox.position.set(0, 2.2, 0);
            hitbox.userData = { facilityId: item.id };
            meshGroup.add(hitbox);
            this.facilityHitboxes.push(hitbox);

            // Selection ring indicator
            if (this.selectedFacilityId === item.id) {
                const ring = new THREE.Mesh(
                    new THREE.RingGeometry(hitRadius * 0.72, hitRadius * 0.85, 28),
                    new THREE.MeshBasicMaterial({ color: 0xf6bd60, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
                );
                ring.rotation.x = -Math.PI / 2;
                ring.position.y = 0.25;
                meshGroup.add(ring);
            }

            this.worldGroup.add(meshGroup);
            this.facilityGroups.set(item.id, meshGroup);
        }
    }

    rebuildCharacters(figures, villagerCount) {
        for (const actor of [...this.figureActors, ...this.villagerActors]) {
            this.worldGroup.remove(actor.rig.root);
            actor.bubbleEl?.remove();
        }
        this.figureActors = [];
        this.villagerActors = [];
        if (this.murmurLayer) this.murmurLayer.replaceChildren();

        const unlockedFigures = figures.filter(f => f.unlocked);
        unlockedFigures.forEach((figure, index) => {
            const home = resolveFacilityWorldPos(figure.homeFacility || 'sanctuary');
            const rig = buildArticulatedCharacterMesh(figure, false, index);

            const patrolRadius = 4.5 + (index % 4) * 1.1;
            const startAngle = (index * 2.1) % (Math.PI * 2);
            const startX = home.x + Math.cos(startAngle) * patrolRadius;
            const startZ = home.z + Math.sin(startAngle) * patrolRadius;
            rig.root.position.set(startX, getTerrainHeight(startX, startZ), startZ);
            this.worldGroup.add(rig.root);

            const bubbleEl = document.createElement('button');
            bubbleEl.type = 'button';
            bubbleEl.className = 'zion-murmur-bubble is-hero';
            bubbleEl.dataset.figureId = figure.id;
            const murmurs = Array.isArray(figure.murmurs) && figure.murmurs.length > 0
                ? figure.murmurs
                : [`「${figure.quote}」`];
            bubbleEl.innerHTML = `<strong>${figure.icon} ${figure.name}</strong><span>${murmurs[0]}</span>`;
            bubbleEl.addEventListener('click', (event) => {
                event.stopPropagation();
                window.mapBibleAudio?.playSfx?.('click');
                this.inspectFigure(figure.id);
            });
            this.murmurLayer?.appendChild(bubbleEl);

            this.figureActors.push({
                type: 'figure',
                figure,
                rig,
                home,
                patrolRadius,
                angle: startAngle,
                speed: 0.24 + (index % 3) * 0.05,
                walkPhase: index * 1.4,
                murmurs,
                murmurIndex: 0,
                murmurTimer: 2.5 + index * 1.3,
                murmurVisible: index < 4,
                bubbleEl
            });
        });

        // Ordinary villagers & gate-crossing pilgrims walking in and out through open Jerusalem gates
        const count = Math.min(Math.max(villagerCount || 1, 1), 14);
        const totalWalkers = Math.max(count, OPEN_GATES.length);
        for (let i = 0; i < totalWalkers; i++) {
            const gate = OPEN_GATES[i % OPEN_GATES.length];
            const rig = buildArticulatedCharacterMesh(null, true, i);

            // Route passes straight through the open gate archway from inside the city to outside & back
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

    spawnElementBurst(actor) {
        if (!this.worldGroup || this.particleSystems.length > 40) return;
        const element = actor.figure?.element;
        if (!element) return;

        const color = getElementBurstColor(element);
        const worldOrigin = actor.rig.root.position.clone().add(new THREE.Vector3(0, 2.2, 0));

        const particles = [];
        const geo = new THREE.SphereGeometry(0.14, 6, 6);
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });

        const burstGroup = new THREE.Group();
        burstGroup.position.copy(worldOrigin);

        for (let i = 0; i < 6; i++) {
            const m = new THREE.Mesh(geo, mat.clone());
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

    bindCanvasEvents() {
        window.addEventListener('resize', this.handleResize);

        this.canvas.addEventListener('pointerdown', (event) => {
            this.pointerDownPos = { x: event.clientX, y: event.clientY };
        });

        this.canvas.addEventListener('pointerup', (event) => {
            const dist = Math.hypot(
                event.clientX - this.pointerDownPos.x,
                event.clientY - this.pointerDownPos.y
            );
            if (dist > 6) return;

            const rect = this.canvas.getBoundingClientRect();
            this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

            this.raycaster.setFromCamera(this.pointer, this.camera);
            const hits = this.raycaster.intersectObjects(this.facilityHitboxes, false);
            if (hits.length > 0 && hits[0].object?.userData?.facilityId) {
                window.mapBibleAudio?.playSfx?.('click');
                this.inspectFacility(hits[0].object.userData.facilityId);
                return;
            }

            if (this.inspectorEl && !this.inspectorEl.hidden) {
                this.selectedFacilityId = null;
                this.inspectorEl.hidden = true;
                this.syncFromProgressState(true);
            }
        });

        window.addEventListener('mapbible:reading-progress-rendered', () => {
            this.syncFromProgressState(false);
        });
    }

    handleResize() {
        if (!this.sceneEl || !this.renderer || !this.camera) return;
        const width = Math.max(this.sceneEl.clientWidth || window.innerWidth, 320);
        const height = Math.max(this.sceneEl.clientHeight || window.innerHeight, 240);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height, false);
    }

    resetCamera() {
        if (!this.camera || !this.controls) return;
        this.camera.position.copy(DEFAULT_CAMERA_POS);
        this.controls.target.copy(DEFAULT_TARGET);
        this.controls.update();
    }

    inspectFacility(facilityId) {
        this.selectedFacilityId = facilityId;
        this.syncFromProgressState(true);
        const pos = resolveFacilityWorldPos(facilityId);
        if (this.controls) {
            this.controls.target.set(pos.x, pos.y + 1.8, pos.z);
            this.camera.position.set(pos.x - 10, pos.y + 18, pos.z + 24);
            this.controls.update();
        }
        this.renderFacilityInspector(facilityId);
    }

    inspectFigure(figureId) {
        const progress = window.mapBibleProgress;
        const figures = progress?.getBiblicalFigures?.() || [];
        const figure = figures.find(f => f.id === figureId);
        if (!figure || !this.inspectorEl) return;

        const actor = this.figureActors.find(a => a.figure.id === figureId);
        if (actor && this.controls) {
            const p = actor.rig.root.position;
            this.controls.target.set(p.x, p.y + 1.5, p.z);
            this.camera.position.set(p.x - 8, p.y + 12, p.z + 18);
            this.controls.update();
        }

        const murmurList = Array.isArray(figure.murmurs) ? figure.murmurs : [];
        const latestMurmur = murmurList[Math.floor(Math.random() * Math.max(murmurList.length, 1))] || figure.quote;

        this.inspectorEl.replaceChildren();
        const header = document.createElement('div');
        header.className = 'zion-inspector-header';
        header.innerHTML = `<strong>${figure.icon} ${figure.name} · ${figure.title}</strong>`;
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
            window.openFigureBio?.(figure.bioName);
        });

        actions.append(readBtn, bioBtn);
        this.inspectorEl.append(header, body, actions);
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
        header.innerHTML = `<strong>${landmark.icon} ${landmark.name}</strong>`;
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
        this.isTransitioning = false;
        this.exitAnimActive = false;
        this.transitionCooldownUntil = Date.now() + 2000;
        this.enteringFromTop = true;
        this.enterStartTime = performance.now();

        this.camera.position.set(DEFAULT_TARGET.x, 138, DEFAULT_TARGET.z + 28);
        this.controls.target.copy(DEFAULT_TARGET);
        this.controls.update();
    }

    updateMurmursAndCompass(dt) {
        // 1. Update True-North Compass Rose based on camera azimuth
        if (this.compassNeedle && this.camera && this.controls) {
            const dx = this.camera.position.x - this.controls.target.x;
            const dz = this.camera.position.z - this.controls.target.z;
            const azimuthRad = Math.atan2(dx, dz);
            const deg = (azimuthRad * 180) / Math.PI;
            this.compassNeedle.style.transform = `rotate(${-deg}deg)`;
        }

        // 2. Project Figure Murmur bubbles to 2D screen space
        if (!this.murmurLayer || !this.camera || !this.sceneEl) return;
        const w = this.sceneEl.clientWidth || window.innerWidth;
        const h = this.sceneEl.clientHeight || window.innerHeight;
        const tmpVec = new THREE.Vector3();

        this.figureActors.forEach((actor) => {
            actor.murmurTimer -= dt;
            if (actor.murmurTimer <= 0) {
                actor.murmurIndex = (actor.murmurIndex + 1) % actor.murmurs.length;
                actor.murmurTimer = 6.5 + Math.random() * 4;
                actor.murmurVisible = !actor.murmurVisible || this.figureActors.length <= 4;
                const span = actor.bubbleEl?.querySelector('span');
                if (span) span.textContent = actor.murmurs[actor.murmurIndex];
            }

            if (!actor.bubbleEl) return;
            tmpVec.copy(actor.rig.root.position);
            tmpVec.y += 4.3;
            tmpVec.project(this.camera);

            const onScreen = tmpVec.z < 1 && tmpVec.x > -0.9 && tmpVec.x < 0.9 && tmpVec.y > -0.82 && tmpVec.y < 0.85;
            if (!onScreen || !actor.murmurVisible) {
                actor.bubbleEl.style.opacity = '0';
                actor.bubbleEl.style.pointerEvents = 'none';
                return;
            }

            const sx = (tmpVec.x * 0.5 + 0.5) * w;
            const sy = (-tmpVec.y * 0.5 + 0.5) * h;
            actor.bubbleEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
            actor.bubbleEl.style.opacity = '1';
            actor.bubbleEl.style.pointerEvents = 'auto';
        });
    }

    animate() {
        this.rafId = requestAnimationFrame(this.animate);
        const now = performance.now();
        const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
        this.lastFrameTime = now;
        this.clockTime += dt;

        // Smooth camera fly animations during 3D <-> 2D transitions
        if (this.enteringFromTop) {
            const elapsed = (now - this.enterStartTime) / 850;
            const t = clamp(elapsed, 0, 1);
            const eased = 1 - Math.pow(1 - t, 3);
            const highPos = new THREE.Vector3(DEFAULT_TARGET.x, 138, DEFAULT_TARGET.z + 28);
            this.camera.position.lerpVectors(highPos, DEFAULT_CAMERA_POS, eased);
            this.controls.target.copy(DEFAULT_TARGET);
            if (t >= 1) this.enteringFromTop = false;
        } else if (this.exitAnimActive) {
            const elapsed = (now - this.exitAnimStartTime) / 420;
            const t = clamp(elapsed, 0, 1);
            const eased = t * t;
            const targetPos = new THREE.Vector3(DEFAULT_TARGET.x, 148, DEFAULT_TARGET.z + 20);
            this.camera.position.lerpVectors(this.exitStartCamPos, targetPos, eased);
            this.controls.target.lerpVectors(this.exitStartTarget, DEFAULT_TARGET, eased);
        }

        // Skip rendering cost while Progress container is hidden behind another mode
        const container = document.getElementById('readingProgressContainer');
        const isContainerVisible = !container || container.style.display !== 'none';
        if (!isContainerVisible) return;

        // Animate patrol walkers & gate-crossing pilgrims on actual Jerusalem elevation
        for (const actor of [...this.figureActors, ...this.villagerActors]) {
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
                actor.angle += dt * actor.speed;
                actor.walkPhase += dt * (actor.speed * 22);
                nx = actor.home.x + Math.cos(actor.angle) * actor.patrolRadius;
                nz = actor.home.z + Math.sin(actor.angle) * actor.patrolRadius;
            }

            const dx = nx - actor.rig.root.position.x;
            const dz = nz - actor.rig.root.position.z;

            actor.rig.root.position.set(nx, getTerrainHeight(nx, nz), nz);
            if (Math.hypot(dx, dz) > 0.0001) {
                actor.rig.root.rotation.y = Math.atan2(dx, dz);
            }

            const stride = Math.sin(actor.walkPhase) * 0.52;
            actor.rig.leftLegPivot.rotation.x = stride;
            actor.rig.rightLegPivot.rotation.x = -stride;
            actor.rig.leftArmPivot.rotation.x = -stride * 0.65;
            actor.rig.rightArmPivot.rotation.x = stride * 0.65;
            actor.rig.torsoGroup.position.y = 0.62 + Math.abs(Math.sin(actor.walkPhase)) * 0.04;
            actor.rig.headGroup.rotation.y = Math.sin(actor.walkPhase * 0.45) * 0.14;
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
                p.mesh.material.opacity = alpha * 0.9;
            }
            if (sys.age >= sys.maxAge) {
                this.worldGroup.remove(sys.group);
                this.particleSystems.splice(i, 1);
            }
        }

        this.controls.update();

        // Check zoom-out threshold to seamlessly cross over to Leaflet 2D map
        if (
            !this.isTransitioning &&
            !this.enteringFromTop &&
            Date.now() > this.transitionCooldownUntil &&
            this.controls.getDistance() >= ZOOM_OUT_THRESHOLD
        ) {
            this.transitionToMap();
        }

        this.updateMurmursAndCompass(dt);
        this.renderer.render(this.scene, this.camera);
    }

    getDebugInfo() {
        return {
            terrainSize: TERRAIN_SIZE,
            originLatLng: [ORIGIN_LAT, ORIGIN_LNG],
            facilityCoords: FACILITY_COORDS,
            figureCount: this.figureActors.length,
            villagerCount: this.villagerActors.length,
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
    transitionToMap: () => controller.transitionToMap(),
    animateEnterFromTop: () => controller.animateEnterFromTop(),
    latLngToZionXZ,
    getTerrainHeight,
    getDebugInfo: () => controller.getDebugInfo()
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureZion3DScene);
} else {
    ensureZion3DScene();
}
