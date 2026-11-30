import ts from 'typescript';
import type * as d from '@stencil/core';

import { rewriteRelativePath } from '../output-paths';

const STYLE_URL_GETTERS = new Set(['styleUrls', 'originalStyleUrls']);

const propName = (name: ts.PropertyName) =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : undefined;

const stringProp = (obj: ts.ObjectLiteralExpression, name: string) =>
  obj.properties.find(
    (p): p is ts.PropertyAssignment & { initializer: ts.StringLiteral } =>
      ts.isPropertyAssignment(p) && propName(p.name) === name && ts.isStringLiteral(p.initializer),
  );

/**
 * Rewrite the relative paths a collection module's static metadata carries - `styleUrls` /
 * `originalStyleUrls` entries and `complexType.references[*].path` for imported types - so they
 * still resolve once modules are laid out by `getOutputRelativePath`.
 *
 * @param config the Stencil config
 * @param sourceFilePath absolute path of the module's source file
 * @returns a transformer factory
 */
export const rewriteCollectionPaths = (
  config: d.ValidatedConfig,
  sourceFilePath: string,
): ts.TransformerFactory<ts.SourceFile> => {
  return (ctx) => {
    const { factory } = ctx;
    const rewrite = (lit: ts.StringLiteral) => {
      const next = rewriteRelativePath(config, sourceFilePath, lit.text);
      return next === lit.text ? lit : factory.createStringLiteral(next);
    };

    const visitStyleUrls = (node: ts.Node): ts.Node => {
      if (ts.isArrayLiteralExpression(node)) {
        return factory.updateArrayLiteralExpression(
          node,
          node.elements.map((el) => (ts.isStringLiteral(el) ? rewrite(el) : el)),
        );
      }
      return ts.visitEachChild(node, visitStyleUrls, ctx);
    };

    const visitReference = (ref: ts.ObjectLiteralExpression) => {
      const path = stringProp(ref, 'path');
      if (stringProp(ref, 'location')?.initializer.text !== 'import' || !path) return ref;
      if (!path.initializer.text.startsWith('.')) return ref;
      return factory.updateObjectLiteralExpression(
        ref,
        ref.properties.map((p) =>
          p === path
            ? factory.updatePropertyAssignment(path, path.name, rewrite(path.initializer))
            : p,
        ),
      );
    };

    const visit = (node: ts.Node): ts.Node => {
      if (ts.isGetAccessorDeclaration(node) && STYLE_URL_GETTERS.has(propName(node.name) ?? '')) {
        return ts.visitEachChild(node, visitStyleUrls, ctx);
      }
      if (
        ts.isPropertyAssignment(node) &&
        propName(node.name) === 'references' &&
        ts.isObjectLiteralExpression(node.initializer)
      ) {
        return factory.updatePropertyAssignment(
          node,
          node.name,
          factory.updateObjectLiteralExpression(
            node.initializer,
            node.initializer.properties.map((p) =>
              ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.initializer)
                ? factory.updatePropertyAssignment(p, p.name, visitReference(p.initializer))
                : p,
            ),
          ),
        );
      }
      return ts.visitEachChild(node, visit, ctx);
    };

    return (sf) => ts.visitEachChild(sf, visit, ctx);
  };
};
