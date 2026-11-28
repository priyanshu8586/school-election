import { announcements } from "@/lib/api/routes/announcements";
export const GET = announcements.list;
export const POST = announcements.create;
