import { issuePageUrl } from '../../lib/issueUrl';

interface IssueLinkProps {
  issueKey: string;
  children: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export function IssueLink({ issueKey, children, className = '', onClick }: IssueLinkProps) {
  return (
    <a
      href={issuePageUrl(issueKey)}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {children}
    </a>
  );
}
