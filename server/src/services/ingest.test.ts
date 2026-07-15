import { describe, expect, it } from 'vitest';
import { buildIngestDescription, buildIngestSummary } from './ingest.js';

describe('buildIngestSummary', () => {
  it('includes app name and feedback label', () => {
    expect(
      buildIngestSummary('Vaultline Demo', 'feedback', {
        username: 'jane',
        email: 'jane@example.com',
        message: 'Love the app',
        title: 'Great UX',
      })
    ).toBe('[Vaultline Demo] Feedback: Great UX');
  });

  it('falls back to truncated message when title is missing', () => {
    const summary = buildIngestSummary('MyApp', 'report', {
      username: 'jane',
      email: 'jane@example.com',
      message: 'The save button does not work on mobile.',
    });
    expect(summary).toBe('[MyApp] Report: The save button does not work on mobile.');
  });
});

describe('buildIngestDescription', () => {
  it('escapes HTML and includes user fields', () => {
    const html = buildIngestDescription({
      username: 'jane<script>',
      email: 'jane@example.com',
      message: 'Line 1\nLine 2',
    });
    expect(html).toContain('jane&lt;script&gt;');
    expect(html).toContain('jane@example.com');
    expect(html).toContain('Line 1<br>Line 2');
    expect(html).not.toContain('<script>');
  });
});
