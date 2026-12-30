import path from 'path';
import { describe, expect, it, afterEach, beforeEach, vi } from 'vitest';
import type * as d from '@stencil/core';

import { mockValidatedConfig } from '../../../testing';
import { mockBuildCtx, mockCompilerCtx } from '../../../testing/compiler';
import { patchTypescript } from '../../sys/typescript/typescript-sys';
import { generateAppTypes, generateComponentTypesFile } from '../generate-app-types';
import { stubComponentCompilerEvent } from './ComponentCompilerEvent.stub';
import { stubComponentCompilerMeta } from './ComponentCompilerMeta.stub';
import { stubComponentCompilerProperty } from './ComponentCompilerProperty.stub';

describe('generateAppTypes', () => {
  let config: d.ValidatedConfig;
  let compilerCtx: d.CompilerCtx;
  let buildCtx: d.BuildCtx;
  let originalWriteFile: typeof compilerCtx.fs.writeFile;

  const mockWriteFile = vi.fn();

  beforeEach(() => {
    config = mockValidatedConfig({
      srcDir: '/',
    });
    compilerCtx = mockCompilerCtx(config);
    buildCtx = mockBuildCtx(config, compilerCtx);

    // Save the original write function to we can create a file in the
    // in-memory fs if needed
    originalWriteFile = compilerCtx.fs.writeFile;
    compilerCtx.fs.writeFile = mockWriteFile;

    mockWriteFile.mockResolvedValueOnce({ changedContent: true });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('should generate a type declaration file without custom types', async () => {
    const compilerComponentMeta = stubComponentCompilerMeta({
      tagName: 'my-component',
      componentClassName: 'MyComponent',
      events: [],
    });
    buildCtx.components = [compilerComponentMeta];

    await generateAppTypes(config, compilerCtx, buildCtx, 'src');

    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
    expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
  });

  describe('custom event types', () => {
    it('should generate a type declaration file with custom event types', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        hasEvent: true,
        events: [stubComponentCompilerEvent()],
      });
      buildCtx.components = [compilerComponentMeta];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });

    it('should generate a type declaration file with multiple custom events from the same location', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        hasEvent: true,
        events: [
          stubComponentCompilerEvent(),
          stubComponentCompilerEvent({
            name: 'mySecondEvent',
            method: 'mySecondEvent',
            complexType: {
              original: 'SecondUserImplementedEventType',
              resolved: '"wee" | "woo"',
              references: {
                SecondUserImplementedEventType: {
                  id: './resources.ts::SecondUserImplementedEventType',
                  location: 'import',
                  path: './resources',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });

    it('should generate a type declaration file with multiple components using the same custom event type', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        hasEvent: true,
        events: [
          stubComponentCompilerEvent({
            complexType: {
              original: 'UserImplementedEventType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedEventType: {
                  location: 'import',
                  id: './resources.ts::UserImplementedEventType',
                  path: './resources',
                },
              },
            },
          }),
        ],
      });
      const compilerComponentMeta2 = stubComponentCompilerMeta({
        tagName: 'my-new-component',
        componentClassName: 'MyNewComponent',
        jsFilePath: '/some/stubbed/path/nested/my-component.js',
        sourceFilePath: '/some/stubbed/path/nested/my-component.tsx',
        sourceMapPath: '/some/stubbed/path/nested/my-component.js.map',
        hasEvent: true,
        events: [
          stubComponentCompilerEvent({
            complexType: {
              original: 'UserImplementedEventType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedEventType: {
                  location: 'import',
                  id: 'placeholder',
                  path: '../resources',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta, compilerComponentMeta2];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });

    it('should handle custom event type name collisions when defined in separate files', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        jsFilePath: '/some/stubbed/path/a/my-component.js',
        sourceFilePath: '/some/stubbed/path/a/my-component.tsx',
        sourceMapPath: '/some/stubbed/path/a/my-component.js.map',
        hasEvent: true,
        events: [
          stubComponentCompilerEvent({
            complexType: {
              original: 'UserImplementedEventType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedEventType: {
                  location: 'import',
                  path: './resources',
                  id: './resources::UserImplementedEventType',
                },
              },
            },
          }),
        ],
      });
      const compilerComponentMeta2 = stubComponentCompilerMeta({
        tagName: 'my-new-component',
        componentClassName: 'MyNewComponent',
        jsFilePath: '/some/stubbed/path/b/my-new-component.js',
        sourceFilePath: '/some/stubbed/path/b/my-new-component.tsx',
        sourceMapPath: '/some/stubbed/path/b/my-new-component.js.map',
        hasEvent: true,
        events: [
          stubComponentCompilerEvent({
            complexType: {
              original: 'UserImplementedEventType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedEventType: {
                  location: 'import',
                  path: './resources',
                  id: './resources::UserImplementedEventType',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta, compilerComponentMeta2];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });

    it('should handle custom event type name collisions when defined in the component files', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        jsFilePath: '/some/stubbed/path/a/my-component.js',
        sourceFilePath: '/some/stubbed/path/a/my-component.tsx',
        sourceMapPath: '/some/stubbed/path/a/my-component.js.map',
        hasEvent: true,
        events: [
          stubComponentCompilerEvent({
            complexType: {
              original: 'UserImplementedEventType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedEventType: {
                  location: 'local',
                  path: '/some/stubbed/path/a/my-component.tsx',
                  id: '/some/stubbed/path/a/my-component.tsx::UserImplementedEventType',
                },
              },
            },
          }),
        ],
      });
      const compilerComponentMeta2 = stubComponentCompilerMeta({
        tagName: 'my-new-component',
        componentClassName: 'MyNewComponent',
        jsFilePath: '/some/stubbed/path/b/my-new-component.js',
        sourceFilePath: '/some/stubbed/path/b/my-new-component.tsx',
        sourceMapPath: '/some/stubbed/path/b/my-new-component.js.map',
        hasEvent: true,
        events: [
          stubComponentCompilerEvent({
            complexType: {
              original: 'UserImplementedEventType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedEventType: {
                  location: 'local',
                  id: '/some/stubbed/path/b/my-new-component.tsx::UserImplementedEventType',
                  path: '/some/stubbed/path/b/my-new-component.tsx',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta, compilerComponentMeta2];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });
  });

  describe('custom prop types', () => {
    it('should export prop types too', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'name',
            complexType: {
              original: 'UserImplementedPropType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedPropType: {
                  location: 'import',
                  path: './resources',
                  id: './resources::UserImplementedPropType',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile).toHaveBeenCalledTimes(1);
      expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });

    it('should generate a type declaration file with multiple custom prop types from the same location', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'name',
            complexType: {
              original: 'UserImplementedPropType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedPropType: {
                  location: 'import',
                  path: './resources',
                  id: './resources::UserImplementedPropType',
                },
              },
            },
          }),
          stubComponentCompilerProperty({
            name: 'email',
            complexType: {
              original: 'SecondUserImplementedPropType',
              resolved: '"wee" | "woo"',
              references: {
                SecondUserImplementedPropType: {
                  location: 'import',
                  path: './resources',
                  id: './resources::SecondUserImplementedPropType',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile).toHaveBeenCalledTimes(1);
      expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });

    it('should generate a type declaration file with multiple components using the same custom prop type', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'name',
            complexType: {
              original: 'UserImplementedPropType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedPropType: {
                  location: 'import',
                  path: './resources',
                  id: './resources::UserImplementedPropType',
                },
              },
            },
          }),
        ],
      });
      const compilerComponentMeta2 = stubComponentCompilerMeta({
        tagName: 'my-new-component',
        componentClassName: 'MyNewComponent',
        jsFilePath: '/some/stubbed/path/nested/my-component.js',
        sourceFilePath: '/some/stubbed/path/nested/my-component.tsx',
        sourceMapPath: '/some/stubbed/path/nested/my-component.js.map',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'fullName',
            complexType: {
              original: 'UserImplementedPropType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedPropType: {
                  location: 'import',
                  path: '../resources',
                  id: '../resources::UserImplementedPropType',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta, compilerComponentMeta2];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile).toHaveBeenCalledTimes(1);
      expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });

    it('should handle custom prop type name collisions when defined in separate files', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        jsFilePath: '/some/stubbed/path/a/my-component.js',
        sourceFilePath: '/some/stubbed/path/a/my-component.tsx',
        sourceMapPath: '/some/stubbed/path/a/my-component.js.map',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'name',
            complexType: {
              original: 'UserImplementedPropType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedPropType: {
                  location: 'import',
                  id: './resources.ts::UserImplementedPropType',
                  path: './resources',
                },
              },
            },
          }),
        ],
      });
      const compilerComponentMeta2 = stubComponentCompilerMeta({
        tagName: 'my-new-component',
        componentClassName: 'MyNewComponent',
        jsFilePath: '/some/stubbed/path/b/my-new-component.js',
        sourceFilePath: '/some/stubbed/path/b/my-new-component.tsx',
        sourceMapPath: '/some/stubbed/path/b/my-new-component.js.map',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'newName',
            complexType: {
              original: 'UserImplementedPropType',
              resolved: '"wee" | "woo"',
              references: {
                UserImplementedPropType: {
                  location: 'import',
                  path: './resources',
                  id: './resources.ts::UserImplementedPropType',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta, compilerComponentMeta2];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile).toHaveBeenCalledTimes(1);
      expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });

    it('should handle custom prop type name collisions when defined in the component files', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        jsFilePath: '/some/stubbed/path/a/my-component.js',
        sourceFilePath: '/some/stubbed/path/a/my-component.tsx',
        sourceMapPath: '/some/stubbed/path/a/my-component.js.map',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'name',
            complexType: {
              original: 'UserImplementedPropType',
              resolved: '"foo" | "bar"',
              references: {
                UserImplementedPropType: {
                  location: 'local',
                  path: '/some/stubbed/path/a/my-component.tsx',
                  id: '/some/stubbed/path/a/my-component.tsx::UserImplementedPropType',
                },
              },
            },
          }),
        ],
      });
      const compilerComponentMeta2 = stubComponentCompilerMeta({
        tagName: 'my-new-component',
        componentClassName: 'MyNewComponent',
        jsFilePath: '/some/stubbed/path/b/my-new-component.js',
        sourceFilePath: '/some/stubbed/path/b/my-new-component.tsx',
        sourceMapPath: '/some/stubbed/path/b/my-new-component.js.map',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'name',
            complexType: {
              original: 'UserImplementedPropType',
              resolved: '"wee" | "woo"',
              references: {
                UserImplementedPropType: {
                  location: 'local',
                  path: '/some/stubbed/path/b/my-new-component.tsx',
                  id: '/some/stubbed/path/b/my-new-component.tsx::UserImplementedPropType',
                },
              },
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta, compilerComponentMeta2];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile).toHaveBeenCalledTimes(1);
      expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });
  });

  it('should work with both event and prop types', async () => {
    const compilerComponentMeta = stubComponentCompilerMeta({
      tagName: 'my-component',
      componentClassName: 'MyComponent',
      jsFilePath: '/some/stubbed/path/a/my-component.js',
      sourceFilePath: '/some/stubbed/path/a/my-component.tsx',
      sourceMapPath: '/some/stubbed/path/a/my-component.js.map',
      hasProp: true,
      hasEvent: true,
      events: [stubComponentCompilerEvent()],
      properties: [
        stubComponentCompilerProperty({
          name: 'name',
          complexType: {
            original: 'UserImplementedPropType',
            resolved: '"foo" | "bar"',
            references: {
              UserImplementedPropType: {
                location: 'import',
                path: './resources',
                id: './resources.ts::UserImplementedPropType',
              },
            },
          },
        }),
      ],
    });
    buildCtx.components = [compilerComponentMeta];

    await generateAppTypes(config, compilerCtx, buildCtx, 'src');

    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
    expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
  });

  it('should transform aliased paths if transformAliasedImportPaths is true', async () => {
    const compilerComponentMeta = stubComponentCompilerMeta({
      tagName: 'my-component',
      componentClassName: 'MyComponent',
      jsFilePath: path.join(config.rootDir, 'some/stubbed/path/a/my-component.js'),
      sourceFilePath: path.join(config.rootDir, 'some/stubbed/path/a/my-component.tsx'),
      sourceMapPath: path.join(config.rootDir, 'some/stubbed/path/a/my-component.js.map'),
      hasProp: true,
      properties: [
        stubComponentCompilerProperty({
          name: 'name',
          complexType: {
            original: 'UserImplementedPropType',
            resolved: '"foo" | "bar"',
            references: {
              UserImplementedPropType: {
                id: 'some-module.ts::UserImplementedPropType',
                location: 'import',
                path: '@utils',
              },
            },
          },
        }),
      ],
    });
    buildCtx.components = [compilerComponentMeta];
    config.tsCompilerOptions = {
      paths: {
        '@utils': [path.join(config.rootDir, 'some/stubbed/path/utils/utils.ts')],
      },
      declaration: true,
    };
    config.transformAliasedImportPaths = true;
    // We need to have a file in the in-memory fs for the TS module resolution to succeed
    await originalWriteFile(path.join(config.rootDir, 'some/stubbed/path/utils/utils.ts'), '');

    patchTypescript(config, compilerCtx.fs);

    await generateAppTypes(config, compilerCtx, buildCtx, 'src');

    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
    expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
  });

  it('should not transform aliased paths if transformAliasedImportPaths is false', async () => {
    const compilerComponentMeta = stubComponentCompilerMeta({
      tagName: 'my-component',
      componentClassName: 'MyComponent',
      jsFilePath: '/some/stubbed/path/a/my-component.js',
      sourceFilePath: '/some/stubbed/path/a/my-component.tsx',
      sourceMapPath: '/some/stubbed/path/a/my-component.js.map',
      hasProp: true,
      properties: [
        stubComponentCompilerProperty({
          name: 'name',
          complexType: {
            original: 'UserImplementedPropType',
            resolved: '"foo" | "bar"',
            references: {
              UserImplementedPropType: {
                id: 'some-file.ts::UserImplementedPropType',
                location: 'import',
                path: '@utils',
              },
            },
          },
        }),
      ],
    });
    buildCtx.components = [compilerComponentMeta];
    config.tsCompilerOptions = {};

    await generateAppTypes(config, compilerCtx, buildCtx, 'src');

    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
    expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
  });

  it('should handle type import aliases', async () => {
    const compilerComponentMeta = stubComponentCompilerMeta({
      tagName: 'my-component',
      componentClassName: 'MyComponent',
      jsFilePath: '/some/stubbed/path/a/my-component.js',
      sourceFilePath: '/some/stubbed/path/a/my-component.tsx',
      sourceMapPath: '/some/stubbed/path/a/my-component.js.map',
      hasProp: true,
      properties: [
        stubComponentCompilerProperty({
          name: 'name',
          complexType: {
            original: 'UserImplementedPropType',
            resolved: '"foo" | "bar"',
            references: {
              UserImplementedPropType: {
                id: 'some-file.ts::MyType',
                location: 'import',
                path: '@utils',
              },
              Fragment: {
                location: 'import',
                path: '@stencil/core',
                id: '',
              },
            },
          },
        }),
      ],
    });
    buildCtx.components = [compilerComponentMeta];
    config.tsCompilerOptions = {};

    await generateAppTypes(config, compilerCtx, buildCtx, 'src');

    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    expect(mockWriteFile.mock.calls[0][0]).toBe('/components.d.ts');
    expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
  });

  describe('attr: and prop: prefix generation', () => {
    it('should not generate attr: or prop: prefixes for props without attributes', async () => {
      const compilerComponentMeta = stubComponentCompilerMeta({
        tagName: 'my-component',
        componentClassName: 'MyComponent',
        hasProp: true,
        properties: [
          stubComponentCompilerProperty({
            name: 'internalData',
            attribute: undefined, // No attribute mapping
            complexType: {
              original: 'InternalDataType',
              resolved: 'InternalDataType',
              references: {},
            },
          }),
        ],
      });
      buildCtx.components = [compilerComponentMeta];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      expect(mockWriteFile.mock.calls[0][1]).toMatchSnapshot();
    });
  });

  describe('CSS-only components', () => {
    it('includes a CSS-only component alongside a real component in the generated JSX types', async () => {
      buildCtx.components = [
        stubComponentCompilerMeta({ tagName: 'my-real-cmp', componentClassName: 'MyRealCmp' }),
      ];
      buildCtx.cssOnlyComponents = [
        stubComponentCompilerMeta({
          tagName: 'my-badge',
          componentClassName: '',
          sourceFilePath: '/src/my-badge.css',
          properties: [
            stubComponentCompilerProperty({
              name: 'variant',
              attribute: 'variant',
              type: 'any',
              complexType: {
                original: '"danger" | (string & {})',
                resolved: '"danger" | (string & {})',
                references: {},
              },
            }),
          ],
        }),
      ];

      await generateAppTypes(config, compilerCtx, buildCtx, 'src');

      const output = mockWriteFile.mock.calls[0][1] as string;
      expect(output).toContain('my-real-cmp');
      expect(output).toContain('my-badge');
      expect(output).toContain('variant');
      expect(output).toContain('"danger" | (string & {})');
    });
  });
});

describe('generateComponentTypesFile', () => {
  it.each([
    { areTypesInternal: true, extension: '' },
    { areTypesInternal: false, extension: '.js' },
  ])(
    'ends type imports from source files in "$extension" when areTypesInternal is $areTypesInternal',
    ({ areTypesInternal, extension }) => {
      const cmp = stubComponentCompilerMeta({
        sourceFilePath: '/src/my-cmp/my-cmp.tsx',
        properties: [
          stubComponentCompilerProperty({
            complexType: {
              original: 'Size',
              resolved: '"small"',
              references: { Size: { location: 'local', path: '/src/my-cmp/my-cmp.tsx', id: '' } },
            },
          }),
        ],
      });

      const output = generateComponentTypesFile([cmp], { srcDir: '/src' }, areTypesInternal);

      expect(output).toContain(`import { Size } from "./my-cmp/my-cmp${extension}";`);
      expect(output).toContain(`export { Size } from "./my-cmp/my-cmp${extension}";`);
    },
  );

  it.each([
    { path: '../shapes', sourceFile: '/src/shapes.ts', expected: './shapes.js' },
    { path: '../shapes', sourceFile: '/src/shapes.tsx', expected: './shapes.js' },
    { path: '../shapes', sourceFile: '/src/shapes/index.ts', expected: './shapes/index.js' },
    { path: '../shapes.types', sourceFile: '/src/shapes.types.ts', expected: './shapes.types.js' },
    { path: '../shapes.js', sourceFile: '/src/shapes.ts', expected: './shapes.js' },
    { path: '../shapes', sourceFile: '/src/shapes.d.ts', expected: './shapes.js' },
    { path: '../unknown', sourceFile: '/src/shapes.ts', expected: './unknown' },
  ])(
    'publishes an import of "$path" as "$expected" when the source is $sourceFile',
    ({ path, sourceFile, expected }) => {
      const cmp = stubComponentCompilerMeta({
        sourceFilePath: '/src/my-cmp/my-cmp.tsx',
        properties: [
          stubComponentCompilerProperty({
            complexType: {
              original: 'Shape',
              resolved: '{}',
              references: { Shape: { location: 'import', path, id: '' } },
            },
          }),
        ],
      });
      const output = generateComponentTypesFile(
        [cmp],
        { srcDir: '/src' },
        false,
        (filePath) => filePath === sourceFile,
      );

      expect(output).toContain(`import { Shape } from "${expected}";`);
    },
  );

  it('prefers a declaration file to a directory of the same name, as TypeScript does', () => {
    const cmp = stubComponentCompilerMeta({
      sourceFilePath: '/src/my-cmp/my-cmp.tsx',
      properties: [
        stubComponentCompilerProperty({
          complexType: {
            original: 'Shape',
            resolved: '{}',
            references: { Shape: { location: 'import', path: '../shapes', id: '' } },
          },
        }),
      ],
    });
    const files = ['/src/shapes/index.ts', '/src/shapes.d.ts'];

    const output = generateComponentTypesFile([cmp], { srcDir: '/src' }, false, (filePath) =>
      files.includes(filePath),
    );

    expect(output).toContain(`import { Shape } from "./shapes.js";`);
  });

  it('generates the same file as generateAppTypes from just components and a config subset', async () => {
    const config = mockValidatedConfig({ srcDir: '/' });
    const compilerCtx = mockCompilerCtx(config);
    const buildCtx = mockBuildCtx(config, compilerCtx);
    const writeFile = vi.fn().mockResolvedValue({ changedContent: true });
    compilerCtx.fs.writeFile = writeFile;
    const real = stubComponentCompilerMeta({
      tagName: 'my-real-cmp',
      componentClassName: 'MyRealCmp',
    });
    const cssOnly = stubComponentCompilerMeta({
      tagName: 'my-badge',
      componentClassName: '',
      sourceFilePath: '/src/my-badge.css',
    });
    buildCtx.components = [real];
    buildCtx.cssOnlyComponents = [cssOnly];

    await generateAppTypes(config, compilerCtx, buildCtx, 'src');

    expect(generateComponentTypesFile([real, cssOnly], { srcDir: '/' })).toBe(
      writeFile.mock.calls[0][1],
    );
  });
});
