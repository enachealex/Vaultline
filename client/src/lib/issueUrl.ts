export function issuePageUrl(key: string): string {
  return `/issues/${key}`;
}

export function openIssueInNewTab(key: string): void {
  window.open(issuePageUrl(key), '_blank', 'noopener,noreferrer');
}
