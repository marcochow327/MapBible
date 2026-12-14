import { copyFile, cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeFiles = ['translation.js', 'bible.js', 'geo-coordinate-data.js', 'Geo.js', 'journey.js', 'family.js', 'Bio.js', 'main.js', 'bible-chatbot.js'];
const staleModuleMirrors = ['reading-progress.js', 'props.js', 'character-animation.js', 'tcg-glb-preview.js'];
const translationFiles = [
    'bbe.json', 'cuv.json', 'kjv.json', 'ncv.json', 'wlc.json', 'ognt.json',
    'wlc-strongs-map.json', 'ognt-strongs-map.json', 'strongs-lexicon.json', 'translation.json'
];
const markerFiles = ['marker-icon.png', 'marker-icon-2x.png', 'marker-shadow.png'];

async function copyFiles(files, sourceDirectory, targetDirectory) {
    await mkdir(targetDirectory, { recursive: true });
    await Promise.all(files.map(file => copyFile(
        path.join(sourceDirectory, file),
        path.join(targetDirectory, file)
    )));
}

const publicScripts = path.join(projectRoot, 'public', 'src');
// Public files bypass Vite's module resolution, even when they shadow source files.
await Promise.all(staleModuleMirrors.map(file => rm(path.join(publicScripts, file), { force: true })));
await copyFiles(runtimeFiles, path.join(projectRoot, 'src'), publicScripts);
await copyFiles(translationFiles, path.join(projectRoot, 'json'), path.join(projectRoot, 'public', 'json'));
await copyFiles(markerFiles, path.join(projectRoot, 'asset'), path.join(projectRoot, 'public', 'asset'));
await cp(path.join(projectRoot, 'Game', 'assets'), path.join(projectRoot, 'public', 'Game', 'assets'), { recursive: true });
