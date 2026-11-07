-- Enterprise Base first-party seat orders. No changes to existing values.
begin;
alter table public.company_seat_orders
 drop constraint if exists company_seat_orders_plan_name_check;
alter table public.company_seat_orders
 add constraint company_seat_orders_plan_name_check
 check(plan_name in ('starter','pro','enterprise'));
commit;
