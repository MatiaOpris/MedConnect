import { useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import { Button } from '../ui/button';
import { getInitialTheme, toggleTheme } from '../../styles/theme';

export function ThemeToggle() {
  const [theme, setTheme] = useState(getInitialTheme);
  const isDark = theme === 'dark';

  return (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      onClick={() => setTheme(toggleTheme(theme))}
      aria-label="Comută modul luminos/întunecat"
      aria-pressed={isDark}
      title={isDark ? 'Treci la modul luminos' : 'Treci la modul întunecat'}
    >
      {isDark ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5 text-foreground" />}
    </Button>
  );
}
