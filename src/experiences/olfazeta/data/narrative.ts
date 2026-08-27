/** Editorial copy tied to each separation phase. */

export interface Caption {
  readonly phaseId: string;
  readonly index: string;
  readonly title: string;
  readonly body: string;
  readonly meta: readonly string[];
}

export const CAPTIONS: readonly Caption[] = [
  {
    phaseId: 'cap',
    index: '01 / CAP',
    title: 'The Cap',
    body: 'Hand-poured acrylic with a tortoiseshell depth that shifts with the light. It lifts first — the seal that keeps the extrait sealed in shadow.',
    meta: ['Acrylic', 'Glossy'],
  },
  {
    phaseId: 'collar',
    index: '02 / COLLAR',
    title: 'Copper Collar',
    body: 'A single machined ring of metallic copper. It catches the key light and throws a warm line down the length of the glass.',
    meta: ['Aluminium', 'Metallic'],
  },
  {
    phaseId: 'pump',
    index: '03 / MECHANISM',
    title: 'Spray Mechanism',
    body: 'The precision heart. It turns to reveal the pump, the stem and the dip-tube that draws the extrait upward with every press.',
    meta: ['Plastic', 'Gloss Black'],
  },
  {
    phaseId: 'neck',
    index: '04 / NECK',
    title: 'The Neck',
    body: 'A threaded screw neck in gloss-black glass — the quiet engineering that holds the whole architecture in tension.',
    meta: ['Glass', 'Screw Neck'],
  },
  {
    phaseId: 'body',
    index: '05 / BOTTLE',
    title: 'The Bottle',
    body: 'Seventy millilitres of extrait held in a tapered vessel of glossy black glass. The label carries the mark in gold.',
    meta: ['Glass', '70 ml'],
  },
];
