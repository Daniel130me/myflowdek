import { NextResponse } from 'next/server';
import { getPushPublicKey } from '@/server/nudges/push.service';

/**
 * GET /api/push/config — the public VAPID key browsers need to subscribe,
 * or null while push is not configured (the UI then hides the switch).
 * The key is public by design; nothing secret is returned.
 */
export async function GET() {
  return NextResponse.json({ publicKey: getPushPublicKey() });
}
