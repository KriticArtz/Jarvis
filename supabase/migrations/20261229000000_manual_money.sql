-- =============================================================================
-- Manual money tracking (no bank link needed)
--
-- People without a linked bank add accounts and balances by hand, log
-- spending and income, and import a bank's CSV export. These rows live in the
-- same tables as bank data, so every screen and projection works the same:
--
--   * each user gets at most one 'manual' row in financial_connections
--     ("Added by you"), created on first use; item_id = 'manual:<user id>'
--   * financial_transactions.entry_source says where a row came from:
--       bank    synced from Plaid (read-only for the user, as before)
--       manual  logged by the user (also moves the account's balance)
--       import  from a CSV the user uploaded (history; balances untouched)
--
-- Users may write ONLY rows under their own manual connection. Bank-synced
-- rows stay read-only, exactly as before. merchant_website, pending and other
-- provider fields are never writable by users.
-- =============================================================================

alter table public.financial_connections drop constraint if exists financial_connections_provider_check;
alter table public.financial_connections add constraint financial_connections_provider_check check (provider in ('plaid', 'manual'));
create unique index financial_connections_one_manual_per_user on public.financial_connections (user_id) where provider = 'manual';

alter table public.financial_transactions
  add column entry_source text not null default 'bank' check (entry_source in ('bank', 'manual', 'import'));

-- -----------------------------------------------------------------------------
-- Row Level Security: writes only under the user's own manual connection
-- -----------------------------------------------------------------------------
create policy "financial_connections_insert_manual" on public.financial_connections
  for insert to authenticated
  with check (user_id = (select auth.uid()) and provider = 'manual' and item_id = 'manual:' || (select auth.uid())::text);

create policy "financial_accounts_write_manual" on public.financial_accounts
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.financial_connections c where c.id = connection_id and c.user_id = (select auth.uid()) and c.provider = 'manual')
  )
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.financial_connections c where c.id = connection_id and c.user_id = (select auth.uid()) and c.provider = 'manual')
  );

create policy "financial_transactions_write_manual" on public.financial_transactions
  for all to authenticated
  using (user_id = (select auth.uid()) and entry_source in ('manual', 'import'))
  with check (
    user_id = (select auth.uid())
    and entry_source in ('manual', 'import')
    and exists (select 1 from public.financial_connections c where c.id = connection_id and c.user_id = (select auth.uid()) and c.provider = 'manual')
    and exists (select 1 from public.financial_accounts a where a.id = account_id and a.connection_id = financial_transactions.connection_id and a.user_id = (select auth.uid()))
  );

grant insert (id, user_id, provider, item_id, institution_name, history_status) on public.financial_connections to authenticated;
grant insert (id, user_id, connection_id, provider_account_id, name, type, subtype, current_balance, credit_limit, last_synced_at),
  update (name, type, subtype, current_balance, credit_limit, last_synced_at),
  delete on public.financial_accounts to authenticated;
grant insert (id, user_id, connection_id, account_id, provider_transaction_id, date, name, merchant_key, merchant_name, amount, category, entry_source),
  update (account_id, date, name, merchant_key, merchant_name, amount, category),
  delete on public.financial_transactions to authenticated;
