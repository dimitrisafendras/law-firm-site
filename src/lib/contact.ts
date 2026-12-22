import { supabase } from '@/lib/supabase';

const TABLE = 'contact_messages';

export interface ContactMessage {
  name: string;
  email: string;
  phone: string;
  message: string;
  /** Site language the visitor was reading, so the firm knows how to reply. */
  lang: string;
}

/**
 * Store a contact-form message. The database emails it to the firm.
 *
 * The insert deliberately does not ask for the row back (no `.select()`):
 * visitors may write to `contact_messages` but not read it, so a returning
 * insert would be refused by row level security even though the write itself
 * is allowed. See `supabase/migrations/0006_contact_messages.sql`.
 *
 * Resolves to `{ error: null }` once the message is stored. Whether the
 * notification email then goes out is the database's business and is not
 * reported here: the stored row is the record, and an admin can read it even
 * if the email never arrives.
 */
export async function submitContactMessage(
  data: ContactMessage,
): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.from(TABLE).insert({
      name: data.name.trim(),
      email: data.email.trim(),
      phone: data.phone.trim() === '' ? null : data.phone.trim(),
      message: data.message.trim(),
      lang: data.lang,
    });
    return { error: error ? error.message : null };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : String(cause) };
  }
}
