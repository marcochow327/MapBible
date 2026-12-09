export const CHARACTER_PROP_MAP = {
    adam: ['staff', 'eden_fruit'],
    eve: ['eden_fruit'],
    noah: ['carpenter_mallet'],
    abraham: ['staff'],
    sarah: ['lamp'],
    isaac: ['staff'],
    jacob: ['horn_oil'],
    joseph: ['scepter'],
    job: ['trumpet'],
    moses: ['staff', 'tablets'],
    aaron: ['censer'],
    miriam: ['tambourine'],
    joshua: ['sword', 'shield'],
    deborah: ['scroll'],
    gideon: ['trumpet', 'shield'],
    ruth: ['sheaf'],
    samson: ['', 'shield'],
    samuel: ['horn_oil', 'censer'],
    david: ['sling', 'harp'],
    solomon: ['balance'],
    elijah: ['flame'],
    elisha: ['staff'],
    jonah: ['scroll', 'fish_net'],
    isaiah: ['lamp'],
    jeremiah: ['lamp'],
    daniel: ['star'],
    ezekiel: ['scroll'],
    esther: ['scepter'],
    ezra: ['tablets', 'censer'],
    nehemiah: ['trowel', 'keys'],
    joseph_carpenter: ['carpenter_mallet'],
    mary: ['lamp'],
    john_baptist: ['horn_oil'],
    peter: ['keys', 'fish_net'],
    john: ['star'],
    matthew: ['quill'],
    mary_magdalene: ['alabaster_jar'],
    paul: ['scroll'],
    luke: ['quill', 'medical_kit'],
    timothy: ['scroll']
};

export const DEFAULT_PROP_HAND = 'R';
export const PROP_HANDS = ['R', 'L'];
export const PROP_REFERENCE_CHARACTER_HEIGHT = 3.75;


// The character center plane is the lateral symmetry reference: positive is character right,
// negative is character left. Left-hand mounting mirrors the lateral offset automatically.

// position：以掌心錨點為原點，場景單位 [左右偏移、上／下、前／後]，以 3.75 單位高的聖城角色為基準。
// 左右偏移以角色中心面為對稱基準：正值朝角色右側，負值朝角色左側；左手會自動鏡像左右偏移。
// grip：以模型包圍盒中心為基準的比例。size：聖城場景單位下模型最長邊的尺寸。
// pitch、yaw、roll 和 staffTilt 的單位皆為弧度。
export const HAND_PROP_SPECS = {
    alabaster_jar: { position: [0, 0, 0], size: 0.62, grip: [0, 0.32, 0], tucked: true, elbow: 0.36, wrap: true , staffTilt: Math.PI/2},
    balance: { position: [0, 0, 0], size: 1.15, grip: [0, -0.38, 0], tucked: true, elbow: 0.36, wrap: true },
    carpenter_mallet: { position: [0, 0.1, 0], size: 1.3, grip: [0, -0.28, 0], tucked: true, elbow: 0.36, wrap: true,yaw: -Math.PI/8 },
    censer: { position: [0.15, 0.15, 0.05], size: 0.66, grip: [0, 0.43, 0], tucked: true, elbow: 0.36, wrap: true , staffTilt: Math.PI/2},
    eden_fruit: { position: [0, 0.15 , 0.05], size: 0.3, grip: [0, 0, 0], tucked: true, elbow: 0.36, wrap: true },
    flame: { position: [0, 0, 0], size: 1.92, grip: [-0.27, -0.18, -0.25], pitch: 0.22, tucked: true, elbow: 0.36, wrap: true , staffTilt: Math.PI/6},
    fish_net: { position: [0.45, -0.35, 0], size: 0.85, grip: [0, -0.28, 0], tucked: true, elbow: 0.36, wrap: true  , staffTilt: Math.PI/2, yaw: Math.PI/2},
    harp: { position: [0, 0, 0], size: 0.85, grip: [0.35, 0.08, 0], tucked: true, elbow: 0.36, wrap: true, yaw: -Math.PI/4 },
    horn_oil: { position: [0.05, 0.18, 0.25], size: 0.64, grip: [0.02, -0.15, 0.05], tucked: true, elbow: 0.36, wrap: true , staffTilt: -Math.PI/2,yaw: -Math.PI*2/8},
    keys: { position: [0.05, 0, 0], size: 0.78, grip: [0, 0.34, 0], tucked: true, elbow: 0.36, wrap: true , staffTilt: Math.PI/2, yaw: Math.PI},
    lamp: { position: [-0.15, 0.05, 0.15], size: 0.64, grip: [0.37, 0.13, 0], tucked: true, elbow: 0.36, wrap: true , yaw: Math.PI*3/4, staffTilt: Math.PI/2},
    medical_kit: { position: [-0.1, 0.2, 0.05], size: 0.82, grip: [0, 0.25, 0], tucked: true, elbow: 0.36, wrap: true , roll: -Math.PI/2, staffTilt: Math.PI*3/4, pitch: Math.PI/2},
    quill: { position: [0.05, 0.05, 0], size: 0.62, grip: [-0.12, -0.33, 0], tucked: true, elbow: 0.36, wrap: true },
    scepter: { position: [-0.05, 0.05, 0], size: 1.15, grip: [0, -0.18, 0], pitch: 0.20, tucked: true, elbow: 0.36, wrap: true },
    scroll: { position: [0, 0, 0], size: 0.52, grip: [0, -0.10, 0], tucked: true, elbow: 0.36, wrap: true },
    sheaf: { position: [-0.25, 0.1, -0.2], size: 1.5, grip: [0, -0.12, 0], tucked: true, elbow: 0.36, wrap: true, staffTilt: Math.PI/8 },
    shield: { position: [-0.35, 0.1, -0.1], size: 1.6, grip: [0, 0, -0.40], tucked: true, elbow: 0.36, wrap: true, staffTilt: Math.PI*2/5, yaw: Math.PI/8},
    sling: { position: [0.1, -0.25, 0.05], size: 0.78, grip: [0, 0, 0], tucked: true, elbow: 0.36, wrap: true , staffTilt: Math.PI*3/5 , yaw: Math.PI, pitch: Math.PI/8},
    staff: { position: [0.05, -0.05, -0.15], size: 2.05, grip: [-0.21, -0.10, -0.11], tucked: true, elbow: 0.36, wrap: true , yaw: Math.PI*7/8, staffTilt: Math.PI/6},
    star: { position: [0.05, 0.05, 0], size: 1.4, grip: [-0.23, -0.16, -0.11], pitch: 0.20, tucked: true, elbow: 0.36, wrap: true , staffTilt: Math.PI/6},
    sword: { position: [0, 0, 0], size: 1.35, grip: [0, -0.34, 0], tucked: true, elbow: 0.36, wrap: true ,yaw: -Math.PI/5},
    tablets: { position: [0.3, 0, 0.1], size: 0.76, grip: [0.31, -0.25, 0], tucked: true, elbow: 0.36, wrap: true , staffTilt: Math.PI*7/4, yaw: -Math.PI/2},
    tambourine: { position: [-0.05, -0.3, 0.25], size: 0.72, grip: [0.36, 0.14, 0], tucked: true, elbow: 0.36, wrap: true ,yaw: -Math.PI/8 },
    trowel: { position: [0.05, 0.1, 0], size: 0.88, grip: [0, -0.3, 0], tucked: true, elbow: 0.36, wrap: true },
    trumpet: { position: [0.2, 0.05, 0.3], size: 0.78, grip: [-0.13, -0.12, 0.08], tucked: true, elbow: 0.36, wrap: true, yaw: Math.PI/4 , staffTilt: Math.PI/2}
};

