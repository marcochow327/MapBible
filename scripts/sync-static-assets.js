import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeFiles = ['bible.js', 'Geo.js', 'journey.js', 'family.js', 'Bio.js', 'main.js', 'bible-chatbot.js', 'register-service-worker.js'];
const translationFiles = ['bbe.json', 'cuv.json', 'kjv.json', 'ncv.json'];
const markerFiles = ['marker-icon.png', 'marker-icon-2x.png', 'marker-shadow.png'];

async function copyFiles(files, sourceDirectory, targetDirectory) {
    await mkdir(targetDirectory, { recursive: true });
    await Promise.all(files.map(file => copyFile(
        path.join(sourceDirectory, file),
        path.join(targetDirectory, file)
    )));
}

await copyFiles(runtimeFiles, path.join(projectRoot, 'src'), path.join(projectRoot, 'public', 'src'));
await copyFiles(translationFiles, path.join(projectRoot, 'json'), path.join(projectRoot, 'public', 'json'));
await copyFiles(markerFiles, path.join(projectRoot, 'asset'), path.join(projectRoot, 'public', 'asset'));
