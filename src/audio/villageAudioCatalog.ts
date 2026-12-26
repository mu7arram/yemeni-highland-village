export type AmbientLoopId = 'mountain-wind' | 'night-crickets';

export type AmbientCallId =
  | 'rooster'
  | 'cow'
  | 'donkey'
  | 'goat'
  | 'sheep'
  | 'chickens'
  | 'daytime-birds'
  | 'dove';

export type CueSoundId =
  | 'water-gathered'
  | 'stone-gathered'
  | 'harvest'
  | 'site-placed'
  | 'building-work'
  | 'building-completed'
  | 'family-arrival'
  | 'good-dawn'
  | 'shortage-at-dawn';

export type VillageAudioId = AmbientLoopId | AmbientCallId | CueSoundId;

export type VillageAudioCategory = 'ambient-loop' | 'ambient-call' | 'event-cue';

export interface VillageAudioAssetSpec {
  readonly id: VillageAudioId;
  readonly fileName: string;
  readonly category: VillageAudioCategory;
  readonly loop: boolean;
  /** Conservative nominal gain multiplier applied per asset before bus/master gain. */
  readonly gain: number;
}

export const AMBIENT_LOOP_IDS: readonly AmbientLoopId[] = [
  'mountain-wind',
  'night-crickets',
];

export const AMBIENT_CALL_IDS: readonly AmbientCallId[] = [
  'rooster',
  'cow',
  'donkey',
  'goat',
  'sheep',
  'chickens',
  'daytime-birds',
  'dove',
];

export const CUE_SOUND_IDS: readonly CueSoundId[] = [
  'water-gathered',
  'stone-gathered',
  'harvest',
  'site-placed',
  'building-work',
  'building-completed',
  'family-arrival',
  'good-dawn',
  'shortage-at-dawn',
];

export const VILLAGE_AUDIO_ASSETS: Readonly<Record<VillageAudioId, VillageAudioAssetSpec>> = {
  'mountain-wind': {
    id: 'mountain-wind',
    fileName: 'mountain-wind.m4a',
    category: 'ambient-loop',
    loop: true,
    gain: 0.3,
  },
  'night-crickets': {
    id: 'night-crickets',
    fileName: 'night-crickets.m4a',
    category: 'ambient-loop',
    loop: true,
    gain: 0.26,
  },
  rooster: {
    id: 'rooster',
    fileName: 'rooster.m4a',
    category: 'ambient-call',
    loop: false,
    gain: 0.26,
  },
  cow: {
    id: 'cow',
    fileName: 'cow.m4a',
    category: 'ambient-call',
    loop: false,
    gain: 0.22,
  },
  donkey: {
    id: 'donkey',
    fileName: 'donkey.m4a',
    category: 'ambient-call',
    loop: false,
    gain: 0.24,
  },
  goat: {
    id: 'goat',
    fileName: 'goat.m4a',
    category: 'ambient-call',
    loop: false,
    gain: 0.24,
  },
  sheep: {
    id: 'sheep',
    fileName: 'sheep.m4a',
    category: 'ambient-call',
    loop: false,
    gain: 0.24,
  },
  chickens: {
    id: 'chickens',
    fileName: 'chickens.m4a',
    category: 'ambient-call',
    loop: false,
    gain: 0.26,
  },
  'daytime-birds': {
    id: 'daytime-birds',
    fileName: 'daytime-birds.m4a',
    category: 'ambient-call',
    loop: false,
    gain: 0.36,
  },
  dove: {
    id: 'dove',
    fileName: 'dove.m4a',
    category: 'ambient-call',
    loop: false,
    gain: 0.26,
  },
  'water-gathered': {
    id: 'water-gathered',
    fileName: 'water-gathered.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.44,
  },
  'stone-gathered': {
    id: 'stone-gathered',
    fileName: 'stone-gathered.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.42,
  },
  harvest: {
    id: 'harvest',
    fileName: 'harvest.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.46,
  },
  'site-placed': {
    id: 'site-placed',
    fileName: 'site-placed.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.5,
  },
  'building-work': {
    id: 'building-work',
    fileName: 'building-work.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.38,
  },
  'building-completed': {
    id: 'building-completed',
    fileName: 'building-completed.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.55,
  },
  'family-arrival': {
    id: 'family-arrival',
    fileName: 'family-arrival.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.56,
  },
  'good-dawn': {
    id: 'good-dawn',
    fileName: 'good-dawn.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.6,
  },
  'shortage-at-dawn': {
    id: 'shortage-at-dawn',
    fileName: 'shortage-at-dawn.m4a',
    category: 'event-cue',
    loop: false,
    gain: 0.54,
  },
};

export const ALL_VILLAGE_AUDIO_IDS: readonly VillageAudioId[] = [
  ...AMBIENT_LOOP_IDS,
  ...AMBIENT_CALL_IDS,
  ...CUE_SOUND_IDS,
];

function resolveDefaultBaseUrl(): string {
  try {
    const base = import.meta.env?.BASE_URL;
    if (typeof base === 'string' && base.length > 0) {
      return base;
    }
  } catch {
    // Fallback for non-Vite test runners.
  }
  return '/';
}

/** Resolves the public runtime URL for an exported village audio asset. */
export function getVillageAudioAssetUrl(
  id: VillageAudioId,
  baseUrl: string = resolveDefaultBaseUrl(),
): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}assets/audio/${VILLAGE_AUDIO_ASSETS[id].fileName}`;
}
