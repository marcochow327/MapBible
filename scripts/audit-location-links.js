import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Papa from 'papaparse';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultReviewPath = path.join(projectRoot, 'reports', 'location-link-review.csv');
const defaultAuditPath = path.join(projectRoot, 'reports', 'location-link-audit.csv');

export function splitAliases(value) {
    return String(value ?? '')
        .split(/[,，、;；\r\n]+/u)
        .map(alias => alias.trim())
        .filter(Boolean);
}

export function getLocationAliases(location) {
    const confirmedName = String(location.verse_confirm ?? '').trim()
        ? String(location.name ?? '').replace(/\s*[（(][^）)]+[）)]$/u, '')
        : '';
    return [...new Set([location.name, confirmedName, ...splitAliases(location.name_also)]
        .map(alias => String(alias ?? '').trim())
        .filter(Boolean))];
}

export function normalizeReferenceList(value) {
    const raw = String(value ?? '').trim();
    if (!raw) return { references: [], canonical: true };

    const references = raw.split(',');
    const canonical = references.every(reference =>
        /^[^,\s:：]+[1-9]\d*:[1-9]\d*$/u.test(reference)
    );
    return { references: [...new Set(references.map(reference => reference.trim()).filter(Boolean))], canonical };
}

export function getCurrentMethod(location) {
    const hasWhitelist = Boolean(String(location.verse_confirm ?? '').trim());
    const hasBlacklist = Boolean(String(location.verse_exclusion ?? '').trim());
    if (hasWhitelist && hasBlacklist) return 'both (invalid; whitelist wins)';
    if (hasWhitelist) return 'whitelist';
    if (hasBlacklist) return 'blacklist';
    return 'unrestricted';
}

export function getPolicyClassification(location, reference) {
    const confirmedValue = String(location.verse_confirm ?? '').trim();
    const excludedValue = String(location.verse_exclusion ?? '').trim();
    if (confirmedValue) {
        return normalizeReferenceList(confirmedValue).references.includes(reference) ? 'true' : 'false';
    }
    if (excludedValue) {
        return normalizeReferenceList(excludedValue).references.includes(reference) ? 'false' : 'true';
    }
    return 'true';
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function aliasRegex(alias) {
    const isEnglish = /^[A-Za-z]/u.test(alias);
    const pattern = isEnglish
        ? `(?<![\\p{L}\\p{N}_])${escapeRegex(alias)}(?![\\p{L}\\p{N}_])`
        : Array.from(alias, escapeRegex).join('\\s*');
    return new RegExp(pattern, 'giu');
}

function getReference(bookName, chapterIndex, verseIndex) {
    return `${bookName}${chapterIndex + 1}:${verseIndex + 1}`;
}

function getContext(text, start, end, radius = 36) {
    const from = Math.max(0, start - radius);
    const to = Math.min(text.length, end + radius);
    return text.slice(from, to).replace(/\s+/gu, ' ').trim();
}

export function scanLocationOccurrences(locations, cuvBooks, bookNamesById) {
    const candidates = [];
    for (const location of locations) {
        const aliases = getLocationAliases(location);
        const currentMethod = getCurrentMethod(location);
        const confirmed = normalizeReferenceList(location.verse_confirm);
        const excluded = normalizeReferenceList(location.verse_exclusion);

        for (const alias of aliases) {
            const regex = aliasRegex(alias);
            for (const book of cuvBooks) {
                const bookName = bookNamesById.get(String(book.id).toLowerCase());
                if (!bookName) throw new Error(`No Traditional Chinese name for CUV book ${book.id}`);

                for (let chapterIndex = 0; chapterIndex < book.chapters.length; chapterIndex++) {
                    const verses = book.chapters[chapterIndex] || [];
                    for (let verseIndex = 0; verseIndex < verses.length; verseIndex++) {
                        const text = String(verses[verseIndex] ?? '');
                        regex.lastIndex = 0;
                        const contexts = [];
                        let match;
                        while ((match = regex.exec(text)) !== null) {
                            contexts.push(getContext(text, match.index, match.index + match[0].length));
                            if (match[0].length === 0) regex.lastIndex++;
                        }
                        if (!contexts.length) continue;

                        const reference = getReference(bookName, chapterIndex, verseIndex);
                        candidates.push({
                            location_id: String(location.id ?? ''),
                            location_name: String(location.name ?? ''),
                            alias,
                            reference,
                            occurrences: contexts.length,
                            context: contexts.join(' | '),
                            current_method: currentMethod,
                            verse_confirm: String(location.verse_confirm ?? '').trim(),
                            verse_exclusion: String(location.verse_exclusion ?? '').trim(),
                            classification: getPolicyClassification(location, reference),
                            _confirmed_references: confirmed.references,
                            _excluded_references: excluded.references,
                            _references_canonical: confirmed.canonical && excluded.canonical
                        });
                    }
                }
            }
        }
    }

    return candidates;
}

export function getRecommendedMethod(occurrences) {
    if (!occurrences.length) return 'NO_CUV_MATCHES';
    if (occurrences.some(occurrence => !['true', 'false'].includes(
        String(occurrence.classification ?? '').trim().toLowerCase()
    ))) {
        return 'NEEDS_CLASSIFICATION';
    }

    const trueOccurrences = occurrences
        .filter(occurrence => String(occurrence.classification).trim().toLowerCase() === 'true')
        .reduce((sum, occurrence) => sum + Number(occurrence.occurrences ?? 1), 0);
    const falseOccurrences = occurrences
        .filter(occurrence => String(occurrence.classification).trim().toLowerCase() === 'false')
        .reduce((sum, occurrence) => sum + Number(occurrence.occurrences ?? 1), 0);
    const total = trueOccurrences + falseOccurrences;
    if (trueOccurrences === 0) return 'SUSPECT_ROW';
    if (trueOccurrences === total) return 'unrestricted';
    return trueOccurrences * 2 <= total ? 'whitelist' : 'blacklist';
}

function getRecommendedReferences(occurrences, method) {
    if (method === 'whitelist') {
        return occurrences.filter(item => item.classification.toLowerCase() === 'true')
            .map(item => item.reference).join(',');
    }
    if (method === 'blacklist') {
        return occurrences.filter(item => item.classification.toLowerCase() === 'false')
            .map(item => item.reference).join(',');
    }
    return '';
}

function readReviewCsv(csvText) {
    const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: 'greedy' });
    if (parsed.errors.length) throw new Error(`Invalid review CSV: ${parsed.errors[0].message}`);
    return parsed.data;
}

export function mergeReviewClassifications(candidates, reviewRows) {
    const classifications = new Map();
    reviewRows.forEach(row => {
        const key = `${row.location_id}\u0000${row.alias}\u0000${row.reference}`;
        const classification = String(row.classification ?? '').trim().toLowerCase();
        if (classification && classification !== 'true' && classification !== 'false') {
            throw new Error(`Invalid classification for ${row.location_name} / ${row.alias} / ${row.reference}: use true or false`);
        }
        if (classification) classifications.set(key, classification);
    });

    return candidates.map(candidate => {
        const key = `${candidate.location_id}\u0000${candidate.alias}\u0000${candidate.reference}`;
        return { ...candidate, classification: classifications.get(key) || candidate.classification };
    });
}

export function makeAuditRows(locations, candidates) {
    const aliasGroups = new Map();
    candidates.forEach(candidate => {
        const key = `${candidate.location_id}\u0000${candidate.alias}`;
        if (!aliasGroups.has(key)) aliasGroups.set(key, []);
        aliasGroups.get(key).push(candidate);
    });

    const rows = [];
    for (const location of locations) {
        for (const alias of getLocationAliases(location)) {
            const occurrences = aliasGroups.get(`${location.id}\u0000${alias}`) || [];
            const recommendedMethod = getRecommendedMethod(occurrences);
            const totalOccurrences = occurrences.reduce((sum, item) => sum + item.occurrences, 0);
            const classifiedOccurrences = occurrences.filter(item =>
                ['true', 'false'].includes(item.classification.toLowerCase())
            );
            const trueOccurrences = classifiedOccurrences
                .filter(item => item.classification.toLowerCase() === 'true')
                .reduce((sum, item) => sum + item.occurrences, 0);
            const falseOccurrences = classifiedOccurrences
                .filter(item => item.classification.toLowerCase() === 'false')
                .reduce((sum, item) => sum + item.occurrences, 0);
            const classifiedCount = trueOccurrences + falseOccurrences;
            const trueRate = classifiedCount === totalOccurrences && totalOccurrences > 0
                ? (trueOccurrences / totalOccurrences) * 100
                : '';

            rows.push({
                location_id: String(location.id ?? ''),
                location_name: String(location.name ?? ''),
                alias,
                total_occurrences: totalOccurrences,
                true_place_occurrences: classifiedCount === totalOccurrences ? trueOccurrences : '',
                non_place_occurrences: classifiedCount === totalOccurrences ? falseOccurrences : '',
                true_place_percent: trueRate === '' ? '' : trueRate.toFixed(2),
                classified_occurrences: classifiedCount,
                unclassified_occurrences: totalOccurrences - classifiedCount,
                current_method: getCurrentMethod(location),
                recommended_method: recommendedMethod,
                compliant: 'REVIEW',
                suggested_references: getRecommendedReferences(occurrences, recommendedMethod),
                row_recommended_method: '',
                row_suggested_references: '',
                row_compliant: 'REVIEW',
                verse_confirm: String(location.verse_confirm ?? '').trim(),
                verse_exclusion: String(location.verse_exclusion ?? '').trim(),
                alias_diverges_from_other_aliases: ''
            });
        }
    }

    const byLocation = new Map();
    rows.forEach(row => {
        if (!byLocation.has(row.location_id)) byLocation.set(row.location_id, []);
        byLocation.get(row.location_id).push(row);
    });
    byLocation.forEach(group => {
        const locationId = group[0].location_id;
        const methods = new Set(group.map(row => row.recommended_method)
            .filter(method => !['NEEDS_CLASSIFICATION', 'NO_CUV_MATCHES'].includes(method)));
        const occurrenceReferences = new Map();
        candidates
            .filter(candidate => candidate.location_id === locationId)
            .forEach(candidate => {
                if (!occurrenceReferences.has(candidate.reference)) {
                    occurrenceReferences.set(candidate.reference, new Set());
                }
                occurrenceReferences.get(candidate.reference).add(candidate.classification);
            });
        const conflictingReference = Array.from(occurrenceReferences.values())
            .some(classifications => classifications.has('true') && classifications.has('false'));
        const divergent = methods.size > 1 || conflictingReference;
        const rowMethod = divergent
            ? 'REVIEW_ALIAS_DIVERGENCE'
            : methods.values().next().value ?? 'NO_CUV_MATCHES';
        const rowSuggestions = divergent
            ? ''
            : [...new Set(group.flatMap(row => splitAliases(row.suggested_references)))].join(',');
        let rowCompliant = 'REVIEW';

        if (rowMethod === 'SUSPECT_ROW') {
            rowCompliant = 'SUSPECT';
        } else if (rowMethod !== 'NO_CUV_MATCHES' && rowMethod !== 'REVIEW_ALIAS_DIVERGENCE') {
            const first = group[0];
            const currentMethod = first.current_method;
            if (currentMethod !== rowMethod) {
                rowCompliant = false;
            } else if (rowMethod === 'unrestricted') {
                rowCompliant = true;
            } else {
                const currentReferences = normalizeReferenceList(
                    rowMethod === 'whitelist' ? first.verse_confirm : first.verse_exclusion
                ).references;
                const expectedReferences = rowSuggestions
                    ? rowSuggestions.split(',')
                    : [];
                rowCompliant = currentReferences.length === expectedReferences.length &&
                    currentReferences.every(reference => expectedReferences.includes(reference));
            }
        }

        group.forEach(row => {
            row.row_recommended_method = rowMethod;
            row.row_suggested_references = rowSuggestions;
            row.row_compliant = rowCompliant;
            row.compliant = rowCompliant;
            row.alias_diverges_from_other_aliases = divergent
                ? 'YES - review; do not split automatically'
                : '';
        });
    });
    return rows;
}

function makeReviewCsv(candidates) {
    const fields = [
        'location_id', 'location_name', 'alias', 'reference', 'occurrences', 'context',
        'current_method', 'verse_confirm', 'verse_exclusion', 'classification'
    ];
    return Papa.unparse({
        fields,
        data: candidates.map(candidate => fields.map(field => candidate[field] ?? ''))
    }, { newline: '\n' }) + '\n';
}

    function makeAuditCsv(auditRows) {
        const fields = [
            'location_id', 'location_name', 'alias', 'total_occurrences', 'true_place_occurrences',
            'non_place_occurrences', 'true_place_percent', 'current_method', 'recommended_method',
            'suggested_references', 'row_recommended_method', 'row_suggested_references',
            'row_compliant', 'verse_confirm', 'verse_exclusion',
            'alias_diverges_from_other_aliases'
        ];
        return Papa.unparse({
            fields,
            data: auditRows.map(row => fields.map(field => row[field] ?? ''))
        }, { newline: '\n' }) + '\n';
    }

function currentDataIssues(locations, headers, candidates) {
    const issues = [];
    if (!headers.includes('verse_exclusion')) {
        issues.push('Local locations.csv is missing the verse_exclusion header (column L); offline blacklist rules cannot be supplied by this snapshot.');
    }
    locations.forEach(location => {
        const confirm = String(location.verse_confirm ?? '').trim();
        const exclusion = String(location.verse_exclusion ?? '').trim();
        if (confirm && exclusion) {
            issues.push(`${location.id} ${location.name}: both verse_confirm and verse_exclusion are populated.`);
        }
        if (confirm && !normalizeReferenceList(confirm).canonical) {
            issues.push(`${location.id} ${location.name}: verse_confirm is not in canonical full-book/ASCII-colon/comma format.`);
        }
        if (exclusion && !normalizeReferenceList(exclusion).canonical) {
            issues.push(`${location.id} ${location.name}: verse_exclusion is not in canonical full-book/ASCII-colon/comma format.`);
        }
    });
    const candidateKeys = new Set(candidates.map(candidate =>
        `${candidate.location_id}\u0000${candidate.alias}\u0000${candidate.reference}`
    ));
    locations.forEach(location => {
        for (const [field, value] of [
            ['verse_confirm', location.verse_confirm],
            ['verse_exclusion', location.verse_exclusion]
        ]) {
            const { references } = normalizeReferenceList(value);
            references.forEach(reference => {
                const aliases = getLocationAliases(location);
                if (!aliases.some(alias => candidateKeys.has(`${location.id}\u0000${alias}\u0000${reference}`))) {
                    issues.push(`${location.id} ${location.name}: ${field} reference ${reference} has no matching CUV alias occurrence.`);
                }
            });
        }
    });
    return issues;
}

async function loadInputs() {
    const readCsv = async file => {
        const text = await readFile(path.join(projectRoot, file), 'utf8');
        const parsed = Papa.parse(text, { header: true, skipEmptyLines: 'greedy' });
        if (parsed.errors.length) throw new Error(`Invalid ${file}: ${parsed.errors[0].message}`);
        return { headers: parsed.meta.fields ?? [], rows: parsed.data };
    };

    const [locationData, bibleData, cuvBooks] = await Promise.all([
        readCsv('public/data/locations.csv'),
        readCsv('public/data/bible.csv'),
        readFile(path.join(projectRoot, 'json', 'cuv.json'), 'utf8').then(JSON.parse)
    ]);
    if (bibleData.rows.length !== cuvBooks.length) {
        throw new Error(`Bible book metadata count (${bibleData.rows.length}) does not match CUV (${cuvBooks.length})`);
    }
    const bookNamesById = new Map(cuvBooks.map((book, index) => [
        String(book.id).toLowerCase(),
        String(bibleData.rows[index].CNname ?? '').trim()
    ]));
    if (Array.from(bookNamesById.values()).some(name => !name)) {
        throw new Error('Bible book metadata is missing a full Traditional Chinese book name');
    }
    return {
        locations: locationData.rows,
        locationHeaders: locationData.headers,
        cuvBooks,
        bookNamesById
    };
}

function summarize(auditRows, candidates, issues) {
    const locationRows = new Map(auditRows.map(row => [row.location_id, row]));
    const locations = Array.from(locationRows.values());
    const compliant = locations.filter(row => row.row_compliant === true).length;
    const noncompliant = locations.filter(row => row.row_compliant === false).length;
    const suspects = locations.filter(row => row.row_compliant === 'SUSPECT').length;
    const aliasReviews = locations.filter(row =>
        row.row_recommended_method === 'REVIEW_ALIAS_DIVERGENCE'
    ).length;
    const needsReview = locations.filter(row =>
        row.row_recommended_method === 'NO_CUV_MATCHES'
    ).length;
    console.log(`Location aliases audited: ${auditRows.length}`);
    console.log(`Location rows audited: ${locations.length}`);
    console.log(`Distinct alias/reference matches: ${candidates.length}`);
    console.log(`CUV matching occurrences: ${candidates.reduce((sum, item) => sum + item.occurrences, 0)}`);
    console.log(`Policy-compliant location rows: ${compliant}`);
    console.log(`Policy-mismatched location rows: ${noncompliant}`);
    console.log(`Rows requiring alias review: ${aliasReviews}`);
    console.log(`Rows with no CUV matches: ${needsReview}`);
    console.log(`Suspect rows with zero true-place occurrences: ${suspects}`);
    console.log(`Data/schema issues: ${issues.length}`);

    issues.forEach(issue => console.warn(`DATA ISSUE: ${issue}`));
}

export async function runAudit({
    reviewPath,
    exportPath = defaultReviewPath,
    auditPath = defaultAuditPath
} = {}) {
    const { locations, locationHeaders, cuvBooks, bookNamesById } = await loadInputs();
    let candidates = scanLocationOccurrences(locations, cuvBooks, bookNamesById);
    if (reviewPath) {
        const reviewed = readReviewCsv(await readFile(path.resolve(reviewPath), 'utf8'));
        candidates = mergeReviewClassifications(candidates, reviewed);
    }
    const auditRows = makeAuditRows(locations, candidates);
    const issues = currentDataIssues(locations, locationHeaders, candidates);

    if (exportPath) {
        await mkdir(path.dirname(path.resolve(exportPath)), { recursive: true });
        await writeFile(path.resolve(exportPath), makeReviewCsv(candidates), 'utf8');
        console.log(`Occurrence review CSV: ${path.resolve(exportPath)}`);
        console.log('The classification column is derived from verse_confirm/verse_exclusion; use --review only to override classifications manually.');
    }
    if (auditPath) {
        await mkdir(path.dirname(path.resolve(auditPath)), { recursive: true });
        await writeFile(path.resolve(auditPath), makeAuditCsv(auditRows), 'utf8');
        console.log(`Per-alias audit CSV: ${path.resolve(auditPath)}`);
    }

    summarize(auditRows, candidates, issues);
    return { locations, candidates, auditRows, issues };
}

function parseArguments(args) {
    const options = {};
    for (let index = 0; index < args.length; index++) {
        if (args[index] === '--review') {
            options.reviewPath = args[++index];
            if (!options.reviewPath) throw new Error('--review requires a CSV path');
        } else if (args[index] === '--export') {
            options.exportPath = args[++index];
            if (!options.exportPath) throw new Error('--export requires a CSV path');
        } else if (args[index] === '--no-export') {
            options.exportPath = null;
            options.auditPath = null;
        } else if (args[index] === '--summary') {
            options.auditPath = args[++index];
            if (!options.auditPath) throw new Error('--summary requires a CSV path');
        } else {
            throw new Error(`Unknown argument: ${args[index]}`);
        }
    }
    return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    runAudit(parseArguments(process.argv.slice(2))).catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
}
