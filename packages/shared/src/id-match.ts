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
 * True when every full word (2+ letters) the passenger entered is on the ID, and each extra full word on
 * the ID is covered by a middle initial the passenger typed. So "Juan P. Dela Cruz" matches
 * "DELA CRUZ, JUAN PEREZ", but "Maria Clara" does not match "SANTOS, MARIA CLARA".
 * Mirrors private.names_match() in the database.
 */
export function namesMatch(entered: string, onId: string): boolean {
  const enteredTokens = nameTokens(entered);
  const a = enteredTokens.filter((t) => t.length > 1);
  const initials = enteredTokens.filter((t) => t.length === 1);
  const b = nameTokens(onId).filter((t) => t.length > 1);
  if (a.length === 0 || b.length === 0) return false;
  const setA = new Set(a);
  const setB = new Set(b);
  if (!a.every((t) => setB.has(t))) return false;
  const extra = [...setB].filter((t) => !setA.has(t));
  return extra.length <= initials.length && extra.every((t) => initials.includes(t[0]!));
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
