import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeFiles = ['bible.js', 'Geo.js', 'journey.js', 'family.js', 'main.js'];
const translationFiles = ['bbe.json', 'cuv.json', 'kjv.json', 'ncv.json'];

async function copyFiles(files, sourceDirectory, targetDirectory) {
    await mkdir(targetDirectory, { recursive: true });
    await Promise.all(files.map(file => copyFile(
        path.join(sourceDirectory, file),
        path.join(targetDirectory, file)
    )));
}

await copyFiles(runtimeFiles, path.join(projectRoot, 'src'), path.join(projectRoot, 'public', 'src'));
await copyFiles(translationFiles, path.join(projectRoot, 'json'), path.join(projectRoot, 'public', 'json'));
