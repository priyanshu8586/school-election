import "server-only";
import { crudHandlers } from "@/lib/api/crud";
import { position, positionPatch } from "@/lib/validation/schemas";

export const positions = crudHandlers({
  table: "election_positions",
  select: "id,name,description,icon_path,max_candidates,winner_count,max_votes_per_voter,requires_house,eligible_class_ids,tie_rule,is_active,created_at",
  orderBy: "name", writeRoles: ["election_admin"], create: position, patch: positionPatch,
});
