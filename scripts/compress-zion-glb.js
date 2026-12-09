import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modelDirectories = ['characters', 'props', 'nature'];
const cliPath = path.join(projectRoot, 'node_modules', '@gltf-transform', 'cli', 'bin', 'cli.js');

function readGlbJson(filePath) {
    const bytes = readFileSync(filePath);
    if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2) {
        throw new Error(`Not a GLB 2.0 model: ${filePath}`);
    }
    const jsonLength = bytes.readUInt32LE(12);
    return JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
}

function getModelStructure(gltf) {
    return {
        scenes: gltf.scenes?.map(scene => scene.nodes ?? []),
        nodes: gltf.nodes?.map(node => ({
            name: node.name ?? null,
            children: node.children ?? [],
            mesh: node.mesh ?? null,
            skin: node.skin ?? null
        })),
        skins: gltf.skins?.map(({ name, joints, skeleton }) => ({ name, joints, skeleton })),
        animations: gltf.animations?.map(({ name, channels }) => ({
            name,
            channels: channels.map(({ target }) => target)
        })),
        meshes: gltf.meshes?.map(({ name, primitives }) => ({
            name: name ?? null,
            primitives: primitives.map(({ mode, material, targets }) => ({
                mode: mode ?? 4,
                material: material ?? null,
                targets: targets?.length ?? 0
            }))
        }))
    };
}

function structuresMatch(source, output) {
    if (typeof source === 'number' && typeof output === 'number') {
        return Math.abs(source - output) <= 1e-5;
    }
    if (source === null || output === null || typeof source !== 'object' || typeof output !== 'object') {
        return source === output;
    }
    if (Array.isArray(source) || Array.isArray(output)) {
        return Array.isArray(source) && Array.isArray(output) &&
            source.length === output.length &&
            source.every((value, index) => structuresMatch(value, output[index]));
    }
    const sourceKeys = Object.keys(source);
    const outputKeys = Object.keys(output);
    return sourceKeys.length === outputKeys.length &&
        sourceKeys.every(key => Object.hasOwn(output, key) && structuresMatch(source[key], output[key]));
}

const files = modelDirectories.flatMap(directory => {
    const absoluteDirectory = path.join(projectRoot, 'public', 'asset', 'zion3d', directory);
    return readdirSync(absoluteDirectory)
        .filter(file => file.endsWith('.glb'))
        .map(file => path.join(absoluteDirectory, file));
}).sort();
const stagingDirectory = mkdtempSync(path.join(os.tmpdir(), 'mapbible-meshopt-'));
const pendingWrites = [];
let originalTotal = 0;
let compressedTotal = 0;

try {
    for (const [index, filePath] of files.entries()) {
        const source = readFileSync(filePath);
        const sourceGltf = readGlbJson(filePath);
        originalTotal += source.length;
        if (sourceGltf.extensionsUsed?.includes('EXT_meshopt_compression')) {
            compressedTotal += source.length;
            continue;
        }

        const outputPath = path.join(stagingDirectory, `${index}.glb`);
        const result = spawnSync(process.execPath, [
            cliPath, 'meshopt', filePath, outputPath, '--level', 'high'
        ], { encoding: 'utf8' });
        if (result.error) throw result.error;
        if (result.status !== 0) {
            throw new Error(`Meshopt failed for ${filePath}:\n${result.stderr || result.stdout}`);
        }

        const output = readFileSync(outputPath);
        const outputGltf = readGlbJson(outputPath);
        if (!outputGltf.extensionsUsed?.includes('EXT_meshopt_compression')) {
            throw new Error(`Meshopt extension missing from compressed model: ${filePath}`);
        }
        if (!structuresMatch(getModelStructure(sourceGltf), getModelStructure(outputGltf))) {
            throw new Error(`Meshopt changed scene structure or animation targets: ${filePath}`);
        }
        if (output.length >= source.length) {
            compressedTotal += source.length;
            continue;
        }

        pendingWrites.push({ filePath, outputPath, originalSize: source.length, compressedSize: output.length });
        compressedTotal += output.length;
    }

    for (const { filePath, outputPath } of pendingWrites) {
        copyFileSync(outputPath, filePath);
    }
} finally {
    rmSync(stagingDirectory, { recursive: true, force: true });
}

console.log(
    `Meshopt-compressed ${pendingWrites.length}/${files.length} Zion GLBs: ` +
    `${(originalTotal / 1e6).toFixed(2)} MB → ${(compressedTotal / 1e6).toFixed(2)} MB ` +
    `(${Math.round((1 - compressedTotal / originalTotal) * 100)}% smaller).`
);
