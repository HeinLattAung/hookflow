-- A deleted project must not keep its slug reserved.
ALTER TABLE projects DROP CONSTRAINT projects_organization_id_slug_key;
CREATE UNIQUE INDEX projects_active_slug_key ON projects (organization_id, slug) WHERE deleted_at IS NULL;
