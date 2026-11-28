import "server-only";
import { crudHandlers } from "@/lib/api/crud";
import { announcement, announcementPatch } from "@/lib/validation/schemas";

export const announcements = crudHandlers({
  table: "announcements",
  select: "id,election_id,kind,audience,title,body,published_at,expires_at,created_at",
  orderBy: "created_at", writeRoles: ["election_admin"], create: announcement, patch: announcementPatch,
  extra: (ctx) => ({ created_by: ctx.admin.id }),
});
