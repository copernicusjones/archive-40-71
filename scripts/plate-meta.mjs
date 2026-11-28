/**
 * Hand-authored editorial metadata that the automations cannot infer.
 * Shared by the ingest pipeline and one-off metadata patches.
 * Keyed by the filename stem (filename minus the numeric id suffix and extension).
 */
/**
 * Publication slugs. The filename stem stays the source identity; the slug is
 * what the world sees in the URL, so a plate can be renamed editorially without
 * touching the master or breaking the link structure.
 */
/**
 * Editorial chapter locks, keyed by source filename stem.
 * The saturation heuristic mislabels dim tungsten frames as "Color" because a
 * warm cast is saturated even when the photograph reads as monochrome. When the
 * machine and the eye disagree, the eye wins and the stem is listed here.
 */
export const CHAPTER_OVERRIDES = {
  "c-train": "Monochrome", // Ten Teams and the Mets — near-mono subway interior
};

export const SLUG_OVERRIDES = {
  "the-first-snow": "falling-outside-the-perla",
  "a-strangers-destination": "fog-on-fifth-avenue",
  human: "last-train-home-together",
  "cab-on-a-rainy-day": "neon-on-wet-asphalt",
  "snowy-day-in-brooklyn": "snow-over-the-comics-poster",
  "a-time-of-confidence": "steam-rising-past-zara",
  scene: "cool-story-bro-new-york",
  still: "fur-hood-in-the-steam",
  "winters-wonder": "eighty-sixth-and-lexington",
  "26312789267": "manhattan-through-the-fence",
  "7122138553": "floor-for-rent-below-pace",
  "7227346184": "find-the-future-on-the-library-steps",
  "7344013548": "through-scratched-glass",
  "7398502130": "white-bicycle-number-twenty",
  beauty: "carousel-by-the-frozen-river",
  "c-train": "ten-teams-and-the-mets",
  "city-of-darkness": "gourmet-deli-at-two-am",
  civilian: "no-standing-anytime",
  coexist: "drinks-beneath-created-equal",
  efflictim: "two-towers-through-corner-glass",
  "if-you-can-see-through-it-all": "carousel-over-the-river-rocks",
  "queens-chinatown": "red-bowl-noodle-shop",
  "theres-lonely-people-in-the-city-that-no-one-seems": "where-everyone-already-went",
  uncertainty: "the-city-folding-inward",
  "we-visit-a-life-we-both-left-behind": "before-we-walk-away",
};

/** Slugs that should not read as "Untitled, New York" even though the filename is numeric. */
export const UNTITLED_NOTE = "Untitled, New York";
