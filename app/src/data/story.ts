export interface CharacterDef {
  id: 'marcus' | 'elena' | 'victor';
  name: string;
  role: string;
  bio: string;
  color: number;
  /** where they stand in the world */
  x: number;
  z: number;
}

export const CHARACTERS: CharacterDef[] = [
  { id: 'marcus', name: 'Marcus Reed', role: 'Mechanic', bio: 'Runs a garage on Neon Avenue. Fixes cars, knows everyone, trusts few. Gave you your first job in the city.', color: 0xffc46b, x: -30, z: 100 },
  { id: 'elena', name: 'Elena Cross', role: 'Investigative journalist', bio: 'Writes about the people who would rather she didn\'t. Has been following the Hale story for two years.', color: 0x18e0ff, x: 96, z: 120 },
  { id: 'victor', name: 'Victor Hale', role: 'Corporate executive', bio: 'Chairman of Hale Holdings. Owns half the skyline and most of the people in it.', color: 0x9b6bff, x: 0, z: -120 },
];

export interface EndingDef {
  id: string;
  title: string;
  subtitle: string;
  text: string;
}

export const ENDINGS: Record<string, EndingDef> = {
  dawn: {
    id: 'dawn',
    title: 'NEW DAWN',
    subtitle: 'The city breathes again.',
    text: 'The ledgers run on every front page by morning. Hale Holdings loses its grip block by block, and the people who kept the lights on are finally the ones telling the story. You stay — not as a hero, but as someone who refused to look away.',
  },
  power: {
    id: 'power',
    title: 'CITY OF POWER',
    subtitle: 'The city listens now.',
    text: 'The evidence never reaches a printing press. Instead it reaches a desk — yours. Hale\'s network changes hands quietly over a single week, and the skyline keeps its lights. You won the city. Some nights you wonder what it cost.',
  },
  quiet: {
    id: 'quiet',
    title: 'THE QUIET EXIT',
    subtitle: 'Somewhere the signal does not reach.',
    text: 'You leave before the last headline. The files are ash, the phone is off, and the road out of Neon District is empty at four in the morning. It is not the ending the city wanted. It is the one you chose.',
  },
};

/** Decide the ending from story flags and relationships. */
export function resolveEnding(flags: Record<string, string | number | boolean>, rel: { marcus: number; elena: number; victor: number }): EndingDef {
  const explicit = flags['ending'];
  if (explicit === 'dawn' || explicit === 'power' || explicit === 'quiet') return ENDINGS[explicit];
  const score = { dawn: rel.elena, power: rel.victor + (flags['deal'] === 'signed' ? 2 : 0), quiet: rel.marcus };
  const best = (Object.keys(score) as (keyof typeof score)[]).sort((a, b) => score[b] - score[a])[0];
  return ENDINGS[best];
}

export const JOURNAL_NOTES: Record<string, string> = {
  shard: 'The data shard from the parcel holds a corporate ledger. Transfers route through Hale Holdings.',
  deal: 'Victor Hale offered a partnership. Everything after this depends on what I do with it.',
  evidence: 'The original files are enough to bring Hale Holdings down — or to take it over.',
  ending: 'The last decision: expose, take over, or leave.',
};
