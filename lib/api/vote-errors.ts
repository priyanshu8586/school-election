import { json } from "./response";

type DbError = { code?: string; message?: string } | null | undefined;

const MAP: [string, number, string][] = [
  ["already_voted", 409, "You have already voted for this position. Votes cannot be changed."],
  ["voting_not_open", 409, "Voting is not open right now."],
  ["not_eligible_for_position", 403, "You are not eligible to vote for this position."],
  ["position_not_available", 422, "This position is not available in this election."],
  ["no_candidate_selected", 422, "Choose a candidate before confirming."],
  ["invalid_selection_count", 422, "You chose too many candidates for this position."],
  ["invalid_candidate", 422, "That candidate is not available for this position."],
  ["election_not_found", 404, "Election not found."],
  ["not_authorized", 403, "You cannot vote with this account."],
];

/** Maps cast_vote() failures to safe, specific responses. Never echoes the request or SQL text. */
export function voteErrorResponse(err: DbError): Response {
  const text = err?.message ?? "";
  for (const [needle, status, message] of MAP) if (text.includes(needle)) return json({ error: message, reason: needle }, status);
  return json({ error: "Your vote could not be recorded. Please try again." }, 500);
}
