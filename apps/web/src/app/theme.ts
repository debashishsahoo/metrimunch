/**
 * Follows the device's light/dark setting. Tokens switch on a `.dark` class
 * (see styles/tokens.css) so a manual override can be added later without
 * touching any component.
 */
export function followSystemTheme(): void {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => document.documentElement.classList.toggle('dark', query.matches);
  apply();
  query.addEventListener('change', apply);
}
