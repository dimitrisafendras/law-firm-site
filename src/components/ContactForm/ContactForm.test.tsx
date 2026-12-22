import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContactForm } from './ContactForm';
import en from '@/i18n/locales/en';
import { renderWithProviders } from '@/test/utils';

/**
 * The form used to hand its data to `console.log` and nothing else, with no
 * word to the visitor either way. These pin the three things that replaced it:
 * the message goes to `contact_messages`, the visitor is told what happened,
 * and a failure costs them nothing they typed.
 */

const insertResult = vi.hoisted(() => ({ error: null as { message: string } | null }));
const insert = vi.hoisted(() => vi.fn());
const from = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      from(table);
      return {
        insert: (row: unknown) => {
          insert(row);
          return Promise.resolve({ error: insertResult.error });
        },
      };
    },
  },
}));

async function fillIn() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(en.contactFormName), '  Maria Papadopoulou ');
  await user.type(screen.getByLabelText(en.contactFormEmail), 'maria@example.com');
  await user.type(screen.getByLabelText(en.contactFormMessage), 'A question about a share purchase.');
  return user;
}

describe('ContactForm', () => {
  beforeEach(() => {
    insertResult.error = null;
    insert.mockClear();
    from.mockClear();
  });

  it('stores the message, trimmed, with the site language and no phone', async () => {
    renderWithProviders(<ContactForm />);
    const user = await fillIn();
    await user.click(screen.getByRole('button', { name: en.contactFormSubmit }));

    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(from).toHaveBeenCalledWith('contact_messages');
    expect(insert).toHaveBeenCalledWith({
      name: 'Maria Papadopoulou',
      email: 'maria@example.com',
      phone: null,
      message: 'A question about a share purchase.',
      lang: 'en',
    });
  });

  it('confirms to the visitor and clears the fields once stored', async () => {
    renderWithProviders(<ContactForm />);
    const user = await fillIn();
    await user.click(screen.getByRole('button', { name: en.contactFormSubmit }));

    expect(await screen.findByText(en.contactFormSent)).toBeInTheDocument();
    expect(screen.getByLabelText(en.contactFormName)).toHaveValue('');
    expect(screen.getByLabelText(en.contactFormMessage)).toHaveValue('');
  });

  it('says so and keeps what was typed when the message cannot be stored', async () => {
    insertResult.error = { message: 'relation "contact_messages" does not exist' };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    renderWithProviders(<ContactForm />);
    const user = await fillIn();
    await user.click(screen.getByRole('button', { name: en.contactFormSubmit }));

    expect(await screen.findByRole('alert')).toHaveTextContent(en.contactFormError);
    expect(screen.getByLabelText(en.contactFormMessage)).toHaveValue(
      'A question about a share purchase.',
    );
    warn.mockRestore();
  });

  it('sends nothing when the hidden trap field has been filled in', async () => {
    const { container } = renderWithProviders(<ContactForm />);
    const user = await fillIn();
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]');
    expect(trap).not.toBeNull();
    await user.type(trap!, 'https://spam.example');
    await user.click(screen.getByRole('button', { name: en.contactFormSubmit }));

    expect(await screen.findByText(en.contactFormSent)).toBeInTheDocument();
    expect(insert).not.toHaveBeenCalled();
  });
});
