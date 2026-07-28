import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError, setToken } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { User } from '../types';
import { Button } from '../components/ui/Button';
import { Input, Label } from '../components/ui/Input';
import { Avatar } from '../components/ui/Avatar';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user?.id, user?.name, user?.email]);

  if (!user) return null;

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const updates: { name?: string; email?: string } = {};
    if (trimmedName !== user.name) updates.name = trimmedName;
    if (trimmedEmail !== user.email) updates.email = trimmedEmail;

    if (!updates.name && !updates.email) {
      setProfileError('No changes to save');
      return;
    }

    setProfileSaving(true);
    try {
      const data = await api<{ user: User; token?: string }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      if (data.token) setToken(data.token);
      setUser(data.user);
      setProfileSuccess('Profile updated successfully');
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : 'Failed to update profile');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match');
      return;
    }
    if (newPassword.length < 12) {
      setPasswordError('New password must be at least 12 characters');
      return;
    }

    setPasswordSaving(true);
    try {
      await api<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Password updated successfully');
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Failed to change password');
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl p-6">
      <div className="mb-6 flex items-center gap-3">
        <Avatar name={user.name} />
        <div>
          <h1 className="text-xl font-semibold text-jira-gray-900">Your profile</h1>
          <p className="text-sm text-jira-gray-500">Update your account details and password</p>
        </div>
      </div>

      <section className="mb-6 rounded-lg border border-jira-gray-200 bg-jira-surface p-5">
        <h2 className="mb-4 text-sm font-semibold text-jira-gray-900">Account information</h2>
        <form onSubmit={handleProfileSubmit} className="space-y-4">
          <div>
            <Label htmlFor="profile-name">Name</Label>
            <Input
              id="profile-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setProfileError('');
                setProfileSuccess('');
              }}
              required
            />
          </div>
          <div>
            <Label htmlFor="profile-email">Email</Label>
            <Input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setProfileError('');
                setProfileSuccess('');
              }}
              required
            />
          </div>
          {profileError && <p className="text-sm text-red-600">{profileError}</p>}
          {profileSuccess && <p className="text-sm text-green-700">{profileSuccess}</p>}
          <Button type="submit" disabled={profileSaving}>
            {profileSaving ? 'Saving...' : 'Save changes'}
          </Button>
        </form>
      </section>

      <section className="rounded-lg border border-jira-gray-200 bg-jira-surface p-5">
        <h2 className="mb-4 text-sm font-semibold text-jira-gray-900">Change password</h2>
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div>
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setPasswordError('');
                setPasswordSuccess('');
              }}
              required
            />
          </div>
          <div>
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setPasswordError('');
                setPasswordSuccess('');
              }}
              required
              minLength={12}
            />
            <p className="mt-1 text-xs text-jira-gray-500">At least 12 characters</p>
          </div>
          <div>
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setPasswordError('');
                setPasswordSuccess('');
              }}
              required
              minLength={12}
            />
          </div>
          {passwordError && <p className="text-sm text-red-600">{passwordError}</p>}
          {passwordSuccess && <p className="text-sm text-green-700">{passwordSuccess}</p>}
          <Button type="submit" disabled={passwordSaving}>
            {passwordSaving ? 'Updating...' : 'Update password'}
          </Button>
        </form>
      </section>
    </div>
  );
}
