import { FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Input, Label } from '../components/ui/Input';
import { api } from '../lib/api';

interface InvitationDetails {
  name: string;
  email: string;
  expiresAt: string;
}

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [invitation, setInvitation] = useState<InvitationDetails | null>(null);
  const [validating, setValidating] = useState(Boolean(token));
  const [invalidMessage, setInvalidMessage] = useState(
    token ? '' : 'This invitation link is invalid or has expired.'
  );
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    let active = true;

    if (!token) {
      return () => {
        active = false;
      };
    }

    api<{ invitation: InvitationDetails }>('/auth/validate-invite', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then((data) => {
        if (active) setInvitation(data.invitation);
      })
      .catch(() => {
        if (active) setInvalidMessage('This invitation link is invalid or has expired.');
      })
      .finally(() => {
        if (active) setValidating(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError('');

    if (password !== confirmation) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await api('/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      window.history.replaceState({}, '', '/accept-invite');
      setAccepted(true);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to accept invitation');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-jira-gray-50 px-4">
      <div className="w-full max-w-md rounded-lg bg-jira-surface p-8 shadow">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded bg-jira-blue text-xl font-bold text-white">
            V
          </div>
          <h1 className="text-xl font-semibold">Set your Vaultline password</h1>
        </div>

        {validating ? (
          <p className="text-center text-sm text-jira-gray-500">Validating invitation...</p>
        ) : accepted ? (
          <div className="text-center">
            <p className="mb-5 text-sm text-jira-gray-700">
              Your password is set. You can now log in to Vaultline.
            </p>
            <Link to="/login" className="text-sm font-medium text-jira-blue hover:underline">
              Continue to log in
            </Link>
          </div>
        ) : invalidMessage || !invitation ? (
          <div className="text-center">
            <p className="mb-5 text-sm text-red-600">{invalidMessage}</p>
            <Link to="/login" className="text-sm font-medium text-jira-blue hover:underline">
              Return to log in
            </Link>
          </div>
        ) : (
          <>
            <p className="mb-5 text-sm text-jira-gray-600">
              Welcome, <span className="font-medium text-jira-gray-900">{invitation.name}</span>.
              Set a password for <span className="font-medium text-jira-gray-900">{invitation.email}</span>.
            </p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="invite-password">Password</Label>
                <Input
                  id="invite-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
                <p className="mt-1 text-xs text-jira-gray-500">Use at least 12 characters.</p>
              </div>
              <div>
                <Label htmlFor="invite-password-confirmation">Confirm password</Label>
                <Input
                  id="invite-password-confirmation"
                  type="password"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </div>
              {submitError && <p className="text-sm text-red-600">{submitError}</p>}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Setting password...' : 'Set password'}
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
