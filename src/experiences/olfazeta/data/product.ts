/**
 * Product source of truth. Text, specs and the component list all read from
 * here so the UI and the 3D scene never drift apart.
 */

export interface ProductPart {
  readonly id: PartId;
  readonly index: string;
  readonly name: string;
  readonly material: string;
  readonly finish: string;
}

export type PartId = 'cap' | 'collar' | 'pump' | 'neck' | 'body';

export const PRODUCT = {
  brand: 'olfazeta',
  line: 'Extrait De Parfum',
  volume: '70 ml',
  volumeImperial: '2.30 fl.oz.',
} as const;

export const PRODUCT_PARTS: readonly ProductPart[] = [
  { id: 'cap', index: '01', name: 'The Cap', material: 'Acrylic', finish: 'Tortoiseshell' },
  { id: 'collar', index: '02', name: 'Copper Collar', material: 'Aluminium', finish: 'Metallic' },
  { id: 'pump', index: '03', name: 'Spray Mechanism', material: 'Plastic', finish: 'Gloss Black' },
  { id: 'neck', index: '04', name: 'The Neck', material: 'Glass', finish: 'Gloss Black' },
  { id: 'body', index: '05', name: 'The Bottle', material: 'Glass', finish: 'Gloss Black' },
];

export const PRODUCT_SPECS: readonly { label: string; value: string }[] = [
  { label: 'Capacity', value: '70 ml' },
  { label: 'Height', value: '178 mm' },
  { label: 'Width', value: '74 mm' },
  { label: 'Depth', value: '50 mm' },
  { label: 'Cap Ø', value: '60 mm' },
  { label: 'Base Ø', value: '45 mm' },
  { label: 'Weight', value: '≈ 430 g' },
  { label: 'Neck', value: 'Screw' },
];
