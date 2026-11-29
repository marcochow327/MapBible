// MapBible Main Entry Point - TypeScript Version
// Imports and initializes the map application

// Core utilities and modules
import './utils.js';
import './bible.js';
import './Geo.js';
import './journey.js';
import './family.js';
import './config.ts';

// Initialize the application when the DOM is ready
document.addEventListener("DOMContentLoaded", () => {
    // Import and initialize main module
    import('./main.js').then((mainModule) => {
        // mainModule is the default export from main.js
        // The main.js sets up global variables and functions
        console.log('MapBible application initialized');
    }).catch((err) => {
        console.error('Failed to initialize main module:', err);
    });
});

// Export main initialization function for testing
export {};
