import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ElementType,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
} from 'react';
import { useTranslation } from '@/i18n';
import { useEditMode } from '@/lib/edit-mode';
import { useContentEditor } from '@/lib/content/useContentEditor';
import './EditableText.css';

interface EditableTextProps {
  tKey: string;
  as?: ElementType;
  className?: string;
  /**
   * Extra attributes for the rendered element — notably `href`, so a contact
   * link can be `<a href="mailto:…">` and still be editable.
   *
   * Without this, wiring the visible text of a link meant nesting a span inside
   * the anchor, which changes the visitor DOM. With it the anchor itself is the
   * rendered element and the markup is unchanged. Derive the href from the same
   * translation key as the text so editing the address updates both, rather
   * than leaving a link pointing at the old one.
   */
  elementProps?: Record<string, string | undefined>;
  /**
   * Long-form copy: the value is several paragraphs, separated by a blank line.
   *
   * Two things change. The value renders as one `<p>` per paragraph instead of
   * as a bare string, so `as` must be a tag that may contain paragraphs (a
   * `div`, not a `p`). And Enter always inserts a newline in the editor, where
   * Cmd/Ctrl+Enter or leaving the field saves. Without the prop that rule
   * only applies to a value that already contains a newline, which leaves no
   * way to type the first paragraph break into a single-paragraph value.
   */
  multiline?: boolean;
}

/** Interactive tags cannot legally contain a textarea, and an anchor would
 *  navigate on click instead of opening the editor. */
function isInteractive(tag: ElementType): boolean {
  return tag === 'a' || tag === 'button';
}

/** One `<p>` per blank-line-separated block; a single newline stays inside its
 *  paragraph and collapses to a space like any other whitespace. */
function renderParagraphs(value: string) {
  return value
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== '')
    .map((paragraph, index) => <p key={index}>{paragraph}</p>);
}

function autosize(el: HTMLTextAreaElement): void {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

export function EditableText({
  tKey,
  as = 'span',
  className,
  elementProps,
  multiline: longForm = false,
}: EditableTextProps) {
  const { t, lang } = useTranslation();
  const { canEdit } = useEditMode();
  const { saveOverride, saving } = useContentEditor();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cancelledRef = useRef(false);

  const value = t(tKey);
  const Tag = as;
  const content = longForm ? renderParagraphs(value) : value;

  const startEditing = useCallback(() => {
    cancelledRef.current = false;
    setDraft(value);
    setFailed(false);
    setEditing(true);
  }, [value]);

  const commit = useCallback(
    async (next: string) => {
      if (next === value) {
        setFailed(false);
        setEditing(false);
        return;
      }
      const { error } = await saveOverride(tKey, lang, next);
      if (error) {
        // Keep edit mode open so the typed text is not lost.
        setFailed(true);
        return;
      }
      setFailed(false);
      setEditing(false);
    },
    [lang, saveOverride, tKey, value],
  );

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    setDraft(value);
    setFailed(false);
    setEditing(false);
  }, [value]);

  useEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (!el) return;
    autosize(el);
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);

  useEffect(() => {
    // A failed save re-enables the textarea — hand focus back so the typed
    // text can be corrected and retried without a second click.
    if (failed) textareaRef.current?.focus();
  }, [failed]);

  if (!canEdit) {
    return (
      <Tag className={className} {...elementProps}>
        {content}
      </Tag>
    );
  }

  const multiline = longForm || value.includes('\n');

  /*
   * An admin who clears a field would otherwise have no way to fill it again.
   * The element renders its value and nothing else, so an empty string collapses
   * it to a zero-size box: no text, no padding, nothing to click or tab to, and
   * the copy can only be restored from the database. It happened on the hero's
   * second title line in production.
   *
   * The placeholder exists only on this branch, which `canEdit` already guards,
   * so a visitor still gets the bare empty tag — an emptied line stays empty on
   * the public site, which is what emptying it meant.
   */
  const isEmpty = value.trim() === '';

  const handleDisplayKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    startEditing();
  };

  const handleEditKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
      return;
    }
    if (event.key !== 'Enter') return;
    if (multiline && !event.metaKey && !event.ctrlKey) return;
    event.preventDefault();
    void commit(event.currentTarget.value);
  };

  const status = saving ? (
    <span className="editable-text__status">{t('editSaving')}</span>
  ) : failed ? (
    <span className="editable-text__error" role="alert">
      {t('editError')}
    </span>
  ) : null;

  const EditTag = isInteractive(Tag) ? 'span' : Tag;

  if (editing) {
    return (
      <EditTag className={`editable-text editable-text--editing ${className ?? ''}`.trim()}>
        <textarea
          ref={textareaRef}
          className="editable-text__input"
          value={draft}
          rows={1}
          disabled={saving}
          onChange={(event) => {
            setDraft(event.target.value);
            autosize(event.target);
          }}
          onKeyDown={handleEditKeyDown}
          onBlur={(event) => {
            if (cancelledRef.current || saving) return;
            void commit(event.target.value);
          }}
        />
        {status}
      </EditTag>
    );
  }

  return (
    <Tag
      className={`editable-text ${isEmpty ? 'editable-text--empty ' : ''}${className ?? ''}`.trim()}
      {...elementProps}
      role="button"
      tabIndex={0}
      onClick={(event: ReactMouseEvent<HTMLElement>) => {
        event.preventDefault();
        startEditing();
      }}
      onKeyDown={handleDisplayKeyDown}
    >
      {isEmpty ? <span className="editable-text__placeholder">{t('editEmpty')}</span> : content}
      {status}
    </Tag>
  );
}
