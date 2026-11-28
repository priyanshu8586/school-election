import "server-only";
import { crudHandlers } from "@/lib/api/crud";
import { house, housePatch } from "@/lib/validation/schemas";

export const houses = crudHandlers({
  table: "houses", select: "id,name,color_hex,logo_path,is_active,created_at", orderBy: "name",
  writeRoles: ["election_admin"], create: house, patch: housePatch,
});
