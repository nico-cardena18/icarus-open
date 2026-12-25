export const words = t => t.match(/[\p{L}\p{N}][\p{L}\p{N}'’+.-]*/gu) ?? [];
export const sentences = t => t.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(s => words(s).length);
export const norm = t => t.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim();
/** True when `phrase` appears as whole words, so "sso" does not match "lesson". */
export function hasPhrase(text, phrase) {
  const p = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${p}(?![\\p{L}\\p{N}])`, 'iu').exec(text);
}
