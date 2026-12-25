-- Patawi BrewSpace — 010 Go-Live Hardening
-- Idempotent migration: safe to run after 009_user_addresses_and_prefs.sql.

begin;

-- Activate the order_status_logs_select_own RLS policy created in migration 006.
-- Migration 001 revoked all table grants from authenticated without granting SELECT on order_status_logs.
grant select on public.order_status_logs to authenticated;

commit;
