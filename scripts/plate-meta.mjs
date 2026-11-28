/**
 * Hand-authored editorial metadata that the automations cannot infer.
 * Shared by the ingest pipeline and one-off metadata patches.
 * Keyed by the filename stem (filename minus the numeric id suffix and extension).
 */
export const TITLE_OVERRIDES = {
  "a-strangers-destination": "A Stranger's Destination",
  "winters-wonder": "Winter's Wonder",
  "theres-lonely-people-in-the-city-that-no-one-seems":
    "There's Lonely People in the City That No One Seems to See",
  "queens-chinatown": "Chinatown, Queens",
  "c-train": "The C Train",
  "if-you-can-see-through-it-all": "If You Can See Through It All",
  "we-visit-a-life-we-both-left-behind": "We Visit a Life We Both Left Behind",
  "city-of-darkness": "City of Darkness",
  "a-time-of-confidence": "A Time of Confidence",
  "cab-on-a-rainy-day": "Cab on a Rainy Day",
  "snowy-day-in-brooklyn": "Snowy Day in Brooklyn",
  "the-first-snow": "The First Snow",
  "a-strangers-destination_": "A Stranger's Destination",
};

/** Slugs that should not read as "Untitled, New York" even though the filename is numeric. */
export const UNTITLED_NOTE = "Untitled, New York";
