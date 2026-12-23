import { describe, expect, it } from 'vitest';
import { injectMeta, metaFor } from '../hebdo.js';

const APP = `<html><head>
    <title>Cosmo générique</title>
    <meta name="robots" content="index, follow" />
    <meta name="description" content="générique" />
    <meta property="og:title" content="générique" />
    <meta name="twitter:image" content="https://thecosmo.app/og-card.png" />
  </head><body><div id="root"></div></body></html>`;

const TOKEN = '3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b';

describe('api/hebdo', () => {
  it('jeton inconnu : noindex et aucune donnée', () => {
    const html = injectMeta(APP, metaFor(null, TOKEN, 'fr', 'https://x.supabase.co'));
    expect(html).toContain('content="noindex, follow"');
    expect(html).not.toContain('content="index, follow"');
    expect(html).not.toContain('générique');
  });

  it('rapport partagé : titre, image OG du bucket, noindex par défaut', () => {
    const meta = metaFor(
      { display_name: 'Axel', indexable: false, has_image: true, snapshot: { tasksCompleted: 5, habitChecks: 3, habitSlots: 4 } },
      TOKEN,
      'fr',
      'https://x.supabase.co',
    );
    const html = injectMeta(APP, meta);
    expect(html).toContain('<title>Semaine partagée par Axel sur Cosmo</title>');
    expect(html).toContain(`https://x.supabase.co/storage/v1/object/public/weekly-share/${TOKEN}.png`);
    expect(html).toContain('5 tâches terminées, 75 %');
    expect(html).toContain('content="noindex, follow"');
  });

  it('indexable seulement si la RPC le dit', () => {
    const meta = metaFor({ display_name: null, indexable: true, has_image: false, snapshot: null }, TOKEN, 'en', '');
    expect(meta.indexable).toBe(true);
    expect(meta.url).toBe(`https://thecosmo.app/en/hebdo/${TOKEN}`);
    expect(injectMeta(APP, meta)).toContain('content="index, follow"');
  });

  it('échappe le nom choisi par l\'auteur', () => {
    const meta = metaFor({ display_name: '"><script>', indexable: false, has_image: false, snapshot: null }, TOKEN, 'fr', '');
    expect(injectMeta(APP, meta)).not.toContain('<script>');
  });

  it.each(["$'", '$`', '$&', '$$'])('rend tel quel un nom qui contient %s', (motif) => {
    const meta = metaFor({ display_name: `Lou ${motif}`, indexable: false, has_image: false, snapshot: null }, TOKEN, 'fr', '');
    const html = injectMeta(APP, meta);
    expect(html).toContain(`<title>Semaine partagée par Lou ${motif.replace('&', '&amp;')} sur Cosmo</title>`);
    expect(html.match(/<body>/g)).toHaveLength(1);
    expect(html.match(/<html>/g)).toHaveLength(1);
  });
});
