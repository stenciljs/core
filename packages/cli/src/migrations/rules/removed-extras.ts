import ts from 'typescript';

import { removeEmptyExtras } from '../utils';
import type { MigrationMatch, MigrationRule } from '../index';

/** v4 `extras` options removed in v5 with nothing to migrate them to, and why. */
const REMOVED = new Map([
  ['experimentalScopedSlotChanges', 'its fixes are covered by `lightDomPatches`, on by default'],
  ['experimentalImportInjection', 'import injection is on by default (`enableImportInjection`)'],
  ['tagNameTransform', '`setTagTransformer()` is always available'],
  ['scriptDataOpts', 'it has no replacement'],
  ...[
    '__deprecated__cssVarsShim',
    '__deprecated__dynamicImportShim',
    '__deprecated__safari10',
    '__deprecated__shadowDomShim',
  ].map((key) => [key, 'legacy browser support was removed'] as const),
]);

/**
 * Migration rule: remove v4 `extras` options that v5 dropped without a replacement. Also
 * matches them under `compat`, for configs already renamed by hand.
 */
export const removedExtrasRule: MigrationRule = {
  id: 'removed-extras',
  name: 'Removed Extras Options',
  description: `Remove ${[...REMOVED.keys()].join(', ')} from 'extras' / 'compat'`,

  fromVersion: '4.x',
  toVersion: '5.x',
  configOnly: true,

  detect(sourceFile: ts.SourceFile): MigrationMatch[] {
    const matches: MigrationMatch[] = [];

    const visit = (node: ts.Node) => {
      if (
        ts.isPropertyAssignment(node) &&
        ts.isIdentifier(node.name) &&
        REMOVED.has(node.name.text) &&
        ts.isObjectLiteralExpression(node.parent) &&
        ts.isPropertyAssignment(node.parent.parent) &&
        ts.isIdentifier(node.parent.parent.name) &&
        (node.parent.parent.name.text === 'extras' || node.parent.parent.name.text === 'compat')
      ) {
        const key = node.name.text;
        const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
        matches.push({
          node,
          message: `'${node.parent.parent.name.text}.${key}' was removed in v5: ${REMOVED.get(key)}`,
          line: line + 1,
          column: character + 1,
        });
      }
      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return matches;
  },

  transform(sourceFile: ts.SourceFile, matches: MigrationMatch[]): string {
    if (matches.length === 0) return sourceFile.getFullText();

    let text = sourceFile.getFullText();
    // last first, so earlier offsets stay valid
    const sorted = [...matches].sort((a, b) => b.node.getStart() - a.node.getStart());

    for (const match of sorted) {
      let start = match.node.getStart();
      let end = match.node.getEnd();

      const trailingComma = text.slice(end).match(/^(\s*,)/);
      if (trailingComma) {
        end += trailingComma[1].length;
      } else {
        // the last property: drop the comma before it instead
        const leadingComma = text.slice(0, start).match(/,\s*$/);
        if (leadingComma) {
          start -= leadingComma[0].length;
        }
      }

      text = text.slice(0, start) + text.slice(end);
    }

    return removeEmptyExtras(text);
  },
};
