-- =====================================================================
-- WIPE ALL BILLS, OPEN JOBS, PAYMENTS, CUSTOMERS, VEHICLES AND SAVED PARTS.
-- Use ONLY once, after testing and BEFORE the first real bill,
-- so that real bills start again from 0001.
-- Shop details (Settings) and your login are kept.
-- THIS CANNOT BE UNDONE. Never run it after real billing has started.
-- Supabase → SQL Editor → New query → paste → Run
-- =====================================================================
begin;
alter table public.bill_items disable trigger bill_items_guard;
delete from public.jobs;
delete from public.payments;
delete from public.bill_items;
delete from public.bills;
delete from public.invoice_counters;
delete from public.parts;
delete from public.vehicles;
delete from public.customers;
alter table public.bill_items enable trigger bill_items_guard;
commit;
