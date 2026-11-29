import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInPage } from './SignInPage';

const sendMagicLink = vi.fn<(email: string) => Promise<void>>();

vi.mock('./authActions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./authActions')>();
  return {
    ...actual,
    sendMagicLink: (email: string) => sendMagicLink(email),
    signInWithGoogle: vi.fn(),
  };
});

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('SignInPage', () => {
  beforeEach(() => {
    sendMagicLink.mockReset();
  });

  it('explains an invalid email instead of sending a link', async () => {
    render(<SignInPage />);
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Enter an email address');
    expect(sendMagicLink).not.toHaveBeenCalled();
  });

  it('confirms where the link was sent', async () => {
    sendMagicLink.mockResolvedValue();
    render(<SignInPage />);
    await userEvent.type(screen.getByLabelText('Email'), '  sam@example.test ');
    await userEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));

    expect(sendMagicLink).toHaveBeenCalledWith('sam@example.test');
    expect(await screen.findByText('Check your inbox')).toBeInTheDocument();
  });

  it('shows a recoverable error when sending fails', async () => {
    sendMagicLink.mockRejectedValue(new Error('network'));
    render(<SignInPage />);
    await userEvent.type(screen.getByLabelText('Email'), 'sam@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
  });
});
