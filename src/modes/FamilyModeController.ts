/**
 * FamilyModeController - Handles the Family Tree / Ancestor Mode logic
 * Extracted from main.js to enable modularization and testability
 */
export interface FamilyModeConfig {
  showSearch: boolean;
  showTimeline: boolean;
  showMap: boolean;
  bodyClass: string;
}

export const defaultFamilyConfig: FamilyModeConfig = {
  showSearch: true,
  showTimeline: false,
  showMap: false,
  bodyClass: '',
};

export interface FamilyState {
  map: any;
  familyTree: any;
  bibleFamilyTree: any;
  currentPersonID: number;
}

export class FamilyModeController {
  private config: FamilyModeConfig;
  private familyState: FamilyState;

  constructor(config: FamilyModeConfig = defaultFamilyConfig) {
    this.config = config;
    this.familyState = {
      map: null,
      familyTree: null,
      bibleFamilyTree: [],
      currentPersonID: 1,
    };
  }

  // Initialize family state
  initFamily(map: any, bibleFamilyTree: any[]) {
    this.familyState.map = map;
    this.familyState.bibleFamilyTree = bibleFamilyTree;
  }

  // Get mode configuration
  getConfig(): FamilyModeConfig {
    return this.config;
  }

  // Set current person ID
  setCurrentPersonID(id: number) {
    this.familyState.currentPersonID = id;
  }

  // Get current person ID
  getCurrentPersonID(): number {
    return this.familyState.currentPersonID;
  }

  // Add family member to tree
  addFamilyMember(member: any) {
    this.familyState.familyTree = member;
  }

  // Get family tree
  getFamilyTree(): any {
    return this.familyState.familyTree;
  }

  // Get bible family tree
  getBibleFamilyTree(): any[] {
    return this.familyState.bibleFamilyTree;
  }
}

export { FamilyModeConfig, FamilyState }
