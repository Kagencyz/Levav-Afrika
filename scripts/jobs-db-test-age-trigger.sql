-- Test database only: confirm the age gate for every fixture member, except fixtures
-- whose email starts with "unconfirmed-" (the age gate's own tests). Never runs in production.
create or replace function test_auto_age_confirm() returns trigger language plpgsql as $f$
begin
  if new.email not like 'unconfirmed-%' then
    insert into public.age_confirmations (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $f$;
create trigger test_auto_age_confirm after insert on public.users for each row execute function test_auto_age_confirm();
