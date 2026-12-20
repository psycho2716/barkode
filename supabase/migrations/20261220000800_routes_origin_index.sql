-- The per-company unique key on routes starts with company_id, so the origin port foreign key lost its
-- covering index (performance advisor: unindexed_foreign_keys).
create index routes_origin_port_id_idx on public.routes (origin_port_id);
