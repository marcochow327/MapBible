window.MAPBIBLE_REFERENCE_FEEDS = Object.freeze({
    script: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1737040092&single=true&output=csv',
        snapshotPath: '/data/script.csv',
        requiredHeaders: [
            'schema_version', 'battle_id', 'battle_name', 'row_type', 'key', 'step', 'trigger',
            'speaker', 'role', 'focus_target', 'title', 'text', 'choice_a', 'choice_b',
            'choice_c', 'choice_d', 'consequence_a', 'consequence_b', 'consequence_c',
            'consequence_d', 'reference'
        ]
    }),
    map: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1894431841&single=true&output=csv',
        snapshotPath: '/data/map.csv',
        requiredHeaders: [
            'schema_version', 'battle_id', 'map_id', 'row_type', 'key', 'value', 'x', 'y',
            'terrain_type', 'label', 'asset_url'
        ]
    }),
    faq: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=357936782&single=true&output=csv',
        snapshotPath: '/data/faq.csv',
        requiredHeaders: ['created_at', 'question', 'keywords', 'answer', 'model'],
        allowEmpty: true
    }),
    locations: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/export?format=csv&gid=1825372662',
        syncUrl: 'https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/export?format=csv&gid=1825372662',
        snapshotPath: '/data/locations.csv',
        requiredHeaders: ['id', 'name', 'lat', 'lng', 'verse_confirm', 'verse_exclusion']
    }),
    journeys: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1925847178&single=true&output=csv',
        snapshotPath: '/data/journeys.csv',
        requiredHeaders: ['name', 'locations']
    }),
    family: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1671657344&single=true&output=csv',
        snapshotPath: '/data/family.csv',
        requiredHeaders: ['Name', 'PersonID', 'Main_Matthew', 'SourceView', 'Biography']
    }),
    geo: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1958212770&single=true&output=csv',
        snapshotPath: '/data/geo.csv',
        requiredHeaders: [
            'id',
            'StartYear',
            'EndYear',
            'Name',
            'nation',
            'type',
            'featureId',
            'Description',
            'Reference'
        ]
    }),
    geoCoordinates: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1377382038&single=true&output=csv',
        snapshotPath: '/data/geo-coordinates.csv',
        requiredHeaders: ['featureId', 'geometryType', 'partIndex', 'ringIndex', 'pointIndex', 'x', 'y'],
        allowEmpty: true
    }),
    bible: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/gviz/tq?tqx=out:csv&gid=1533549894',
        snapshotPath: '/data/bible.csv',
        requiredHeaders: [
            'books',
            'CNname',
            'BookSummary',
            'Background',
            'Outline',
            'KeyThemes',
            'Author',
            'DateWritten',
            'Audience',
            'Source',
            ...Array.from({ length: 150 }, (_, index) => `Chapter ${index + 1}`)
        ]
    })
});
