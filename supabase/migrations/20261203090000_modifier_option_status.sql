-- Options a restaurant stops offering are marked discontinued, not deleted.
--
-- Deleting would cascade to the option's nutrition history and to any prices
-- recorded for it by hand. Menu items and sizes already work this way.

alter table public.modifier_options
  add column status public.catalog_status not null default 'active';

create index modifier_options_active_idx on public.modifier_options (group_id) where status = 'active';
