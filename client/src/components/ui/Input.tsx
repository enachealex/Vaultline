import { InputHTMLAttributes } from 'react';

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full rounded border border-jira-gray-200 px-3 py-2 text-sm outline-none focus:border-jira-blue focus:ring-1 focus:ring-jira-blue ${className}`}
      {...props}
    />
  );
}

export function Textarea({ className = '', ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded border border-jira-gray-200 px-3 py-2 text-sm outline-none focus:border-jira-blue focus:ring-1 focus:ring-jira-blue ${className}`}
      {...props}
    />
  );
}

export function Select({ className = '', children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`w-full rounded border border-jira-gray-200 px-3 py-2 text-sm outline-none focus:border-jira-blue ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-semibold uppercase text-jira-gray-500">
      {children}
    </label>
  );
}
