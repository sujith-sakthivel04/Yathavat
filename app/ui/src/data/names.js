/* The official Unicode name of one character, from the table make_names.py wrote. Returns null when the table has none, so no name is ever made up. */
import table from "./names.json";

export const UNICODE_VERSION = table.version;
export const unicodeName = c => table.names[c.codePointAt(0).toString(16).toUpperCase()] ?? null;
