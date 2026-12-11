(function exposeGeoCoordinateData(root) {
    const geometryTypes = new Set(['Polygon', 'MultiPolygon', 'LineString', 'MultiLineString']);
    const metadataFields = ['id', 'StartYear', 'EndYear', 'Name', 'nation', 'type', 'featureId'];

    function parseIndex(value, field, rowNumber) {
        if (!String(value ?? '').trim()) {
            throw new Error(`Geo coordinates row ${rowNumber} has an invalid ${field}.`);
        }
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed < 0) {
            throw new Error(`Geo coordinates row ${rowNumber} has an invalid ${field}.`);
        }
        return parsed;
    }

    function parsePosition(row, rowNumber) {
        const x = Number(row.x);
        const y = Number(row.y);
        if (!String(row.x ?? '').trim() || !String(row.y ?? '').trim()
            || !Number.isFinite(x) || x < -180 || x > 180
            || !Number.isFinite(y) || y < -90 || y > 90) {
            throw new Error(`Geo coordinates row ${rowNumber} has invalid longitude/latitude values.`);
        }
        return [x, y];
    }

    function contiguousValues(indexedValues, minimumLength, label) {
        const indexes = [...indexedValues.keys()].sort((left, right) => left - right);
        if (indexes.length === 0 || indexes.some((index, position) => index !== position)) {
            throw new Error(`${label} indexes must start at zero and be contiguous.`);
        }

        const values = indexes.map(index => indexedValues.get(index));
        if (values.length < minimumLength) {
            throw new Error(`${label} must contain at least ${minimumLength} points.`);
        }
        return values;
    }

    function assertClosedRings(featureId, rings) {
        for (const ring of rings) {
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) {
                throw new Error(`Feature "${featureId}" polygon rings must be closed.`);
            }
        }
    }

    function featurePropertiesFromReference(row, rowNumber) {
        const reference = String(row.Reference ?? '').trim();
        const lines = reference.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const sourceLine = lines.find(line => /^source:/i.test(line)) || lines[0];
        const source = sourceLine?.replace(/^source:\s*/i, '').trim();
        if (!source) {
            throw new Error(`Geo sheet row ${rowNumber} is missing a source in Reference.`);
        }

        const sourceUrl = lines.find(line => /^url:/i.test(line))?.replace(/^url:\s*/i, '').trim();
        const sourceReferences = lines
            .filter(line => /^(reference|verse):/i.test(line))
            .map(line => line.replace(/^(reference|verse):\s*/i, '').trim())
            .filter(Boolean);
        const inlineVerse = reference.match(/(?:^|\s)Verse:\s*(.+)$/i)?.[1]?.trim();
        if (inlineVerse && !sourceReferences.includes(inlineVerse)) sourceReferences.push(inlineVerse);

        return {
            source,
            confidence: 'Source information is provided in the Geo sheet; boundary accuracy has not been independently reviewed.',
            ...(sourceUrl ? { sourceUrl } : {}),
            ...(sourceReferences.length ? { sourceReferences } : {}),
        };
    }

    function buildGeometry(featureId, grouped) {
        const { geometryType, parts } = grouped;
        const minimumLength = ['Polygon', 'MultiPolygon'].includes(geometryType) ? 4 : 2;
        if (geometryType === 'Polygon') {
            if (parts.size !== 1 || !parts.has(0)) {
                throw new Error(`Feature "${featureId}" Polygon must use partIndex 0 only.`);
            }
            const rings = contiguousValues(parts.get(0), 1, `Feature "${featureId}" ring`);
            const coordinates = rings.map((points, ringIndex) =>
                contiguousValues(points, minimumLength, `Feature "${featureId}" ring ${ringIndex}`)
            );
            assertClosedRings(featureId, coordinates);
            return { type: geometryType, coordinates };
        }
        if (geometryType === 'MultiPolygon') {
            const polygons = contiguousValues(parts, 1, `Feature "${featureId}" part`)
                .map((rings, partIndex) =>
                    contiguousValues(rings, 1, `Feature "${featureId}" part ${partIndex}`)
                        .map((points, ringIndex) =>
                            contiguousValues(
                                points,
                                minimumLength,
                                `Feature "${featureId}" part ${partIndex} ring ${ringIndex}`
                            )
                        )
                );
            assertClosedRings(featureId, polygons.flat());
            return { type: geometryType, coordinates: polygons };
        }

        const lines = contiguousValues(parts, 1, `Feature "${featureId}" part`)
            .map((rings, partIndex) => {
                if (rings.size !== 1 || !rings.has(0)) {
                    throw new Error(`Feature "${featureId}" line part ${partIndex} must use ringIndex 0 only.`);
                }
                return contiguousValues(rings.get(0), minimumLength, `Feature "${featureId}" line`);
            });
        if (geometryType === 'LineString') {
            if (parts.size !== 1 || !parts.has(0)) {
                throw new Error(`Feature "${featureId}" LineString must use partIndex 0 only.`);
            }
            return { type: geometryType, coordinates: lines[0] };
        }
        return { type: geometryType, coordinates: lines };
    }

    function buildGeoJSONFromCsv(metadata, metadataRows, coordinateRows) {
        if (metadata?.type !== 'FeatureCollection' || !Array.isArray(metadata.features)) {
            throw new Error('Geo feature metadata must be a FeatureCollection.');
        }
        const metadataFeatures = new Map();
        for (const feature of metadata.features) {
            const featureId = String(feature?.id ?? '').trim();
            if (feature?.type !== 'Feature' || !featureId || !feature.properties || metadataFeatures.has(featureId)) {
                throw new Error('Geo feature metadata contains an invalid or duplicate feature ID.');
            }
            metadataFeatures.set(featureId, feature);
        }
        const coordinateFeatureIds = new Set(
            coordinateRows.map(row => String(row.featureId ?? '').trim()).filter(Boolean)
        );
        const sheetMetadata = new Map();
        const periods = new Map();
        for (const [index, row] of metadataRows.entries()) {
            const rowNumber = index + 2;
            const missing = metadataFields.filter(field => !String(row[field] ?? '').trim());
            if (missing.length > 0) {
                throw new Error(`Geo sheet row ${rowNumber} is missing: ${missing.join(', ')}`);
            }
            const featureId = String(row.featureId).trim();
            const id = Number(row.id);
            const startYear = Number(row.StartYear);
            const endYear = Number(row.EndYear);
            const name = String(row.Name).trim();
            const nation = String(row.nation).trim();
            const type = String(row.type).trim().toLowerCase();
            const description = String(row.Description ?? '').trim();
            if (!metadataFeatures.has(featureId) && !coordinateFeatureIds.has(featureId)) {
                throw new Error(`Geo sheet row ${rowNumber} references unknown featureId "${featureId}".`);
            }
            if (sheetMetadata.has(featureId)) {
                throw new Error(`Geo sheet featureId "${featureId}" is listed more than once.`);
            }
            if (!Number.isInteger(id) || id < 1) {
                throw new Error(`Geo sheet row ${rowNumber} has an invalid section id.`);
            }
            if (
                !Number.isInteger(startYear) || !Number.isInteger(endYear) ||
                startYear === 0 || endYear === 0 || endYear < startYear
            ) {
                throw new Error(`Geo sheet row ${rowNumber} has an invalid year range.`);
            }
            if (!['israel', 'enemy'].includes(type)) {
                throw new Error(`Geo sheet row ${rowNumber} type must be "israel" or "enemy".`);
            }

            const period = periods.get(id);
            if (period && (
                period.startYear !== startYear ||
                period.endYear !== endYear ||
                period.name !== name
            )) {
                throw new Error(`Geo sheet section ${id} has inconsistent period metadata.`);
            }
            periods.set(id, { startYear, endYear, name });
            sheetMetadata.set(featureId, {
                id,
                startYear,
                endYear,
                name,
                nation,
                type,
                description,
                feature: metadataFeatures.get(featureId) || {
                    type: 'Feature',
                    id: featureId,
                    properties: featurePropertiesFromReference(row, rowNumber),
                },
            });
        }

        const coordinateFeatures = new Map();
        for (const [index, row] of coordinateRows.entries()) {
            const rowNumber = index + 2;
            const featureId = String(row.featureId ?? '').trim();
            const geometryType = String(row.geometryType ?? '').trim();
            if (!featureId || !geometryTypes.has(geometryType)) {
                throw new Error(`Geo coordinates row ${rowNumber} has an invalid featureId or geometryType.`);
            }
            if (!sheetMetadata.has(featureId)) {
                throw new Error(`Geo coordinates row ${rowNumber} references unknown featureId "${featureId}".`);
            }

            const partIndex = parseIndex(row.partIndex, 'partIndex', rowNumber);
            const ringIndex = parseIndex(row.ringIndex, 'ringIndex', rowNumber);
            const pointIndex = parseIndex(row.pointIndex, 'pointIndex', rowNumber);
            const position = parsePosition(row, rowNumber);
            let feature = coordinateFeatures.get(featureId);
            if (!feature) {
                feature = { geometryType, parts: new Map() };
                coordinateFeatures.set(featureId, feature);
            } else if (feature.geometryType !== geometryType) {
                throw new Error(`Geo coordinates feature "${featureId}" has inconsistent geometryType values.`);
            }
            if (
                (geometryType === 'Polygon' && partIndex !== 0) ||
                (geometryType === 'LineString' && (partIndex !== 0 || ringIndex !== 0)) ||
                (geometryType === 'MultiLineString' && ringIndex !== 0)
            ) {
                throw new Error(`Geo coordinates feature "${featureId}" has invalid part/ring indexes.`);
            }

            if (!feature.parts.has(partIndex)) feature.parts.set(partIndex, new Map());
            const rings = feature.parts.get(partIndex);
            if (!rings.has(ringIndex)) rings.set(ringIndex, new Map());
            const points = rings.get(ringIndex);
            if (points.has(pointIndex)) {
                throw new Error(`Geo coordinates feature "${featureId}" repeats point ${pointIndex}.`);
            }
            points.set(pointIndex, position);
        }

        for (const featureId of sheetMetadata.keys()) {
            if (!coordinateFeatures.has(featureId)) {
                throw new Error(`GeoCoordinates is missing featureId "${featureId}".`);
            }
        }

        return {
            type: 'FeatureCollection',
            name: metadata.name,
            features: [...sheetMetadata.entries()].map(([featureId, row]) => {
                const feature = row.feature;
                return {
                    ...feature,
                    geometry: buildGeometry(featureId, coordinateFeatures.get(featureId)),
                    properties: {
                        ...feature.properties,
                        periodId: String(row.id),
                        periodOrder: row.id - 1,
                        period: row.name,
                        startYear: row.startYear,
                        endYear: row.endYear,
                        name: row.nation,
                        type: row.type,
                        ...(row.description
                            ? { Description: row.description }
                            : {}),
                    },
                };
            }),
        };
    }

    root.MapBibleGeoCoordinateData = Object.freeze({ buildGeoJSONFromCsv });
})(globalThis);
