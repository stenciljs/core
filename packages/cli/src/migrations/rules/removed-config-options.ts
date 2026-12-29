import ts from 'typescript';

import type { MigrationMatch, MigrationRule } from '../index';

/** v4 top-level config options removed in v5 with nothing to migrate them to, and why. */
const REMOVED = new Map([
  ['buildEs5', 'ES5 output is no longer supported'],
  ['validatePrimaryPackageOutputTarget', '`package.json` validation is now automatic'],
  ['testing', 'integrated testing was removed'],
  ['commonjs', 'Rolldown bundles CommonJS dependencies itself'],
]);

// a config object is an object literal that is not the value of another option, or in an array
const isTopLevelObject = (node: ts.ObjectLiteralExpression) =>
  !ts.isPropertyAssignment(node.parent) && !ts.isArrayLiteralExpression(node.parent);

/**
 * Migration rule: remove v4 top-level config options that v5 dropped without a replacement.
 */
export const removedConfigOptionsRule: MigrationRule = {
  id: 'removed-config-options',
  name: 'Removed Config Options',
  description: `Remove ${[...REMOVED.keys()].join(', ')} from the config`,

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
        isTopLevelObject(node.parent)
      ) {
        const key = node.name.text;
        const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
        matches.push({
          node,
          message: `'${key}' was removed in v5: ${REMOVED.get(key)}`,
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
      // full start takes the option's leading comments and indentation with it
      let start = match.node.getFullStart();
      let end = match.node.getEnd();

      const trailingComma = text.slice(end).match(/^\s*,/);
      if (trailingComma) {
        end += trailingComma[0].length;
      } else {
        // the last property: drop the comma before it instead
        const leadingComma = text.slice(0, start).match(/,\s*$/);
        if (leadingComma) {
          start -= leadingComma[0].length;
        }
      }

      text = text.slice(0, start) + text.slice(end);
    }

    return text;
  },
};
