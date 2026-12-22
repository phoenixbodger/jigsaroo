// Jigsaroo game catalog.
//
// Adding a new game is just a matter of adding another entry to GAMES:
// give it an id, name, tagline, icon, accent color, and a `fields` array
// describing which setup options its setup page should offer.

export const GAME_IDS = {
  classic: 'classic',
  special: 'special',
}

export const GAMES = [
  {
    id: GAME_IDS.classic,
    name: 'Classic Jigsaw',
    tagline: 'Timeless puzzle fun with classic interlocking pieces.',
    icon: '🧩',
    accent: '#e8542e',
    // The classic is defined by its timeless interlocking shape — it always
    // stays Regular and ignores the global piece-shape preference.
    fixedShape: 'Regular',
    fields: [
      {
        key: 'pieces',
        label: '# of Pieces',
        options: [20, 50, 100],
        allowCustom: true,
        defaultCustom: 75,
        custom: { min: 4, max: 10000, step: 1 },
        unit: 'pieces',
      },
      {
        key: 'rotate',
        label: 'Rotation',
        type: 'toggle',
        default: true,
        hint: 'Allow pieces to be rotated.',
      },
      {
        key: 'timer',
        label: 'Timer (min)',
        options: [5, 10, 20],
        allowCustom: true,
        defaultCustom: 15,
        custom: { min: 1, max: 999, step: 1 },
        unit: 'min',
      },
      {
        key: 'image',
        label: 'Image',
        type: 'image',
      },
    ],
  },
  {
    id: GAME_IDS.special,
    name: 'Special Pieces',
    tagline: 'Unconventional pieces — rectangle or wildly irregular shapes.',
    icon: '✦',
    accent: '#8b5cf6',
    fields: [
      {
        key: 'pieces',
        label: '# of Pieces',
        options: [20, 50, 100],
        allowCustom: true,
        defaultCustom: 75,
        custom: { min: 4, max: 10000, step: 1 },
        unit: 'pieces',
      },
      {
        key: 'rotate',
        label: 'Rotation',
        type: 'toggle',
        default: true,
        hint: 'Allow pieces to be rotated.',
      },
      {
        key: 'shape',
        label: 'Shape of Pieces',
        options: ['Rectangle', 'Irregular'],
        allowCustom: false,
        defaultCustom: '',
      },
      {
        key: 'timer',
        label: 'Timer (min)',
        options: [5, 10, 20],
        allowCustom: true,
        defaultCustom: 15,
        custom: { min: 1, max: 999, step: 1 },
        unit: 'min',
      },
      {
        key: 'image',
        label: 'Image',
        type: 'image',
      },
    ],
  },
]

export function getGameById(id) {
  return GAMES.find((game) => game.id === id) ?? null
}