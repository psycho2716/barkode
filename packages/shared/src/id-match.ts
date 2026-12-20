/**
 * Comparing what the passenger typed with what ML Kit read off the ID.
 * IDs print names in many orders ("DELA CRUZ, JUAN P." or "JUAN P DELA CRUZ"), so compare
 * normalised name tokens rather than whole strings.
 */

/** Upper-case, strip accents and punctuation, collapse spaces. "Peña-Cruz, Ma." -> "PENA CRUZ MA" */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SUFFIXES = new Set(["JR", "SR", "II", "III", "IV"]);

function nameTokens(name: string): string[] {
  return normalizeName(name)
    .split(" ")
    .filter((t) => t.length > 0 && !SUFFIXES.has(t));
}

/**
 * True when every full word (2+ letters) the passenger entered appears on the ID, and the ID's full words
 * are all in the entry. Single letters (middle initials) are ignored, so "Juan P. Dela Cruz" matches
 * "DELA CRUZ, JUAN PEREZ".
 */
export function namesMatch(entered: string, onId: string): boolean {
  const a = nameTokens(entered).filter((t) => t.length > 1);
  const b = nameTokens(onId).filter((t) => t.length > 1);
  if (a.length === 0 || b.length === 0) return false;
  const setB = new Set(b);
  const setA = new Set(a);
  const aInB = a.every((t) => setB.has(t));
  // The ID may spell out a middle name the passenger wrote as an initial; allow one extra ID word.
  const extraOnId = b.filter((t) => !setA.has(t)).length;
  return aInB && extraOnId <= 1;
}

export interface IdComparison {
  nameMatches: boolean;
  birthDateMatches: boolean;
}

export function compareWithId(
  entered: { fullName: string; birthDate: string },
  onId: { name: string; birthDate: string },
): IdComparison {
  return {
    nameMatches: namesMatch(entered.fullName, onId.name),
    birthDateMatches: entered.birthDate === onId.birthDate,
  };
}
