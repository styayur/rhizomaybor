import { siteProjectSchema, type Component, type Page } from './schema';
import { createComponent, createSection, generateId } from './registry';

export const templates = [
  ['Academic', 'Marsh Lab · 湿地研究室', 'Field methods, papers and a student reading list', '#325645'],
  ['Digital Garden', 'Slow orchard · 缓慢果园', 'Growing questions, seed notes and a field journal', '#536326'],
  [
    'Engineering Portfolio',
    'Relay Works · 接力工坊',
    'Project outcomes, constraints and a build log',
    '#854621',
  ],
  [
    'Independent Publishing',
    'The Estuary · 河口季刊',
    'A lead essay, a letter and the issue archive',
    '#953854',
  ],
  ['Documentation', 'Open Optics · 开放光学', 'A short course with a worked example and exercises', '#34557d'],
  [
    'Personal Archive',
    'Box 04 · 私人档案馆',
    'A chronological index with provenance and catalogue entries',
    '#594574',
  ],
] as const;

function block(type: string, values: Record<string, unknown> = {}) {
  const c = createComponent(type);
  for (const [key, value] of Object.entries(values)) c.props[key].value = value;
  return c;
}
function columns(...blocks: Component[]): Component {
  return {
    ...block('container'),
    blocks,
    design: {
      base: { display: 'grid', columns: String(blocks.length), gap: '24px', align: 'start' },
      tablet: { columns: '2', gap: '16px' },
      mobile: { columns: '1', gap: '12px' },
    },
  };
}
const heading = (title: string, description = '') => block('heading', { title, description });
const text = (body: string) => block('richText', { body, format: 'markdown' });
const note = (title: string, body: string) => block('note', { title, body: '<p>' + body + '</p>' });
const collection = (title: string, kind: string) => block('collection', { title, kind });
function page(title: string, slug: string, order: number, content: Component[]): Page {
  return {
    id: generateId('page'),
    title,
    description: title,
    slug,
    order,
    status: 'published',
    seo: { noIndex: false },
    sections: content.map((component, i) => ({
      ...createSection('content'),
      label: component.label,
      status: 'published' as const,
      components: [component],
      variant: i ? 'plain' : 'soft-panel',
    })),
  };
}

export function fromTemplate(index: number) {
  const [name, title, description, accent] = templates[index];
  const docs: {
    title: string;
    body: string;
    kind: string;
    slug: string;
    status: string;
    format: string;
    id: string;
    date: string;
    description: string;
  }[] = [];
  function article(kind: string, slug: string, title: string, description: string, body: string) {
    docs.push({
      id: generateId('doc'),
      kind,
      slug,
      title,
      description,
      body,
      status: 'published',
      format: 'markdown',
      date: '2026-09-01',
    });
  }
  let home: Component[], more: Component[], second: string;
  switch (index) {
    case 0:
      second = 'Methods · 方法';
      home = [
        columns(
          heading('People & water', '<p>We study how estuaries absorb floods.</p>'),
          note('Office hours · 答疑', 'Thursday in the field lab, after low tide.'),
        ),
        collection('Papers & datasets', 'library'),
      ];
      more = [
        heading('A repeatable transect'),
        text(
          '1. Mark a fixed line above high tide.\n2. Count stems every metre.\n3. Repeat after the first storm.',
        ),
        note('Reading group', 'Bring a sketch of your sampling bias.'),
      ];
      article(
        'library',
        'edge',
        'Mapping a moving edge · 测量潮线',
        'A repeatable survey for two observers.',
        '## Protocol\n\nRecord tide height and time with every reading. Compare the two observers before averaging.',
      );
      break;
    case 1:
      second = 'Seed bank · 种子库';
      home = [
        text(
          '## A question for autumn\n\nWhich fruit trees host the first moss after rain? [Follow a field note](/writing/moss/).',
        ),
        collection('Growing notes · 生长中', 'post'),
        block('divider'),
      ];
      more = [
        columns(
          note('Seed · 萌芽', 'Measure the north face of the trunk.'),
          note('Sprout · 抽枝', 'Compare shade under three canopies.'),
          note('Fruit · 结果', 'Share a seasonal atlas.'),
        ),
        text('[Back to the orchard](/)'),
      ];
      article(
        'post',
        'moss',
        'Moss as a clock · 青苔时钟',
        'Looking north on a rainy morning.',
        'Wet bark darkens in minutes. Moss keeps the colour longer.\n\n[Open questions](/index-of-notes/)',
      );
      break;
    case 2:
      second = 'Build log · 制作日志';
      home = [
        collection('Selected builds', 'project'),
        columns(
          note('Constraint', 'No grid electricity on the footbridge.'),
          heading('Six months', '<p>Time between battery changes.</p>'),
        ),
        block('button', { label: 'Read design notes', href: '/index-of-notes/' }),
      ];
      more = [
        heading('Prototype 03'),
        block('callout', {
          title: 'Trade-off',
          body: '<p>Local buffering reduced wake-ups but delayed alerts.</p>',
        }),
        text('### Next test\n\n- [x] Log one dry week\n- [ ] Compare drift after rain'),
      ];
      article(
        'project',
        'crossings',
        'Footbridge counter · 步桥计数器',
        'Anonymous counts on a small power budget.',
        'A pair of beams measures direction without storing images.\n\n## Result\n\nCounting in batches halved radio wake-ups.',
      );
      break;
    case 3:
      second = 'All issues · 往期';
      home = [
        block('quote', {
          text: '<p>The river keeps the minutes of this town.</p>',
          attribution: 'Letter from the editor',
        }),
        columns(
          heading('Issue 01 · 渡口'),
          text('**Cover story**\n\n[The last ferry](/writing/ferry/) — night shifts on the water.'),
        ),
        block('divider'),
        text('Edited and typeset by the river collective. Published every equinox.'),
      ];
      more = [
        collection('Essays by date', 'post'),
        note('Submissions · 投稿', 'Send a short field recording transcript with context and permission.'),
      ];
      article(
        'post',
        'ferry',
        'The last ferry · 末班渡船',
        'An essay from the night crossing.',
        'At midnight the deckhand counts bicycles by the small click of each wheel over the ramp.',
      );
      break;
    case 4:
      second = 'Practice · 习题';
      home = [
        heading('01 / Light on paper'),
        text(
          '## A pinhole projection\n\nWith object distance $u$ and image distance $v$, magnification is $m = v/u$. Double the screen distance. What changes?',
        ),
        note(
          'Worked example · 例题',
          'For 40 cm and 10 cm, the projected width is one quarter of the object width.',
        ),
        block('button', { label: 'Try an exercise', href: '/index-of-notes/' }),
      ];
      more = [
        text('## Check your reasoning\n\nA leaf is 12 cm wide. How wide is its image at $m = 0.25$?'),
        block('html', {
          body: '<details><summary>Answer · 答案</summary><p>3 cm. The image is inverted.</p></details>',
        }),
      ];
      article(
        'library',
        'glossary',
        'Glossary · 词汇表',
        'Optics vocabulary.',
        '**Screen distance** is the distance from pinhole to receiving surface.',
      );
      more.push(collection('References', 'library'));
      break;
    default:
      second = 'Provenance · 来源';
      home = [
        heading('1998–2004 / The station years'),
        columns(
          text('### 1998\nTicket book · 票册\n\n[Box 4, item 1](/library/tickets/)'),
          text('### 2004\nFinal timetable · 末班时刻表\n\n[Box 4, item 2](/library/board/)'),
        ),
        collection('Catalogue', 'library'),
      ];
      more = [
        block('quote', {
          text: '<p>Files remain in the order of the original box.</p>',
          attribution: 'Accession note',
        }),
        text('| Shelf | Condition |\n|---|---|\n| A4 | Faded ink |\n| B2 | Folded paper |'),
      ];
      article(
        'library',
        'tickets',
        '04.01 Ticket book',
        'Ink on paper.',
        'A book of hand-numbered stubs. The final page is blank.',
      );
      article(
        'library',
        'board',
        '04.02 Timetable',
        'Printed sheet.',
        'Pencil marks show the two weekend departures.',
      );
  }
  const pages = [
    page('Home', '/', 0, [
      block('hero', {
        title: title.split(' · ')[0],
        eyebrow: name + ' · ' + title.split(' · ')[1],
        description: '<p>' + description + '</p>',
        ctaLabel: second,
        ctaHref: '/index-of-notes/',
      }),
      ...home,
    ]),
    page(second, '/index-of-notes/', 1, [
      block('hero', { title: second, eyebrow: title, description: '', ctaLabel: 'Home', ctaHref: '/' }),
      ...more,
    ]),
  ];
  const now = new Date().toISOString();
  return siteProjectSchema.parse({
    id: generateId('project'),
    schemaVersion: '0.5.0',
    projectVersion: '0.5.0',
    slug: generateId('site'),
    name: title,
    description,
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    pages,
    contentDocuments: docs,
    config: {
      title,
      name: title,
      description,
      author: 'Example author',
      url: 'https://example.org',
      footer: 'Fictional example · 虚构示例',
    },
    navigation: {
      id: generateId('nav'),
      items: pages.map((p) => ({
        id: generateId('item'),
        label: p.title,
        href: p.slug,
        order: p.order,
        status: p.status,
        pageId: p.id,
      })),
    },
    theme: {
      id: generateId('theme'),
      name,
      mode: 'light',
      spacing: index === 4 ? 'compact' : 'cozy',
      radius: 'soft',
      contentWidth: index === 2 ? 'wide' : 'regular',
      colors: {
        background: '#faf9f5',
        surface: '#ffffff',
        text: '#202822',
        muted: '#515954',
        accent,
        border: '#c2c8c1',
      },
      typography: {
        heading: [2, 4].includes(index) ? 'sans' : 'serif',
        body: index === 3 ? 'serif' : 'sans',
        scale: index === 3 ? 'expressive' : 'balanced',
      },
    },
  });
}
