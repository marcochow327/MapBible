import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeFiles = ['translation.js', 'bible.js', 'geo-coordinate-data.js', 'Geo.js', 'journey.js', 'family.js', 'Bio.js', 'main.js', 'bible-chatbot.js'];
const staleModuleMirrors = ['reading-progress.js', 'props.js', 'character-animation.js', 'tcg-glb-preview.js'];
const staleTranslationMirrors = ['ncv.json'];
<<<<<<< Updated upstream
const splitBibleVersions = ['bbe', 'cuv', 'kjv', 'web', 'wlc', 'ognt'];
=======
>>>>>>> Stashed changes
const translationFiles = [
    'bbe.json', 'cuv.json', 'kjv.json', 'web.json', 'wlc.json', 'ognt.json',
    'wlc-strongs-map.json', 'ognt-strongs-map.json', 'strongs-lexicon.json', 'translation.json'
];
const markerFiles = ['favicon.png', 'marker-icon.png', 'marker-icon-2x.png', 'marker-shadow.png'];

async function copyFiles(files, sourceDirectory, targetDirectory) {
    await mkdir(targetDirectory, { recursive: true });
    await Promise.all(files.map(file => copyFile(
        path.join(sourceDirectory, file),
        path.join(targetDirectory, file)
    )));
}

async function generatePerBookBibleJson(sourceDirectory, booksRootDirectory) {
    await rm(path.join(booksRootDirectory, 'ncv'), { recursive: true, force: true });
    await Promise.all(splitBibleVersions.map(async version => {
        const raw = await readFile(path.join(sourceDirectory, `${version}.json`), 'utf8');
        const books = JSON.parse(raw.replace(/^\uFEFF/, ''));
        const versionDir = path.join(booksRootDirectory, version);
        await mkdir(versionDir, { recursive: true });
        await Promise.all(books.map(book => {
            const bookId = String(book.id || '').toLowerCase();
            if (!bookId) return Promise.resolve();
            return writeFile(
                path.join(versionDir, `${bookId}.json`),
                JSON.stringify({ id: book.id, chapters: book.chapters })
            );
        }));
    }));
}

const publicScripts = path.join(projectRoot, 'public', 'src');
const publicJson = path.join(projectRoot, 'public', 'json');
// Public files bypass Vite's module resolution, even when they shadow source files.
await Promise.all(staleModuleMirrors.map(file => rm(path.join(publicScripts, file), { force: true })));
await Promise.all(staleTranslationMirrors.map(file => rm(path.join(publicJson, file), { force: true })));
await copyFiles(runtimeFiles, path.join(projectRoot, 'src'), publicScripts);
await copyFiles(translationFiles, path.join(projectRoot, 'json'), publicJson);
<<<<<<< Updated upstream
await generatePerBookBibleJson(path.join(projectRoot, 'json'), path.join(publicJson, 'books'));
=======
>>>>>>> Stashed changes
await copyFiles(markerFiles, path.join(projectRoot, 'asset'), path.join(projectRoot, 'public', 'asset'));
