import { mockComponentMeta } from '@stencil/core/testing';
import { describe, expect, it } from 'vitest';

import { generateDevPreview } from '../dev-preview';
import type { CompilerBuildResults } from '../types';

const mockBuildResults = (
  components: CompilerBuildResults['components'],
  overrides: Partial<CompilerBuildResults> = {},
): CompilerBuildResults =>
  ({
    buildId: 0,
    components,
    diagnostics: [],
    dirsAdded: [],
    dirsDeleted: [],
    duration: 0,
    filesAdded: [],
    filesChanged: [],
    filesDeleted: [],
    filesUpdated: [],
    hasError: false,
    hasSuccessfulBuild: true,
    isRebuild: false,
    namespace: 'TestApp',
    fsNamespace: 'testapp',
    outputs: [],
    cssOnlyComponents: [],
    globalStyleFiles: [],
    rootDir: '/',
    srcDir: '/src',
    timestamp: '',
    ...overrides,
  }) as unknown as CompilerBuildResults;

describe('generateDevPreview', () => {
  it('renders the component jsdoc description', () => {
    const component = mockComponentMeta({
      tagName: 'my-cmp',
      docs: { text: 'A description of my component.', tags: [] },
    });

    const html = generateDevPreview(mockBuildResults([component]));

    expect(html).toContain('A description of my component.');
  });

  it('omits the description block when there is no jsdoc text', () => {
    const component = mockComponentMeta({
      tagName: 'my-cmp',
      docs: { text: '', tags: [] },
    });

    const html = generateDevPreview(mockBuildResults([component]));

    expect(html).not.toContain('<p class="component-description">');
  });

  it('shows a note pointing to usage/*.md when no custom snippets are found', () => {
    const component = mockComponentMeta({ tagName: 'my-cmp' });

    const html = generateDevPreview(mockBuildResults([component]));

    expect(html).toContain('usage/*.md');
    expect(html).toContain('<my-cmp></my-cmp>');
  });

  it('links global stylesheets in declaration order, not alphabetically', () => {
    const component = mockComponentMeta({ tagName: 'my-cmp' });
    const buildResults = mockBuildResults([component], {
      globalStyleFiles: ['/dist/assets/z.css', '/dist/assets/a.css'],
    });

    const html = generateDevPreview(buildResults);
    const zIndex = html.indexOf('z.css');
    const aIndex = html.indexOf('a.css');

    expect(zIndex).toBeGreaterThan(-1);
    expect(aIndex).toBeGreaterThan(-1);
    expect(zIndex).toBeLessThan(aIndex);
  });

  it('renders CSS-only components alongside real components', () => {
    const real = mockComponentMeta({ tagName: 'my-cmp' });
    const cssOnly = mockComponentMeta({
      tagName: 'css-badge',
      sourceFilePath: '/src/css-badge/css-badge.css',
    });

    const html = generateDevPreview(mockBuildResults([real], { cssOnlyComponents: [cssOnly] }));

    expect(html).toContain('&lt;my-cmp&gt;');
    expect(html).toContain('&lt;css-badge&gt;');
    expect(html).toContain('<css-badge></css-badge>');
  });

  it('filters CSS-only components by directory', () => {
    const inDir = mockComponentMeta({
      tagName: 'css-badge',
      sourceFilePath: '/src/css-badge/css-badge.css',
    });
    const elsewhere = mockComponentMeta({
      tagName: 'css-card',
      sourceFilePath: '/src/css-card/css-card.css',
    });

    const html = generateDevPreview(
      mockBuildResults([], { cssOnlyComponents: [inDir, elsewhere] }),
      '/src/css-badge',
    );

    expect(html).toContain('&lt;css-badge&gt;');
    expect(html).not.toContain('&lt;css-card&gt;');
  });

  it('shows markup in the directory name as text', () => {
    const component = mockComponentMeta({
      tagName: 'my-cmp',
      sourceFilePath: '/src/<mark title="x">bold/my-cmp.tsx',
    });

    const html = generateDevPreview(mockBuildResults([component]), '/src/<mark title="x">bold');

    expect(html).toContain('&lt;my-cmp&gt;');
    expect(html).not.toContain('<mark');
    expect(html).toContain('TestApp / &lt;mark title=&quot;x&quot;&gt;bold');
  });

  it('tolerates build results without cssOnlyComponents', () => {
    const component = mockComponentMeta({ tagName: 'my-cmp' });
    const buildResults = mockBuildResults([component]);
    delete (buildResults as Partial<CompilerBuildResults>).cssOnlyComponents;

    expect(generateDevPreview(buildResults)).toContain('&lt;my-cmp&gt;');
  });
});
