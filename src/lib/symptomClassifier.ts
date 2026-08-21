/**
 * Deterministic keyword/phrase classifier for free-text symptom entries.
 *
 * `classifySymptomText` is the module boundary: it's async so a future
 * model-backed implementation (an API call) can replace the body without
 * changing any caller. Keep the exported shape (function name, input,
 * output) stable across implementations.
 */

// Fixed starter taxonomy — never invent categories outside this list, so
// aggregation stays tractable. Refine keyword coverage once we see what
// "other" is actually catching.
export const SYMPTOM_CATEGORIES = [
  "fever",
  "cough_respiratory",
  "breathing_difficulty",
  "sore_throat",
  "gi",
  "fatigue",
  "body_aches",
  "headache",
  "rash_skin",
  "loss_of_taste_smell",
  "other",
] as const;

export type SymptomCategory = (typeof SYMPTOM_CATEGORIES)[number];

export type ClassificationResult = {
  categories: SymptomCategory[];
  needsReview: boolean;
};

type MatchableCategory = Exclude<SymptomCategory, "other">;

// breathing_difficulty is deliberately kept distinct from
// cough_respiratory — it matters later for severity triage, and every
// match here also sets needsReview (see below).
const CATEGORY_KEYWORDS: Record<MatchableCategory, string[]> = {
  fever: [
    "fever",
    "feverish",
    "high temp",
    "high temperature",
    "running a temp",
    "chills",
    "hot to the touch",
    "burning up",
  ],
  cough_respiratory: [
    "cough",
    "coughing",
    "coughed",
    "chest congestion",
    "congested",
    "congestion",
    "runny nose",
    "stuffy nose",
    "stuffed up nose",
    "sneezing",
    "sneeze",
    "sniffles",
    "phlegm",
    "mucus",
  ],
  breathing_difficulty: [
    "can't breathe",
    "cant breathe",
    "trouble breathing",
    "difficulty breathing",
    "shortness of breath",
    "short of breath",
    "can't get a full breath",
    "cant get a full breath",
    "can't catch my breath",
    "cant catch my breath",
    "hard to breathe",
    "gasping for air",
    "wheezing",
    "wheeze",
    "out of breath",
    "breathless",
    "winded",
  ],
  sore_throat: [
    "sore throat",
    "throat hurts",
    "scratchy throat",
    "throat pain",
    "hurts to swallow",
    "painful to swallow",
    "throat is raw",
  ],
  gi: [
    "nausea",
    "nauseous",
    "nauseated",
    "naseous",
    "vomiting",
    "vomit",
    "vomited",
    "throwing up",
    "threw up",
    "diarrhea",
    "diarrhoea",
    "diarhea",
    "upset stomach",
    "stomach ache",
    "stomachache",
    "stomach pain",
    "belly ache",
    "loose stools",
    "stomach bug",
  ],
  fatigue: [
    "fatigue",
    "fatigued",
    "tired",
    "tiredness",
    "exhausted",
    "exhaustion",
    "no energy",
    "low energy",
    "lethargic",
    "lethargy",
    "worn out",
    "drained",
    "run down",
  ],
  body_aches: [
    "body aches",
    "body ache",
    "muscle aches",
    "muscle ache",
    "muscle pain",
    "aches all over",
    "achy",
    "achey",
    "sore muscles",
    "joint pain",
    "joint aches",
    "everything hurts",
  ],
  headache: [
    "headache",
    "head ache",
    "head hurts",
    "migraine",
    "head pain",
    "pounding head",
    "head is pounding",
  ],
  rash_skin: [
    "rash",
    "hives",
    "itchy skin",
    "skin irritation",
    "breaking out",
    "red spots",
    "skin bumps",
    "welts",
    "skin is itchy",
  ],
  loss_of_taste_smell: [
    "loss of taste",
    "loss of smell",
    "can't taste",
    "cant taste",
    "can't smell",
    "cant smell",
    "no sense of smell",
    "no sense of taste",
    "lost my sense of taste",
    "lost my sense of smell",
    "food tastes like nothing",
  ],
};

// Independent of the taxonomy above. breathing_difficulty is folded in via
// its category match (see classifySymptomText) rather than duplicated
// here, so the two stay in sync automatically.
const RED_FLAG_PHRASES = {
  chestPain: [
    "chest pain",
    "chest hurts",
    "pain in my chest",
    "chest tightness",
    "tightness in my chest",
    "tightness in chest",
  ],
  severeBleeding: [
    "severe bleeding",
    "bleeding a lot",
    "won't stop bleeding",
    "wont stop bleeding",
    "heavy bleeding",
    "hemorrhaging",
    "blood everywhere",
  ],
  // Kept as its own always-on category regardless of confidence — errs
  // toward over-triggering. Nothing is shown to the user from this flag
  // yet (that's a later milestone); a false positive here just means a
  // human reviewer sees an entry that didn't need it.
  selfHarm: [
    "want to die",
    "wanna die",
    "kill myself",
    "killing myself",
    "suicide",
    "suicidal",
    "end my life",
    "ending my life",
    "hurt myself",
    "hurting myself",
    "self harm",
    "self-harm",
    "don't want to live",
    "dont want to live",
    "no reason to live",
    "better off dead",
    "not worth living",
  ],
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesAny(text: string, phrases: string[]): boolean {
  return phrases.some((phrase) =>
    new RegExp(`\\b${escapeRegExp(phrase)}\\b`, "i").test(text),
  );
}

export async function classifySymptomText(
  text: string,
): Promise<ClassificationResult> {
  const categories: SymptomCategory[] = [];

  for (const category of Object.keys(CATEGORY_KEYWORDS) as MatchableCategory[]) {
    if (matchesAny(text, CATEGORY_KEYWORDS[category])) {
      categories.push(category);
    }
  }

  if (categories.length === 0) {
    categories.push("other");
  }

  const needsReview =
    categories.includes("breathing_difficulty") ||
    matchesAny(text, RED_FLAG_PHRASES.chestPain) ||
    matchesAny(text, RED_FLAG_PHRASES.severeBleeding) ||
    matchesAny(text, RED_FLAG_PHRASES.selfHarm);

  return { categories, needsReview };
}
