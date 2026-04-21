/**
 * `members` router — tenant member list + role management.
 *
 * Stubs for now; the invite flow in particular is bound up with email
 * templates (`@modules-fm/email`, update_15), so the mutations are
 * marked NOT_IMPLEMENTED. `list` is real — trivial query, used by the
 * dashboard as soon as it lands.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { tenantMembers, profiles, memberRole } from '@modules-fm/db/schema/core';

import { tenantProcedure } from '../procedures.js';
import { notImplemented } from '../errors.js';

const roleValues = memberRole.enumValues;

export const membersRouter = {
  /** List members of the current tenant, joined to their profile. */
  list: tenantProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select({
        userId: tenantMembers.userId,
        role: tenantMembers.role,
        createdAt: tenantMembers.createdAt,
        email: profiles.email,
        displayName: profiles.displayName,
      })
      .from(tenantMembers)
      .innerJoin(profiles, eq(profiles.id, tenantMembers.userId))
      .where(eq(tenantMembers.tenantId, context.tenant.id));
    return rows;
  }),

  /** Invite a user by email to the current tenant. */
  invite: tenantProcedure
    .input(
      z.object({
        email: z.string().email(),
        role: z.enum(roleValues).default('editor'),
      }),
    )
    .handler(async () => {
      throw notImplemented(
        'members.invite — requires @modules-fm/email (update_15) and invite token table',
      );
    }),

  /** Update a member's role. Owner-only. */
  updateRole: tenantProcedure
    .input(
      z.object({
        userId: z.string().uuid(),
        role: z.enum(roleValues),
      }),
    )
    .handler(async () => {
      throw notImplemented('members.updateRole');
    }),

  /** Remove a member from the current tenant. Owner-only. */
  remove: tenantProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('members.remove');
    }),
};
