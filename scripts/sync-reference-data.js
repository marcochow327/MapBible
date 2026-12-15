import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(projectRoot, 'public', 'reference-data-config.js');
const configSandbox = { window: {} };

vm.runInNewContext(await readFile(configPath, 'utf8'), configSandbox, { filename: configPath });

const feeds = configSandbox.window.MAPBIBLE_REFERENCE_FEEDS;
const outputDirectory = path.join(projectRoot, 'public', 'data');
const selectedFeeds = process.argv.slice(2);
const unknownFeeds = selectedFeeds.filter(name => !Object.hasOwn(feeds, name));
if (unknownFeeds.length > 0) {
    throw new Error(`Unknown reference feed(s): ${unknownFeeds.join(', ')}`);
}
const selectedFeedSet = new Set(selectedFeeds);
await mkdir(outputDirectory, { recursive: true });

function gvizJsonToCsv(body, name) {
    const jsonStart = body.indexOf('{');
    const jsonEnd = body.lastIndexOf('}');
    if (jsonStart < 0 || jsonEnd <= jsonStart) {
        throw new Error(`Invalid ${name} reference response: expected Google Visualization JSON`);
    }

    const result = JSON.parse(body.slice(jsonStart, jsonEnd + 1));
    if (result.status !== 'ok' || !Array.isArray(result.table?.cols) || !Array.isArray(result.table?.rows)) {
        throw new Error(`Invalid ${name} reference response: missing Google Visualization table data`);
    }

    const fields = result.table.cols.map(column => column.label);
    const data = result.table.rows.map(row => {
        if (!Array.isArray(row.c)) {
            throw new Error(`Invalid ${name} reference response: malformed table row`);
        }
        return fields.map((_, index) => row.c[index]?.v ?? '');
    });

    return Papa.unparse({ fields, data }, { newline: '\n' });
}

for (const [name, feed] of Object.entries(feeds)) {
    if (selectedFeedSet.size > 0 && !selectedFeedSet.has(name)) continue;
    const response = await fetch(feed.syncUrl ?? feed.url);
    if (!response.ok) {
        throw new Error(`Unable to download ${name} reference data: HTTP ${response.status}`);
    }

    const body = await response.text();
    const csv = feed.syncFormat === 'gviz-json' ? gvizJsonToCsv(body, name) : body;
    if (feed.allowEmpty && !csv.trim()) {
        console.warn(`Skipping empty ${name} feed; retaining its bundled snapshot.`);
        continue;
    }
    const parsed = Papa.parse(csv, { header: true, skipEmptyLines: 'greedy' });
    if (parsed.errors.length > 0) {
        throw new Error(`Invalid ${name} reference CSV: ${parsed.errors[0].message}`);
    }

    const headers = parsed.meta.fields ?? [];
    const missingHeaders = feed.requiredHeaders.filter(header => !headers.includes(header));
    if ((!feed.allowEmpty && parsed.data.length === 0) || missingHeaders.length > 0) {
        throw new Error(
            `Invalid ${name} reference CSV; missing headers: ${missingHeaders.join(', ') || '(no records)'}`
        );
    }

    const fileName = path.basename(feed.snapshotPath);
    await writeFile(path.join(outputDirectory, fileName), csv, 'utf8');
    console.log(`Updated ${name}: ${parsed.data.length} records -> public/data/${fileName}`);
}
