import type { MemberRole, Prisma } from '@hookflow/database';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { recordAudit } from '../audit/audit.js';
import type { Actor } from '../auth/request-context.js';
import { canAssign } from '../auth/roles.js';
import { conflictOnDuplicate } from '../common/conflict.js';
import { PrismaService } from '../database/prisma.service.js';
import type { AddMemberInput } from './organizations.schemas.js';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(organizationId: string) {
    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId },
      select: {
        role: true,
        createdAt: true,
        user: { select: { id: true, email: true, name: true } },
      },
      orderBy: { userId: 'asc' },
    });
    return members.map(({ user, role, createdAt }) => ({
      userId: user.id,
      email: user.email,
      name: user.name,
      role,
      joinedAt: createdAt,
    }));
  }

  /** The user must already have an account: there is no email service to invite with. */
  add(actor: Actor, organizationId: string, { email, role }: AddMemberInput) {
    return conflictOnDuplicate(
      this.withLock(actor, organizationId, async (tx, actorRole) => {
        assertCanAssign(actorRole, role);
        const [user] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM users WHERE lower(email) = ${email}`;
        if (!user) throw new NotFoundException('No user has this email');

        await tx.organizationMember.create({
          data: { organizationId, userId: user.id, role },
        });
        await recordAudit(tx, actor, {
          organizationId,
          action: 'member.added',
          targetType: 'user',
          targetId: user.id,
          metadata: { role },
        });
        return { userId: user.id, role };
      }),
      'This user is already a member',
    );
  }

  changeRole(
    actor: Actor,
    organizationId: string,
    userId: string,
    role: MemberRole,
  ) {
    return this.withLock(actor, organizationId, async (tx, actorRole) => {
      const current = await this.roleOf(tx, organizationId, userId);
      if (!current) throw new NotFoundException();
      assertCanAssign(actorRole, current);
      assertCanAssign(actorRole, role);
      if (role !== 'owner')
        await this.assertNotLastOwner(tx, organizationId, current);

      await tx.organizationMember.update({
        where: { organizationId_userId: { organizationId, userId } },
        data: { role },
      });
      await recordAudit(tx, actor, {
        organizationId,
        action: 'member.role_changed',
        targetType: 'user',
        targetId: userId,
        metadata: { from: current, to: role },
      });
      return { userId, role };
    });
  }

  /** Any member may leave. Removing someone else takes the right to manage them. */
  remove(actor: Actor, organizationId: string, userId: string): Promise<void> {
    return this.withLock(actor, organizationId, async (tx, actorRole) => {
      const current = await this.roleOf(tx, organizationId, userId);
      if (userId !== actor.userId) {
        // Before the 404, so that it is the same for members and strangers.
        assertCanAssign(actorRole, current ?? 'viewer');
      }
      if (!current) throw new NotFoundException();
      await this.assertNotLastOwner(tx, organizationId, current);

      await tx.organizationMember.delete({
        where: { organizationId_userId: { organizationId, userId } },
      });
      await recordAudit(tx, actor, {
        organizationId,
        action: 'member.removed',
        targetType: 'user',
        targetId: userId,
        metadata: { role: current },
      });
    });
  }

  /**
   * One membership change at a time per organization. Otherwise two owners could
   * demote each other at once and leave none.
   */
  private withLock<T>(
    actor: Actor,
    organizationId: string,
    work: (tx: Prisma.TransactionClient, actorRole: MemberRole) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
      // The guard checked before the lock. The actor may have lost the role since.
      const actorRole = await this.roleOf(tx, organizationId, actor.userId);
      if (!actorRole) throw new NotFoundException();
      return work(tx, actorRole);
    });
  }

  private async roleOf(
    tx: Prisma.TransactionClient,
    organizationId: string,
    userId: string,
  ): Promise<MemberRole | undefined> {
    const member = await tx.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    return member?.role;
  }

  private async assertNotLastOwner(
    tx: Prisma.TransactionClient,
    organizationId: string,
    current: MemberRole,
  ): Promise<void> {
    if (current !== 'owner') return;
    const owners = await tx.organizationMember.count({
      where: { organizationId, role: 'owner' },
    });
    if (owners === 1) {
      throw new ConflictException('An organization needs at least one owner');
    }
  }
}

function assertCanAssign(actor: MemberRole, target: MemberRole): void {
  if (!canAssign(actor, target)) {
    throw new ForbiddenException(`Your role cannot manage the ${target} role`);
  }
}
