window.MAPBIBLE_REFERENCE_FEEDS = Object.freeze({
    locations: Object.freeze({
        url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?output=csv',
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
