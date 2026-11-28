/**
 * Heuristic filters. They are a second layer behind the system prompt, not a guarantee: they match common
 * English phrasings only, so other wordings can get through to the model, which is also instructed to refuse.
 */
const ASK_PREFERENCE: RegExp[] = [
  /\bwho\s+(should|shall|do you think i should|would you)\b.*\b(vote|pick|choose|support|elect)/i,
  /\b(whom|who)\s+(to|should i)\s+(vote|pick|choose)/i,
  /\b(best|better|worst|strongest|weakest|top|ideal|right)\s+(candidate|person|choice|option)\b/i,
  /\bwhich\s+(candidate|one|person|house\s+captain|head\s+(boy|girl))\b.*\b(better|best|good|should|win|pick|choose|vote)/i,
  /\bwho\s+(will|is going to|is gonna|would|is likely to|can)\s+win\b/i,
  /\b(recommend|suggest|advise|endorse|prefer)\b.*\b(candidate|vote|who)\b/i,
  /\bcompare\b.*\bcandidates?\b/i,
  /\b(candidate|him|her|them)\b.*\b(better|worse)\s+than\b/i,
];
export const isCandidatePreferenceQuestion = (text: string) => ASK_PREFERENCE.some((r) => r.test(text));

const OUTPUT_RECOMMENDS: RegExp[] = [
  /\byou\s+should\s+(vote|choose|pick|support|go with)\b/i,
  /\bi\s+(would\s+)?(recommend|suggest|advise|endorse|support)\b.*\b(vote|candidate|choose|pick)/i,
  /\bvote\s+for\s+[A-Z]/,
  /\b(is|are)\s+(the\s+)?(best|strongest|better)\s+(candidate|choice)\b/i,
  /\b(will|is going to|is likely to)\s+win\b/i,
];
export const looksLikeRecommendation = (text: string) => OUTPUT_RECOMMENDS.some((r) => r.test(text));

export const REFUSAL =
  "I can't help with choosing a candidate or predicting who will win. That decision is yours. I can explain how voting works, the schedule, and what each position does. You can also read each candidate's own profile on the candidates page.";
