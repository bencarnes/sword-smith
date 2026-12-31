/** Reading the JSON formats of companion files. The errors thrown give a reason for the user. */

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Read a JSON object that has a format version. Throws if it is something else, or was made
 * by a newer version of the app than one that writes `knownVersion`. `kind` is as in "a review".
 */
export function parseVersionedJson(
  content: string,
  kind: string,
  knownVersion: number,
): Record<string, unknown> {
  let data: unknown;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error(`the file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isObject(data)) throw wrongStructure(kind, "it must hold a JSON object");
  const { version } = data;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw wrongStructure(kind, '"version" must be a whole number, 1 or higher');
  }
  // Checked before anything else: a newer version may have another structure.
  if (version > knownVersion) {
    throw new Error("the file was made by a newer version of the app; update the app to open it");
  }
  return data;
}

export function wrongStructure(kind: string, problem: string): Error {
  return new Error(`the file is not ${kind}: ${problem}`);
}
