/**
 * Lazy Loading Utility - Code-split by mode
 * Only load mode-specific code when user enters that mode
 */

export const loadModeController = async (mode: string) => {
  switch (mode) {
    case 'map':
      const { MapModeController } = await import('../modes/MapModeController');
      return MapModeController;
    case 'journey':
      const { JourneyModeController } = await import('../modes/JourneyModeController');
      return JourneyModeController;
    case 'geo':
      const { GeoModeController } = await import('../modes/GeoModeController');
      return GeoModeController;
    case 'family':
      const { FamilyModeController } = await import('../modes/FamilyModeController');
      return FamilyModeController;
    case 'bible':
      const { BibleModeController } = await import('../modes/BibleModeController');
      return BibleModeController;
    default:
      const { MapModeController: MC } = await import('../modes/MapModeController');
      return MC;
  }
};
