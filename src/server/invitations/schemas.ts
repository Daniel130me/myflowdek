import { z } from 'zod';
import { INVITATION_ROLES } from './constants';

/** Validation for creating an invitation. */
export const createInvitationSchema = z.object({
  // Trim and lowercase first so " Ana@Example.com " is accepted and stored once.
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  role: z.enum(INVITATION_ROLES).default('MEMBER'),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
