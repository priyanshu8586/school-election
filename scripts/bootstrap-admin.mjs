#!/usr/bin/env node
/**
 * Creates the FIRST super admin for a school. Run once, by the project owner, on a
 * trusted machine. It uses the service-role key, so never run it in the browser or
 * on shared hosting, and never commit .env.local.
 *
 *   node --env-file=.env.local scripts/bootstrap-admin.mjs "Full Name" admin@school.edu
 *
 * The password is read from BOOTSTRAP_ADMIN_PASSWORD (min 12 chars). If unset, a random
 * one is generated and printed once. The admin must enrol an authenticator app at first login.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const [name, email] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const slug = process.env.DEFAULT_SCHOOL_SLUG;

function fail(msg) { console.error(`Error: ${msg}`); process.exit(1); }
if (!name || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('usage: bootstrap-admin.mjs "Full Name" admin@school.edu');
if (!url || !serviceKey || !slug) fail("NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DEFAULT_SCHOOL_SLUG must be set.");

let password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
let generated = false;
if (!password) { password = randomBytes(18).toString("base64url"); generated = true; }
if (password.length < 12) fail("BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters.");

const sb = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: school, error: schoolErr } = await sb.from("schools").select("id").eq("slug", slug).maybeSingle();
if (schoolErr || !school) fail(`School "${slug}" not found. Run the migrations (including the seed or your own school row) first.`);

const { count } = await sb.from("admins").select("id", { count: "exact", head: true }).eq("school_id", school.id);
if ((count ?? 0) > 0) fail("This school already has an admin. Further admins are created from the admin panel by a super admin.");

// app_metadata.kind is server-controlled: users cannot change it, so it separates admins from students.
const { data: created, error: userErr } = await sb.auth.admin.createUser({
  email, password, email_confirm: true, app_metadata: { kind: "admin" },
});
if (userErr || !created.user) fail(`Could not create the auth user: ${userErr?.message ?? "unknown error"}`);

const { data: admin, error: adminErr } = await sb.from("admins")
  .insert({ school_id: school.id, auth_user_id: created.user.id, full_name: name }).select("id").single();
if (adminErr) { await sb.auth.admin.deleteUser(created.user.id); fail(`Could not create the admin record: ${adminErr.message}`); }

const { error: roleErr } = await sb.from("admin_roles").insert({ admin_id: admin.id, role: "super_admin" });
if (roleErr) { await sb.from("admins").delete().eq("id", admin.id); await sb.auth.admin.deleteUser(created.user.id); fail(`Could not grant the role: ${roleErr.message}`); }

console.log(`Created super admin ${email}.`);
if (generated) console.log(`Temporary password (shown once, change it after first login): ${password}`);
console.log("At first login at /admin/login you will be asked to set up an authenticator app.");
