import { renderToStaticMarkup } from 'react-dom/server';
import { Route, Routes } from 'react-router-dom';
import { StaticRouter } from 'react-router-dom/server';
import { describe, expect, it } from 'vitest';
import { AppLayout } from './AppLayout';

describe('AppLayout', () => {
  it.each([
    ['/search', 'Rezultate'],
    ['/appointments', 'Istoric'],
  ])('renders %s in the shared shell', (path, heading) => {
    const markup = renderToStaticMarkup(
      <StaticRouter location={path}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/search" element={<h1>Rezultate</h1>} />
            <Route path="/appointments" element={<h1>Istoric</h1>} />
          </Route>
        </Routes>
      </StaticRouter>,
    );

    expect(markup).toMatch(/<header[^>]*>.*<nav[^>]*aria-label="Navigare principală"/);
    expect(markup).toContain('href="/search"');
    expect(markup).toContain('href="/appointments"');
    expect(markup).toMatch(new RegExp(`<main[^>]*><h1>${heading}</h1></main>`));
  });
});
