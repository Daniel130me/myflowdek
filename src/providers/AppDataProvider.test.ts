import assert from 'node:assert';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SessionProvider } from '@/components/providers/SessionProvider';
import { AppDataProvider, useAppData } from './AppDataProvider';
import { useAppStore } from '@/features/core/store/useAppStore';

/**
 * Wrap a component tree with the SessionProvider so that AppDataProvider's
 * useSession() call doesn't throw during server-side test rendering.
 */
function wrapWithSession(children: React.ReactNode): React.ReactElement {
  return React.createElement(SessionProvider, null, children);
}

test('AppDataProvider exposes shared state to layout and child components', () => {
  let layoutState: ReturnType<typeof useAppData> | null = null;
  let childState: ReturnType<typeof useAppData> | null = null;

  function LayoutComponent() {
    layoutState = useAppData();
    return React.createElement('div', null, React.createElement(ChildComponent));
  }

  function ChildComponent() {
    childState = useAppData();
    return React.createElement('span', null, 'child');
  }

  renderToStaticMarkup(
    wrapWithSession(
      React.createElement(
        AppDataProvider,
        null,
        React.createElement(LayoutComponent)
      )
    )
  );

  assert.ok(layoutState !== null);
  assert.ok(childState !== null);
  // Verify that both layout and child receive the EXACT same store instance reference
  assert.strictEqual(layoutState, childState);
});

test('useAppStore throws when called outside AppDataProvider', () => {
  function StandaloneComponent() {
    useAppStore();
    return null;
  }

  assert.throws(() => {
    renderToStaticMarkup(wrapWithSession(React.createElement(StandaloneComponent)));
  }, /must be used within a AppDataProvider/);
});
