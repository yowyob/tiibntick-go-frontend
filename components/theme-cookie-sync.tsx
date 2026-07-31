"use client";

import { useEffect } from 'react';
import { useTheme } from 'next-themes';

export default function ThemeCookieSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!resolvedTheme) return;
    const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = `theme=${resolvedTheme}; path=/; expires=${expires}; SameSite=Lax`;
  }, [resolvedTheme]);

  return null;
}
