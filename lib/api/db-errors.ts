import { json } from "./response";

type DbError = { code?: string; message?: string; details?: string | null } | null | undefined;

const KNOWN: [string, number, string][] = [
  ["illegal_status_transition", 409, "That status change is not allowed from the election's current status."],
  ["outside_scheduled_voting_window", 409, "Voting can only be opened between the scheduled start and end time. Adjust the schedule first."],
  ["positions_without_approved_candidates", 422, "Every position needs at least one approved candidate before voting can start."],
  ["no_active_positions_in_election", 422, "Add at least one active position to the election."],
  ["results_not_finalized", 409, "Finalize the results before publishing them."],
  ["unresolved_ties_need_review", 409, "Some positions have a tie that needs review before results can be published."],
  ["position_has_candidates", 409, "Remove a position's candidates before taking the position out of the election."],
  ["position_not_available", 422, "One of the positions does not exist in this school."],
  ["election_cannot_be_deleted", 409, "Elections that have started cannot be deleted. Archive it instead."],
  ["tally_unavailable_until_voting_closes", 409, "Results are only available after voting has closed."],
  ["results_can_only_be_finalized_when_voting_closed", 409, "Results can only be calculated while the election is closed and not yet published."],
  ["ties_can_only_be_resolved_when_voting_closed", 409, "Ties can only be settled while the election is closed. Unpublish the results first."],
  ["invalid_tie_resolution", 422, "Choose exactly the number of winners still open, and only from the tied candidates."],
  ["tie_resolution_needs_a_reason", 422, "Write a short reason for the decision (at least 3 characters)."],
  ["no_tie_to_resolve", 409, "This position has no unresolved tie."],
  ["position_does_not_use_a_draw", 409, "This position's tie rule is not a random draw. Record the decision instead."],
  ["invalid_tie_method", 422, "Unknown tie-resolution method."],
  ["house_required_for_position", 422, "This position needs a house. Choose the candidate's house."],
  ["house_school_mismatch", 422, "That house does not belong to this school."],
  ["candidate_limit_reached", 409, "This position already has the maximum number of candidates."],
  ["candidates_locked_after_voting_starts", 409, "Candidates cannot be changed after voting has started."],
  ["positions_locked_after_voting_starts", 409, "Positions cannot be changed after voting has started."],
  ["election_locked_after_voting_starts", 409, "This election can no longer be edited because voting has started."],
  ["position_not_in_election", 422, "That position is not part of the selected election."],
  ["candidate_school_mismatch", 422, "The student, election and position must belong to the same school."],
  ["house_in_use_by_active_election", 409, "This house is used by an active election. Deactivate it instead of deleting."],
  ["position_in_use_by_active_election", 409, "This position is used by an active election. Disable it instead of deleting."],
  ["section_not_in_class", 422, "That section does not belong to the selected class."],
  ["houses_school_name_uq", 409, "A house with this name already exists."],
  ["positions_school_name_uq", 409, "A position with this name already exists."],
  ["students_school_id_student_code_key", 409, "A student with this Student ID already exists."],
  ["candidates_election_id_position_id_student_id_key", 409, "This student is already a candidate for this position."],
];

/** Turns a Postgres/PostgREST error into a safe, specific HTTP response. Never leaks SQL details. */
export function dbErrorResponse(err: DbError): Response {
  const text = `${err?.message ?? ""} ${err?.details ?? ""}`;
  for (const [needle, status, message] of KNOWN) if (text.includes(needle)) return json({ error: message }, status);
  switch (err?.code) {
    case "42501": return json({ error: "You do not have permission to do this." }, 403);
    case "23505": return json({ error: "That already exists." }, 409);
    case "23503": return json({ error: "This item is in use and cannot be removed. Deactivate it instead." }, 409);
    case "23514": case "22023": return json({ error: "Some values are not allowed. Please check the form." }, 422);
    case "PGRST116": case "P0002": return json({ error: "Not found." }, 404);
    default: return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
