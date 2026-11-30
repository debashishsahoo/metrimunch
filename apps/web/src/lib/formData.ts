/** A text field's trimmed value, or null when it's empty or missing. */
export function formText(form: FormData, name: string): string | null {
  const value = form.get(name);
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text === '' ? null : text;
}

/**
 * A number field's value: null when empty, NaN when it isn't a number, so
 * validation can tell "left blank" from "typed nonsense".
 */
export function formNumber(form: FormData, name: string): number | null {
  const text = formText(form, name);
  return text === null ? null : Number(text);
}
