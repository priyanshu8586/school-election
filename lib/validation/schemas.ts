import { z } from "zod";

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);
const optionalText = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));
export const uuid = z.string().uuid();

/** Uploaded asset paths we issued: `<kind>/<uuid>.webp`. Anything else is refused. */
export const ASSET_KINDS = ["candidate-photo", "house-logo", "position-icon", "election-banner", "candidate-symbol"] as const;
export const assetPath = z.string().regex(
  new RegExp(`^(${ASSET_KINDS.join("|")})/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.webp$`),
  "Invalid asset path",
);
const optionalAsset = assetPath.nullish().transform((v) => v ?? null);

export const house = z.object({
  name: trimmed(1, 60),
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Use a colour like #243B80"),
  logo_path: optionalAsset,
  is_active: z.boolean().default(true),
});
export const housePatch = house.partial();

export const TIE_RULES = ["manual_review", "runoff", "tie_all_win", "seeded_draw"] as const;
export const position = z.object({
  name: trimmed(2, 100),
  description: optionalText(2000),
  icon_path: optionalAsset,
  max_candidates: z.number().int().min(1).max(200).nullish().transform((v) => v ?? null),
  winner_count: z.number().int().min(1).max(50).default(1),
  max_votes_per_voter: z.number().int().min(1).max(50).default(1),
  requires_house: z.boolean().default(false),
  eligible_class_ids: z.array(uuid).max(50).default([]),
  tie_rule: z.enum(TIE_RULES).default("manual_review"),
  is_active: z.boolean().default(true),
});
export const positionPatch = position.partial();

export const CANDIDATE_STATUSES = ["pending", "approved", "rejected", "withdrawn"] as const;
const candidateBase = {
  house_id: uuid.nullish().transform((v) => v ?? null),
  photo_path: optionalAsset,
  symbol_label: optionalText(60),
  symbol_path: optionalAsset,
  introduction: optionalText(1000),
  achievements: optionalText(3000),
  manifesto: optionalText(8000),
};
export const candidateCreate = z.object({
  election_id: uuid,
  position_id: uuid,
  student_code: z.string().trim().regex(/^[A-Za-z0-9._-]{2,40}$/, "Enter the Student ID"),
  status: z.enum(CANDIDATE_STATUSES).default("pending"),
  ...candidateBase,
});
export const candidatePatch = z.object({ ...candidateBase, status: z.enum(CANDIDATE_STATUSES) }).partial();

export const studentCode = z.string().trim().regex(/^[A-Za-z0-9._-]{2,40}$/, "Student ID: 2-40 letters, digits, dot, dash or underscore");
export const studentCreate = z.object({
  student_code: studentCode,
  full_name: trimmed(2, 150),
  class_id: uuid,
  section_id: uuid.nullish().transform((v) => v ?? null),
  house_id: uuid.nullish().transform((v) => v ?? null),
  is_eligible: z.boolean().default(true),
});
export const studentPatch = z.object({
  full_name: trimmed(2, 150),
  class_id: uuid,
  section_id: uuid.nullable(),
  house_id: uuid.nullable(),
  is_eligible: z.boolean(),
  account_status: z.enum(["active", "suspended", "deactivated"]),
}).partial();

export const classCreate = z.object({ name: trimmed(1, 50) });
export const sectionCreate = z.object({ class_id: uuid, name: trimmed(1, 20) });

export const electionCreate = z.object({
  name: trimmed(3, 150),
  description: optionalText(5000),
  banner_path: optionalAsset,
  start_at: z.string().datetime({ offset: true }),
  end_at: z.string().datetime({ offset: true }),
  eligible_class_ids: z.array(uuid).max(50).default([]),
  eligible_section_ids: z.array(uuid).max(200).default([]),
  rules_text: optionalText(10000),
  position_ids: z.array(uuid).min(1).max(100),
}).refine((v) => new Date(v.end_at) > new Date(v.start_at), { message: "End must be after start", path: ["end_at"] });

export const listQuery = z.object({
  q: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const ELECTION_STATUSES = ["draft", "upcoming", "registration_open", "voting_open", "voting_closed", "results_published", "archived"] as const;
export const transitionBody = z.object({ to: z.enum(ELECTION_STATUSES) });

const electionFields = {
  name: trimmed(3, 150),
  description: optionalText(5000),
  banner_path: optionalAsset,
  start_at: z.string().datetime({ offset: true }),
  end_at: z.string().datetime({ offset: true }),
  eligible_class_ids: z.array(uuid).max(50),
  eligible_section_ids: z.array(uuid).max(200),
  rules_text: optionalText(10000),
  position_ids: z.array(uuid).min(1).max(100),
};
export const electionUpdate = z.object(electionFields).partial().refine(
  (v) => !(v.start_at && v.end_at) || new Date(v.end_at) > new Date(v.start_at),
  { message: "End must be after start", path: ["end_at"] },
);

export const ANNOUNCEMENT_KINDS = ["general", "election", "reminder", "schedule_update", "voting_closed", "results"] as const;
const announcementFields = {
  election_id: uuid.nullish().transform((v) => v ?? null),
  kind: z.enum(ANNOUNCEMENT_KINDS).default("general"),
  audience: z.enum(["public", "students"]).default("public"),
  title: trimmed(3, 200),
  body: trimmed(1, 5000),
  published_at: z.string().datetime({ offset: true }).nullish().transform((v) => v ?? null), // null = draft
  expires_at: z.string().datetime({ offset: true }).nullish().transform((v) => v ?? null),
};
const expiryAfterPublish = (v: { published_at?: string | null; expires_at?: string | null }) =>
  !(v.published_at && v.expires_at) || new Date(v.expires_at) > new Date(v.published_at);
export const announcement = z.object(announcementFields).refine(expiryAfterPublish, { message: "Expiry must be after publication", path: ["expires_at"] });
export const announcementPatch = z.object(announcementFields).partial().refine(expiryAfterPublish, { message: "Expiry must be after publication", path: ["expires_at"] });

export const tieResolution = z.discriminatedUnion("method", [
  z.object({ method: z.literal("draw"), positionId: uuid }),
  z.object({ method: z.enum(["manual_decision", "runoff"]), positionId: uuid, winners: z.array(uuid).min(1).max(20), note: trimmed(3, 500) }),
]);
