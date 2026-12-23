import { buildForcePushDisasterStory } from './forcePushDisaster';
import { buildGoogleReleaseTrainStory } from './googleReleaseTrain';
import { buildRaceToMainStory } from './raceToMain';
import { buildSameFileCollisionStory } from './sameFileCollision';
import { buildSemanticConflictQueueStory } from './semanticConflictQueue';
import type { StoryChapter } from './types';

export type {
  ActiveActor,
  CiStatus,
  DeveloperId,
  DeveloperMeta,
  PaletteEntry,
  StoryChapter,
  StoryCheckpoint,
  StoryDeveloperState,
  StoryStep,
} from './types';
export { DEVELOPER_PALETTE } from './types';

export const STORIES: StoryChapter[] = [
  buildRaceToMainStory(),
  buildSameFileCollisionStory(),
  buildForcePushDisasterStory(),
  buildSemanticConflictQueueStory(),
  buildGoogleReleaseTrainStory(),
];

export function getStoryBySlug(slug: string): StoryChapter | undefined {
  return STORIES.find((story) => story.slug === slug);
}
