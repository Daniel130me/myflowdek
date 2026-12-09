import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProjectSchema, createProjectFromTemplateSchema, updateProjectSchema } from './schemas';

describe('Project creation and update validation', () => {
  it('allows an unscheduled project and either individual date', () => {
    for (const dates of [{}, { startDate: '2026-12-09' }, { endDate: '2026-12-09' }]) {
      assert.equal(createProjectSchema.safeParse({ name: 'Project', ...dates }).success, true);
    }
  });
  it('allows same-day projects and rejects reversed schedules', () => {
    assert.equal(createProjectSchema.safeParse({ name: 'Project', startDate: '2026-12-09', endDate: '2026-12-09' }).success, true);
    assert.equal(createProjectSchema.safeParse({ name: 'Project', startDate: '2026-12-10', endDate: '2026-12-09' }).success, false);
  });
  it('rejects blank names and malformed dates', () => {
    assert.equal(createProjectSchema.safeParse({ name: '   ' }).success, false);
    assert.equal(createProjectSchema.safeParse({ name: 'Project', endDate: 'invalid' }).success, false);
    assert.equal(updateProjectSchema.safeParse({ name: '  ' }).success, false);
  });
  it('requires both dates for templates', () => {
    assert.equal(createProjectFromTemplateSchema.safeParse({ name: 'Project', templateId: 'website' }).success, false);
    assert.equal(createProjectFromTemplateSchema.safeParse({ name: 'Project', templateId: 'website', startDate: '2026-12-09', endDate: '2026-12-09' }).success, true);
  });
});
