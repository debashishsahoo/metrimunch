-- A menu's builds, rules and ingredients must all belong to the same item and restaurant.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

-- A second item on the sample menu, with its own option.
insert into public.menu_items (id, vendor_id, slug, name, is_sample)
values ('40000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000201', 'burrito', 'Burrito', true);
insert into public.menu_item_variants (id, menu_item_id, slug, size_label, is_default)
values ('40000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'regular', 'Regular', true);
insert into public.modifier_groups (id, variant_id, slug, name, min_select, max_select)
values ('40000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002', 'filling', 'Filling', 1, 1);
insert into public.modifier_options (id, group_id, slug, label, action, component_id)
values ('40000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000003', 'chicken', 'Chicken',
        'select', '00000000-0000-4000-8000-000000000403');

-- A different restaurant's ingredient.
insert into public.vendors (id, slug, name, vendor_type, is_sample)
values ('40000000-0000-4000-8000-000000000010', 'other-sample-bar', 'Other Sample Bar', 'restaurant_chain', true);
insert into public.components (id, vendor_id, slug, name, component_class)
values ('40000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000010', 'rice', 'Rice', 'base');

select throws_ok(
  $$ insert into public.menu_configuration_options (configuration_id, option_id)
     values ('00000000-0000-4000-8000-000000000601', '40000000-0000-4000-8000-000000000004') $$,
  '23514', null, 'an official bowl build cannot use the burrito''s options'
);

select throws_ok(
  $$ insert into public.modifier_option_rules (option_id, other_option_id, rule_type)
     values ('00000000-0000-4000-8000-000000000511', '40000000-0000-4000-8000-000000000004', 'excludes') $$,
  '23514', null, 'option rules cannot span two menu items'
);

select throws_ok(
  $$ insert into public.variant_components (variant_id, component_id, portion_quantity, portion_unit)
     values ('00000000-0000-4000-8000-000000000303', '40000000-0000-4000-8000-000000000011', 100, 'g') $$,
  '23514', null, 'a menu item cannot use another restaurant''s ingredient'
);

select lives_ok(
  $$ insert into public.modifier_option_rules (option_id, other_option_id, rule_type)
     values ('00000000-0000-4000-8000-000000000521', '00000000-0000-4000-8000-000000000522', 'excludes') $$,
  'rules between options of the same item are accepted'
);

select * from finish();
rollback;
