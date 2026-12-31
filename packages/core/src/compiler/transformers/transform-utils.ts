import postcss from 'postcss';
import postcssSafeParser from 'postcss-safe-parser';
import postcssSelectorParser from 'postcss-selector-parser';
import ts from 'typescript';
import type * as d from '@stencil/core';

import { normalizePath } from '../../utils';
import { updateLazyComponentConstructor } from './component-lazy/lazy-constructor';
import { TRANSFORM_TAG } from './core-runtime-apis';
import { StencilStaticGetter } from './decorators-to-static/decorators-constants';
import { removeStaticMetaProperties } from './remove-static-meta-properties';
import { addToLibrary, findTypeWithName, getHomeModule, getOriginalTypeName } from './type-library';
import { updateComponentClass } from './update-component-class';

/**
 * Get the TypeScript script target for compilation.
 *
 * @returns the ES2017 script target
 */
export const getScriptTarget = () => {
  // using a fn so the browser compiler doesn't require the global ts for startup
  return ts.ScriptTarget.ES2017;
};

/**
 * Determine if a class member is private or not
 * @param member the class member to evaluate
 * @returns `true` if the member has the `private` or `protected` modifier attached to it. `false` otherwise
 */
export const isMemberPrivate = (member: ts.ClassElement): boolean => {
  return !!retrieveTsModifiers(member)?.some(
    (m) => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword,
  );
};

/**
 * Convert a JavaScript value to the TypeScript Intermediate Representation
 * (IR) for a literal Abstract Syntax Tree (AST) node with that same value. The
 * value to convert may be a primitive type like `string`, `boolean`, etc or
 * may be an `Object`, `Array`, etc.
 *
 * Note that this function takes a param (`refs`) with a default value,
 * normally a value should _not_ be passed for this parameter since it is
 * intended to be used for recursive calls.
 *
 * @param val the value to convert
 * @param refs a set of references, used in recursive calls to avoid
 * circular references when creating object literal IR instances. **note that
 * you shouldn't pass this parameter unless you know what you're doing!**
 * @returns TypeScript IR for a literal corresponding to the JavaScript value
 * with which the function was called
 */
export const convertValueToLiteral = (
  val: any,
  refs: WeakSet<any> = null,
):
  | ts.Identifier
  | ts.StringLiteral
  | ts.ObjectLiteralExpression
  | ts.ArrayLiteralExpression
  | ts.TrueLiteral
  | ts.FalseLiteral
  | ts.BigIntLiteral
  | ts.NumericLiteral => {
  if (refs == null) {
    refs = new WeakSet();
  }
  if (val === String) {
    return ts.factory.createIdentifier('String');
  }
  if (val === Number) {
    return ts.factory.createIdentifier('Number');
  }
  if (val === Boolean) {
    return ts.factory.createIdentifier('Boolean');
  }
  if (val === undefined) {
    return ts.factory.createIdentifier('undefined');
  }
  if (val === null) {
    return ts.factory.createIdentifier('null');
  }
  if (Array.isArray(val)) {
    return arrayToArrayLiteral(val, refs);
  }
  if (typeof val === 'object') {
    if ((val as ConvertIdentifier).__identifier && (val as ConvertIdentifier).__escapedText) {
      return ts.factory.createIdentifier((val as ConvertIdentifier).__escapedText);
    }
    return objectToObjectLiteral(val, refs);
  }

  // the remainder of the implementation of this function was derived from the deprecated `createLiteral` function
  // found in typescript@4.8.4
  if (typeof val === 'number') {
    return ts.factory.createNumericLiteral(val);
  }
  if (typeof val === 'object' && 'base10Value' in val) {
    return ts.factory.createBigIntLiteral(val);
  }
  if (typeof val === 'boolean') {
    return val ? ts.factory.createTrue() : ts.factory.createFalse();
  }
  if (typeof val === 'string') {
    return ts.factory.createStringLiteral(val, undefined);
  }

  return ts.factory.createStringLiteralFromNode(val);
};

/**
 * Convert a JavaScript Array instance to TypeScript's Intermediate
 * Representation (IR) for an array literal. This is done by recursively using
 * {@link convertValueToLiteral} to create a new array consisting of the
 * TypeScript IR of each element in the array to be converted, and then creating
 * the TypeScript IR for _that_ array.
 *
 * @param list the array instance to convert
 * @param refs a set of references to objects, used when converting objects to
 * avoid circular references
 * @returns TypeScript IR for the array we want to convert
 */
const arrayToArrayLiteral = (list: any[], refs: WeakSet<any>): ts.ArrayLiteralExpression => {
  const newList: any[] = list.map((l) => {
    return convertValueToLiteral(l, refs);
  });
  return ts.factory.createArrayLiteralExpression(newList);
};

/**
 * Convert a JavaScript object (i.e. an object existing at runtime) to the
 * corresponding TypeScript Intermediate Representation (IR) for an object literal.
 * The compiler-internal `_astNode` field is excluded from serialization. Other `_`-prefixed keys
 * are kept: they can be user member names (e.g. `@State() _filters`).
 *
 * @param obj the JavaScript object to convert to TypeScript IR
 * @param refs a set of references to objects, used to avoid circular references
 * @returns a TypeScript object literal expression
 */
const objectToObjectLiteral = (
  obj: { [key: string]: any },
  refs: WeakSet<any>,
): ts.ObjectLiteralExpression => {
  if (refs.has(obj)) {
    return ts.factory.createIdentifier('undefined') as any;
  }

  refs.add(obj);

  const newProperties: ts.ObjectLiteralElementLike[] = Object.keys(obj)
    .filter((key) => key !== '_astNode')
    .map((key) => {
      const prop = ts.factory.createPropertyAssignment(
        ts.factory.createStringLiteral(key),
        convertValueToLiteral(obj[key], refs) as ts.Expression,
      );
      return prop;
    });

  return ts.factory.createObjectLiteralExpression(newProperties, true);
};

/**
 * Create a TypeScript getter declaration AST node corresponding to a
 * supplied prop name and return value
 *
 * @param propName the name of the prop to access
 * @param returnExpression a TypeScript AST node to return from the getter
 * @returns an AST node representing a getter
 */
export const createStaticGetter = (
  propName: StencilStaticGetter,
  returnExpression: ts.Expression,
): ts.GetAccessorDeclaration => {
  return ts.factory.createGetAccessorDeclaration(
    [ts.factory.createToken(ts.SyntaxKind.StaticKeyword)],
    propName,
    [],
    undefined,
    ts.factory.createBlock([ts.factory.createReturnStatement(returnExpression)]),
  );
};

/**
 * Retrieves a value represented by TypeScript's syntax tree by name of a static getter. The value is transformed to a
 * runtime value.
 * @param staticMembers a collection of static getters to search
 * @param staticName the name of the static getter to pull a value from
 * @returns a TypeScript value, converted from its TypeScript syntax tree representation
 */
export const getStaticValue = (
  staticMembers: ts.ClassElement[] | ts.NodeArray<ts.ClassElement>,
  staticName: StencilStaticGetter,
): any => {
  const staticMember: ts.GetAccessorDeclaration = staticMembers.find(
    (member) => (member.name as any)?.escapedText === staticName,
  ) as any;
  if (!staticMember || !staticMember.body || !staticMember.body.statements) {
    return null;
  }

  const rtnStatement: ts.ReturnStatement = staticMember.body.statements.find(
    (s) => s.kind === ts.SyntaxKind.ReturnStatement,
  ) as any;
  if (!rtnStatement || !rtnStatement.expression) {
    return null;
  }

  const expKind = rtnStatement.expression.kind;
  if (expKind === ts.SyntaxKind.StringLiteral) {
    return (rtnStatement.expression as ts.StringLiteral).text;
  }

  if (expKind === ts.SyntaxKind.NoSubstitutionTemplateLiteral) {
    return (rtnStatement.expression as ts.NoSubstitutionTemplateLiteral).text;
  }

  if (expKind === ts.SyntaxKind.TrueKeyword) {
    return true;
  }

  if (expKind === ts.SyntaxKind.FalseKeyword) {
    return false;
  }

  if (expKind === ts.SyntaxKind.ObjectLiteralExpression) {
    return objectLiteralToObjectMap(rtnStatement.expression as any);
  }

  if (
    expKind === ts.SyntaxKind.ArrayLiteralExpression &&
    (rtnStatement.expression as ts.ArrayLiteralExpression).elements
  ) {
    return arrayLiteralToArray(rtnStatement.expression as any);
  }

  if (expKind === ts.SyntaxKind.Identifier) {
    const identifier = rtnStatement.expression as ts.Identifier;
    if (typeof identifier.escapedText === 'string') {
      return getIdentifierValue(identifier.escapedText);
    }

    if (identifier.escapedText) {
      const obj: any = {};
      Object.keys(identifier.escapedText).forEach((key) => {
        obj[key] = getIdentifierValue((identifier.escapedText as any)[key]);
      });
      return obj;
    }
  }

  return null;
};

const arrayLiteralToArray = (arr: ts.ArrayLiteralExpression) => {
  return arr.elements.map((element) => {
    let val: any;

    switch (element.kind) {
      case ts.SyntaxKind.ObjectLiteralExpression:
        val = objectLiteralToObjectMap(element as ts.ObjectLiteralExpression);
        break;

      case ts.SyntaxKind.StringLiteral:
        val = (element as ts.StringLiteral).text;
        break;

      case ts.SyntaxKind.TrueKeyword:
        val = true;
        break;

      case ts.SyntaxKind.FalseKeyword:
        val = false;
        break;

      case ts.SyntaxKind.Identifier:
        const escapedText = (element as ts.Identifier).escapedText;
        if (escapedText === 'String') {
          val = String;
        } else if (escapedText === 'Number') {
          val = Number;
        } else if (escapedText === 'Boolean') {
          val = Boolean;
        }
        break;

      case ts.SyntaxKind.PropertyAccessExpression:
      default:
        val = element;
    }

    return val;
  });
};

export const objectLiteralToObjectMap = (
  objectLiteral: ts.ObjectLiteralExpression,
  typeChecker?: ts.TypeChecker,
  diagnostics?: any[],
  errorNode?: ts.Node,
) => {
  const properties = objectLiteral.properties;
  const final: ObjectMap = {};

  for (const propAssignment of properties) {
    const propName = getTextOfPropertyName(propAssignment.name);
    let val: any;

    if (ts.isShorthandPropertyAssignment(propAssignment)) {
      val = getIdentifierValue(propName);
    } else if (ts.isPropertyAssignment(propAssignment)) {
      // Check if the initializer is a resolveVar() call
      if (
        ts.isCallExpression(propAssignment.initializer) &&
        typeChecker &&
        ((ts.isIdentifier(propAssignment.initializer.expression) &&
          propAssignment.initializer.expression.text === 'resolveVar') ||
          (ts.isPropertyAccessExpression(propAssignment.initializer.expression) &&
            ts.isIdentifier(propAssignment.initializer.expression.name) &&
            propAssignment.initializer.expression.name.text === 'resolveVar'))
      ) {
        // Import resolveVariableValue from decorator-utils
        // For now, we'll handle it inline to avoid circular dependencies
        if (propAssignment.initializer.arguments.length === 1) {
          val = resolveVarInObjectLiteral(
            propAssignment.initializer.arguments[0],
            typeChecker,
            diagnostics,
            propAssignment.initializer,
          );
        } else {
          val = propAssignment.initializer;
        }
      } else {
        switch (propAssignment.initializer.kind) {
          case ts.SyntaxKind.ArrayLiteralExpression:
            val = arrayLiteralToArray(propAssignment.initializer as ts.ArrayLiteralExpression);
            break;

          case ts.SyntaxKind.ObjectLiteralExpression:
            val = objectLiteralToObjectMap(
              propAssignment.initializer as ts.ObjectLiteralExpression,
              typeChecker,
              diagnostics,
              errorNode,
            );
            break;

          case ts.SyntaxKind.StringLiteral:
            val = (propAssignment.initializer as ts.StringLiteral).text;
            break;

          case ts.SyntaxKind.NoSubstitutionTemplateLiteral:
            val = (propAssignment.initializer as ts.StringLiteral).text;
            break;

          case ts.SyntaxKind.TrueKeyword:
            val = true;
            break;

          case ts.SyntaxKind.FalseKeyword:
            val = false;
            break;

          case ts.SyntaxKind.NullKeyword:
            val = null;
            break;

          case ts.SyntaxKind.Identifier:
            const escapedText = (propAssignment.initializer as ts.Identifier).escapedText;
            if (escapedText === 'String') {
              val = String;
            } else if (escapedText === 'Number') {
              val = Number;
            } else if (escapedText === 'Boolean') {
              val = Boolean;
            } else if (escapedText === 'undefined') {
              val = undefined;
            } else if (escapedText === 'null') {
              val = null;
            } else {
              val = getIdentifierValue((propAssignment.initializer as ts.Identifier).escapedText);
            }
            break;

          case ts.SyntaxKind.PropertyAccessExpression:
          default:
            val = propAssignment.initializer;
        }
      }
    }
    final[propName] = val;
  }

  return final;
};

/**
 * Resolves a resolveVar() call within an object literal.
 * This is a simplified version that handles the same cases as resolveVariableValue in decorator-utils.
 *
 * @param node - the expression node to resolve
 * @param typeChecker - the TypeScript type checker
 * @param _diagnostics - unused diagnostics array (for API compatibility)
 * @param _errorNode - unused error node (for API compatibility)
 * @returns the resolved string value
 */
const resolveVarInObjectLiteral = (
  node: ts.Expression,
  typeChecker: ts.TypeChecker,
  _diagnostics?: any[],
  _errorNode?: ts.Node,
): string => {
  // Handle identifiers (const variables)
  if (ts.isIdentifier(node)) {
    let symbol = typeChecker.getSymbolAtLocation(node);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) {
      // Follow the import chain (e.g. `import { FOO } from './constants'`)
      symbol = typeChecker.getAliasedSymbol(symbol);
    }
    if (!symbol || !symbol.valueDeclaration) {
      throw new Error(
        `resolveVar() cannot resolve the value of "${node.text}" at compile time. Only const variables and object properties with string literal values are supported.`,
      );
    }

    const declaration = symbol.valueDeclaration;

    if (ts.isVariableDeclaration(declaration)) {
      const type = typeChecker.getTypeAtLocation(node);
      if (type && type.isLiteral() && typeof type.value === 'string') {
        return type.value;
      }

      if (declaration.initializer) {
        const value = extractStringFromExpressionInline(declaration.initializer, typeChecker);
        if (value !== null) {
          return value;
        }
      }
    }

    throw new Error(
      `resolveVar() cannot resolve the value of "${node.text}" at compile time. Only const variables and object properties with string literal values are supported.`,
    );
  }

  // Handle property access expressions (object properties)
  if (ts.isPropertyAccessExpression(node)) {
    const objectType = typeChecker.getTypeAtLocation(node.expression);
    if (!objectType) {
      throw new Error(
        `resolveVar() cannot resolve the object type for "${node.getText()}" at compile time.`,
      );
    }

    const propertyName = node.name.text;
    const property = typeChecker.getPropertyOfType(objectType, propertyName);
    if (!property) {
      throw new Error(
        `resolveVar() cannot find property "${propertyName}" on object "${node.expression.getText()}" at compile time.`,
      );
    }

    const propertyType = typeChecker.getTypeOfSymbolAtLocation(property, node);
    if (propertyType && propertyType.isLiteral() && typeof propertyType.value === 'string') {
      return propertyType.value;
    }

    if (property.valueDeclaration) {
      if (ts.isPropertyDeclaration(property.valueDeclaration)) {
        const initializer = property.valueDeclaration.initializer;
        if (initializer) {
          const value = extractStringFromExpressionInline(initializer, typeChecker);
          if (value !== null) {
            return value;
          }
        }
      } else if (ts.isPropertySignature(property.valueDeclaration)) {
        // PropertySignature doesn't have initializer, skip it
        // The type-based resolution above should handle this case
      } else if (ts.isVariableDeclaration(property.valueDeclaration)) {
        const initializer = property.valueDeclaration.initializer;
        if (initializer) {
          const value = extractStringFromExpressionInline(initializer, typeChecker);
          if (value !== null) {
            return value;
          }
        }
      }
    }

    throw new Error(
      `resolveVar() cannot resolve the value of "${node.getText()}" at compile time. Only const variables and object properties with string literal values are supported.`,
    );
  }

  throw new Error(
    `resolveVar() can only be used with const variables or object properties. "${node.getText()}" is not supported.`,
  );
};

const extractStringFromExpressionInline = (
  expr: ts.Expression,
  typeChecker: ts.TypeChecker,
): string | null => {
  if (ts.isStringLiteral(expr)) {
    return expr.text;
  }

  if (ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text;
  }

  const type = typeChecker.getTypeAtLocation(expr);
  if (type && type.isLiteral() && typeof type.value === 'string') {
    return type.value;
  }

  return null;
};

const getIdentifierValue = (escapedText: any) => {
  const identifier: ConvertIdentifier = {
    __identifier: true,
    __escapedText: escapedText,
  };
  return identifier;
};

const getTextOfPropertyName = (propName: ts.PropertyName) => {
  switch (propName.kind) {
    case ts.SyntaxKind.Identifier:
      return (<ts.Identifier>propName).text;
    case ts.SyntaxKind.StringLiteral:
    case ts.SyntaxKind.NumericLiteral:
      return (<ts.LiteralExpression>propName).text;
    case ts.SyntaxKind.ComputedPropertyName:
      const expression = (<ts.ComputedPropertyName>propName).expression;
      if (ts.isStringLiteral(expression) || ts.isNumericLiteral(expression)) {
        return (<ts.LiteralExpression>(<ts.ComputedPropertyName>propName).expression).text;
      }
  }
  return undefined;
};

class ObjectMap {
  [key: string]: ts.Expression | ObjectMap;
}

/**
 * Generate a series of type references for a given AST node
 *
 * @param baseNode the AST node to pull type references from
 * @param sourceFile the source file in which the provided `baseNode` exists
 * @param checker a {@link ts.TypeChecker} instance
 * @param program a {@link ts.Program} object
 * @returns the generated series of type references
 */
export const getAttributeTypeInfo = (
  baseNode: ts.Node,
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
  program: ts.Program,
): d.ComponentCompilerTypeReferences => {
  const allReferences: d.ComponentCompilerTypeReferences = {};
  getAllTypeReferences(checker, baseNode).forEach((typeInfo) => {
    const { name, type } = typeInfo;
    allReferences[name] = getTypeReferenceLocation(name, type, sourceFile, checker, program);
  });
  return allReferences;
};

/**
 * Get the text-based name from a TypeScript `EntityName`, which is an identifier of some form
 * @param entity a TypeScript `EntityName` to retrieve the name of an entity from
 * @returns the entity's name
 */
const getEntityName = (entity: ts.EntityName): string => {
  if (ts.isIdentifier(entity)) {
    return entity.escapedText.toString();
  } else {
    // We have qualified name - e.g. const x: Foo.Bar.Baz;
    // Recurse until we find the 'base' of the qualified name
    return getEntityName(entity.left);
  }
};

interface TypeReferenceIR {
  name: string;
  type: ts.Type;
}

/**
 * Resolve a TypeScript alias to its original symbol.
 *
 * @param checker a TypeScript type checker
 * @param symbol the symbol to resolve, if one was found
 * @returns the original symbol for an alias, the provided symbol otherwise, or `undefined`
 */
export const resolveAliasedSymbol = (
  checker: ts.TypeChecker,
  symbol: ts.Symbol | undefined,
): ts.Symbol | undefined =>
  symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;

/**
 * Recursively walks the provided AST to collect all TypeScript type references that are found
 *
 * @param checker a {@link ts.TypeChecker} instance
 * @param node the node to walk to retrieve type information
 * @returns the collected type references
 */
const getAllTypeReferences = (
  checker: ts.TypeChecker,
  node: ts.Node,
): ReadonlyArray<TypeReferenceIR> => {
  const referencedTypes: TypeReferenceIR[] = [];

  const visit = (currentNode: ts.Node): ts.VisitResult<ts.Node> => {
    /**
     * A type reference node will refer to some type T.
     * e.g: In `const foo: Bar = {...}` the reference node will contain semantic information about `Bar`.
     * In TypeScript, types that are also keywords (e.g. `number` in `const foo: number`) are not `TypeReferenceNode`s.
     */
    if (ts.isTypeReferenceNode(currentNode)) {
      referencedTypes.push({
        name: getEntityName(currentNode.typeName),
        type: checker.getTypeFromTypeNode(currentNode),
      });
      if (currentNode.typeArguments) {
        // a type may contain types itself (e.g. generics - Foo<Bar>)
        currentNode.typeArguments
          .filter((typeArg: ts.TypeNode): typeArg is ts.TypeReferenceNode =>
            ts.isTypeReferenceNode(typeArg),
          )
          .forEach((typeRef: ts.TypeReferenceNode) => {
            const typeName = typeRef.typeName as ts.Identifier;
            if (typeName && typeName.escapedText) {
              referencedTypes.push({
                name: typeName.escapedText.toString(),
                type: checker.getTypeFromTypeNode(typeRef),
              });
            }
          });
      }
    } else if (ts.isTypeQueryNode(currentNode) && ts.isIdentifier(currentNode.exprName)) {
      const referencedSymbol = resolveAliasedSymbol(
        checker,
        checker.getSymbolAtLocation(currentNode.exprName),
      );
      const isEnumOrClass = referencedSymbol?.declarations?.some(
        (declaration) => ts.isEnumDeclaration(declaration) || ts.isClassDeclaration(declaration),
      );

      if (isEnumOrClass) {
        referencedTypes.push({
          name: getEntityName(currentNode.exprName),
          type: checker.getTypeAtLocation(currentNode.exprName),
        });
      }
    }
    return ts.forEachChild(currentNode, visit);
  };

  visit(node);

  return referencedTypes;
};

/**
 * Determine where a TypeScript type reference originates from. This is accomplished by interrogating the AST node in
 * which the type's name appears
 *
 * A type may originate:
 * - from the same file where it is used (a type is declared in some file, `foo.ts`, and later used in the same file)
 * - from another file (I.E. it is imported and should have an import statement somewhere in the file)
 * - from a global context
 * - etc.
 *
 * The type may be declared using the `type` or `interface` keywords.
 *
 * @param typeName the name of the type to find the origination of
 * @param type the type in question
 * @param sourceFile the TypeScript AST node being searched for the provided `typeName`
 * @param checker a TypeScript typechecker instance
 * @param program a {@link ts.Program} object
 * @returns the context stating where the type originates from
 */
const getTypeReferenceLocation = (
  typeName: string,
  type: ts.Type,
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
  program: ts.Program,
): d.ComponentCompilerTypeReference => {
  // Loop through all top level imports to find any reference to the type for 'import' reference location
  const importTypeDeclaration = sourceFile.statements.find((st) => {
    const statement =
      ts.isImportDeclaration(st) &&
      st.importClause &&
      ts.isImportClause(st.importClause) &&
      st.importClause.namedBindings &&
      ts.isNamedImports(st.importClause.namedBindings) &&
      Array.isArray(st.importClause.namedBindings.elements) &&
      st.importClause.namedBindings.elements.find((nbe) => nbe.name.text === typeName);
    if (!statement) {
      return false;
    }
    return true;
  }) as ts.ImportDeclaration;

  const namedImportBindings = importTypeDeclaration?.importClause?.namedBindings;
  if (importTypeDeclaration && ts.isNamedImports(namedImportBindings)) {
    // in order to calculate this type's ID and add it to the type library we
    // need to resolve its home module and find its original declaration.
    const localImportPath = (<ts.StringLiteral>importTypeDeclaration.moduleSpecifier).text;
    const options = program.getCompilerOptions();
    const compilerHost = ts.createCompilerHost(options);
    const importHomeModule = getHomeModule(
      sourceFile,
      localImportPath,
      options,
      compilerHost,
      program,
    );

    if (importHomeModule) {
      const importElement = namedImportBindings.elements.find((nbe) => nbe.name.text === typeName);
      const importName = importElement.name;
      const originalTypeName = getOriginalTypeName(importName, checker);

      // Get the name as it appears in the import statement (before any user alias)
      // For "import { XAxisOption as moo }", propertyName is "XAxisOption"
      const importedAs = importElement.propertyName
        ? importElement.propertyName.getText()
        : typeName;

      const importedSymbol = resolveAliasedSymbol(checker, checker.getSymbolAtLocation(importName));
      const declaration = importedSymbol?.valueDeclaration ?? importedSymbol?.declarations?.[0];
      const enumOrClassDeclaration =
        declaration && (ts.isClassDeclaration(declaration) || ts.isEnumDeclaration(declaration))
          ? declaration
          : undefined;
      if (importedSymbol && enumOrClassDeclaration) {
        type = checker.getTypeOfSymbolAtLocation(importedSymbol, enumOrClassDeclaration);
      } else {
        const typeDecl = findTypeWithName(importHomeModule, originalTypeName);
        if (typeDecl) {
          type = checker.getTypeAtLocation(typeDecl);
        }
      }

      const typeSourceFile = enumOrClassDeclaration?.getSourceFile() ?? importHomeModule;
      const id = addToLibrary(
        type,
        originalTypeName,
        checker,
        normalizePath(typeSourceFile.fileName, false),
        importedSymbol,
      );
      return {
        location: 'import',
        path: localImportPath,
        id,
        referenceLocation: importedAs,
      };
    }
  }

  // Loop through all top level exports to find if any reference to the type for 'local' reference location
  const localExport = sourceFile.statements.reduce<
    { isDefault?: boolean; referenceLocation?: string } | undefined
  >((exportInfo, st) => {
    if (exportInfo) {
      return exportInfo;
    }

    if (
      ts.isExportAssignment(st) &&
      !st.isExportEquals &&
      ts.isIdentifier(st.expression) &&
      st.expression.getText() === typeName
    ) {
      // `export default TypeName`
      return { isDefault: true };
    }

    if (ts.isExportDeclaration(st) && !st.moduleSpecifier && ts.isNamedExports(st.exportClause)) {
      // `export { TypeName }`, including renamed and default exports
      const exportSpecifier = st.exportClause.elements.find(
        (element) => (element.propertyName ?? element.name).getText() === typeName,
      );
      if (exportSpecifier) {
        const exportedName = exportSpecifier.name.getText();
        return exportedName === 'default'
          ? { isDefault: true }
          : { referenceLocation: exportedName === typeName ? undefined : exportedName };
      }
    }

    const statementModifiers = retrieveTsModifiers(st);

    const isDeclarationExported = (
      statement:
        | ts.InterfaceDeclaration
        | ts.TypeAliasDeclaration
        | ts.EnumDeclaration
        | ts.ClassDeclaration,
    ) =>
      statement.name?.getText() === typeName &&
      Array.isArray(statementModifiers) &&
      statementModifiers.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword);

    // Is the interface defined in the file and exported
    const isInterfaceDeclarationExported =
      ts.isInterfaceDeclaration(st) && isDeclarationExported(st);

    const isTypeAliasDeclarationExported =
      ts.isTypeAliasDeclaration(st) && isDeclarationExported(st);

    const isEnumDeclarationExported = ts.isEnumDeclaration(st) && isDeclarationExported(st);

    const isClassDeclarationExported = ts.isClassDeclaration(st) && isDeclarationExported(st);

    const isExported =
      isInterfaceDeclarationExported ||
      isTypeAliasDeclarationExported ||
      isEnumDeclarationExported ||
      isClassDeclarationExported;

    if (!isExported) {
      return undefined;
    }

    // Direct export declarations, with an optional default modifier
    const isDefault = statementModifiers?.some(
      (modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword,
    );
    return isDefault ? { isDefault: true } : {};
  }, undefined);

  if (localExport) {
    const localDecl = findTypeWithName(sourceFile, typeName);
    const id = addToLibrary(
      type,
      typeName,
      checker,
      sourceFile.fileName,
      localDecl && checker.getSymbolAtLocation(localDecl.name),
    );

    return {
      location: 'local',
      // If this is a local import, we know the path to the type
      // is the same as the current source file path
      //
      // We need to explicitly include the path here because
      // future logic for generating app types will use this resolved reference
      // to ensure that type name collisions do no occur in the output type
      // declaration file. If this path is omitted, the correct aliased type names
      // will not be used for component event definitions
      path: sourceFile.fileName,
      id,
      ...(localExport.isDefault ? { isDefault: true } : {}),
      ...(localExport.referenceLocation
        ? { referenceLocation: localExport.referenceLocation }
        : {}),
    };
  }

  // Check for default imports (import MyEnum from '...')
  const defaultImportDeclaration = sourceFile.statements.find((st) => {
    if (!ts.isImportDeclaration(st) || !st.importClause) {
      return false;
    }
    // Check if the default import name matches the type name
    const defaultImportName = st.importClause.name;
    return defaultImportName && defaultImportName.getText() === typeName;
  }) as ts.ImportDeclaration;

  if (defaultImportDeclaration) {
    const localImportPath = (<ts.StringLiteral>defaultImportDeclaration.moduleSpecifier).text;
    const defaultImportName = defaultImportDeclaration.importClause.name;
    const importedSymbol = resolveAliasedSymbol(
      checker,
      checker.getSymbolAtLocation(defaultImportName),
    );
    const declaration = importedSymbol?.valueDeclaration ?? importedSymbol?.declarations?.[0];

    if (importedSymbol && declaration) {
      if (ts.isClassDeclaration(declaration) || ts.isEnumDeclaration(declaration)) {
        type = checker.getTypeOfSymbolAtLocation(importedSymbol, declaration);
      }
      const declarationNodeName = (declaration as ts.NamedDeclaration).name;
      const declarationName =
        declarationNodeName && ts.isIdentifier(declarationNodeName)
          ? declarationNodeName.getText()
          : importedSymbol.getName();
      const originalTypeName = declarationName === 'default' ? typeName : declarationName;
      const id = addToLibrary(
        type,
        originalTypeName,
        checker,
        normalizePath(declaration.getSourceFile().fileName, false),
        importedSymbol,
      );
      return {
        location: 'import',
        path: localImportPath,
        id,
        isDefault: true,
      };
    }
  }

  // This is most likely a global type, if it is a local that is not exported then typescript will inform the dev
  return {
    location: 'global',
    id: 'global::' + typeName,
  };
};

/**
 * Resolve a type annotation, using the TypeScript typechecker to convert a
 * {@link ts.Type} record to a string.
 *
 * For instance, assume there's a module `foo.ts` which exports a type `Foo`
 * which looks like this:
 *
 * ```ts
 * // foo.ts
 * type Foo = (b: string) => boolean;
 * ```
 *
 * and then a module `bar.ts` which imports `Foo` and uses it to annotate a
 * variable declaration like so:
 *
 * ```ts
 * // bar.ts
 * import { Foo } from './foo';
 *
 * let foo: Foo | undefined;
 * ```
 *
 * If this function is called with the {@link ts.Type} object corresponding to
 * the {@link ts.Node} object for the `foo` variable, it will return something
 * like:
 *
 * ```ts
 * "(b: string) => boolean | undefined";
 * ```
 *
 * @param checker a typescript typechecker
 * @param type the type to resolve
 * @param typeNode an optional TypeScript type node
 * @returns a resolved, user-readable string
 */
export const resolveType = (
  checker: ts.TypeChecker,
  type: ts.Type,
  typeNode?: ts.TypeNode,
): string => {
  if (typeNode && ts.isArrayTypeNode(typeNode)) {
    const elementType = checker.getTypeFromTypeNode(typeNode.elementType);
    const elementResolved = resolveType(checker, elementType, typeNode.elementType);
    return elementResolved.includes(' | ')
      ? `(${elementResolved})[]`
      : toArrayType(elementResolved);
  }

  const set = new Set<string>();
  parseDocsType(checker, type, set);

  // normalize booleans
  const hasTrue = set.delete('true');
  const hasFalse = set.delete('false');
  if (hasTrue || hasFalse) {
    set.add('boolean');
  }

  let parts = Array.from(set.keys()).sort();
  if (parts.length > 1) {
    parts = parts.map((p) => (p.indexOf('=>') >= 0 ? `(${p})` : p));
  }
  return parts.join(' | ');
};

/**
 * Append `[]` to an element type, in parentheses if it would otherwise bind to a part of it,
 * e.g. the return type of a function.
 *
 * @param element the element type
 * @returns the array type
 */
const toArrayType = (element: string) => {
  const { statements } = ts.createSourceFile('', `type T = ${element}[]`, ts.ScriptTarget.Latest);
  return ts.isArrayTypeNode((statements[0] as ts.TypeAliasDeclaration).type)
    ? `${element}[]`
    : `(${element})[]`;
};

/**
 * Formats a TypeScript `Type` entity as a string
 *
 * Note: this is essentially an opinionated alias for the
 * {@link ts.TypeChecker.typeToString} method.
 *
 * @param checker a reference to the TypeScript type checker
 * @param type a TypeScript `Type` entity to format
 * @returns the formatted string
 */
export const typeToString = (checker: ts.TypeChecker, type: ts.Type): string => {
  const TYPE_FORMAT_FLAGS =
    ts.TypeFormatFlags.NoTruncation |
    ts.TypeFormatFlags.InTypeAlias |
    ts.TypeFormatFlags.InElementType;

  return checker.typeToString(type, undefined, TYPE_FORMAT_FLAGS);
};

/**
 * Parse a type into its component parts, recursively dealing with each variant
 * if it is a union type.
 *
 * **Note**: this function will mutate the `parts` set, adding new strings for
 * any types it finds.
 *
 * @param checker a TypeScript typechecker instance
 * @param type a TypeScript type
 * @param parts an out param that holds parts of the type annotation we're
 * assembling
 */
export const parseDocsType = (checker: ts.TypeChecker, type: ts.Type, parts: Set<string>): void => {
  if (type.isUnion()) {
    (type as ts.UnionType).types.forEach((t) => {
      parseDocsType(checker, t, parts);
    });
  } else if (checker.isArrayType(type)) {
    const typeArgs = checker.getTypeArguments(type as ts.TypeReference);
    if (typeArgs.length > 0) {
      parts.add(toArrayType(resolveType(checker, typeArgs[0])));
    } else {
      parts.add(typeToString(checker, type));
    }
  } else {
    // Check if this is a type alias (generic or non-generic) that should be expanded
    // For documentation purposes, we want to show the actual literal values
    // rather than type alias names like "ColorName" or "AllowedColors<...>"
    if (type.aliasSymbol) {
      if (type.aliasTypeArguments && type.aliasTypeArguments.length > 0) {
        // Generic type alias: recursively parse each type argument
        // This handles cases like: type Foo<T> = T; where Foo<"a" | "b"> should become "a" | "b"
        type.aliasTypeArguments.forEach((argType) => {
          parseDocsType(checker, argType, parts);
        });
      } else if (type.aliasSymbol.declarations && type.aliasSymbol.declarations.length > 0) {
        // Non-generic type alias: get the aliased type and recurse
        // This handles cases like: type ColorName = "a" | "b" | "c"
        const aliasedType = checker.getTypeAtLocation(type.aliasSymbol.declarations[0]);
        if (aliasedType && aliasedType !== type) {
          parseDocsType(checker, aliasedType, parts);
        } else {
          const text = typeToString(checker, type);
          parts.add(text);
        }
      } else {
        // Type alias but no declarations (e.g., global or external types)
        const text = typeToString(checker, type);
        parts.add(text);
      }
    } else {
      const text = typeToString(checker, type);
      parts.add(text);
    }
  }
};

/**
 * Retrieves a Stencil `Module` entity from the compiler context for a given TypeScript `SourceFile`
 * @param compilerCtx the current compiler context to retrieve the `Module` from
 * @param tsSourceFile the TypeScript compiler `SourceFile` entity to use to retrieve the `Module`
 * @returns the `Module`, or `undefined` if it cannot be found
 */
export const getModuleFromSourceFile = (
  compilerCtx: d.CompilerCtx,
  tsSourceFile: ts.SourceFile,
): d.Module | undefined => {
  const sourceFilePath = normalizePath(tsSourceFile.fileName);
  const moduleFile = compilerCtx.moduleMap.get(sourceFilePath);
  if (moduleFile != null) {
    return moduleFile;
  }

  // a key with the `Module`'s filename could not be found, attempt to resolve it by iterating over all modules in the
  // compiler context
  const moduleFiles = Array.from(compilerCtx.moduleMap.values());
  return moduleFiles.find((m) => m.jsFilePath === sourceFilePath);
};

/**
 * Retrieve the Stencil metadata for a component from the current compiler context, based on the provided TypeScript
 * syntax tree node. The TypeScript source file is used as a fallback in the event the metadata cannot be found based
 * on the TypeScript node.
 * @param compilerCtx the current compiler context
 * @param tsSourceFile the TypeScript `SourceFile` entity
 * @param node a TypeScript class representation of a Stencil component
 * @returns the found metadata, or `undefined` if it cannot be found
 */
export const getComponentMeta = (
  compilerCtx: d.CompilerCtx,
  tsSourceFile: ts.SourceFile,
  node: ts.ClassDeclaration,
): d.ComponentCompilerMeta | undefined => {
  const meta = compilerCtx.nodeMap.get(node);
  if (meta) {
    return meta;
  }

  const moduleFile = getModuleFromSourceFile(compilerCtx, tsSourceFile);
  if (moduleFile != null && node.members != null) {
    const staticMembers = node.members.filter(isStaticGetter);
    const tagName = getComponentTagName(staticMembers);
    if (typeof tagName === 'string') {
      return moduleFile.cmps.find((cmp) => cmp.tagName === tagName);
    }
  }
  return undefined;
};

/**
 * Updates a mixin class; cleans up static metadata properties and
 * adds the `registerInstance` method to the constructor
 *
 * @param classNode the class node to update
 * @param moduleFile the module file containing the class node
 * @param cmp the component metadata to update
 * @param transformOpts the transformation options to use
 * @returns the updated class node
 */
export const updateMixin = (
  classNode: ts.ClassDeclaration,
  moduleFile: d.Module,
  cmp: d.ComponentCompilerMeta,
  transformOpts: d.TransformOptions,
) => {
  const classMembers = removeStaticMetaProperties(classNode);
  updateLazyComponentConstructor(classMembers, classNode, moduleFile, cmp);
  return updateComponentClass(transformOpts, classNode, classNode.heritageClauses, classMembers);
};

/**
 * Retrieves the tag name associated with a Stencil component, based on the 'is' static getter assigned to the class at compile time
 * @param staticMembers the static getters belonging to the Stencil component class
 * @returns the tag name, or null if one cannot be found
 */
export const getComponentTagName = (staticMembers: ts.ClassElement[]): string | null => {
  if (staticMembers.length > 0) {
    const tagName = getStaticValue(staticMembers, 'is') as string;

    if (typeof tagName === 'string' && tagName.includes('-')) {
      return tagName;
    }
  }

  return null;
};

/**
 * Check if a class element is a static getter.
 *
 * @param member - the class element to check
 * @returns true if the member is a static getter
 */
export const isStaticGetter = (member: ts.ClassElement): boolean => {
  const modifiers = retrieveTsModifiers(member);
  return (
    (member.kind === ts.SyntaxKind.GetAccessor &&
      Array.isArray(modifiers) &&
      modifiers.some(({ kind }) => kind === ts.SyntaxKind.StaticKeyword)) ??
    false
  );
};

/**
 * Create a serialized representation of a TypeScript `Symbol` entity to expose the Symbol's text and attached JSDoc.
 * Note that the `Symbol` being serialized is not the same as the JavaScript primitive 'symbol'.
 * @param checker a reference to the TypeScript type checker
 * @param symbol the `Symbol` to serialize
 * @returns the serialized `Symbol` data
 */
export const serializeSymbol = (checker: ts.TypeChecker, symbol: ts.Symbol): d.CompilerJsDoc => {
  if (!checker || !symbol) {
    return {
      tags: [],
      text: '',
    };
  }
  return {
    tags: mapJSDocTagInfo(symbol.getJsDocTags()),
    text: ts.displayPartsToString(symbol.getDocumentationComment(checker)),
  };
};

/**
 * Maps a TypeScript 4.3+ JSDocTagInfo to a flattened Stencil JsonDocsTag.
 * @param tags A readonly array of JSDocTagInfo objects.
 * @returns An array of JsonDocsTag objects.
 */
export const mapJSDocTagInfo = (tags: readonly ts.JSDocTagInfo[]): d.JsonDocsTag[] => {
  // The text following a tag is split semantically by TS 4.3+, e.g. '@param foo the first parameter' ->
  // [{text: 'foo', kind: 'parameterName'}, {text: ' ', kind: 'space'}, {text: 'the first parameter', kind: 'text'}], so
  // we join the elements to reconstruct the text.
  return tags.map((tag) => ({ ...tag, text: tag.text?.map((part) => part.text).join('') }));
};

/**
 * Given the JSDoc for a given bit of code, determine whether or not it is
 * marked 'internal'
 *
 * @param jsDocs the JSDoc to examine
 * @returns whether the JSDoc is marked 'internal' or not
 */
export const isInternal = (jsDocs: d.CompilerJsDoc | undefined): boolean => {
  return !!(jsDocs && jsDocs.tags.some((s) => s.name === 'internal'));
};

/**
 * Create an ESM import statement.
 *
 * @param importFnNames - the names to import
 * @param importPath - the module path to import from
 * @returns an import declaration AST node
 */
export const createImportStatement = (importFnNames: string[], importPath: string) => {
  // ESM Imports
  // import { importNames } from 'importPath';

  const importSpecifiers = importFnNames.map((importKey) => {
    const splt = importKey.split(' as ');
    let importAs = importKey;
    let importFnName = importKey;

    if (splt.length > 1) {
      importAs = splt[1];
      importFnName = splt[0];
    }

    return ts.factory.createImportSpecifier(
      false,
      typeof importFnName === 'string' && importFnName !== importAs
        ? ts.factory.createIdentifier(importFnName)
        : undefined,
      ts.factory.createIdentifier(importAs),
    );
  });

  return ts.factory.createImportDeclaration(
    undefined,
    ts.factory.createImportClause(
      false,
      undefined,
      ts.factory.createNamedImports(importSpecifiers),
    ),
    ts.factory.createStringLiteral(importPath),
  );
};

/**
 * Create a CommonJS require statement.
 *
 * @param importFnNames - the names to destructure from require
 * @param importPath - the module path to require
 * @returns a variable statement AST node with destructuring
 */
export const createRequireStatement = (importFnNames: string[], importPath: string) => {
  // CommonJS require()
  // const { a, b, c } = require(importPath);

  const importBinding = ts.factory.createObjectBindingPattern(
    importFnNames.map((importKey) => {
      const splt = importKey.split(' as ');
      let importAs = importKey;
      let importFnName = importKey;

      if (splt.length > 1) {
        importAs = splt[1];
        importFnName = splt[0];
      }
      return ts.factory.createBindingElement(undefined, importFnName, importAs);
    }),
  );

  return ts.factory.createVariableStatement(
    undefined,
    ts.factory.createVariableDeclarationList(
      [
        ts.factory.createVariableDeclaration(
          importBinding,
          undefined,
          undefined,
          ts.factory.createCallExpression(
            ts.factory.createIdentifier('require'),
            [],
            [ts.factory.createStringLiteral(importPath)],
          ),
        ),
      ],
      ts.NodeFlags.Const,
    ),
  );
};

export interface ConvertIdentifier {
  __identifier: boolean;
  __escapedText: string;
}

/**
 * Helper method for retrieving all decorators & modifiers from a TypeScript {@link ts.Node} entity.
 *
 * Starting with TypeScript v4.8, decorators and modifiers have been coalesced into a single field, and retrieving
 * decorators directly has been deprecated. This helper function pulls all decorators & modifiers out of said field.
 *
 * @see {@link https://devblogs.microsoft.com/typescript/announcing-typescript-4-8/#decorators-are-placed-on-modifiers-on-typescripts-syntax-trees|The TypeScript 4.8 Announcement}
 *
 * @param node the node to pull decorators & modifiers out of
 * @returns a list containing decorators & modifiers on the node
 */
export const retrieveModifierLike = (node: ts.Node): ReadonlyArray<ts.ModifierLike> => {
  return [...(retrieveTsDecorators(node) ?? []), ...(retrieveTsModifiers(node) ?? [])];
};

/**
 * Helper method for retrieving decorators from a TypeScript {@link ts.Node} entity.
 *
 * Starting with TypeScript v4.8, decorators and modifiers have been coalesced into a single field, and retrieving
 * decorators directly has been deprecated. This helper function is a utility that wraps various helper functions that
 * the TypeScript compiler exposes for pulling decorators out of said field.
 *
 * @see {@link https://devblogs.microsoft.com/typescript/announcing-typescript-4-8/#decorators-are-placed-on-modifiers-on-typescripts-syntax-trees|The TypeScript 4.8 Announcement}
 *
 * @param node the node to pull decorators out of
 * @returns a list containing 1+ decorators on the node, otherwise undefined
 */
export const retrieveTsDecorators = (node: ts.Node): ReadonlyArray<ts.Decorator> | undefined => {
  return ts.canHaveDecorators(node) ? ts.getDecorators(node) : undefined;
};

/**
 * Helper method for retrieving modifiers from a TypeScript {@link ts.Node} entity.
 *
 * Starting with TypeScript v4.8, decorators and modifiers have been coalesced into a single field, and retrieving
 * modifiers directly has been deprecated. This helper function is a utility that wraps various helper functions that
 * the TypeScript compiler exposes for pulling modifiers out of said field.
 *
 * @see {@link https://devblogs.microsoft.com/typescript/announcing-typescript-4-8/#decorators-are-placed-on-modifiers-on-typescripts-syntax-trees|The TypeScript 4.8 Announcement}
 *
 * @param node the node to pull modifiers out of
 * @returns a list containing 1+ modifiers on the node, otherwise undefined
 */
export const retrieveTsModifiers = (node: ts.Node): ReadonlyArray<ts.Modifier> | undefined => {
  return ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
};

/**
 * Helper method for finding a `super()` call in a constructor body.
 * @param constructorBodyStatements the body statements of a constructor
 * @returns the first statement in the constructor body that is a call to `super()`
 */
export function foundSuper(constructorBodyStatements: ts.NodeArray<ts.Statement>) {
  return constructorBodyStatements?.find(
    (s) =>
      ts.isExpressionStatement(s) &&
      ts.isCallExpression(s.expression) &&
      (s.expression.expression.kind === ts.SyntaxKind.SuperKeyword ||
        (ts.isIdentifier(s.expression.expression) &&
          s.expression.expression.escapedText === 'super')),
  );
}

/**
 * Helper util for updating the constructor on a class declaration AST node.
 * - Adds a `super()` call if needed
 * - Merges in any provided statements into the constructor body
 *
 * @param classNode the class node whose constructor will be updated
 * @param classMembers a list of class members for that class
 * @param statements a list of statements which should be added to the
 * constructor
 * @param parameters an optional list of parameters for the constructor
 * @param superArgs the arguments for the `super()` call (see {@link SuperArgs}). `'false'` also
 * replaces an existing `super()` call.
 * @returns a list of updated class elements
 */
export const updateConstructor = (
  classNode: ts.ClassLikeDeclaration,
  classMembers: ts.ClassElement[],
  statements: ts.Statement[],
  parameters?: ts.ParameterDeclaration[],
  superArgs?: SuperArgs,
): ts.ClassElement[] => {
  const constructorIndex = classMembers.findIndex(
    (m) => ts.isConstructorDeclaration(m) && m.body != null,
  );
  const constructorMethod = classMembers[constructorIndex];

  if (constructorIndex < 0 && !statements?.length && !needsSuper(classNode)) return classMembers;

  // we have a constructor; let's update it
  if (constructorIndex >= 0 && ts.isConstructorDeclaration(constructorMethod)) {
    const constructorBodyStatements = constructorMethod.body?.statements;
    let foundSuperCall = foundSuper(constructorBodyStatements);

    if (!foundSuperCall && needsSuper(classNode)) {
      // if there is no super and it needs one the statements comprising the
      // body of the constructor should be:
      //
      // 1. the `super()` call
      // 2. the new statements we've created to initialize fields
      // 3. the statements currently comprising the body of the constructor
      statements = [
        createConstructorBodyWithSuper(superArgs),
        ...statements,
        ...constructorBodyStatements,
      ];
    } else {
      const updatedStatements = constructorBodyStatements.filter((s) => s !== foundSuperCall);
      // if no new super is needed. The body of the constructor should be:
      // 1. Any current super call
      // 2. the new statements we've created
      // 3. the statements currently comprising the body of the constructor
      if (foundSuperCall) {
        if (superArgs === 'false') {
          foundSuperCall = createConstructorBodyWithSuper(superArgs);
        }
        statements = [foundSuperCall, ...statements, ...updatedStatements];
      } else {
        statements = [...statements, ...updatedStatements];
      }
    }

    classMembers[constructorIndex] = ts.factory.updateConstructorDeclaration(
      constructorMethod,
      retrieveTsModifiers(constructorMethod),
      [...(parameters ?? []), ...constructorMethod.parameters],
      ts.factory.updateBlock(constructorMethod?.body ?? ts.factory.createBlock([]), statements),
    );
  } else {
    // we don't seem to have a constructor, so let's create one and stick it
    // into the array of class elements
    if (needsSuper(classNode)) {
      statements = [createConstructorBodyWithSuper(superArgs), ...statements];
    }

    // add the new constructor to the class members, putting it at the
    // beginning
    classMembers.unshift(
      ts.factory.createConstructorDeclaration(
        undefined,
        parameters ?? [],
        ts.factory.createBlock(statements, true),
      ),
    );
  }
  return classMembers;
};

/**
 * Check that a given class declaration should have a `super()` call in its
 * constructor. This is something we can check by looking for a
 * {@link ts.HeritageClause} on the class's AST node.
 *
 * @param classDeclaration a class declaration AST node
 * @returns whether this class has parents or not
 */
const needsSuper = (classDeclaration: ts.ClassLikeDeclaration): boolean => {
  const hasHeritageClauses =
    classDeclaration.heritageClauses && classDeclaration.heritageClauses.length > 0;

  if (hasHeritageClauses) {
    // A {@link ts.SyntaxKind.HeritageClause} node may be for extending a
    // superclass _or_ for implementing an interface. We only want to add a
    // `super()` call to our synthetic constructor here in the case that there
    // is a superclass, so we can check for that situation by checking for the
    // presence of a heritage clause with the `.token` property set to
    // `ts.SyntaxKind.ExtendsKeyword`.
    return classDeclaration.heritageClauses.some(
      (clause) => clause.token === ts.SyntaxKind.ExtendsKeyword,
    );
  }
  return false;
};

/**
 * The arguments for a generated `super()` call:
 * - `'false'`: `super(false)`. Used in native Stencil components which extend other Stencil
 *   components to stop the base component from being initialized.
 * - `'forward'`: `super(...arguments)`. Used for a `super()` call the source didn't write, so the
 *   constructor forwards its arguments like an implicit constructor does.
 * - `undefined`: `super()`.
 */
type SuperArgs = 'false' | 'forward';

/**
 * Create a statement with a call to `super()` suitable for including in the body of a constructor.
 * @param superArgs the arguments for the call (see {@link SuperArgs})
 * @returns a {@link ts.ExpressionStatement} node for the `super()` call
 */
const createConstructorBodyWithSuper = (superArgs?: SuperArgs): ts.ExpressionStatement => {
  const args =
    superArgs === 'false'
      ? [ts.factory.createFalse()]
      : superArgs === 'forward'
        ? [ts.factory.createSpreadElement(ts.factory.createIdentifier('arguments'))]
        : undefined;
  return ts.factory.createExpressionStatement(
    ts.factory.createCallExpression(ts.factory.createIdentifier('super'), undefined, args),
  );
};

/**
 * Given a {@link ts.PropertyDeclaration} node get its name as a string
 *
 * @param node a property decl node
 * @param typeChecker a reference to the {@link ts.TypeChecker}
 * @returns the name of the property in string form
 */
export const tsPropDeclName = (
  node: ts.PropertyDeclaration | ts.GetAccessorDeclaration,
  typeChecker: ts.TypeChecker,
): { staticName: string; dynamicName: string } => {
  const declarationName: ts.DeclarationName = ts.getNameOfDeclaration(node);

  // The name of a class field declaration can be a computed property name,
  // like so:
  //
  // ```ts
  // const argName = "arghhh"
  //
  // class MyClass {
  //   [argName] = "best property around";
  // }
  // ```
  //
  // In this case we need to evaluate the expression via the typechecker to get the literal
  // value of the property. In the case that it's _not_ a computed property name, like
  //
  // ```ts
  // class MyClass {
  //   argName = "best property around";
  // }
  // ```
  //
  // we can just call `.getText` on the name itself.
  let staticName = declarationName.getText();
  let dynamicName;

  if (ts.isComputedPropertyName(declarationName)) {
    dynamicName = declarationName.expression.getText();
    const type = typeChecker.getTypeAtLocation(declarationName.expression);
    if (type != null && type.isLiteral()) {
      staticName = type.value.toString();
    }
  }

  return { staticName, dynamicName };
};

/**
 * Reverse order and reduce to remove duplicates. This will make sure that duplicate
 * styles applied to the same component will be applied in the order they are
 * defined in the component, e.g.
 * ```
 * @Component({
 *  styleUrls: ['cmp-a.css', 'cmp-b.css', 'cmp-a.css']
 * })
 * ```
 * will be applied in the order `cmp-b.css`, `cmp-a.css`.
 *
 * @param style style meta data
 * @returns a list of external styles sorted in order
 */
export function getExternalStyles(style: d.StyleCompiler) {
  return (
    style.externalStyles
      .map((s) => s.absolutePath)
      .reverse()
      .reduce((extStyles, styleUrl) => {
        if (!extStyles.includes(styleUrl)) {
          extStyles.push(styleUrl);
        }
        return extStyles;
      }, [] as string[])
      /**
       * Reverse back to the original order
       */
      .reverse()
  );
}

/**
 * Adds tag transformation to a CSS string.
 * Turns `tag-name { ... }` into `${tagTransform('tag-name')} { ... }`
 *
 * @param cssCode The CSS code to transform.
 * @param tagNames The tag names to transform.
 * @returns The transformed CSS code.
 */
export function addTagTransformToCssString(cssCode: string, tagNames: string[]): string {
  const result = postcss([
    (root: postcss.Root) => {
      root.walkRules((rule) => {
        rule.selectors = rule.selectors.map((sel) => {
          const parsedSelector = postcssSelectorParser().astSync(sel) as any;
          parsedSelector.walkTags((tag: any) => {
            if (tagNames.includes(tag.value)) {
              tag.value = '${' + TRANSFORM_TAG + '("' + tag.value + '")}';
            }
          });
          return parsedSelector.toString();
        });
      });
    },
  ]).process(cssCode, { parser: postcssSafeParser });
  return result.css;
}

/**
 * Transforms CSS code into a TypeScript AST TemplateExpression or NoSubstitutionTemplateLiteral,
 * replacing specified tag names with `tagTransform("tag-name")` calls.
 * Turns `tag-name { ... }` into `${tagTransform('tag-name')} { ... }`
 *
 * @param cssCode The CSS code to transform.
 * @param tagNames The tag names to transform.
 * @returns The transformed CSS code.
 */
export function addTagTransformToCssTsAST(
  cssCode: string,
  tagNames: string[],
): ts.TemplateExpression | ts.NoSubstitutionTemplateLiteral {
  const placeholders: string[] = [];

  const processor = postcss([
    (root: postcss.Root) => {
      root.walkRules((rule) => {
        // parse the selector and replace tag nodes with placeholders
        const parsed = postcssSelectorParser().astSync(rule.selector);
        parsed.walkTags((tagNode: any) => {
          if (tagNames.includes(tagNode.value)) {
            const idx = placeholders.length;
            const token = `___EXPR_${idx}___`;
            placeholders.push(tagNode.value);
            tagNode.value = token;
          }
        });

        // overwrite the rule.selector with the selector that contains tokens
        rule.selector = parsed.toString();
      });
    },
  ]);

  // populate selector placeholders
  const transformed = processor.process(cssCode, { parser: postcssSafeParser }).css;

  if (placeholders.length === 0) {
    // no tag names found, return as-is
    return ts.factory.createNoSubstitutionTemplateLiteral(transformed);
  }

  // Split by placeholder tokens, preserving the index number ([literal, idx, literal, idx, literal...])
  const splitParts = transformed.split(/___EXPR_(\d+)___/);
  const firstLiteral = splitParts[0] ?? '';

  // Build spans array
  const spans: ts.TemplateSpan[] = [];
  for (let i = 1; i < splitParts.length; i += 2) {
    const idxStr = splitParts[i];
    const literalAfter = splitParts[i + 1] ?? '';

    const exprIndex = Number(idxStr);
    const tagName = placeholders[exprIndex];
    // build call expression: tagTransform("tag-name")
    const expr = ts.factory.createCallExpression(
      ts.factory.createIdentifier(TRANSFORM_TAG),
      undefined,
      [ts.factory.createStringLiteral(tagName)],
    );

    // Determine if this span is the last span -> TemplateTail else TemplateMiddle
    const isLastSpan = i + 1 >= splitParts.length - 1;
    const literalNode = isLastSpan
      ? ts.factory.createTemplateTail(literalAfter)
      : ts.factory.createTemplateMiddle(literalAfter);

    spans.push(ts.factory.createTemplateSpan(expr, literalNode));
  }

  // Create TemplateHead from firstLiteral and return TemplateExpression
  const head = ts.factory.createTemplateHead(firstLiteral);
  return ts.factory.createTemplateExpression(head, spans);
}
