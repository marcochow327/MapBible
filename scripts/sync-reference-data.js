import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(projectRoot, 'public', 'reference-data-config.js');
const configSandbox = { window: {} };

vm.runInNewContext(await readFile(configPath, 'utf8'), configSandbox, { filename: configPath });

const feeds = configSandbox.window.MAPBIBLE_REFERENCE_FEEDS;
const outputDirectory = path.join(projectRoot, 'public', 'data');
await mkdir(outputDirectory, { recursive: true });

for (const [name, feed] of Object.entries(feeds)) {
    const response = await fetch(feed.url);
    if (!response.ok) {
        throw new Error(`Unable to download ${name} reference data: HTTP ${response.status}`);
    }

    const csv = await response.text();
    const rows = csv.trim().split(/\r?\n/);
    const headers = rows[0].split(',').map(header => header.trim());
    const missingHeaders = feed.requiredHeaders.filter(header => !headers.includes(header));
    if (rows.length < 2 || missingHeaders.length > 0) {
        throw new Error(
            `Invalid ${name} reference CSV; missing headers: ${missingHeaders.join(', ') || '(no records)'}`
        );
    }

    const fileName = path.basename(feed.snapshotPath);
    await writeFile(path.join(outputDirectory, fileName), csv, 'utf8');
    console.log(`Updated ${name}: ${rows.length - 1} records -> public/data/${fileName}`);
}
