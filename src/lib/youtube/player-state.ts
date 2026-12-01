/** Mirrors YT.PlayerState so non-DOM code (and tests) can use it. */
export const PlayerState = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

export function describePlayerError(code: number): string {
  switch (code) {
    case 2:
      return "This video id is invalid.";
    case 5:
      return "The video can't be played in an HTML5 player.";
    case 100:
      return "This video was removed or is private.";
    case 101:
    case 150:
      return "The owner of this video doesn't allow it to be played in embedded players.";
    case 153:
      return "YouTube rejected the player configuration (missing referrer).";
    default:
      return `The YouTube player reported an error (code ${code}).`;
  }
}
