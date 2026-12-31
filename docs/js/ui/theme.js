const KEY = 'sahwa-theme';
const media = matchMedia('(prefers-color-scheme: light)');

export const themeChoice = () => {
  try { return localStorage.getItem(KEY) ?? 'auto'; } catch { return 'auto'; }
};

export function applyTheme() {
  const choice = themeChoice();
  const light = choice === 'light' || (choice === 'auto' && media.matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]').content = light ? '#F7F9FC' : '#090B10';
}

export function setTheme(choice) {
  try { localStorage.setItem(KEY, choice); } catch { /* يبقى الاختيار لهذه الجلسة */ }
  applyTheme();
}

media.addEventListener('change', applyTheme);
