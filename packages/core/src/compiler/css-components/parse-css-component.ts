import postcss from 'postcss';
import nesting from 'postcss-nesting';
import selectorParser from 'postcss-selector-parser';
import type * as d from '@stencil/core';

import { buildError, buildWarn, validateComponentTag } from '../../utils';
import {
  isInternalDocComment,
  isNodeDocComment,
  isJsDocComment,
  normalizeJsDocLines,
  normalizeJsDocText,
  parseCustomPropertyTag,
  parsePropertyAtRuleDescriptors,
} from '../docs/css-doc-comments';
import { createCssOnlyComponentMeta } from './css-component-meta';
import type {
  CssOnlyAttributeDoc,
  CssOnlyComponentDef,
  CssOnlyJsDocTag,
  CssOnlyPropertyDoc,
  CssOnlySlotDoc,
} from './types';

/**
 * Parse a single `.css` file's text for CSS-only components and build full
 * `ComponentCompilerMeta` for each one found.
 *
 * @param filePath absolute path to the `.css` file, used only for diagnostics
 * @param cssText the file's raw CSS text
 * @returns discovered component meta, plus diagnostics for malformed input
 */
export const parseCssOnlyComponents = async (
  filePath: string,
  cssText: string,
): Promise<{ components: d.ComponentCompilerMeta[]; diagnostics: d.Diagnostic[] }> => {
  const { defs, diagnostics } = await parseCssComponentFile(filePath, cssText);
  return { components: defs.map(createCssOnlyComponentMeta), diagnostics };
};

/**
 * Parse a single `.css` file's text for CSS-only component definitions - rules whose selector
 * is a valid custom-element tag name, marked with an explicit `@component` JSDoc tag.
 *
 * @param filePath absolute path to the `.css` file, used only for diagnostics
 * @param cssText the file's raw CSS text
 * @returns any discovered component definitions, plus diagnostics for malformed input
 */
export const parseCssComponentFile = async (
  filePath: string,
  cssText: string,
): Promise<{ defs: CssOnlyComponentDef[]; diagnostics: d.Diagnostic[] }> => {
  const diagnostics: d.Diagnostic[] = [];

  // Cheap guard - avoid paying the postcss/nesting-resolution cost for the vast majority of
  // .css files in a project that have nothing to do with this feature.
  if (!cssText.includes('@component')) {
    return { defs: [], diagnostics };
  }

  let root: postcss.Root;
  let rawRoot: postcss.Root;
  try {
    rawRoot = postcss().process(cssText, { from: filePath }).root;
    const result = await postcss([nesting()]).process(cssText, { from: filePath });
    root = result.root;
  } catch (e: any) {
    const err = buildError(diagnostics);
    err.messageText = `Unable to parse CSS for CSS-only components: ${e?.message ?? e}`;
    err.absFilePath = filePath;
    return { defs: [], diagnostics };
  }

  const defs = new Map<string, CssOnlyComponentDef>();
  const rawNodes = rawRoot.nodes;
  // Doc comments above attribute-variant rules, read from the un-flattened tree (nesting
  // resolution moves `&[x]` rules away from their comments).
  // `null` marks an attribute as `@internal`.
  const attributeRuleDocs = new Map<CssOnlyComponentDef, Map<string, string | null>>();

  // Pass 1 only reads top-level comments, so it would silently skip an @component block inside
  // a conditional at-rule.
  rawRoot.walkComments((comment) => {
    if (comment.parent === rawRoot || !isJsDocComment(comment.text)) {
      return;
    }
    const atRule = closestConditionalAtRule(comment);
    if (atRule && hasComponentTag(parseJsDocBlock(comment.text))) {
      warnConditionalAtRule(diagnostics, filePath, 'inside', atRule);
    }
  });

  // Pass 1: find @component-marked top-level rules and establish one CssOnlyComponentDef per tag.
  for (let i = 0; i < rawNodes.length; i++) {
    const node = rawNodes[i];
    if (node.type !== 'comment' || !isJsDocComment(node.text)) {
      continue;
    }

    const block = parseJsDocBlock(node.text);
    if (!hasComponentTag(block)) {
      continue;
    }

    const next = rawNodes[i + 1];
    if (!next || (next.type !== 'rule' && next.type !== 'atrule')) {
      // @component comment not immediately followed by a rule or at-rule - ambiguous, not a
      // clear mistake, so no diagnostic.
      continue;
    }
    if (next.type === 'atrule' && next.name !== 'scope') {
      if (isConditionalAtRule(next)) {
        warnConditionalAtRule(diagnostics, filePath, 'above', next);
      }
      continue;
    }

    // A defining rule's tag comes from a plain selector (`my-badge`), a leading `:where()`/
    // `:is()` wrapping it (`:where(my-badge, .my-badge)` or `@scope (my-badge)
    // to (...) { ... }`
    const selectorText =
      next.type === 'rule' ? next.selector : (extractScopeRoot(next.params) ?? '');
    const defRuleDisplay = next.type === 'rule' ? next.selector : `@scope ${next.params}`;

    const selectors = parseSelectorList(selectorText);
    if (selectors.length !== 1) {
      const warn = buildWarn(diagnostics);
      warn.messageText = `Found "@component" JSDoc above a rule with a multi-selector list ("${defRuleDisplay}") - a CSS-only component's defining rule must be a single tag selector.`;
      warn.absFilePath = filePath;
      continue;
    }

    let baseTag = selectors[0].tag;
    let tagError: string | undefined;
    if (!baseTag) {
      if (selectors[0].pseudoTags.length > 1) {
        tagError = `ambiguous - found multiple candidate tags (${selectors[0].pseudoTags.join(', ')}) inside ":where()"/":is()"`;
      } else if (selectors[0].pseudoTags.length === 1) {
        baseTag = selectors[0].pseudoTags[0];
      } else {
        tagError = 'no tag name found in selector';
      }
    }
    tagError = tagError ?? validateComponentTag(baseTag!);
    if (!baseTag || tagError || selectors[0].nonTagParts.length > 0) {
      const warn = buildWarn(diagnostics);
      warn.messageText = `Found "@component" JSDoc above a rule ("${defRuleDisplay}") that is not a valid custom-element tag selector${tagError ? `: ${tagError}` : ''}.`;
      warn.absFilePath = filePath;
      continue;
    }

    if (defs.has(baseTag)) {
      const warn = buildWarn(diagnostics);
      warn.messageText = `Duplicate "@component" definition for tag "${baseTag}" in the same file - the first definition wins.`;
      warn.absFilePath = filePath;
      continue;
    }

    const { docsText, docsTags, properties, attributes, slots } = buildDefFromJsDocBlock(block);
    const def: CssOnlyComponentDef = {
      tagName: baseTag,
      sourceFilePath: filePath,
      docsText,
      docsTags,
      properties,
      attributes,
      slots,
    };
    defs.set(baseTag, def);

    collectAutoDetectedCustomProperties(next, def);
    collectAutoDetectedSlots(next, def);
    collectAttributeRuleDocs(
      next,
      (selector) => (selector.nonTagParts[0] === 'nesting' ? def : undefined),
      attributeRuleDocs,
    );
  }

  if (defs.size === 0) {
    return { defs: [], diagnostics };
  }

  // Nesting-resolved - used by passes 2/3, which need `&`-nested attribute/custom-property
  // rules already flattened to top-level.
  const nodes = root.nodes;

  // Pass 2: for every top-level rule (including ones hoisted flat by postcss-nesting) whose
  // base tag matches an established def, collect auto-detected attribute variants and
  // auto-detected documented custom properties.
  for (const node of nodes) {
    if (node.type !== 'rule') {
      continue;
    }
    for (const selector of parseSelectorList(node.selector)) {
      const def = defs.get(selector.tag ?? '');
      if (!def) {
        continue;
      }
      collectAutoDetectedAttributes(selector, def);
    }
  }

  collectAttributeRuleDocs(rawRoot, (selector) => defs.get(selector.tag ?? ''), attributeRuleDocs);
  for (const [def, docsByName] of attributeRuleDocs) {
    def.attributes = def.attributes.filter(
      (attr) => attr.source !== 'auto' || docsByName.get(attr.name) !== null,
    );
    for (const attr of def.attributes) {
      if (attr.source === 'auto') {
        attr.docs = docsByName.get(attr.name) ?? attr.docs;
      }
    }
  }

  for (const node of nodes) {
    if (node.type !== 'rule') {
      continue;
    }
    for (const selector of parseSelectorList(node.selector)) {
      const def = defs.get(selector.tag ?? '');
      if (!def) {
        continue;
      }
      collectAutoDetectedCustomProperties(node, def);
    }
  }

  // Pass 3: @property at-rules are global, not tag-scoped - apply to every def in the file.
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type !== 'atrule' || node.name !== 'property') {
      continue;
    }
    const propName = node.params.trim();
    if (!propName.startsWith('--')) {
      continue;
    }

    const prev = nodes[i - 1];
    const isInternal = prev?.type === 'comment' && isInternalDocComment(prev.text);
    const { syntax, initialValue } = parsePropertyAtRuleDescriptors(node);
    const docs =
      prev && prev.type === 'comment' && isNodeDocComment(prev.text)
        ? normalizeJsDocText(prev.text)
        : '';

    for (const def of defs.values()) {
      const existing = def.properties.find((p) => p.name === propName);
      if (existing) {
        // documented elsewhere - its docs win, but the registration still supplies type info
        existing.docs ||= docs;
        if (syntax) existing.syntax ??= syntax;
        if (initialValue) existing.default ??= initialValue;
        continue;
      }
      if (isInternal) {
        continue; // still supplies type info above, but never creates an entry of its own
      }
      const prop: CssOnlyPropertyDoc = {
        name: propName,
        docs,
        source: 'property-rule',
        ...(syntax && { syntax }),
        ...(initialValue && { default: initialValue }),
      };
      def.properties.push(prop);
    }
  }

  return { defs: Array.from(defs.values()), diagnostics };
};

/**
 * Auto-detect `[slot="x"]` selectors that are a *direct* child rule of `container` - deliberately
 * not recursive, so a nested custom element's own slot styling doesn't leak onto the outer
 * component.
 * @param container the component's own defining rule/at-rule (from pass 1) - direct child rules only
 * @param def the CSS-only component definition the found slots belong to
 */
const collectAutoDetectedSlots = (container: postcss.Container, def: CssOnlyComponentDef): void => {
  const internal = new Set<string>();
  for (const nested of container.nodes) {
    if (nested.type !== 'rule') {
      continue;
    }
    const names = new Set<string>();
    try {
      selectorParser()
        .astSync(nested.selector)
        .walkAttributes((attr) => {
          if (attr.attribute === 'slot' && attr.value) {
            names.add(attr.value);
          }
        });
    } catch {
      continue; // malformed selector - skip
    }
    const prev = nested.prev();
    const isInternal = prev?.type === 'comment' && isInternalDocComment(prev.text);
    for (const name of names) {
      if (internal.has(name) || def.slots.some((s) => s.name === name)) {
        continue; // explicit @slot, or an earlier auto-detected occurrence, already wins
      }
      if (isInternal) {
        internal.add(name);
        continue;
      }
      const docs =
        prev && prev.type === 'comment' && isNodeDocComment(prev.text)
          ? normalizeJsDocText(prev.text)
          : '';
      def.slots.push({ name, docs, source: 'auto' });
    }
  }
};

/**
 * Extract an `@scope` at-rule's scope-root prelude - the first, possibly-nested parenthesized
 * group in its `params` (`@scope (:is(my-card, .my-card)) to ([slot])` → `:is(my-card,
 * .my-card)`). A naive "up to the first `)`" regex breaks here since the scope root itself may
 * contain parens (a `:where()`/`:is()`), so this tracks paren depth instead.
 * @param params an `AtRule`'s `params` (the text after `@scope`)
 * @returns the scope root's own selector text, or `null` if `params` has no balanced leading
 * parenthesized group
 */
const extractScopeRoot = (params: string): string | null => {
  const start = params.indexOf('(');
  if (start === -1) {
    return null;
  }
  let depth = 0;
  for (let i = start; i < params.length; i++) {
    if (params[i] === '(') {
      depth++;
    } else if (params[i] === ')') {
      depth--;
      if (depth === 0) {
        return params.slice(start + 1, i);
      }
    }
  }
  return null; // unbalanced parens
};

interface ParsedSelector {
  tag: string | null;
  attributes: { name: string; value?: string }[];
  /** Any selector parts beyond the leading tag (classes, pseudo, ids, combinators). */
  nonTagParts: string[];
  /**
   * Deduped tag(s) found inside a *leading* `:where()`/`:is()` (`:where(my-badge, .my-badge)`
   */
  pseudoTags: string[];
}

/**
 * Parse a (possibly comma-separated) selector list into one entry per selector, each with the
 * leading tag name and the attribute selectors that belong to that *same leading compound*
 * selector (i.e. before any combinator) - `my-badge[variant]` collects `variant`, but
 * `my-badge [data-x]` (a descendant combinator) does not, since `data-x` belongs to a
 * different element entirely.
 * @param selectorText the raw, possibly comma-separated selector text
 * @returns one parsed entry per comma-separated selector
 */
const parseSelectorList = (selectorText: string): ParsedSelector[] => {
  const results: ParsedSelector[] = [];
  const ast = selectorParser().astSync(selectorText);
  ast.each((selector) => {
    const parsed: ParsedSelector = { tag: null, attributes: [], nonTagParts: [], pseudoTags: [] };
    let inLeadingCompound = true;
    selector.each((n) => {
      if (n.type === 'combinator') {
        inLeadingCompound = false;
        parsed.nonTagParts.push(n.type);
        return;
      }
      if (n.type === 'tag' && parsed.tag === null && inLeadingCompound) {
        parsed.tag = n.value;
        return;
      }
      if (n.type === 'attribute' && inLeadingCompound) {
        parsed.attributes.push({ name: n.attribute, value: n.value ?? undefined });
        return;
      }
      if (
        n.type === 'pseudo' &&
        inLeadingCompound &&
        parsed.tag === null &&
        parsed.pseudoTags.length === 0 &&
        (n.value === ':where' || n.value === ':is')
      ) {
        const tags = new Set<string>();
        n.walkTags((tagNode) => {
          tags.add(tagNode.value);
        });
        parsed.pseudoTags = [...tags];
        return;
      }
      parsed.nonTagParts.push(n.type);
    });
    results.push(parsed);
  });
  return results;
};

const collectAutoDetectedAttributes = (selector: ParsedSelector, def: CssOnlyComponentDef) => {
  for (const attr of selector.attributes) {
    if (def.attributes.some((a) => a.name === attr.name && a.source === 'explicit')) {
      continue; // explicit @attr annotation already wins
    }
    const existing = def.attributes.find((a) => a.name === attr.name && a.source === 'auto');
    if (existing) {
      if (attr.value !== undefined && !existing.type.includes(JSON.stringify(attr.value))) {
        existing.type = mergeLiteralUnion(existing.type, attr.value);
      }
      continue;
    }
    def.attributes.push({
      name: attr.name,
      type: attr.value !== undefined ? literalUnionType([attr.value]) : 'boolean',
      docs: '',
      source: 'auto',
    });
  }
};

/**
 * Record the JSDoc comment directly above each of `container`'s child rules as the description
 * of the attributes in that rule's leading compound selector, or `null` for an `@internal`
 * comment. The first documented rule for an attribute wins.
 * @param container a container whose direct child rules to scan
 * @param defFor the component a child rule's selector belongs to, if any
 * @param out collected descriptions, per component, by attribute name
 */
const collectAttributeRuleDocs = (
  container: postcss.Container,
  defFor: (selector: ParsedSelector) => CssOnlyComponentDef | undefined,
  out: Map<CssOnlyComponentDef, Map<string, string | null>>,
) => {
  for (const node of container.nodes) {
    const prev = node.prev();
    if (node.type !== 'rule' || prev?.type !== 'comment') {
      continue;
    }
    const isInternal = isInternalDocComment(prev.text);
    if (!isInternal && !isNodeDocComment(prev.text)) {
      continue;
    }
    let selectors: ParsedSelector[];
    try {
      selectors = parseSelectorList(node.selector);
    } catch {
      continue; // malformed selector - skip
    }
    const docs = isInternal ? null : normalizeJsDocText(prev.text);
    for (const selector of selectors) {
      const def = defFor(selector);
      if (!def) {
        continue;
      }
      const docsByName = out.get(def) ?? new Map<string, string | null>();
      out.set(def, docsByName);
      for (const attr of selector.attributes) {
        if (!docsByName.has(attr.name)) {
          docsByName.set(attr.name, docs);
        }
      }
    }
  }
};

const mergeLiteralUnion = (existingType: string, value: string): string => {
  const literal = JSON.stringify(value);
  const escapeHatch = ' | (string & {})';
  const base = existingType.endsWith(escapeHatch)
    ? existingType.slice(0, -escapeHatch.length)
    : existingType;
  return `${base} | ${literal}${escapeHatch}`;
};

const literalUnionType = (values: string[]): string =>
  `${values.map((v) => JSON.stringify(v)).join(' | ')} | (string & {})`;

const collectAutoDetectedCustomProperties = (
  container: postcss.Container,
  def: CssOnlyComponentDef,
) => {
  const children = container.nodes;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.type !== 'decl' || !child.prop.startsWith('--')) {
      continue;
    }
    if (def.properties.some((p) => p.name === child.prop)) {
      continue; // explicit @prop/@cssprop annotation already wins
    }
    const prev = children[i - 1];
    if (!prev || prev.type !== 'comment' || !isNodeDocComment(prev.text)) {
      continue; // undocumented custom property - not collected
    }
    def.properties.push({
      name: child.prop,
      docs: normalizeJsDocText(prev.text),
      source: 'auto',
    });
  }
};

interface JsDocBlock {
  description: string;
  tags: { name: string; text: string }[];
}

/**
 * Parse a JSDoc comment's inner text into a leading free-text description and a series of
 * `@tag text` entries, where a tag's text may continue across subsequent non-`@`-leading lines.
 * @param commentText a postcss `Comment` node's `.text`
 * @returns the parsed description and tag entries
 */
const parseJsDocBlock = (commentText: string): JsDocBlock => {
  const lines = normalizeJsDocLines(commentText);
  const descriptionLines: string[] = [];
  const tags: { name: string; text: string }[] = [];

  let current: { name: string; text: string } | null = null;
  for (const line of lines) {
    const tagMatch = line.match(/^@(\S+)\s*(.*)$/);
    if (tagMatch) {
      if (current) {
        tags.push(current);
      }
      current = { name: tagMatch[1], text: tagMatch[2].trim() };
    } else if (current) {
      current.text = current.text ? `${current.text} ${line}`.trim() : line;
    } else if (line) {
      descriptionLines.push(line);
    }
  }
  if (current) {
    tags.push(current);
  }

  return { description: descriptionLines.join(' ').trim(), tags };
};

const hasComponentTag = (block: JsDocBlock) => block.tags.some((t) => t.name === 'component');

const CONDITIONAL_AT_RULES = new Set(['media', 'supports', 'container']);

const isConditionalAtRule = (node: postcss.Node | postcss.Document): node is postcss.AtRule =>
  node.type === 'atrule' && CONDITIONAL_AT_RULES.has((node as postcss.AtRule).name.toLowerCase());

const closestConditionalAtRule = (node: postcss.Node) => {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (isConditionalAtRule(parent)) {
      return parent;
    }
  }
  return undefined;
};

/**
 * Warn that an `@component` JSDoc block is ignored because it sits in, or directly above, an
 * `@media`/`@supports`/`@container` rule.
 * @param diagnostics the diagnostics to add the warning to
 * @param filePath absolute path to the `.css` file
 * @param position where the JSDoc block is relative to `atRule`
 * @param atRule the conditional at-rule
 */
const warnConditionalAtRule = (
  diagnostics: d.Diagnostic[],
  filePath: string,
  position: 'inside' | 'above',
  atRule: postcss.AtRule,
) => {
  const warn = buildWarn(diagnostics);
  warn.messageText = `Found "@component" JSDoc ${position} "@${atRule.name} ${atRule.params}" - a CSS-only component can't be defined inside @media/@supports/@container, so this definition is ignored. Move its defining rule to the top level of the file.`;
  warn.absFilePath = filePath;
};

const ATTR_TAG_RE = /^\{([^}]*)\}\s*([\w-]+)(?:\s*-\s*(.*))?$/;
const PROP_TAG_NAMES = new Set(['prop', 'cssprop', 'cssproperty']);
const RESERVED_TAG_NAMES = new Set(['component', 'prop', 'cssprop', 'cssproperty', 'attr', 'slot']);

const buildDefFromJsDocBlock = (
  block: JsDocBlock,
): Pick<CssOnlyComponentDef, 'docsText' | 'docsTags' | 'properties' | 'attributes' | 'slots'> => {
  const docsTags: CssOnlyJsDocTag[] = [];
  const properties: CssOnlyPropertyDoc[] = [];
  const attributes: CssOnlyAttributeDoc[] = [];
  const slots: CssOnlySlotDoc[] = [];
  const descriptionParts = [block.description];

  for (const tag of block.tags) {
    if (tag.name === 'component') {
      // `@component` may appear before the free-text description (the convention used
      // throughout this feature's own docs), so its own trailing text is part of the
      // description too, not a discarded tag body.
      if (tag.text) {
        descriptionParts.push(tag.text);
      }
      continue;
    }
    if (PROP_TAG_NAMES.has(tag.name)) {
      const prop = parseCustomPropertyTag(tag.text);
      if (prop) {
        properties.push({ ...prop, source: 'explicit' });
      }
      continue;
    }
    if (tag.name === 'attr') {
      const match = tag.text.match(ATTR_TAG_RE);
      if (match) {
        const [, type, name, docs] = match;
        attributes.push({ name, type: type.trim(), docs: (docs ?? '').trim(), source: 'explicit' });
      }
      continue;
    }
    if (tag.name === 'slot') {
      // Same `name - docs` convention/split as `getNameText` (generate-doc-data.ts) uses for a
      // real component's `@slot` tag - including a blank name (`@slot - description`) for the
      // default slot, not just the `default` keyword below.
      if (tag.text) {
        const [namePart, ...rest] = (' ' + tag.text).split(' - ');
        const name = namePart.trim();
        slots.push({
          name: name === 'default' ? '' : name,
          docs: rest.join(' - ').trim(),
          source: 'explicit',
        });
      }
      continue;
    }
    if (!RESERVED_TAG_NAMES.has(tag.name)) {
      docsTags.push({ name: tag.name, text: tag.text });
    }
  }

  return {
    docsText: descriptionParts.filter(Boolean).join(' ').trim(),
    docsTags,
    properties,
    attributes,
    slots,
  };
};
