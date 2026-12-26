/**
 * The mark of every file with real wrestlers in it. tools/checks/real_people.py looks for the same
 * text and refuses such a file, so neither piece of code holds it in one part.
 */
export const MARK = ["sumo-manager", "real-wrestlers"].join("/");

/** Who the real results come from. Its terms ask for the name wherever they are shown. */
export const SOURCE = "Sumo-API, https://www.sumo-api.com";
