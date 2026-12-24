export type Speaker = 'marcus' | 'elena' | 'victor' | 'system' | 'you';

export interface DialogueLine {
  speaker: Speaker;
  text: string;
}

export interface ObjectiveDef {
  text: string;
  x: number;
  z: number;
  radius?: number;
  requireVehicle?: boolean;
  timeLimit?: number;
}

export interface ChoiceOption {
  label: string;
  flag: string;
  value: string;
  rel?: Partial<{ marcus: number; elena: number; victor: number }>;
  reply?: string;
}

export interface MissionDef {
  id: string;
  chapter: number;
  index: number;
  title: string;
  giver: Speaker;
  briefing: string;
  objectives: ObjectiveDef[];
  intro: DialogueLine[];
  outro: DialogueLine[];
  reward: { money: number; xp: number };
  choice?: { prompt: string; options: ChoiceOption[] };
}

const L = (speaker: Speaker, text: string): DialogueLine => ({ speaker, text });

export const CHAPTERS = [
  'Chapter 1 — A New Beginning',
  'Chapter 2 — Beneath the Lights',
  'Chapter 3 — The Corporate Shadow',
  'Chapter 4 — City in Conflict',
  'Chapter 5 — The Last Signal',
];

export const MISSIONS: MissionDef[] = [
  // ---------------------------------------------------------------- CHAPTER 1
  {
    id: 'm01', chapter: 1, index: 1, title: 'First Day', giver: 'marcus',
    briefing: 'Find Marcus Reed at his garage on Neon Avenue.',
    objectives: [
      { text: 'Drive to Marcus Reed\'s garage', x: -30, z: 100, radius: 6 },
      { text: 'Talk to Marcus', x: -30, z: 100, radius: 3 },
    ],
    intro: [L('marcus', 'You must be the new face. Name\'s Marcus — I fix what this city breaks.'), L('marcus', 'Get yourself a set of wheels and this place gets a lot smaller.')],
    outro: [L('marcus', 'Not bad. Stick close — I\'ve got work for someone who shows up on time.')],
    reward: { money: 120, xp: 60 },
  },
  {
    id: 'm02', chapter: 1, index: 2, title: 'A Place to Stay', giver: 'marcus',
    briefing: 'Check the apartment Marcus lined up for you on Neon Avenue.',
    objectives: [{ text: 'Reach the apartment block', x: 30, z: 150, radius: 6 }],
    intro: [L('marcus', 'Place on Neon Avenue. Rent is cheap because the neighbours are loud.')],
    outro: [L('system', 'Apartment unlocked. You can rest here to pass the time.')],
    reward: { money: 150, xp: 50 },
  },
  {
    id: 'm03', chapter: 1, index: 3, title: 'The First Delivery', giver: 'marcus',
    briefing: 'Pick up a sealed parcel at the Arcade and take it to Central City. Take a car.',
    objectives: [
      { text: 'Collect the parcel at The Arcade', x: 12, z: 132, radius: 5 },
      { text: 'Drive the parcel to Central City', x: 0, z: -110, radius: 7, requireVehicle: true },
    ],
    intro: [L('marcus', 'Easy money: parcel at the Arcade, drop it in Central. Don\'t open it.')],
    outro: [L('marcus', 'Clean. The client pays well when nobody asks questions.')],
    reward: { money: 220, xp: 90 },
  },
  {
    id: 'm04', chapter: 1, index: 4, title: 'Unexpected Trouble', giver: 'marcus',
    briefing: 'Someone is following you. Lose them and reach the Industrial Zone.',
    objectives: [{ text: 'Reach the Industrial Zone before the tail catches you', x: -180, z: 110, radius: 8, timeLimit: 70 }],
    intro: [L('marcus', 'Black sedan behind you. Lose it — head for the Industrial Zone and don\'t stop.')],
    outro: [L('marcus', 'You\'re clear. Whoever they were, they knew the parcel was moving.')],
    reward: { money: 260, xp: 110 },
  },
  {
    id: 'm05', chapter: 1, index: 5, title: 'A Strange Package', giver: 'marcus',
    briefing: 'The parcel is humming. Take it to Elena Cross at the University Quarter.',
    objectives: [{ text: 'Deliver the parcel to Elena Cross', x: 96, z: 120, radius: 5 }],
    intro: [L('elena', 'So you\'re Marcus\'s runner. That package is a piece of something much larger.'), L('elena', 'I\'m Elena Cross. I write about people who would rather I didn\'t.')],
    outro: [L('elena', 'Inside: a data shard with a corporate ledger. This is bigger than a delivery.')],
    reward: { money: 300, xp: 140 },
    choice: {
      prompt: 'Elena asks if you want to see what is on the shard.',
      options: [
        { label: 'Look at the ledger with Elena', flag: 'shard', value: 'seen', rel: { elena: 2 }, reply: 'Elena nods. "Then you\'re in this now."' },
        { label: 'Hand it over and walk away', flag: 'shard', value: 'sealed', rel: { elena: -1 }, reply: 'Elena studies you for a moment, then pockets the shard.' },
      ],
    },
  },
  // ---------------------------------------------------------------- CHAPTER 2
  {
    id: 'm06', chapter: 2, index: 6, title: 'Backroom Meeting', giver: 'elena',
    briefing: 'Meet Elena\'s contact in a back room in Old Town.',
    objectives: [
      { text: 'Go to the back room in Old Town', x: -100, z: -130, radius: 6 },
      { text: 'Talk to the contact', x: -100, z: -130, radius: 3 },
    ],
    intro: [L('elena', 'Old Town, the arcade with the broken clock. Ask for the archivist.')],
    outro: [L('system', 'The archivist gives you a name: Hale.')],
    reward: { money: 280, xp: 120 },
  },
  {
    id: 'm07', chapter: 2, index: 7, title: 'Missing Records', giver: 'elena',
    briefing: 'Three record boxes were pulled from the city archive. Collect them from the Financial District.',
    objectives: [
      { text: 'Collect record box one', x: 84, z: -140, radius: 4 },
      { text: 'Collect record box two', x: 108, z: -104, radius: 4 },
      { text: 'Collect record box three', x: 96, z: -150, radius: 4 },
    ],
    intro: [L('elena', 'Three boxes, three locations. Someone tried to bury them. Bring them back to me.')],
    outro: [L('elena', 'Same signature on every transfer. Victor Hale\'s office.')],
    reward: { money: 320, xp: 150 },
  },
  {
    id: 'm08', chapter: 2, index: 8, title: 'The Informant', giver: 'elena',
    briefing: 'An informant is waiting at the Waterfront. Find out what they know about Hale.',
    objectives: [{ text: 'Meet the informant at the Waterfront', x: -190, z: -120, radius: 5 }],
    intro: [L('elena', 'Waterfront, by the cranes. Come alone, and don\'t bring the parcel.')],
    outro: [L('system', 'The informant names a warehouse in the Industrial Zone.')],
    reward: { money: 300, xp: 140 },
  },
  {
    id: 'm09', chapter: 2, index: 9, title: 'Hidden Connections', giver: 'elena',
    briefing: 'Follow the paper trail across three districts.',
    objectives: [
      { text: 'Check the drop point in Old Town', x: -90, z: -110, radius: 5 },
      { text: 'Check the drop point in Central City', x: 20, z: -130, radius: 5 },
      { text: 'Check the drop point in the Financial District', x: 96, z: -120, radius: 5 },
    ],
    intro: [L('elena', 'Three drop points, one route. Every one of them belongs to Hale.')],
    outro: [L('elena', 'It\'s a web. And we just found the centre.')],
    reward: { money: 360, xp: 170 },
  },
  {
    id: 'm10', chapter: 2, index: 10, title: 'A Dangerous Discovery', giver: 'elena',
    briefing: 'You were seen. Get out of Central City and reach the University Quarter.',
    objectives: [{ text: 'Escape to the University Quarter', x: 96, z: 120, radius: 8, timeLimit: 60 }],
    intro: [L('elena', 'They know someone has been asking. Run.')],
    outro: [L('elena', 'That was too close. They\'ll be watching you now.')],
    reward: { money: 380, xp: 180 },
  },
  // ---------------------------------------------------------------- CHAPTER 3
  {
    id: 'm11', chapter: 3, index: 11, title: 'The Invitation', giver: 'victor',
    briefing: 'Victor Hale has invited you to Hale Tower in Central City.',
    objectives: [{ text: 'Enter Hale Tower', x: 0, z: -120, radius: 6 }],
    intro: [L('victor', 'I hear you\'ve been busy. Let\'s talk about what this city owes you.'), L('victor', 'Hale Tower. Don\'t be late.')],
    outro: [L('victor', 'Work for me and the city opens. Refuse and it closes. Simple.')],
    reward: { money: 500, xp: 220 },
  },
  {
    id: 'm12', chapter: 3, index: 12, title: 'Corporate Secrets', giver: 'victor',
    briefing: 'Hale wants a file retrieved from his own offices. Quietly.',
    objectives: [
      { text: 'Retrieve the file from the annex', x: 110, z: -130, radius: 5 },
      { text: 'Bring the file to Hale Tower', x: 0, z: -120, radius: 5 },
    ],
    intro: [L('victor', 'The annex on the east side. A file with my name on it. Bring it here.')],
    outro: [L('victor', 'Good. You\'re worth more than the people I usually hire.')],
    reward: { money: 520, xp: 240 },
  },
  {
    id: 'm13', chapter: 3, index: 13, title: 'The Witness', giver: 'elena',
    briefing: 'A witness is hiding in the Suburbs. Find them before Hale does.',
    objectives: [{ text: 'Find the witness in the Suburbs', x: 190, z: 120, radius: 6 }],
    intro: [L('elena', 'A witness. Suburbs, the green at the end of the road. Hale\'s people are close.')],
    outro: [L('system', 'The witness gives you a recording: a meeting, a signature, a plan.')],
    reward: { money: 480, xp: 230 },
  },
  {
    id: 'm14', chapter: 3, index: 14, title: 'The Deal', giver: 'victor',
    briefing: 'Hale offers you a partnership. Meet him in Central City.',
    objectives: [{ text: 'Meet Hale in Central City', x: 0, z: -110, radius: 6 }],
    intro: [L('victor', 'A share of everything, and you stop asking questions. Think about it.')],
    outro: [L('victor', 'Whatever you choose, remember who made the offer.')],
    reward: { money: 600, xp: 260 },
    choice: {
      prompt: 'Hale holds out a contract.',
      options: [
        { label: 'Sign the contract', flag: 'deal', value: 'signed', rel: { victor: 3, elena: -2 }, reply: 'Hale smiles. "Welcome to the city that matters."' },
        { label: 'Refuse the offer', flag: 'deal', value: 'refused', rel: { victor: -2, elena: 2 }, reply: 'Hale\'s smile doesn\'t move. "Your loss. For now."' },
      ],
    },
  },
  {
    id: 'm15', chapter: 3, index: 15, title: 'The Truth', giver: 'elena',
    briefing: 'Cross-check the recording against the ledgers in two places.',
    objectives: [
      { text: 'Check the ledger at the Mint Exchange', x: 100, z: -120, radius: 5 },
      { text: 'Check the ledger at the Harbour office', x: -190, z: -130, radius: 5 },
    ],
    intro: [L('elena', 'Two ledgers, one truth. After tonight there\'s no going back.')],
    outro: [L('elena', 'It\'s all here. Hale has been buying the city piece by piece.')],
    reward: { money: 560, xp: 270 },
  },
  // ---------------------------------------------------------------- CHAPTER 4
  {
    id: 'm16', chapter: 4, index: 16, title: 'Broken Trust', giver: 'marcus',
    briefing: 'Marcus wants answers. Meet him at the garage.',
    objectives: [{ text: 'Talk to Marcus at the garage', x: -30, z: 100, radius: 4 }],
    intro: [L('marcus', 'You\'ve been working for Hale. In my garage. After everything.')],
    outro: [L('marcus', 'Just tell me one thing: when it falls apart, whose side are you on?')],
    reward: { money: 400, xp: 220 },
    choice: {
      prompt: 'Marcus waits.',
      options: [
        { label: 'Tell him the truth', flag: 'marcus_trust', value: 'truth', rel: { marcus: 3 }, reply: 'Marcus exhales. "Alright. Then we do this properly."' },
        { label: 'Keep him out of it', flag: 'marcus_trust', value: 'guarded', rel: { marcus: -1 }, reply: 'Marcus looks away. "Fine. Keep your secrets."' },
      ],
    },
  },
  {
    id: 'm17', chapter: 4, index: 17, title: 'Citywide Consequences', giver: 'elena',
    briefing: 'The story is breaking. Check the three flashpoints across the city.',
    objectives: [
      { text: 'Check the crowd in Neon Avenue', x: 0, z: 120, radius: 6 },
      { text: 'Check the protest in Central City', x: 0, z: -120, radius: 6 },
      { text: 'Check the blockade in the Industrial Zone', x: -190, z: 120, radius: 6 },
    ],
    intro: [L('elena', 'It\'s out. Three flashpoints — go, look, and tell me what you see.')],
    outro: [L('elena', 'The city is awake. Whatever happens next, it starts tonight.')],
    reward: { money: 600, xp: 300 },
  },
  {
    id: 'm18', chapter: 4, index: 18, title: 'The Final Evidence', giver: 'elena',
    briefing: 'The original files are in a warehouse in the Industrial Zone.',
    objectives: [
      { text: 'Reach the warehouse', x: -170, z: 140, radius: 6 },
      { text: 'Take the evidence', x: -200, z: 150, radius: 5 },
    ],
    intro: [L('elena', 'Warehouse nine. The original files are there — and so is every reason Hale wants them gone.')],
    outro: [L('elena', 'This is it. Enough to bring the whole thing down.')],
    reward: { money: 650, xp: 320 },
  },
  {
    id: 'm19', chapter: 4, index: 19, title: 'Crossroads', giver: 'elena',
    briefing: 'Everyone wants the evidence. Decide who gets it.',
    objectives: [{ text: 'Meet Elena at the University Quarter', x: 96, z: 120, radius: 5 }],
    intro: [L('elena', 'Hale knows. So — what do we do with it?')],
    outro: [L('elena', 'Then that\'s what we do.')],
    reward: { money: 700, xp: 340 },
    choice: {
      prompt: 'What happens to the evidence?',
      options: [
        { label: 'Publish everything with Elena', flag: 'evidence', value: 'publish', rel: { elena: 3, victor: -3 }, reply: 'Elena smiles for the first time. "Tomorrow, the city reads."' },
        { label: 'Use it to take over Hale\'s network', flag: 'evidence', value: 'leverage', rel: { victor: 1, elena: -2 }, reply: 'You tuck the files away. Power is a language Hale understands.' },
        { label: 'Destroy it and disappear', flag: 'evidence', value: 'burn', rel: { elena: -2 }, reply: 'Elena watches the files burn. "You\'re really leaving?"' },
      ],
    },
  },
  {
    id: 'm20', chapter: 4, index: 20, title: 'No Turning Back', giver: 'elena',
    briefing: 'Hale\'s people are moving. Get to the Waterfront before they do.',
    objectives: [{ text: 'Reach the Waterfront docks', x: -190, z: -140, radius: 8, timeLimit: 75 }],
    intro: [L('elena', 'They\'re moving on the docks. Go — now.')],
    outro: [L('elena', 'You made it. One last thing left to do.')],
    reward: { money: 720, xp: 360 },
  },
  // ---------------------------------------------------------------- CHAPTER 5
  {
    id: 'm21', chapter: 5, index: 21, title: 'The Last Signal', giver: 'elena',
    briefing: 'A signal is coming from the Airport District. Find out who is sending it.',
    objectives: [
      { text: 'Go to Terminal One', x: 190, z: -120, radius: 6 },
      { text: 'Trace the signal', x: 205, z: -135, radius: 5 },
    ],
    intro: [L('elena', 'Terminal One. Someone there wants to talk to you.')],
    outro: [L('system', 'The signal resolves into a voice you recognise. Hale.')],
    reward: { money: 800, xp: 380 },
  },
  {
    id: 'm22', chapter: 5, index: 22, title: 'The Final Decision', giver: 'victor',
    briefing: 'Hale is waiting in Central City. This is the last conversation.',
    objectives: [{ text: 'Meet Hale at Hale Tower', x: 0, z: -120, radius: 6 }],
    intro: [L('victor', 'So. You have the city in your hands. What do you do with it?')],
    outro: [L('victor', 'Then we\'re done. Whatever happens, it happens now.')],
    reward: { money: 1000, xp: 450 },
    choice: {
      prompt: 'Choose what comes next.',
      options: [
        { label: 'Expose the corruption and rebuild the city', flag: 'ending', value: 'dawn', rel: { elena: 3 }, reply: 'You call Elena. "Publish it. All of it."' },
        { label: 'Take Hale\'s place at the centre of power', flag: 'ending', value: 'power', rel: { victor: 3 }, reply: 'You sit in the chair. The city listens.' },
        { label: 'Leave the city and build a quiet life', flag: 'ending', value: 'quiet', rel: { marcus: 1 }, reply: 'You turn off the phone, get in the car, and drive.' },
      ],
    },
  },
  {
    id: 'm23', chapter: 5, index: 23, title: 'A New Dawn', giver: 'system',
    briefing: 'See how your choices changed the city. Return to Neon Avenue.',
    objectives: [{ text: 'Return to Neon Avenue', x: 0, z: 120, radius: 8 }],
    intro: [L('system', 'The city is quiet for the first time in weeks.')],
    outro: [L('system', 'The city never sleeps. But tonight, it breathes.')],
    reward: { money: 1500, xp: 600 },
  },
];

export const SIDE_MISSIONS: MissionDef[] = [
  {
    id: 's_taxi', chapter: 0, index: 0, title: 'Taxi Shift', giver: 'system',
    briefing: 'Pick up a fare and drive them across town.',
    objectives: [
      { text: 'Pick up the fare', x: 0, z: 60, radius: 6, requireVehicle: true },
      { text: 'Drop the fare at Central City', x: 0, z: -120, radius: 7, requireVehicle: true },
    ],
    intro: [L('system', 'A fare is waiting. They are late and they will tell you about it.')],
    outro: [L('system', 'Fare paid. The city keeps moving.')],
    reward: { money: 180, xp: 60 },
  },
  {
    id: 's_delivery', chapter: 0, index: 0, title: 'Hot Delivery', giver: 'system',
    briefing: 'Move a package across the river before it cools.',
    objectives: [
      { text: 'Collect the package in Old Town', x: -96, z: -120, radius: 5 },
      { text: 'Deliver it to the Waterfront', x: -190, z: -120, radius: 6 },
    ],
    intro: [L('system', 'Old Town to the Waterfront. Keep it moving.')],
    outro: [L('system', 'Delivered. Cash in hand.')],
    reward: { money: 160, xp: 55 },
  },
  {
    id: 's_cruise', chapter: 0, index: 0, title: 'Night Cruise', giver: 'system',
    briefing: 'A long drive through the hills. No clock, no client.',
    objectives: [{ text: 'Reach the hill overlook', x: -96, z: 170, radius: 8, requireVehicle: true }],
    intro: [L('system', 'The hills at night. Go take the long way.')],
    outro: [L('system', 'You stopped thinking for a while. That was the point.')],
    reward: { money: 120, xp: 70 },
  },
];

export const ALL_MISSIONS: MissionDef[] = [...MISSIONS, ...SIDE_MISSIONS];

export function missionById(id: string): MissionDef | undefined {
  return ALL_MISSIONS.find((m) => m.id === id);
}

export function nextMainMission(completed: string[]): MissionDef | undefined {
  return MISSIONS.find((m) => !completed.includes(m.id));
}
