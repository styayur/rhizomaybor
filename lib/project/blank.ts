import {
  PROJECT_VERSION,
  SCHEMA_VERSION,
  siteProjectSchema,
  type PublicationStatus,
} from './schema';

/** Explicit identity, time and visibility keep a new project reproducible across clients. */
export function blankProject(input: {
  id: string;
  title: string;
  status: PublicationStatus;
  createdAt: string;
}) {
  const { id, status, createdAt } = input;
  const title = input.title.trim();
  const slug = id.replace(/[_-]+/g, '-').replace(/-$/, '');
  return siteProjectSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    projectVersion: PROJECT_VERSION,
    id, slug, name: title, status, createdAt, updatedAt: createdAt,
    config: { name: title, title, author: 'Author', description: '', url: 'https://example.org' },
    navigation: { id: 'nav-main', items: [] },
    theme: {
      id: 'theme-paper', name: 'Paper', mode: 'light',
      colors: {
        background: '#faf9f5', surface: '#ffffff', text: '#202822',
        muted: '#515954', accent: '#325645', border: '#c2c8c1',
      },
      typography: { heading: 'serif', body: 'sans', scale: 'balanced' },
      spacing: 'cozy', radius: 'soft', contentWidth: 'regular',
    },
    pages: [{
      id: 'page-home', slug: '/', title, status,
      sections: [{
        id: 'section-main', type: 'content', label: 'Content', layout: 'stack',
        variant: 'plain', status, components: [],
      }],
    }],
  });
}
