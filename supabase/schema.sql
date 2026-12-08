-- =====================================================================
-- Shop billing database (Supabase / PostgreSQL)
-- Run this once in Supabase: Dashboard → SQL Editor → New query → Run.
-- Safe to re-run: it only creates things that don't exist yet.
-- =====================================================================

-- ---------- Shop settings (single row) ----------
create table if not exists public.settings (
  id            int primary key default 1 check (id = 1),
  -- blank until the shop owner fills them in on the first-run setup screen
  shop_name     text not null default '',
  address       text not null default '',
  phone         text not null default '',
  gstin         text not null default '',
  state_name    text not null default '',
  state_code    text not null default '',
  invoice_prefix text not null default 'INV',
  terms         text not null default E'Goods once sold will not be taken back.\nWarranty / services are provided only by the manufacturer of the goods.\nWarranty is as per company policy and will be provided by the company.',
  logo_data_url text,               -- optional uploaded logo (PNG/JPEG as data URL)
  updated_at    timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict do nothing;

-- ---------- Customers & vehicles ----------
create table if not exists public.customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  mobile     text not null unique,          -- 10 digits, no +91
  created_at timestamptz not null default now()
);

create table if not exists public.vehicles (
  id          uuid primary key default gen_random_uuid(),
  reg_no      text not null unique,         -- normalised: uppercase, no spaces e.g. RJ14CY8512
  customer_id uuid references public.customers(id),
  make_model  text,
  created_at  timestamptz not null default now()
);

-- ---------- Parts memory (auto-fill HSN / GST / last price) ----------
create table if not exists public.parts (
  name           text primary key,
  hsn            text,
  gst_rate       numeric(5,2) not null default 18,
  last_price     numeric(12,2),
  price_incl_gst boolean not null default true,
  updated_at     timestamptz not null default now()
);

-- ---------- Bill number counters, one row per financial year ----------
create table if not exists public.invoice_counters (
  fy       text primary key,                -- e.g. '26-27'
  last_seq int  not null default 0
);

-- ---------- Bills ----------
create table if not exists public.bills (
  id            uuid primary key default gen_random_uuid(),
  bill_no       text not null unique,       -- e.g. INV/26-27/0001
  fy            text not null,
  seq           int  not null,
  bill_date     date not null,
  customer_id   uuid references public.customers(id),
  vehicle_id    uuid references public.vehicles(id),
  -- snapshot of what was printed (never changes even if customer is renamed)
  customer_name text not null,
  mobile        text not null,
  vehicle_no    text,
  make_model    text,
  odometer      int,
  -- totals
  taxable_total numeric(12,2) not null,
  cgst_total    numeric(12,2) not null,
  sgst_total    numeric(12,2) not null,
  discount_total numeric(12,2) not null default 0,
  round_off     numeric(6,2)  not null,
  grand_total   numeric(12,2) not null,
  status        text not null default 'issued' check (status in ('issued','cancelled')),
  cancel_reason text,
  cancelled_at  timestamptz,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  unique (fy, seq)
);
create index if not exists bills_date_idx on public.bills (bill_date desc);
create index if not exists bills_mobile_idx on public.bills (mobile);
create index if not exists bills_vehicle_idx on public.bills (vehicle_no);

create table if not exists public.bill_items (
  id             uuid primary key default gen_random_uuid(),
  bill_id        uuid not null references public.bills(id),
  sn             int  not null,
  description    text not null,
  hsn            text,
  qty            numeric(10,2) not null check (qty > 0),
  price          numeric(12,2) not null check (price >= 0),
  price_incl_gst boolean not null,
  discount       numeric(12,2) not null default 0,
  gst_rate       numeric(5,2) not null,
  taxable        numeric(12,2) not null,
  cgst           numeric(12,2) not null,
  sgst           numeric(12,2) not null,
  amount         numeric(12,2) not null
);
create index if not exists bill_items_bill_idx on public.bill_items (bill_id);

-- ---------- Payments (a bill can be paid in parts, later) ----------
create table if not exists public.payments (
  id         uuid primary key default gen_random_uuid(),
  bill_id    uuid not null references public.bills(id),
  paid_on    date not null default current_date,
  amount     numeric(12,2) not null check (amount > 0),
  mode       text not null check (mode in ('Cash','UPI','Card')),
  note       text,
  created_at timestamptz not null default now()
);
create index if not exists payments_bill_idx on public.payments (bill_id);

-- ---------- Paid / due per bill ----------
create or replace view public.bill_balances with (security_invoker = true) as
select b.id as bill_id,
       b.grand_total,
       coalesce(sum(p.amount), 0)::numeric(12,2) as paid,
       case when b.status = 'cancelled' then 0
            else greatest(b.grand_total - coalesce(sum(p.amount), 0), 0) end::numeric(12,2) as due
from public.bills b
left join public.payments p on p.bill_id = b.id
group by b.id;

-- ---------- Open jobs: unfinished bills, no number yet ----------
create table if not exists public.jobs (
  id            uuid primary key default gen_random_uuid(),
  data          jsonb not null,             -- the whole bill form as typed so far
  vehicle_no    text,
  make_model    text,
  customer_name text,
  mobile        text,
  item_count    int not null default 0,
  total         numeric(12,2) not null default 0,
  version       int not null default 1,     -- bumps on every save; stops two devices overwriting each other
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid()
);
create index if not exists jobs_updated_idx on public.jobs (updated_at desc);

create or replace function public.bump_job_version() returns trigger
language plpgsql as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists jobs_bump on public.jobs;
create trigger jobs_bump before update on public.jobs
  for each row execute function public.bump_job_version();

-- =====================================================================
-- Rules: issued bills are locked. Only cancelling is allowed, never delete.
-- =====================================================================
create or replace function public.guard_bill_update() returns trigger
language plpgsql as $$
begin
  if old.status = 'cancelled' then
    raise exception 'Bill % is cancelled and cannot be changed', old.bill_no;
  end if;
  if new.status = 'cancelled'
     and (new.bill_no, new.fy, new.seq, new.bill_date, new.customer_name, new.mobile,
          new.grand_total, new.taxable_total, new.cgst_total, new.sgst_total)
       is not distinct from
         (old.bill_no, old.fy, old.seq, old.bill_date, old.customer_name, old.mobile,
          old.grand_total, old.taxable_total, old.cgst_total, old.sgst_total) then
    new.cancelled_at := now();
    return new;
  end if;
  raise exception 'Issued bills cannot be edited. Cancel and issue a new bill instead.';
end $$;

drop trigger if exists bills_guard on public.bills;
create trigger bills_guard before update on public.bills
  for each row execute function public.guard_bill_update();

create or replace function public.guard_items() returns trigger
language plpgsql as $$
begin
  raise exception 'Bill items cannot be changed after the bill is issued';
end $$;

drop trigger if exists bill_items_guard on public.bill_items;
create trigger bill_items_guard before update or delete on public.bill_items
  for each row execute function public.guard_items();

-- =====================================================================
-- issue_bill(): saves a whole bill in one step and hands out the next
-- number atomically, so two devices can never get the same number.
-- =====================================================================
create or replace function public.fy_of(d date) returns text
language sql immutable as $$
  select case when extract(month from d) >= 4
    then to_char(d, 'YY') || '-' || to_char(d + interval '1 year', 'YY')
    else to_char(d - interval '1 year', 'YY') || '-' || to_char(d, 'YY') end
$$;

create or replace function public.issue_bill(p jsonb) returns jsonb
language plpgsql security invoker as $$
declare
  v_date     date := coalesce((p->>'bill_date')::date, (now() at time zone 'Asia/Kolkata')::date);
  v_fy       text := public.fy_of(v_date);
  v_seq      int;
  v_prefix   text;
  v_bill_no  text;
  v_cust     uuid;
  v_veh      uuid;
  v_bill     uuid;
  v_mobile   text := regexp_replace(coalesce(p->>'mobile',''), '\D', '', 'g');
  v_reg      text := upper(regexp_replace(coalesce(p->>'vehicle_no',''), '\s', '', 'g'));
  it         jsonb;
  pay        jsonb;
  i          int := 0;
begin
  -- billing an open job: close it in the same step, and refuse if another device already billed it
  if nullif(p->>'job_id', '') is not null then
    delete from public.jobs where id = (p->>'job_id')::uuid;
    if not found then raise exception 'This job has already been billed or discarded on another device'; end if;
  end if;

  if right(v_mobile, 10) <> v_mobile then v_mobile := right(v_mobile, 10); end if;
  if length(v_mobile) <> 10 then raise exception 'Mobile number must have 10 digits'; end if;
  if coalesce(trim(p->>'customer_name'),'') = '' then raise exception 'Customer name is required'; end if;
  if jsonb_array_length(coalesce(p->'items','[]'::jsonb)) = 0 then raise exception 'Add at least one part'; end if;

  -- customer (create or update name)
  insert into public.customers (name, mobile) values (trim(p->>'customer_name'), v_mobile)
  on conflict (mobile) do update set name = excluded.name
  returning id into v_cust;

  -- vehicle (create or update owner / make-model)
  if v_reg <> '' then
    insert into public.vehicles (reg_no, customer_id, make_model)
    values (v_reg, v_cust, nullif(trim(p->>'make_model'),''))
    on conflict (reg_no) do update
      set customer_id = excluded.customer_id,
          make_model  = coalesce(excluded.make_model, public.vehicles.make_model)
    returning id into v_veh;
  end if;

  -- next number for this financial year (row lock = no duplicates)
  insert into public.invoice_counters (fy, last_seq) values (v_fy, 0) on conflict do nothing;
  update public.invoice_counters set last_seq = last_seq + 1 where fy = v_fy returning last_seq into v_seq;
  select invoice_prefix into v_prefix from public.settings where id = 1;
  v_bill_no := v_prefix || '/' || v_fy || '/' || lpad(v_seq::text, 4, '0');

  insert into public.bills (bill_no, fy, seq, bill_date, customer_id, vehicle_id,
      customer_name, mobile, vehicle_no, make_model, odometer,
      taxable_total, cgst_total, sgst_total, discount_total, round_off, grand_total)
  values (v_bill_no, v_fy, v_seq, v_date, v_cust, v_veh,
      trim(p->>'customer_name'), v_mobile, nullif(v_reg,''), nullif(trim(p->>'make_model'),''),
      nullif(p->>'odometer','')::int,
      (p->>'taxable_total')::numeric, (p->>'cgst_total')::numeric, (p->>'sgst_total')::numeric,
      coalesce((p->>'discount_total')::numeric, 0),
      (p->>'round_off')::numeric, (p->>'grand_total')::numeric)
  returning id into v_bill;

  for it in select * from jsonb_array_elements(p->'items') loop
    i := i + 1;
    insert into public.bill_items (bill_id, sn, description, hsn, qty, price, price_incl_gst,
        discount, gst_rate, taxable, cgst, sgst, amount)
    values (v_bill, i, trim(it->>'description'), nullif(trim(it->>'hsn'),''),
        (it->>'qty')::numeric, (it->>'price')::numeric, (it->>'price_incl_gst')::boolean,
        coalesce((it->>'discount')::numeric, 0), (it->>'gst_rate')::numeric,
        (it->>'taxable')::numeric, (it->>'cgst')::numeric, (it->>'sgst')::numeric,
        (it->>'amount')::numeric);

    -- remember this part for next time
    insert into public.parts (name, hsn, gst_rate, last_price, price_incl_gst, updated_at)
    values (trim(it->>'description'), nullif(trim(it->>'hsn'),''), (it->>'gst_rate')::numeric,
            (it->>'price')::numeric, (it->>'price_incl_gst')::boolean, now())
    on conflict (name) do update set hsn = excluded.hsn, gst_rate = excluded.gst_rate,
      last_price = excluded.last_price, price_incl_gst = excluded.price_incl_gst, updated_at = now();
  end loop;

  -- payment made at the counter (optional; none = fully pending)
  pay := p->'payment';
  if pay is not null and coalesce((pay->>'amount')::numeric, 0) > 0 then
    insert into public.payments (bill_id, paid_on, amount, mode)
    values (v_bill, v_date, least((pay->>'amount')::numeric, (p->>'grand_total')::numeric), pay->>'mode');
  end if;

  return jsonb_build_object('id', v_bill, 'bill_no', v_bill_no);
end $$;

-- =====================================================================
-- Security: only logged-in users can see or change anything.
-- Turn OFF public sign-ups in Supabase so only your account exists.
-- =====================================================================
alter table public.settings         enable row level security;
alter table public.customers        enable row level security;
alter table public.vehicles         enable row level security;
alter table public.parts            enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.bills            enable row level security;
alter table public.bill_items       enable row level security;
alter table public.payments         enable row level security;

do $$
declare t text;
begin
  foreach t in array array['settings','customers','vehicles','parts','invoice_counters','bills','bill_items','payments'] loop
    execute format('drop policy if exists "signed in can read" on public.%I', t);
    execute format('drop policy if exists "signed in can add" on public.%I', t);
    execute format('drop policy if exists "signed in can update" on public.%I', t);
    execute format('create policy "signed in can read" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "signed in can add" on public.%I for insert to authenticated with check (true)', t);
    execute format('create policy "signed in can update" on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;
end $$;
-- No delete policies anywhere: nothing can be deleted from the app.

-- Table permissions for signed-in users (newer Supabase projects don't grant these automatically).
-- Row-level security above still applies; there is deliberately no DELETE.
grant usage on schema public to authenticated;
grant select, insert, update on
  public.settings, public.customers, public.vehicles, public.parts,
  public.invoice_counters, public.bills, public.bill_items, public.payments
  to authenticated;
grant select on public.bill_balances to authenticated;
revoke delete, truncate on all tables in schema public from authenticated;

revoke all on all tables in schema public from anon;
-- open jobs can be discarded, so they (and only they) allow delete
alter table public.jobs enable row level security;
drop policy if exists "signed in can read" on public.jobs;
drop policy if exists "signed in can add" on public.jobs;
drop policy if exists "signed in can update" on public.jobs;
drop policy if exists "signed in can discard" on public.jobs;
create policy "signed in can read" on public.jobs for select to authenticated using (true);
create policy "signed in can add" on public.jobs for insert to authenticated with check (true);
create policy "signed in can update" on public.jobs for update to authenticated using (true) with check (true);
create policy "signed in can discard" on public.jobs for delete to authenticated using (true);
grant select, insert, update, delete on public.jobs to authenticated;
revoke all on public.jobs from anon;

revoke execute on function public.issue_bill(jsonb) from public, anon;
grant execute on function public.issue_bill(jsonb) to authenticated;
