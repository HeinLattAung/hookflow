import { MemberRole } from '@hookflow/database';
import { z } from 'zod';
import { emailSchema, nameSchema, slugSchema } from '../common/schemas.js';

export const createOrganizationSchema = z.strictObject({
  name: nameSchema,
  slug: slugSchema,
});
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const addMemberSchema = z.strictObject({
  email: emailSchema,
  role: z.enum(MemberRole),
});
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const changeRoleSchema = z.strictObject({ role: z.enum(MemberRole) });
export type ChangeRoleInput = z.infer<typeof changeRoleSchema>;
