import * as THREE from 'three';
import { PROP_HANDS } from './props.js';

const CARD_ACTION_DURATION = 4.8;
const REVEAL_ACTION_DURATION = 2.25;
const REVEAL_IDLE_PAUSE = 0.16;
const RELAXED_ELBOW_INWARD_ANGLE = Math.PI / 18;
const CARD_ACTION_PATTERNS = [
    ['wave', 'walk', 'look', 'bow'],
    ['walk', 'gesture', 'look', 'wave'],
    ['look', 'bow', 'wave', 'walk'],
    ['gesture', 'walk', 'bow', 'look']
];
const REVEAL_ACTION_PATTERNS = [
    ['jump', 'cheer', 'dance', 'wave', 'spin', 'clap'],
    ['cheer', 'spin', 'wave', 'jump', 'clap', 'dance'],
    ['dance', 'clap', 'jump', 'spin', 'cheer', 'wave'],
    ['wave', 'jump', 'clap', 'cheer', 'dance', 'spin'],
    ['spin', 'dance', 'cheer', 'clap', 'wave', 'jump'],
    ['clap', 'wave', 'spin', 'dance', 'jump', 'cheer']
];
const PROP_CARD_ACTION_PATTERNS = [
    ['propLook', 'propShift', 'propInspect', 'propLook'],
    ['propShift', 'propLook', 'propNod', 'propInspect'],
    ['propInspect', 'propShift', 'propLook', 'propNod'],
    ['propNod', 'propInspect', 'propShift', 'propLook']
];
const PROP_REVEAL_ACTION_PATTERNS = [
    ['propLook', 'propInspect', 'propShift', 'propNod', 'propLook', 'propShift'],
    ['propShift', 'propLook', 'propNod', 'propInspect', 'propShift', 'propLook'],
    ['propInspect', 'propNod', 'propLook', 'propShift', 'propInspect', 'propLook'],
    ['propNod', 'propShift', 'propInspect', 'propLook', 'propNod', 'propShift']
];
export const ANIMATED_BONE_NAMES = [
    'Hips', 'Spine', 'Chest', 'Neck', 'Head',
    'UpperArm.L', 'LowerArm.L', 'Hand.L', 'UpperArm.R', 'LowerArm.R', 'Hand.R',
    'UpperLeg.L', 'LowerLeg.L', 'UpperLeg.R', 'LowerLeg.R',
    'Foot.L', 'Foot.R'
];

const _tmpQuat = new THREE.Quaternion();
const _forearmBend = new THREE.Quaternion();
const _bentForearmDirection = new THREE.Vector3();
const _waveLift = new THREE.Quaternion();
const _waveRoll = new THREE.Quaternion();
const _waveHinge = new THREE.Quaternion();
const _waveFlex = new THREE.Quaternion();
const _waveDeviation = new THREE.Quaternion();
const _waveTwist = new THREE.Quaternion();
const _waveTwistAxis = new THREE.Vector3();
const _waveSwingAxis = new THREE.Vector3();
const _waveLongAxis = new THREE.Vector3();
const _waveHandDelta = new THREE.Quaternion();
const _waveHandTwist = new THREE.Quaternion();
const _waveInverseTwist = new THREE.Quaternion();
const _waveUnit = new THREE.Vector3();

const WAVE_ARM_LIFT = 80 * Math.PI / 180;
const WAVE_UPPER_ARM_ROLL = 60 * Math.PI / 180;
const WAVE_ELBOW_BEND = 90 * Math.PI / 180;
const WAVE_FOREARM_TWIST_LIMIT = 0.5;
const WAVE_FOREARM_TWIST = 0;
const WAVE_FOREARM_SWING = 10 * Math.PI / 180;
const WAVE_WRIST_DEVIATION = 18 * Math.PI / 180;
const WAVE_WRIST_FLEX = 5 * Math.PI / 180;
const WAVE_SPEED = 8;
const WAVE_PHASE_LAG = 0.5;

function smoothstep(value) {
    const clamped = Math.max(0, Math.min(1, value));
    return clamped * clamped * clamped * (clamped * (clamped * 6 - 15) + 10);
}

function getHeldPoseEnvelope(progress, rampFraction = 0.18) {
    const clamped = Math.max(0, Math.min(1, progress));
    return Math.min(
        smoothstep(clamped / rampFraction),
        smoothstep((1 - clamped) / rampFraction)
    );
}

function getLongitudinalAxis(bone, preferredChildName) {
    if (!bone) return null;
    const children = bone.children.filter(candidate =>
        candidate.isBone && (!preferredChildName || candidate.name === preferredChildName)
    );
    if (!children.length) return null;

    const axis = children.reduce((sum, child) => sum.add(child.position), new THREE.Vector3());
    return axis.lengthSq() > 0 ? axis.normalize() : null;
}

function getPerpendicularAxis(axis, reference) {
    const perpendicular = reference.clone().addScaledVector(axis, -reference.dot(axis));
    if (perpendicular.lengthSq() <= 1e-8) return null;
    return perpendicular.normalize();
}

function hashFigureId(figureId) {
    let hash = 2166136261;
    for (const character of String(figureId || '')) {
        hash ^= character.charCodeAt(0);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

export function getCardAnimationCue(figureId, nowSec, slotOffset = 0, hasProps = false) {
    const seed = hashFigureId(figureId);
    const cycleSeconds = CARD_ACTION_DURATION;
    const phaseOffset = (seed % 19) * 0.31 + (Number.isFinite(slotOffset) ? slotOffset : 0);
    const elapsed = Math.max(0, Number.isFinite(nowSec) ? nowSec : 0) + phaseOffset;
    const cycleIndex = Math.floor(elapsed / cycleSeconds);
    const cycleTime = elapsed - cycleIndex * cycleSeconds;
    const patterns = hasProps ? PROP_CARD_ACTION_PATTERNS : CARD_ACTION_PATTERNS;
    const pattern = patterns[seed % patterns.length];

    if (cycleTime >= CARD_ACTION_DURATION) {
        return { action: 'idle', progress: 0 };
    }

    return {
        action: pattern[(cycleIndex + Math.floor(seed / 4)) % pattern.length],
        progress: Math.max(0, Math.min(1, cycleTime / CARD_ACTION_DURATION))
    };
}

export function getRevealAnimationCue(figureId, nowSec, slotOffset = 0, hasProps = false) {
    const seed = hashFigureId(figureId);
    const cycleSeconds = REVEAL_ACTION_DURATION + REVEAL_IDLE_PAUSE;
    const phaseOffset = (seed % 17) * 0.09 + (Number.isFinite(slotOffset) ? slotOffset : 0);
    const elapsed = Math.max(0, Number.isFinite(nowSec) ? nowSec : 0) + phaseOffset;
    const cycleIndex = Math.floor(elapsed / cycleSeconds);
    const cycleTime = elapsed - cycleIndex * cycleSeconds;
    const patterns = hasProps ? PROP_REVEAL_ACTION_PATTERNS : REVEAL_ACTION_PATTERNS;
    const pattern = patterns[seed % patterns.length];

    if (cycleTime >= REVEAL_ACTION_DURATION) {
        return { action: 'idle', progress: 0 };
    }

    return {
        action: pattern[(cycleIndex + Math.floor(seed / 5)) % pattern.length],
        progress: Math.max(0, Math.min(1, cycleTime / REVEAL_ACTION_DURATION))
    };
}

export function getCardAnimationEnvelope(progress) {
    if (!Number.isFinite(progress)) return 0;
    const clamped = Math.max(0, Math.min(1, progress));
    if (clamped === 0 || clamped === 1) return 0;
    return clamped < 0.5
        ? smoothstep(clamped * 2)
        : smoothstep((1 - clamped) * 2);
}

export function createCharacterAnimationState(bones) {
    const initialAxes = {};
    const worldQuat = new THREE.Quaternion();
    const inverseWorldQuat = new THREE.Quaternion();

    for (const key of ANIMATED_BONE_NAMES) {
        const bone = bones[key];
        if (!bone) continue;

        bone.getWorldQuaternion(worldQuat);
        inverseWorldQuat.copy(worldQuat).invert();
        initialAxes[key] = {
            x: new THREE.Vector3(1, 0, 0).applyQuaternion(inverseWorldQuat).normalize(),
            y: new THREE.Vector3(0, 1, 0).applyQuaternion(inverseWorldQuat).normalize(),
            z: new THREE.Vector3(0, 0, 1).applyQuaternion(inverseWorldQuat).normalize()
        };
    }

    for (const [name, direction] of [['LowerArm.R', 1], ['LowerArm.L', -1]]) {
        const bone = bones[name];
        const inwardAxis = initialAxes[name]?.z;
        if (!bone || !inwardAxis) continue;
        _tmpQuat.setFromAxisAngle(inwardAxis, direction * RELAXED_ELBOW_INWARD_ANGLE);
        bone.quaternion.multiply(_tmpQuat);
    }

    const restQuat = {};
    const localAxes = {};
    for (const key of ANIMATED_BONE_NAMES) {
        const bone = bones[key];
        if (!bone) continue;

        restQuat[key] = bone.quaternion.clone();
        bone.getWorldQuaternion(worldQuat);
        inverseWorldQuat.copy(worldQuat).invert();
        localAxes[key] = {
            x: new THREE.Vector3(1, 0, 0).applyQuaternion(inverseWorldQuat).normalize(),
            y: new THREE.Vector3(0, 1, 0).applyQuaternion(inverseWorldQuat).normalize(),
            z: new THREE.Vector3(0, 0, 1).applyQuaternion(inverseWorldQuat).normalize()
        };
    }

    const forearmDirections = {};
    const waveRig = {};
    const armRestQuat = {};
    for (const side of PROP_HANDS) {
        const lowerArm = bones[`LowerArm.${side}`];
        const hand = bones[`Hand.${side}`];
        const upperArm = bones[`UpperArm.${side}`];
        for (const name of [`UpperArm.${side}`, `LowerArm.${side}`, `Hand.${side}`]) {
            if (restQuat[name]) armRestQuat[name] = restQuat[name].clone();
        }
        const upperArmLongAxis = getLongitudinalAxis(upperArm, `LowerArm.${side}`);
        const forearmLongAxis = getLongitudinalAxis(lowerArm, `Hand.${side}`);
        const handLongAxis = getLongitudinalAxis(hand) || (
            hand ? new THREE.Vector3(0, 1, 0) : null
        );
        const upperLiftAxis = upperArmLongAxis && localAxes[`UpperArm.${side}`]
            ? getPerpendicularAxis(upperArmLongAxis, localAxes[`UpperArm.${side}`].z)
            : null;
        const forearmHingeAxis = forearmLongAxis && localAxes[`LowerArm.${side}`]
            ? getPerpendicularAxis(forearmLongAxis, localAxes[`LowerArm.${side}`].z)
            : null;
        const handDeviationAxis = handLongAxis && localAxes[`Hand.${side}`]
            ? getPerpendicularAxis(handLongAxis, localAxes[`Hand.${side}`].z)
            : null;
        const handFlexAxis = handLongAxis && handDeviationAxis
            ? handLongAxis.clone().cross(handDeviationAxis).normalize()
            : null;

        if (!lowerArm || !hand) continue;
        const direction = lowerArm.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
        if (direction.lengthSq() > 0) forearmDirections[side] = direction.normalize();

        if (upperArmLongAxis && upperLiftAxis && forearmLongAxis && forearmHingeAxis &&
            handLongAxis && handDeviationAxis && handFlexAxis) {
            waveRig[side] = {
                upperArmLongAxis,
                upperLiftAxis,
                forearmLongAxis,
                forearmHingeAxis,
                handLongAxis,
                handDeviationAxis,
                handFlexAxis
            };
        }
    }

    return { restQuat, armRestQuat, localAxes, forearmDirections, waveRig };
}

export function createCharacterHandRig(bones) {
    const handSockets = {
        R: bones['Hand.R'] || null,
        L: bones['Hand.L'] || null
    };
    const gripFrames = {};

    for (const side of PROP_HANDS) {
        const handSocket = handSockets[side];
        const forearm = bones[`LowerArm.${side}`];
        if (!handSocket || !forearm) continue;

        const along = handSocket.worldToLocal(forearm.getWorldPosition(new THREE.Vector3())).negate();
        const length = along.length();
        if (length <= 0) continue;
        along.divideScalar(length);
        const inward = new THREE.Vector3(side === 'R' ? 1 : -1, 0, 0)
            .applyQuaternion(handSocket.getWorldQuaternion(new THREE.Quaternion()).invert());
        inward.addScaledVector(along, -inward.dot(along)).normalize();
        gripFrames[side] = { along, inward, length };
    }

    return {
        handSockets,
        gripFrames,
        handSocket: handSockets.R,
        gripFrame: gripFrames.R || null
    };
}

function rotateBone(instance, name, axisName, angle) {
    const bone = instance.bones[name];
    const axis = instance.localAxes[name]?.[axisName];
    if (!bone || !axis || !Number.isFinite(angle) || angle === 0) return;
    _tmpQuat.setFromAxisAngle(axis, angle);
    bone.quaternion.multiply(_tmpQuat);
}

function poseRaisedArm(instance, side, envelope, wave = 0) {
    if (envelope === 0) return;
    const sideSign = side === 'L' ? 1 : -1;
    rotateBone(instance, `UpperArm.${side}`, 'x', 0.8 * envelope);
    rotateBone(instance, `UpperArm.${side}`, 'z', 1.41 * sideSign * envelope);
    const lowerArmName = `LowerArm.${side}`;
    const axes = instance.localAxes[lowerArmName];
    const direction = instance.forearmDirections?.[side];
    if (axes && direction) {
        _forearmBend.setFromAxisAngle(axes.x, 0.89 * envelope);
        _forearmBend.multiply(_tmpQuat.setFromAxisAngle(axes.z, 0.61 * sideSign * envelope + wave));
        _bentForearmDirection.copy(direction).applyQuaternion(_forearmBend);
        // Preserve the bend direction without rolling the skin around the elbow-to-wrist axis.
        instance.bones[lowerArmName].quaternion.multiply(
            _tmpQuat.setFromUnitVectors(direction, _bentForearmDirection)
        );
    }
    rotateBone(instance, `Hand.${side}`, 'z', wave * 0.4);
}

function poseWaveArm(instance, side, envelope, wave, handWave, handFlex) {
    const rig = instance.waveRig?.[side];
    if (!rig || envelope === 0) return;
    const sideSign = side === 'L' ? 1 : -1;
    const upperArmName = `UpperArm.${side}`;
    const forearmName = `LowerArm.${side}`;
    const handName = `Hand.${side}`;
    const restQuat = instance.armRestQuat || instance.restQuat;

    _waveLift.setFromAxisAngle(rig.upperLiftAxis, sideSign * WAVE_ARM_LIFT * envelope);
    _waveRoll.setFromAxisAngle(rig.upperArmLongAxis, sideSign * WAVE_UPPER_ARM_ROLL * envelope);
    instance.bones[upperArmName].quaternion.copy(restQuat[upperArmName])
        .multiply(_waveLift)
        .multiply(_waveRoll);

    const elbowAngle = WAVE_ELBOW_BEND * envelope + wave;
    const forearmTwist = THREE.MathUtils.clamp(WAVE_FOREARM_TWIST * envelope, -WAVE_FOREARM_TWIST_LIMIT, WAVE_FOREARM_TWIST_LIMIT);
    _waveHinge.setFromAxisAngle(rig.forearmHingeAxis, sideSign * elbowAngle);
    _waveTwist.setFromAxisAngle(rig.forearmLongAxis, forearmTwist);
    instance.bones[forearmName].quaternion.copy(restQuat[forearmName])
        .multiply(_waveHinge)
        .multiply(_waveTwist);

    _waveDeviation.setFromAxisAngle(rig.handDeviationAxis, handWave * envelope);
    _waveFlex.setFromAxisAngle(rig.handFlexAxis, handFlex * envelope);
    _waveHandDelta.copy(_waveDeviation).multiply(_waveFlex).normalize();
    _waveLongAxis.copy(rig.handLongAxis);
    _waveUnit.set(_waveHandDelta.x, _waveHandDelta.y, _waveHandDelta.z);
    _waveTwist.set(
        _waveLongAxis.x * _waveUnit.dot(_waveLongAxis),
        _waveLongAxis.y * _waveUnit.dot(_waveLongAxis),
        _waveLongAxis.z * _waveUnit.dot(_waveLongAxis),
        _waveHandDelta.w
    ).normalize();
    _waveInverseTwist.copy(_waveTwist).invert();
    _waveHandDelta.multiply(_waveInverseTwist).normalize();
    instance.bones[handName].quaternion.copy(restQuat[handName]).multiply(_waveHandDelta);
}

function animateWave(instance, progress, timeSec) {
    const envelope = getHeldPoseEnvelope(progress);
    const wave = Math.sin(timeSec * WAVE_SPEED) * WAVE_FOREARM_SWING * envelope;
    const handWave = Math.sin(timeSec * WAVE_SPEED - WAVE_PHASE_LAG) *
        WAVE_WRIST_DEVIATION;
    const handFlex = Math.sin(timeSec * WAVE_SPEED - WAVE_PHASE_LAG - 0.3) *
        WAVE_WRIST_FLEX;
    poseWaveArm(instance, 'R', envelope, wave, handWave, handFlex);
    rotateBone(instance, 'Head', 'y', Math.sin(progress * Math.PI * 2) * 0.06 * envelope);
}

function animateWalk(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    const stride = Math.sin(progress * Math.PI * 4) * envelope;
    const kneeL = Math.max(0, Math.cos(progress * Math.PI * 4)) * envelope;
    const kneeR = Math.max(0, -Math.cos(progress * Math.PI * 4)) * envelope;

    instance.root.position.x += Math.sin(progress * Math.PI * 2) * 0.15 * envelope;
    instance.root.rotation.y += Math.sin(progress * Math.PI * 2) * 0.08 * envelope;
    instance.root.position.y -= Math.abs(stride) * 0.018;
    rotateBone(instance, 'UpperLeg.L', 'x', stride * 0.38);
    rotateBone(instance, 'UpperLeg.R', 'x', -stride * 0.38);
    rotateBone(instance, 'LowerLeg.L', 'x', kneeL * 0.24);
    rotateBone(instance, 'LowerLeg.R', 'x', kneeR * 0.24);
    rotateBone(instance, 'UpperArm.L', 'x', -stride * 0.2);
    rotateBone(instance, 'UpperArm.R', 'x', stride * 0.2);
    rotateBone(instance, 'Hips', 'y', Math.sin(progress * Math.PI * 4) * 0.035 * envelope);
}

function animateLook(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    const turn = Math.sin(progress * Math.PI * 2) * envelope;
    instance.root.rotation.y += turn * 0.12;
    rotateBone(instance, 'Neck', 'y', turn * 0.2);
    rotateBone(instance, 'Head', 'y', turn * 0.42);
}

function animatePropLook(instance, progress, timeSec) {
    const envelope = getCardAnimationEnvelope(progress);
    const look = Math.sin(timeSec * 1.15);
    const settle = Math.sin(timeSec * 0.55 + 0.6);
    rotateBone(instance, 'Neck', 'y', look * 0.1 * envelope);
    rotateBone(instance, 'Head', 'y', look * 0.2 * envelope);
    rotateBone(instance, 'Head', 'x', settle * 0.025 * envelope);
    rotateBone(instance, 'Spine', 'z', settle * 0.012 * envelope);
}

function animatePropInspect(instance, progress, timeSec) {
    const envelope = getHeldPoseEnvelope(progress);
    rotateBone(instance, 'Neck', 'x', 0.035 * envelope);
    rotateBone(instance, 'Head', 'x', 0.09 * envelope);
    rotateBone(instance, 'Head', 'y', Math.sin(timeSec * 0.8) * 0.035 * envelope);
}

function animatePropShift(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    const sway = Math.sin(progress * Math.PI * 2);
    instance.root.rotation.y += sway * 0.025 * envelope;
    rotateBone(instance, 'Hips', 'y', sway * 0.025 * envelope);
    rotateBone(instance, 'Spine', 'z', -sway * 0.02 * envelope);
    rotateBone(instance, 'Head', 'z', sway * 0.025 * envelope);
}

function animatePropNod(instance, progress, timeSec) {
    const envelope = getHeldPoseEnvelope(progress);
    const nod = Math.sin(progress * Math.PI * 2);
    rotateBone(instance, 'Neck', 'x', nod * 0.04 * envelope);
    rotateBone(instance, 'Head', 'x', nod * 0.075 * envelope);
    rotateBone(instance, 'Head', 'y', Math.sin(timeSec * 0.7) * 0.025 * envelope);
}

function animateBow(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    rotateBone(instance, 'Hips', 'x', envelope * 0.08);
    rotateBone(instance, 'Spine', 'x', envelope * 0.17);
    rotateBone(instance, 'Head', 'x', envelope * 0.26);
    instance.root.position.y -= envelope * 0.025;
}

function animateGesture(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    rotateBone(instance, 'UpperArm.L', 'z', -0.68 * envelope);
    rotateBone(instance, 'UpperArm.R', 'z', 0.68 * envelope);
    rotateBone(instance, 'LowerArm.L', 'x', -0.18 * envelope);
    rotateBone(instance, 'LowerArm.R', 'x', -0.18 * envelope);
    rotateBone(instance, 'Head', 'y', Math.sin(progress * Math.PI * 2) * 0.1 * envelope);
}

function animateJump(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    const hop = Math.pow(Math.max(0, Math.sin(progress * Math.PI * 4)), 2);
    instance.root.position.y += hop * 0.18 * envelope;
    instance.root.rotation.y += Math.sin(progress * Math.PI * 2) * 0.12 * envelope;
    rotateBone(instance, 'UpperArm.L', 'z', -0.85 * envelope - hop * 0.3);
    rotateBone(instance, 'UpperArm.R', 'z', 0.85 * envelope + hop * 0.3);
    rotateBone(instance, 'LowerLeg.L', 'x', hop * 0.32);
    rotateBone(instance, 'LowerLeg.R', 'x', hop * 0.32);
    rotateBone(instance, 'Head', 'y', Math.sin(progress * Math.PI * 4) * 0.1 * envelope);
}

function animateCheer(instance, progress) {
    const envelope = getHeldPoseEnvelope(progress);
    const bounce = Math.pow(Math.sin(progress * Math.PI * 2), 2) * envelope;
    poseRaisedArm(instance, 'L', envelope);
    poseRaisedArm(instance, 'R', envelope);
    instance.root.position.y += bounce * 0.055;
    instance.root.rotation.y += Math.sin(progress * Math.PI * 2) * 0.06 * envelope;
    rotateBone(instance, 'Head', 'x', -0.04 * envelope);
}

function animateDance(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    const step = Math.sin(progress * Math.PI * 4);
    const bounce = Math.pow(Math.max(0, step), 2);
    instance.root.position.x += step * 0.07 * envelope;
    instance.root.position.y += bounce * 0.08 * envelope;
    instance.root.rotation.y += step * 0.14 * envelope;
    rotateBone(instance, 'UpperArm.L', 'x', step * 0.32 * envelope);
    rotateBone(instance, 'UpperArm.R', 'x', -step * 0.32 * envelope);
    rotateBone(instance, 'UpperArm.L', 'z', -0.55 * envelope);
    rotateBone(instance, 'UpperArm.R', 'z', 0.55 * envelope);
    rotateBone(instance, 'Hips', 'y', step * 0.1 * envelope);
}

function animateSpin(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    const turn = Math.sin(progress * Math.PI * 2);
    instance.root.rotation.y += turn * 0.62 * envelope;
    rotateBone(instance, 'Neck', 'y', -turn * 0.12 * envelope);
    rotateBone(instance, 'Head', 'y', -turn * 0.18 * envelope);
    rotateBone(instance, 'UpperArm.L', 'z', -0.72 * envelope);
    rotateBone(instance, 'UpperArm.R', 'z', 0.72 * envelope);
    instance.root.position.y += Math.pow(Math.max(0, turn), 2) * 0.06 * envelope;
}

function animateClap(instance, progress) {
    const envelope = getCardAnimationEnvelope(progress);
    const clap = Math.max(0, Math.sin(progress * Math.PI * 8));
    rotateBone(instance, 'UpperArm.L', 'z', -0.62 * envelope);
    rotateBone(instance, 'UpperArm.R', 'z', 0.62 * envelope);
    rotateBone(instance, 'LowerArm.L', 'x', -0.28 * envelope - clap * 0.48);
    rotateBone(instance, 'LowerArm.R', 'x', -0.28 * envelope - clap * 0.48);
    rotateBone(instance, 'Head', 'y', Math.sin(progress * Math.PI * 4) * 0.08 * envelope);
    instance.root.position.y += Math.pow(clap, 2) * 0.035 * envelope;
}

const ANIMATION_FUNCTIONS = {
    wave: animateWave,
    walk: animateWalk,
    look: animateLook,
    propLook: animatePropLook,
    propInspect: animatePropInspect,
    propShift: animatePropShift,
    propNod: animatePropNod,
    bow: animateBow,
    gesture: animateGesture,
    jump: animateJump,
    cheer: animateCheer,
    dance: animateDance,
    spin: animateSpin,
    clap: animateClap
};

export function animateCharacterAction(instance, action, progress, timeSec = progress * REVEAL_ACTION_DURATION) {
    ANIMATION_FUNCTIONS[action]?.(instance, progress, timeSec);
}

function poseCardPropArms(instance) {
    const poses = [];
    for (const { hand, spec } of instance.holdingProps || []) {
        if (!PROP_HANDS.includes(hand) || !spec) continue;
        const upperArm = instance.bones[`UpperArm.${hand}`];
        const lowerArm = instance.bones[`LowerArm.${hand}`];
        if (!upperArm || !lowerArm) continue;

        const shoulderIn = hand === 'L' ? -1 : 1;
        const tucked = Boolean(spec.tucked);
        rotateBone(instance, `UpperArm.${hand}`, 'x', tucked ? -0.04 : -0.13);
        rotateBone(instance, `UpperArm.${hand}`, 'z', shoulderIn * (tucked ? 0.25 : 0.20));
        rotateBone(instance, `LowerArm.${hand}`, 'x', -(spec.elbow ?? 0.31));

        const handSocket = instance.handSockets?.[hand];
        const tuckedHandRest = instance.tuckedHandRests?.[hand];
        if (tucked && handSocket && tuckedHandRest) {
            handSocket.quaternion.copy(tuckedHandRest);
        }
        poses.push({
            upperArm,
            upperArmRotation: upperArm.quaternion.clone(),
            lowerArm,
            lowerArmRotation: lowerArm.quaternion.clone(),
            handSocket,
            handRotation: handSocket?.quaternion.clone()
        });
    }
    return poses;
}

function restoreCardPropArms(poses) {
    for (const pose of poses) {
        pose.upperArm.quaternion.copy(pose.upperArmRotation);
        pose.lowerArm.quaternion.copy(pose.lowerArmRotation);
        if (pose.handSocket && pose.handRotation) {
            pose.handSocket.quaternion.copy(pose.handRotation);
        }
    }
}

export function animateCharacterInstance(instance, nowSec, {
    animationMode,
    figureId,
    phase,
    pointerX,
    shareElapsed,
    hasProps = Boolean(instance.holdingProps?.length),
    shareAction = 'wave'
}) {
    const { root, bones, restQuat } = instance;
    const t = nowSec + phase;
    for (const [name, baseRotation] of Object.entries(restQuat)) {
        bones[name].quaternion.copy(baseRotation);
    }

    root.position.set(0, Math.sin(t * 1.6) * 0.008, 0);
    root.rotation.set(0, Math.sin(t * 0.35) * 0.025 + pointerX * 0.08, 0);
    rotateBone(instance, 'Hips', 'x', Math.sin(t * 0.8) * 0.012);
    rotateBone(instance, 'Head', 'y', Math.sin(t * 0.65) * 0.035 + pointerX * 0.12);
    rotateBone(instance, 'UpperArm.L', 'x', Math.sin(t * 1.2) * 0.018);

    let cue;
    if (shareElapsed >= 0 && shareElapsed < REVEAL_ACTION_DURATION) {
        cue = {
            action: hasProps ? 'propLook' : shareAction,
            progress: shareElapsed / REVEAL_ACTION_DURATION
        };
    } else if (animationMode === 'reveal' || shareElapsed >= 0) {
        cue = getRevealAnimationCue(figureId, nowSec, phase, hasProps);
    } else {
        cue = getCardAnimationCue(figureId, nowSec, phase, hasProps);
    }
    const propArmPoses = poseCardPropArms(instance);
    animateCharacterAction(instance, cue.action, cue.progress, shareElapsed >= 0 ? shareElapsed : t);
    restoreCardPropArms(propArmPoses);
    return cue;
}
