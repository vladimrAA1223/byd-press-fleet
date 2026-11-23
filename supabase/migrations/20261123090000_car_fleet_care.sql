begin;

create table public.car_fleet_care (
  car_id text not null references public.cars(id) on update cascade on delete cascade,
  kind text not null,
  due_on date,
  fuel_pct smallint,
  primary key (car_id, kind),
  constraint car_fleet_care_valid_item check (
    (kind = 'fuel' and due_on is null and (fuel_pct is null or fuel_pct between 0 and 100))
    or
    (kind in ('casco', 'rca', 'itp', 'rovinieta', 'tyres') and fuel_pct is null)
  )
);

alter table public.car_fleet_care enable row level security;
revoke all on public.car_fleet_care from anon, public, authenticated;
grant select, insert, update on public.car_fleet_care to authenticated;

create policy "Invited fleet members can manage car status"
on public.car_fleet_care for all to authenticated
using (
  exists (
    select 1 from public.fleet_members as member
    where member.email = lower((select auth.jwt())->>'email')
  )
)
with check (
  exists (
    select 1 from public.fleet_members as member
    where member.email = lower((select auth.jwt())->>'email')
  )
);

notify pgrst, 'reload schema';
commit;
