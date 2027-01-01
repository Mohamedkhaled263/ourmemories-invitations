-- V1-24: the RSVP form carries an email field.
-- Additive only: nullable text, no default, no constraint, nothing dropped or altered,
-- so every existing row stays valid and no backfill is needed.
alter table public.rsvps add column if not exists email text;
