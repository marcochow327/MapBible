window.MAPBIBLE_REFERENCE_FEEDS = Object.freeze({
    locations: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/gviz/tq?tqx=out:csv&gid=1825372662',
        syncUrl: 'https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/gviz/tq?tqx=out:json&gid=1825372662',
        syncFormat: 'gviz-json',
        snapshotPath: '/data/locations.csv',
        requiredHeaders: ['id', 'name', 'lat', 'lng']
    }),
    journeys: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1925847178&single=true&output=csv',
        snapshotPath: '/data/journeys.csv',
        requiredHeaders: ['name', 'locations']
    }),
    family: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1671657344&single=true&output=csv',
        snapshotPath: '/data/family.csv',
        requiredHeaders: ['Name', 'PersonID']
    })
});
