import { NextResponse } from 'next/server';

import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError, validationError } from '@/server/http/responses';
import { createTalentProposalSchema } from '@/server/talent/opportunity.schemas';
import {
  canManageOpportunityProposals,
  getOpportunityById,
  listProposalsForOpportunity,
  submitTalentProposal,
} from '@/server/talent/opportunity.service';

export async function GET(_request: Request, { params }: { params: Promise<{ opportunityId: string }> }) {
  try {
    const user = await requireAuthenticatedUser();
    const { opportunityId } = await params;
    const opportunity = await getOpportunityById(opportunityId, user.id);

    // Proposals are shown to whoever may act on them: the project's talent
    // managers. Everyone else (including the professionals who applied) gets
    // an empty list; a professional reads their own via /api/talent/proposals/me.
    if (await canManageOpportunityProposals(opportunity.id, user.id)) {
      const proposals = await listProposalsForOpportunity(opportunityId);
      return NextResponse.json({ proposals });
    }

    return NextResponse.json({ proposals: [] });
  } catch (error) {
    return apiError(error, 'GET /api/talent/opportunities/:opportunityId/proposals');
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ opportunityId: string }> }) {
  try {
    const user = await requireAuthenticatedUser();
    const { opportunityId } = await params;
    const parsed = createTalentProposalSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);

    const proposal = await submitTalentProposal(opportunityId, user.id, parsed.data);
    return NextResponse.json({ proposal }, { status: 201 });
  } catch (error) {
    return apiError(error, 'POST /api/talent/opportunities/:opportunityId/proposals');
  }
}
