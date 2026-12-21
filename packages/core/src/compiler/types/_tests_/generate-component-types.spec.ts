import { ComponentCompilerMeta, ComponentCompilerMethod } from '@stencil/core';
import { describe, expect, it } from 'vitest';

import { generateComponentTypes } from '../generate-component-types';
import { stubComponentCompilerMeta } from './ComponentCompilerMeta.stub';
import { stubComponentCompilerMethod } from './ComponentCompilerMethod.stub';
import { stubComponentCompilerProperty } from './ComponentCompilerProperty.stub';

describe('generateComponentTypes', () => {
  describe('HTMLElement method conflicts', () => {
    it('should generate standard interface when no method conflicts exist', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-button',
        methods: [
          {
            ...stubComponentCompilerMethod(),
            name: 'customMethod',
            complexType: {
              signature: '() => Promise<void>',
              parameters: [],
              references: {},
              return: 'Promise<void>',
            },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      expect(result.element).toContain(
        'interface HTMLMyButtonElement extends Components.MyButton, HTMLStencilElement',
      );
      expect(result.element).not.toContain('Omit');
    });

    it('should use Omit when focus method conflicts with HTMLElement', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-button',
        docs: {
          text: 'docs',
          tags: [],
        },
        methods: [
          {
            ...stubComponentCompilerMethod(),
            name: 'focus',
            complexType: {
              signature: '() => Promise<void>',
              parameters: [],
              references: {},
              return: 'Promise<void>',
            },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      expect(result.element).toContain('Omit<Components.MyButton, "focus">');
      expect(result.element).toContain('"focus": () => Promise<void>;');
    });

    it('should handle multiple method conflicts', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-button',
        docs: {
          text: 'docs',
          tags: [],
        },
        methods: [
          {
            ...stubComponentCompilerMethod(),
            name: 'focus',
            complexType: {
              signature: '() => Promise<void>',
              parameters: [],
              references: {},
              return: 'Promise<void>',
            },
          },
          {
            ...stubComponentCompilerMethod(),
            name: 'blur',
            complexType: {
              signature: '() => Promise<void>',
              parameters: [],
              references: {},
              return: 'Promise<void>',
            },
          },
          {
            ...stubComponentCompilerMethod(),
            name: 'click',
            complexType: {
              signature: '(force?: boolean) => Promise<void>',
              parameters: [],
              references: {},
              return: 'Promise<void>',
            },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      console.log(result.element);
      expect(result.element).toMatch(
        /interface HTMLMyButtonElement extends Omit<Components\.MyButton, (?=.*"blur")(?=.*"click")(?=.*"focus").*>, HTMLStencilElement \{/,
      );
      expect(result.element).toContain('"focus": () => Promise<void>;');
      expect(result.element).toContain('"blur": () => Promise<void>;');
      expect(result.element).toContain('"click": (force?: boolean) => Promise<void>;');
    });

    it('should handle mixed conflicts and non-conflicts', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-button',
        methods: [
          {
            ...stubComponentCompilerMethod(),
            name: 'focus',
            complexType: {
              signature: '() => Promise<void>',
              parameters: [],
              references: {},
              return: 'Promise<void>',
            },
          },
          {
            ...stubComponentCompilerMethod(),
            name: 'customMethod',
            complexType: {
              signature: '() => Promise<string>',
              parameters: [],
              references: {},
              return: 'Promise<string>',
            },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      expect(result.element).toContain('Omit<Components.MyButton, "focus">');
      expect(result.element).toContain('"focus": () => Promise<void>;');
    });

    it('should preserve JSDoc for conflicting methods', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-button',
        methods: [
          {
            ...stubComponentCompilerMethod(),
            name: 'focus',
            docs: {
              text: 'Custom focus method that returns a promise',
              tags: [],
            },
            complexType: {
              signature: '() => Promise<void>',
              parameters: [],
              references: {},
              return: 'Promise<void>',
            },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      expect(result.element).toContain('Custom focus method that returns a promise');
    });

    it('should handle comprehensive list of HTMLElement method conflicts', () => {
      const htmlElementMethods = [
        'animate',
        'getAttribute',
        'setAttribute',
        'removeAttribute',
        'hasAttribute',
        'addEventListener',
        'removeEventListener',
        'appendChild',
        'removeChild',
        'insertBefore',
        'querySelector',
        'querySelectorAll',
        'closest',
        'matches',
        'getBoundingClientRect',
        'getClientRects',
        'scrollIntoView',
        'scroll',
        'scrollBy',
        'scrollTo',
        'requestFullscreen',
        'attachShadow',
        'cloneNode',
        'contains',
        'normalize',
        'replaceChild',
        'append',
        'prepend',
        'before',
        'after',
        'remove',
        'replaceWith',
        'dispatchEvent',
        'toggleAttribute',
      ];

      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'comprehensive-test',
        methods: htmlElementMethods.slice(0, 5).map(
          (methodName): ComponentCompilerMethod => ({
            ...stubComponentCompilerMethod(),
            name: methodName,
            complexType: {
              signature: '() => Promise<void>',
              parameters: [],
              references: {},
              return: 'Promise<void>',
            },
          }),
        ),
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      // Should use Omit for conflicting methods
      expect(result.element).toMatch(
        /Omit<Components\.ComprehensiveTest, (?=.*"animate")(?=.*"getAttribute")(?=.*"setAttribute")(?=.*"removeAttribute")(?=.*"hasAttribute").*>/,
      );

      // Should re-declare the methods with component signatures
      htmlElementMethods.slice(0, 5).forEach((methodName) => {
        expect(result.element).toContain(`"${methodName}": () => Promise<void>;`);
      });
    });
  });

  describe('member JSDoc', () => {
    it('keeps line breaks and paragraphs in a prop doc block', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-cmp',
        properties: [
          {
            ...stubComponentCompilerProperty(),
            name: 'value',
            docs: {
              text: 'First paragraph.\n\nSecond paragraph.',
              tags: [{ name: 'example', text: '<my-cmp value="a" />\n<my-cmp value="b" />' }],
            },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      expect(result.component).toContain(
        [
          '        /**',
          '          * First paragraph.',
          '          *',
          '          * Second paragraph.',
          '          * @example',
          '          * <my-cmp value="a" />',
          '          * <my-cmp value="b" />',
          '         */',
          '        "value": ',
        ].join('\n'),
      );
    });
  });

  describe('form-associated attributes', () => {
    it('should add name, disabled, and form attributes to JSX for form-associated components', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-input',
        formAssociated: true,
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      expect(result.jsx).toContain('"disabled"?: boolean;');
      expect(result.jsx).toContain('"form"?: string;');
      expect(result.jsx).toContain('"name"?: string;');
    });

    it('should not add form-associated attributes for non-form-associated components', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-button',
        formAssociated: false,
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      expect(result.jsx).not.toContain('"disabled"');
      expect(result.jsx).not.toContain('"form"');
      expect(result.jsx).not.toContain('"name"');
    });

    it('should not duplicate attributes when component defines them as props', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-input',
        formAssociated: true,
        properties: [
          {
            ...stubComponentCompilerProperty(),
            name: 'name',
            complexType: {
              original: 'string',
              resolved: 'string',
              references: {},
            },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      // Should only have one "name" attribute (from the prop)
      const nameMatches = result.jsx.match(/"name"/g);
      expect(nameMatches).toHaveLength(1);

      // Should still have the other form-associated attributes
      expect(result.jsx).toContain('"disabled"?: boolean;');
      expect(result.jsx).toContain('"form"?: string;');
    });

    it('should not duplicate any attributes when component defines all form-associated props', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-input',
        formAssociated: true,
        properties: [
          {
            ...stubComponentCompilerProperty(),
            name: 'name',
            complexType: { original: 'string', resolved: 'string', references: {} },
          },
          {
            ...stubComponentCompilerProperty(),
            name: 'disabled',
            complexType: { original: 'boolean', resolved: 'boolean', references: {} },
          },
          {
            ...stubComponentCompilerProperty(),
            name: 'form',
            complexType: { original: 'string', resolved: 'string', references: {} },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false);

      // Each attribute should appear exactly once
      expect(result.jsx.match(/"name"/g)).toHaveLength(1);
      expect(result.jsx.match(/"disabled"/g)).toHaveLength(1);
      expect(result.jsx.match(/"form"/g)).toHaveLength(1);
    });
  });

  describe('signal map on element interface', () => {
    it('omits the signal map when signalBacking is false', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-counter',
        properties: [{ ...stubComponentCompilerProperty(), name: 'count', type: 'number' }],
      };

      const result = generateComponentTypes(cmpMeta, {}, false, false);
      expect(result.element).not.toContain('STENCIL_SIGNALS_SYMBOL');
    });

    it('adds a typed signal map for @Prop members when signalBacking is true', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-counter',
        properties: [
          { ...stubComponentCompilerProperty(), name: 'count', type: 'number' },
          { ...stubComponentCompilerProperty(), name: 'label', type: 'string' },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false, true);
      expect(result.element).toContain('STENCIL_SIGNALS_SYMBOL');
      expect(result.element).toContain('"count" | "label"');
      expect(result.element).toContain('ReadonlySignal<unknown>');
    });

    it('omits the signal map when the component has no @Prop members', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-counter',
        properties: [],
      };

      const result = generateComponentTypes(cmpMeta, {}, false, true);
      expect(result.element).not.toContain('STENCIL_SIGNALS_SYMBOL');
    });

    it('excludes internal @Prop members from the signal map in non-internal builds', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-counter',
        properties: [
          { ...stubComponentCompilerProperty(), name: 'count', type: 'number', internal: false },
          { ...stubComponentCompilerProperty(), name: '_internal', type: 'string', internal: true },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false, true);
      expect(result.element).toContain('"count"');
      expect(result.element).not.toContain('"_internal"');
    });

    it('includes internal @Prop members in the signal map for internal builds', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-counter',
        properties: [
          { ...stubComponentCompilerProperty(), name: 'count', type: 'number', internal: false },
          { ...stubComponentCompilerProperty(), name: '_internal', type: 'string', internal: true },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, true, true);
      expect(result.element).toContain('"count"');
      expect(result.element).toContain('"_internal"');
    });
  });

  describe('JSX prop types with signalBacking', () => {
    it('unions JSX prop types with ReadonlySignal<T> when signalBacking is true', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-counter',
        properties: [
          {
            ...stubComponentCompilerProperty(),
            name: 'count',
            type: 'number',
            complexType: { original: 'number', resolved: 'number', references: {} },
          },
          {
            ...stubComponentCompilerProperty(),
            name: 'label',
            type: 'string',
            complexType: { original: 'string', resolved: 'string', references: {} },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false, true);
      expect(result.jsx).toContain('"count"?: number | ReadonlySignal<number>;');
      expect(result.jsx).toContain('"label"?: string | ReadonlySignal<string>;');
    });

    it('leaves JSX prop types alone when signalBacking is false', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-counter',
        properties: [
          {
            ...stubComponentCompilerProperty(),
            name: 'count',
            type: 'number',
            complexType: { original: 'number', resolved: 'number', references: {} },
          },
        ],
      };

      const result = generateComponentTypes(cmpMeta, {}, false, false);
      expect(result.jsx).toContain('"count"?: number;');
      expect(result.jsx).not.toContain('ReadonlySignal');
    });

    it('does not union event or form-associated attribute types', () => {
      const cmpMeta: ComponentCompilerMeta = {
        ...stubComponentCompilerMeta(),
        tagName: 'my-input',
        formAssociated: true,
      };

      const result = generateComponentTypes(cmpMeta, {}, false, true);
      expect(result.jsx).toContain('"disabled"?: boolean;');
      expect(result.jsx).not.toContain('"disabled"?: boolean | ReadonlySignal');
    });
  });

  describe('CSS-only components', () => {
    const cssOnlyMeta = (): ComponentCompilerMeta => ({
      ...stubComponentCompilerMeta(),
      tagName: 'my-badge',
      componentClassName: '',
      isCssOnly: true,
      properties: [
        stubComponentCompilerProperty({
          name: 'variant',
          attribute: 'variant',
          type: 'string',
          complexType: {
            original: '"danger" | "info"',
            resolved: '"danger" | "info"',
            references: {},
          },
        }),
      ],
    });

    it('types the element as a bare HTMLElement, without props or componentOnReady', () => {
      const result = generateComponentTypes(cssOnlyMeta(), {}, false);

      expect(result.element).toContain('interface HTMLMyBadgeElement extends HTMLElement {');
      expect(result.element).not.toContain('Components.MyBadge');
      expect(result.element).not.toContain('HTMLStencilElement');
    });

    it('keeps props on the JSX interface', () => {
      const result = generateComponentTypes(cssOnlyMeta(), {}, false);

      expect(result.jsx).toContain('"variant"?: "danger" | "info";');
    });

    it('omits the signals map in signal-backed builds', () => {
      const result = generateComponentTypes(cssOnlyMeta(), {}, false, true);

      expect(result.element).not.toContain('STENCIL_SIGNALS_SYMBOL');
    });
  });
});
