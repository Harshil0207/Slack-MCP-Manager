/** SQLite stores list columns as JSON; this narrows a JSON value back to string[]. */
export function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
