// Lazy loading utility for mode-specific code
const modeLoaders = {
  'map': () => import('./modes/MapModeController.js').then(m => m.MapModeController),
  'journey': () => import('./modes/JourneyModeController.js').then(m => m.JourneyModeController),
  'geo': () => import('./modes/GeoModeController.js').then(m => m.GeoModeController),
  'family': () => import('./modes/FamilyModeController.js').then(m => m.FamilyModeController),
  'bible': () => import('./modes/BibleModeController.js').then(m => m.BibleModeController),
};

// Lazy load mode controller
async function loadModeController(mode) {
  const loader = modeLoaders[mode];
  if (!loader) {
    console.warn(`No loader for mode: ${mode}`);
    return null;
  }
  return loader();
}

// Export for use in main.js
window.modeLoaders = modeLoaders;
window.loadModeController = loadModeController;
