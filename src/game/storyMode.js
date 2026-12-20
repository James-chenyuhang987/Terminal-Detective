// The game now has one supported story presentation. Keep these exports so
// older settings imports and integrations can be normalized in one place.
export const STORY_MODES = Object.freeze(['theater']);
export const DEFAULT_STORY_MODE = 'theater';

export function normalizeStoryMode(_value) {
  return DEFAULT_STORY_MODE;
}
