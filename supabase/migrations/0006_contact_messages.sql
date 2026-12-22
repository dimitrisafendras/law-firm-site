-- =============================================================================
-- 0006_contact_messages.sql
--
-- WHAT THIS DOES
--   Creates public.contact_messages, one row per message sent through the
--   contact form on the public site, and emails each new message to the firm.
--
--   Anyone -- signed in or not -- may INSERT, because the people who use the
--   form are visitors with no account. Nobody but an admin may read or delete.
--   An AFTER INSERT trigger hands the message to the Resend API through pg_net,
--   with the visitor's address as Reply-To so the firm can answer from its
--   inbox.
--
-- THE MESSAGE IS STORED FIRST, EMAILED SECOND
--   The row is the record. The email is a notification about it. Every way the
--   notification can fail -- no API key in Vault yet, Resend down, pg_net not
--   installed, the hourly cap below reached -- leaves the row in place and the
--   insert successful, so a message is never lost because an email could not
--   be sent. Until this table existed the form only wrote to the visitor's own
--   browser console.
--
-- SECRETS
--   The Resend API key is read from Supabase Vault, never from this file:
--
--     select vault.create_secret('<the key>', 'resend_api_key');
--
--   Two optional Vault secrets override the defaults compiled in below:
--     contact_notify_to     recipient           (default info@vkmlegal.gr)
--     contact_notify_from   From header         (default onboarding@resend.dev)
--
--   The default From is Resend's shared test sender. Resend only delivers from
--   it to the address the Resend account itself was created with, so with the
--   defaults the Resend account must belong to info@vkmlegal.gr. To send from
--   the firm's own domain instead, verify vkmlegal.gr in Resend and set
--   contact_notify_from to e.g. 'VKM Legal website <website@vkmlegal.gr>'.
--
-- RUN ORDER
--   SIXTH. Requires 0001_profiles_and_roles.sql (public.is_admin()).
--
-- RE-RUNNABLE
--   Yes. `create table if not exists`, `create or replace function`, and every
--   policy / trigger is dropped before being (re)created.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Extensions
-- -----------------------------------------------------------------------------

-- Async HTTP from Postgres. Lives in its own `net` schema.
create extension if not exists pg_net;

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------

create table if not exists public.contact_messages (
  id               uuid        primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  name             text        not null,
  email            text        not null,
  phone            text,
  message          text        not null,
  lang             text,
  email_request_id bigint,

  -- The form is open to the internet, so the database -- not the browser --
  -- is what bounds a row's size and shape.
  constraint contact_messages_name_len    check (char_length(btrim(name)) between 1 and 200),
  constraint contact_messages_email_shape check (char_length(email) <= 320 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  constraint contact_messages_phone_len   check (phone is null or char_length(phone) <= 50),
  constraint contact_messages_message_len check (char_length(btrim(message)) between 1 and 5000),
  constraint contact_messages_lang        check (lang is null or lang in ('en', 'el'))
);

comment on table  public.contact_messages                  is 'Messages sent through the public contact form. Insert-only for visitors; readable by admins.';
comment on column public.contact_messages.lang             is 'Site language the visitor was reading when they wrote.';
comment on column public.contact_messages.email_request_id is 'pg_net request id of the notification email, or null when none was attempted. Look it up in net._http_response.';

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);

-- -----------------------------------------------------------------------------
-- 2. Privileges and row level security
-- -----------------------------------------------------------------------------

alter table public.contact_messages enable row level security;

-- Start from nothing, then grant exactly what each role needs. Visitors may
-- write only the five columns the form has -- not id, created_at or the
-- notification bookkeeping column.
revoke all on public.contact_messages from anon, authenticated;

grant insert (name, email, phone, message, lang)
  on public.contact_messages to anon, authenticated;
grant select, delete
  on public.contact_messages to authenticated;

drop policy if exists contact_messages_insert_anyone on public.contact_messages;
drop policy if exists contact_messages_select_admin  on public.contact_messages;
drop policy if exists contact_messages_delete_admin  on public.contact_messages;

-- Anyone may send a message. There is deliberately no public SELECT policy, so
-- the client must insert WITHOUT asking for the row back.
create policy contact_messages_insert_anyone
  on public.contact_messages
  for insert
  to anon, authenticated
  with check (true);

create policy contact_messages_select_admin
  on public.contact_messages
  for select
  to authenticated
  using (public.is_admin());

create policy contact_messages_delete_admin
  on public.contact_messages
  for delete
  to authenticated
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. Notification email
-- -----------------------------------------------------------------------------

-- SECURITY DEFINER because the visitor's role can read neither Vault nor the
-- other rows counted for the hourly cap. BEFORE INSERT so the pg_net request id
-- can be written onto the row itself; pg_net only sends once the transaction
-- commits, so a rejected insert sends nothing.
create or replace function public.notify_contact_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key     text;
  notify_to   text;
  notify_from text;
  recent      integer;
begin
  -- Whatever the client sent for this column, the trigger owns it.
  new.email_request_id := null;

  begin
    select s.decrypted_secret into api_key
      from vault.decrypted_secrets s where s.name = 'resend_api_key';

    -- No key yet: store the message, send nothing.
    if api_key is null or api_key = '' then
      return new;
    end if;

    select s.decrypted_secret into notify_to
      from vault.decrypted_secrets s where s.name = 'contact_notify_to';
    select s.decrypted_secret into notify_from
      from vault.decrypted_secrets s where s.name = 'contact_notify_from';

    -- A flood of submissions must not become a flood of email or burn the
    -- provider's daily quota. Past the cap the rows are still stored.
    select count(*) into recent
      from public.contact_messages m
      where m.created_at > now() - interval '1 hour';

    if recent >= 30 then
      return new;
    end if;

    select net.http_post(
      url     := 'https://api.resend.com/emails',
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'Authorization', 'Bearer ' || api_key
      ),
      body    := jsonb_build_object(
        'from',     coalesce(nullif(notify_from, ''), 'VKM Legal website <onboarding@resend.dev>'),
        'to',       jsonb_build_array(coalesce(nullif(notify_to, ''), 'info@vkmlegal.gr')),
        'reply_to', new.email,
        'subject',  'Νέο μήνυμα από το vkmlegal.gr — ' || left(btrim(new.name), 80),
        'text',
             'Όνομα: '    || btrim(new.name)                              || E'\n'
          || 'Email: '    || new.email                                    || E'\n'
          || 'Τηλέφωνο: ' || coalesce(nullif(btrim(new.phone), ''), '—')  || E'\n'
          || 'Γλώσσα: '   || coalesce(new.lang, '—')                      || E'\n\n'
          || new.message                                                  || E'\n\n'
          || '— Στάλθηκε από τη φόρμα επικοινωνίας του vkmlegal.gr. '
          || 'Με «Απάντηση» γράφετε απευθείας στον αποστολέα.'
      )
    ) into new.email_request_id;
  exception when others then
    -- The notification is best-effort; the message itself must still be saved.
    raise warning 'contact_messages: notification not queued (%)', sqlerrm;
  end;

  return new;
end;
$$;

comment on function public.notify_contact_message() is 'Queues the notification email for a new contact message via pg_net + Resend. Never blocks the insert.';

revoke all on function public.notify_contact_message() from public;

drop trigger if exists notify_contact_message on public.contact_messages;

create trigger notify_contact_message
  before insert on public.contact_messages
  for each row
  execute function public.notify_contact_message();
