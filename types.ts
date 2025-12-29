
export type BondType = 'single' | 'double' | 'triple' | 'aromatic';

export interface Atom {
  id: string;
  element: string;
  x?: number;
  y?: number;
}

export interface Bond {
  source: string;
  target: string;
  type: BondType;
}

export interface ChemicalProperty {
  name: string;
  value: string | number;
  unit?: string;
  reliability: number; // 0 to 1
}

export interface Molecule {
  name: string;
  formula: string;
  atoms: Atom[];
  bonds: Bond[];
  description?: string;
  score?: number; 
  properties?: ChemicalProperty[];
  stability?: 'stable' | 'volatile' | 'highly-reactive' | 'theoretical';
  warnings?: string[];
}

export interface DiscoveryTask {
  goal: string;
  status: 'idle' | 'searching' | 'analyzing' | 'found';
  iterations: number;
  bestMolecule?: Molecule;
}

export enum GameMode {
  DISCOVERY = 'DISCOVERY',
  EQUATION_BALANCE = 'EQUATION_BALANCE',
  FREE_BUILD = 'FREE_BUILD',
  SKETCH = 'SKETCH'
}

export type EditTool = 'SELECT' | 'ATOM' | 'BOND' | 'ERASE';
