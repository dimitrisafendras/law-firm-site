import { type FormEvent, useState } from 'react';
import { useTranslation } from '@/i18n';
import { submitContactMessage, type ContactMessage } from '@/lib/contact';
import { Input } from '@/components/Input';
import { Textarea } from '@/components/Textarea';
import { Button } from '@/components/Button';
import './ContactForm.css';

interface ContactFormProps {
  /**
   * Delivers the message. Defaults to storing it in Supabase, which emails it
   * to the firm; a test or a story can pass its own.
   */
  onSubmit?: (data: ContactMessage) => Promise<{ error: string | null }>;
}

type Status = 'idle' | 'sending' | 'sent' | 'error';

export function ContactForm({ onSubmit = submitContactMessage }: ContactFormProps) {
  const { t, lang } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  // A field no person sees or tabs into. Anything that fills it in is a
  // script, and gets the same "sent" a person would without sending anything.
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<Status>('idle');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (status === 'sending') return;

    if (website !== '') {
      setStatus('sent');
      return;
    }

    setStatus('sending');
    const { error } = await onSubmit({ name, email, phone, message, lang });

    if (error) {
      // The visitor's text stays in the fields so they can try again.
      console.warn('[contact] message not sent:', error);
      setStatus('error');
      return;
    }

    setName('');
    setEmail('');
    setPhone('');
    setMessage('');
    setStatus('sent');
  }

  // Typing again after an outcome clears it, so a stale "sent" or "failed"
  // never sits beside a message that has not been submitted yet.
  function editing<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      if (status === 'sent' || status === 'error') setStatus('idle');
    };
  }

  const sending = status === 'sending';

  return (
    <form className="contact-form" onSubmit={handleSubmit} aria-busy={sending}>
      <div className="contact-form__row">
        <Input
          label={t('contactFormName')}
          placeholder={t('contactFormNamePlaceholder')}
          required
          maxLength={200}
          autoComplete="name"
          value={name}
          onChange={(e) => editing(setName)(e.target.value)}
        />
        <Input
          label={t('contactFormEmail')}
          type="email"
          placeholder={t('contactFormEmailPlaceholder')}
          required
          maxLength={320}
          autoComplete="email"
          value={email}
          onChange={(e) => editing(setEmail)(e.target.value)}
        />
      </div>
      <Input
        label={t('contactFormPhone')}
        type="tel"
        placeholder={t('contactFormPhonePlaceholder')}
        maxLength={50}
        autoComplete="tel"
        value={phone}
        onChange={(e) => editing(setPhone)(e.target.value)}
      />
      <Textarea
        label={t('contactFormMessage')}
        placeholder={t('contactFormMessagePlaceholder')}
        required
        rows={5}
        maxLength={5000}
        value={message}
        onChange={(e) => editing(setMessage)(e.target.value)}
      />
      <div className="contact-form__trap" aria-hidden="true">
        <label>
          Website
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
      </div>
      <Button type="submit" size="lg" disabled={sending}>
        {sending ? t('contactFormSending') : t('contactFormSubmit')}
      </Button>
      {/* Always in the DOM so screen readers announce the outcome when its
          text arrives; an element added together with its text is often not
          announced. */}
      <p
        className={`contact-form__status${status === 'error' ? ' contact-form__status--error' : ''}`}
        role={status === 'error' ? 'alert' : 'status'}
      >
        {status === 'sent' && t('contactFormSent')}
        {status === 'error' && t('contactFormError')}
      </p>
    </form>
  );
}
