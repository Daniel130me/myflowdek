'use client';

import { useSyncExternalStore } from 'react';
import { getInstallState, onInstallStateChange, type InstallState } from './install-prompt';

/** The device's install state, updated when the browser says it can or did install. */
export function useInstallState(): InstallState {
  return useSyncExternalStore(onInstallStateChange, getInstallState, () => 'unavailable');
}
