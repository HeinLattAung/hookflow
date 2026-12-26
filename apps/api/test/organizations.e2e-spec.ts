import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { MembersService } from '../src/organizations/members.service.js';
import { createApp, TestUser } from './helpers.js';

describe('organizations and roles (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: TestUser;
  let organizationId: string;
  let projectId: string;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    owner = await TestUser.register(app);
    organizationId = await owner.createOrganization();
    projectId = await owner.createProject(organizationId);
  });
  afterAll(() => app.close());

  const memberPath = (userId: string, organization = organizationId) =>
    `/v1/organizations/${organization}/members/${userId}`;

  /** Reads every route from the OpenAPI document, so new routes are covered too. */
  async function routes() {
    const { body } = await request(app.getHttpServer()).get('/docs-json');
    const { paths } = body as { paths: Record<string, object> };
    return Object.entries(paths).flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => ({
        name: `${method} ${path}`,
        method: method as 'get',
        isTenant: /\{(organizationId|projectId)\}/.test(path),
        path: path
          .replace('{organizationId}', organizationId)
          .replace('{projectId}', projectId)
          .replace(/\{\w+\}/g, owner.id),
      })),
    );
  }

  describe('tenant isolation', () => {
    it('answers 404 to an outsider on every tenant route', async () => {
      const outsider = await TestUser.register(app);
      await outsider.createOrganization();
      const tenantRoutes = (await routes()).filter(({ isTenant }) => isTenant);
      expect(tenantRoutes.length).toBeGreaterThanOrEqual(13);
      for (const { method, path, name } of tenantRoutes) {
        const { status } = await outsider.call(method, path);
        expect(status, name).toBe(404);
      }
    });

    it('answers 401 without a token on every route that is not public', async () => {
      const open: string[] = [];
      for (const { method, path, name } of await routes()) {
        const { status } = await request(app.getHttpServer())[method](path);
        if (status !== 401) open.push(name);
      }
      // auth/refresh is public too, but needs its cookie, so it also answers 401.
      expect(open.sort()).toEqual([
        'get /health',
        'get /health/ready',
        'post /v1/auth/login',
        'post /v1/auth/logout',
        'post /v1/auth/register',
      ]);
    });

    it('lists only the caller’s organizations', async () => {
      const outsider = await TestUser.register(app);
      const own = await outsider.createOrganization();
      const { body } = await outsider.call('get', '/v1/organizations');
      expect((body as { id: string }[]).map(({ id }) => id)).toEqual([own]);
    });

    it('answers 404 to a malformed id', () =>
      owner.call('get', '/v1/projects/not-a-uuid').expect(404));
  });

  describe('roles', () => {
    it('lets a viewer read but not manage', async () => {
      const viewer = await owner.addMember(organizationId, 'viewer');
      const organization = `/v1/organizations/${organizationId}`;
      await viewer.call('get', organization).expect(200);
      await viewer.call('get', `/v1/projects/${projectId}`).expect(200);
      await viewer
        .call('post', `${organization}/projects`, { name: 'X', slug: 'xx' })
        .expect(403);
      await viewer
        .call('post', `/v1/projects/${projectId}/api-keys`, { name: 'X' })
        .expect(403);
      await viewer.call('get', `${organization}/audit-logs`).expect(403);
      await viewer.call('delete', memberPath(owner.id)).expect(403);
      await viewer
        .call('patch', memberPath(viewer.id), { role: 'owner' })
        .expect(403);
    });

    it('stops an admin from creating, demoting or removing owners', async () => {
      const admin = await owner.addMember(organizationId, 'admin');
      const developer = await admin.addMember(organizationId, 'developer');
      for (const userId of [admin.id, developer.id]) {
        await admin
          .call('patch', memberPath(userId), { role: 'owner' })
          .expect(403);
      }
      await admin
        .call('patch', memberPath(owner.id), { role: 'viewer' })
        .expect(403);
      await admin.call('delete', memberPath(owner.id)).expect(403);
      await admin
        .call('patch', memberPath(developer.id), { role: 'viewer' })
        .expect(200);
    });

    it('applies a demotion and a removal to tokens already issued', async () => {
      const admin = await owner.addMember(organizationId, 'admin');
      const auditLogs = `/v1/organizations/${organizationId}/audit-logs`;
      await admin.call('get', auditLogs).expect(200);
      await owner
        .call('patch', memberPath(admin.id), { role: 'viewer' })
        .expect(200);
      await admin.call('get', auditLogs).expect(403);
      await owner.call('delete', memberPath(admin.id)).expect(204);
      await admin.call('get', auditLogs).expect(404);
    });

    it('lets a member leave, but not the last owner', async () => {
      const viewer = await owner.addMember(organizationId, 'viewer');
      await viewer.call('delete', memberPath(viewer.id)).expect(204);
      await owner.call('delete', memberPath(owner.id)).expect(409);
      await owner
        .call('patch', memberPath(owner.id), { role: 'admin' })
        .expect(409);
    });

    it('keeps an owner when both owners leave at once', async () => {
      const first = await TestUser.register(app);
      const organization = await first.createOrganization();
      const second = await first.addMember(organization, 'owner');
      const members = app.get(MembersService);
      const leave = ({ id }: TestUser) =>
        members.remove({ userId: id, ip: null }, organization, id);

      // One attempt can pass by lucky timing, so race repeatedly.
      for (let round = 0; round < 25; round++) {
        const results = await Promise.allSettled([leave(first), leave(second)]);
        expect(results.map(({ status }) => status).sort()).toEqual([
          'fulfilled',
          'rejected',
        ]);
        await prisma.organizationMember.createMany({
          data: [first, second].map(({ id }) => ({
            organizationId: organization,
            userId: id,
            role: 'owner' as const,
          })),
          skipDuplicates: true,
        });
      }
    });

    it('rejects unknown emails and existing members', async () => {
      const path = `/v1/organizations/${organizationId}/members`;
      await owner
        .call('post', path, { email: 'nobody@example.com', role: 'viewer' })
        .expect(404);
      await owner
        .call('post', path, { email: owner.email, role: 'viewer' })
        .expect(409);
    });
  });

  describe('projects', () => {
    it('frees the slug of a deleted project and hides the project', async () => {
      const id = await owner.createProject(organizationId, 'reused');
      const path = `/v1/organizations/${organizationId}/projects`;
      const body = { name: 'Copy', slug: 'reused' };
      await owner.call('post', path, body).expect(409);
      await owner.call('delete', `/v1/projects/${id}`).expect(204);
      await owner.call('get', `/v1/projects/${id}`).expect(404);
      await owner.call('post', path, body).expect(201);
    });

    it('renames a project', async () => {
      const { body } = await owner
        .call('patch', `/v1/projects/${projectId}`, { name: 'Renamed' })
        .expect(200);
      expect(body).toMatchObject({ id: projectId, name: 'Renamed' });
    });
  });

  describe('API keys', () => {
    const createKey = async (project: string, input: object = {}) => {
      const { body } = await owner
        .call('post', `/v1/projects/${project}/api-keys`, {
          name: 'CI',
          ...input,
        })
        .expect(201);
      return body as { id: string; key: string; prefix: string };
    };
    const useKey = (key: string) =>
      request(app.getHttpServer())
        .get('/v1/api-key')
        .set('Authorization', `Bearer ${key}`);

    it('shows the key once and stores only its hash', async () => {
      const { id, key, prefix } = await createKey(projectId);
      expect(key).toMatch(/^hf_live_[\w-]{43}$/);
      expect(key.startsWith(prefix)).toBe(true);
      await useKey(key).expect(200, { projectId, id, name: 'CI' });

      const list = await owner.call(
        'get',
        `/v1/projects/${projectId}/api-keys`,
      );
      expect(list.text).toContain(prefix);
      expect(list.text).not.toContain(key);
      expect(list.text).not.toContain('keyHash');
      const row = await prisma.apiKey.findUniqueOrThrow({
        where: { projectId_id: { projectId, id } },
      });
      expect(JSON.stringify(row)).not.toContain(key);
      expect(row.lastUsedAt).not.toBeNull();
    });

    it('does not mix up keys and user tokens', async () => {
      const { key } = await createKey(projectId);
      await useKey(owner.token).expect(401);
      await request(app.getHttpServer())
        .get('/v1/me')
        .set('Authorization', `Bearer ${key}`)
        .expect(401);
    });

    it('rejects revoked, expired and unknown keys', async () => {
      const { id, key } = await createKey(projectId);
      const path = `/v1/projects/${projectId}/api-keys/${id}`;
      await owner.call('delete', path).expect(204);
      await useKey(key).expect(401);
      await owner.call('delete', path).expect(404);

      const expiring = await createKey(projectId, {
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
      await useKey(expiring.key).expect(200);
      await prisma.apiKey.update({
        where: { projectId_id: { projectId, id: expiring.id } },
        data: { expiresAt: new Date() },
      });
      await useKey(expiring.key).expect(401);
      await useKey(`hf_live_${'x'.repeat(43)}`).expect(401);
    });

    it('stops working when its project is deleted', async () => {
      const project = await owner.createProject(organizationId, 'doomed');
      const { key } = await createKey(project);
      await useKey(key).expect(200);
      await owner.call('delete', `/v1/projects/${project}`).expect(204);
      await useKey(key).expect(401);
    });

    it('cannot be revoked through another project', async () => {
      const { id, key } = await createKey(projectId);
      const other = await owner.createProject(organizationId, 'other');
      await owner
        .call('delete', `/v1/projects/${other}/api-keys/${id}`)
        .expect(404);
      await useKey(key).expect(200);
    });
  });

  describe('audit log', () => {
    it('records who did what, newest first, one page at a time', async () => {
      const user = await TestUser.register(app);
      const organization = await user.createOrganization();
      const project = await user.createProject(organization);
      const created = await user.call(
        'post',
        `/v1/projects/${project}/api-keys`,
        { name: 'CI' },
      );
      const { id, key } = created.body as { id: string; key: string };
      await user
        .call('delete', `/v1/projects/${project}/api-keys/${id}`)
        .expect(204);

      const entries: { action: string; actorUserId: string }[] = [];
      let cursor = '';
      do {
        const { body, text } = await user
          .call(
            'get',
            `/v1/organizations/${organization}/audit-logs?limit=3${cursor}`,
          )
          .expect(200);
        expect(text).not.toContain(key);
        const page = body as {
          data: typeof entries;
          nextCursor: string | null;
        };
        entries.push(...page.data);
        cursor = page.nextCursor ? `&cursor=${page.nextCursor}` : '';
      } while (cursor);

      expect(entries.map(({ action }) => action)).toEqual([
        'api_key.revoked',
        'api_key.created',
        'project.created',
        'organization.created',
      ]);
      expect(entries.every((e) => e.actorUserId === user.id)).toBe(true);
    });

    it('names people and things, also after they are gone', async () => {
      const [boss, friend] = await Promise.all([
        TestUser.register(app),
        TestUser.register(app),
      ]);
      const organization = await boss.createOrganization();
      const project = await boss.createProject(organization);
      const members = `/v1/organizations/${organization}/members`;
      await boss
        .call('post', members, { email: friend.email, role: 'viewer' })
        .expect(201);
      await boss.call('delete', `${members}/${friend.id}`).expect(204);
      const keys = `/v1/projects/${project}/api-keys`;
      const { body: key } = await boss.call('post', keys, { name: 'CI' });
      await boss
        .call('delete', `${keys}/${(key as { id: string }).id}`)
        .expect(204);
      await boss.call('delete', `/v1/projects/${project}`).expect(204);

      const read = async (query: string) => {
        const { body } = await boss
          .call('get', `/v1/organizations/${organization}/audit-logs${query}`)
          .expect(200);
        return (body as { data: { action: string }[] }).data;
      };
      const all = await read('');
      expect(all[0]).toMatchObject({
        action: 'project.deleted',
        actor: { name: 'Test', email: boss.email },
        projectName: 'Test',
        targetName: 'Test',
      });
      expect(all[1]).toMatchObject({
        action: 'api_key.revoked',
        targetName: 'CI',
      });
      expect(await read('?about=members')).toMatchObject([
        { action: 'member.removed', targetName: 'Test', projectName: null },
        { action: 'member.added', targetName: 'Test' },
      ]);
      await boss
        .call(
          'get',
          `/v1/organizations/${organization}/audit-logs?about=nothing`,
        )
        .expect(400);
    });

    it('records nothing when the change fails', async () => {
      const count = () => prisma.auditLog.count({ where: { organizationId } });
      const before = await count();
      await owner.call('delete', memberPath(owner.id)).expect(409);
      await owner.call('delete', memberPath(randomUUID())).expect(404);
      expect(await count()).toBe(before);
    });
  });
});
