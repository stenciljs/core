import { cloneAttributes, isValidAttributeName } from './attribute';
import {
  CONTENT_REF_ID,
  HOST_END_ID,
  HYDRATE_ID,
  ORG_LOCATION_ID,
  SLOT_NODE_ID,
  TEXT_NODE_ID,
  XLINK_NS,
} from './constants';
import { NODE_TYPES } from './constants';
import { type MockDocument } from './document';
import { type MockNode } from './node';

/**
 * Set default values for serialization options.
 * @param opts options to control serialization behavior
 * @returns normalized serialization options
 */
function normalizeSerializationOptions(opts: Partial<SerializeNodeToHtmlOptions> = {}) {
  return {
    ...opts,
    outerHtml: typeof opts.outerHtml !== 'boolean' ? false : opts.outerHtml,
    ...(opts.prettyHtml
      ? {
          indentSpaces: typeof opts.indentSpaces !== 'number' ? 2 : opts.indentSpaces,
          newLines: typeof opts.newLines !== 'boolean' ? true : opts.newLines,
        }
      : {
          prettyHtml: false,
          indentSpaces: typeof opts.indentSpaces !== 'number' ? 0 : opts.indentSpaces,
          newLines: typeof opts.newLines !== 'boolean' ? false : opts.newLines,
        }),
    approximateLineWidth:
      typeof opts.approximateLineWidth !== 'number' ? -1 : opts.approximateLineWidth,
    removeEmptyAttributes:
      typeof opts.removeEmptyAttributes !== 'boolean' ? true : opts.removeEmptyAttributes,
    removeAttributeQuotes:
      typeof opts.removeAttributeQuotes !== 'boolean' ? false : opts.removeAttributeQuotes,
    removeBooleanAttributeQuotes:
      typeof opts.removeBooleanAttributeQuotes !== 'boolean'
        ? false
        : opts.removeBooleanAttributeQuotes,
    removeHtmlComments:
      typeof opts.removeHtmlComments !== 'boolean' ? false : opts.removeHtmlComments,
    serializeShadowRoot:
      typeof opts.serializeShadowRoot === 'undefined'
        ? 'declarative-shadow-dom'
        : opts.serializeShadowRoot,
    fullDocument: typeof opts.fullDocument !== 'boolean' ? true : opts.fullDocument,
  } as const;
}

/**
 * Serialize a node (either a DOM node or a mock-doc node) to an HTML string.
 * This operation is similar to `outerHTML` but allows for more control over the
 * serialization process. It is fully synchronous meaning that it will not
 * wait for a component to be fully rendered before serializing it.
 *
 * @param elm the node to serialize
 * @param serializationOptions options to control serialization behavior
 * @returns an html string
 */
export function serializeNodeToHtml(
  elm: Node | MockNode,
  serializationOptions: SerializeNodeToHtmlOptions = {},
) {
  const opts = normalizeSerializationOptions(serializationOptions);
  const output: SerializeOutput = {
    currentLineWidth: 0,
    indent: 0,
    isWithinBody: false,
    text: [],
  };

  const out: SerializeBuffer = { html: '' };
  const children =
    !opts.fullDocument && (elm as MockDocument).body
      ? Array.from((elm as MockDocument).body.childNodes)
      : opts.outerHtml
        ? [elm]
        : Array.from(getChildNodes(elm));

  for (let i = 0, ii = children.length; i < ii; i++) {
    serializeToBuffer(children[i], opts, output, out);
  }

  return trimHtmlWhitespace(out.html);
}

const shadowRootTag = 'mock:shadow-root';

/**
 * Serializes a node and its subtree, appending to `out`.
 *
 * @param node the node to serialize
 * @param opts options to control serialization behavior
 * @param output keeps track of the current line width and indentation
 * @param out the buffer the HTML is appended to
 */
function serializeToBuffer(
  node: Node | MockNode,
  opts: SerializeNodeToHtmlOptions,
  output: Omit<SerializeOutput, 'text'>,
  out: SerializeBuffer,
): void {
  const isShadowRoot = node.nodeType === NODE_TYPES.DOCUMENT_FRAGMENT_NODE;

  if (node.nodeType === NODE_TYPES.ELEMENT_NODE || isShadowRoot) {
    const tagName = isShadowRoot ? shadowRootTag : getTagName(node as Element);

    if (tagName === 'body') {
      output.isWithinBody = true;
    }

    const ignoreTag = opts.excludeTags != null && opts.excludeTags.includes(tagName);

    if (ignoreTag === false) {
      const isWithinWhitespaceSensitiveNode =
        opts.newLines || (opts.indentSpaces ?? 0) > 0 ? isWithinWhitespaceSensitive(node) : false;
      if (opts.newLines && !isWithinWhitespaceSensitiveNode) {
        out.html += '\n';
        output.currentLineWidth = 0;
      }

      if ((opts.indentSpaces ?? 0) > 0 && !isWithinWhitespaceSensitiveNode) {
        for (let i = 0; i < output.indent; i++) {
          out.html += ' ';
        }
        output.currentLineWidth += output.indent;
      }

      const tag = tagName === shadowRootTag ? 'template' : tagName;

      out.html += '<' + tag;
      output.currentLineWidth += tag.length + 1;

      /**
       * ToDo(https://github.com/stenciljs/core/issues/4111): the shadow root class is `#document-fragment`
       * and has no mode attribute. We should consider adding a mode attribute.
       */
      if (
        tag === 'template' &&
        (!(node as Element).getAttribute || !(node as Element).getAttribute('shadowrootmode')) &&
        /**
         * If the node is a shadow root, we want to add the `shadowrootmode` attribute
         */
        ('host' in node || node.nodeName!.toLocaleLowerCase() === shadowRootTag)
      ) {
        const mode = ` shadowrootmode="open"`;
        out.html += mode;
        output.currentLineWidth += mode.length;

        if ((node as any).delegatesFocus) {
          const delegatesFocusAttr = ' shadowrootdelegatesfocus';
          out.html += delegatesFocusAttr;
          output.currentLineWidth += delegatesFocusAttr.length;
        }

        if ((node as any).clonable) {
          const clonableAttr = ' shadowrootclonable';
          out.html += clonableAttr;
          output.currentLineWidth += clonableAttr.length;
        }

        if ((node as any).serializable) {
          const serializableAttr = ' shadowrootserializable';
          out.html += serializableAttr;
          output.currentLineWidth += serializableAttr.length;
        }

        if (
          'referenceTarget' in node &&
          typeof node.referenceTarget === 'string' &&
          node.referenceTarget
        ) {
          const referenceTargetAttr = ` shadowrootreferencetarget="${escapeString(node.referenceTarget, true)}"`;
          out.html += referenceTargetAttr;
          output.currentLineWidth += referenceTargetAttr.length;
        }
      }

      const attrsLength = (node as HTMLElement).attributes.length;
      const attributes =
        opts.prettyHtml && attrsLength > 1
          ? cloneAttributes((node as HTMLElement).attributes as any, true)
          : (node as Element).attributes;

      for (let i = 0; i < attrsLength; i++) {
        const attr = attributes.item(i)!;
        const attrName = attr.name;

        // `setAttribute` drops a bad name, but `createAttribute` and the attribute map can still add one
        if (attrName === 'style' || !isValidAttributeName(attrName)) {
          continue;
        }

        // Skip shadowrootmode and shadowrootdelegatesfocus attributes when they've already been
        // added from the shadow root's properties (to avoid duplication)
        if (
          tag === 'template' &&
          isShadowRoot &&
          (attrName === 'shadowrootmode' ||
            attrName === 'shadowrootdelegatesfocus' ||
            attrName === 'shadowrootreferencetarget' ||
            attrName === 'shadowrootcustomelementregistry')
        ) {
          continue;
        }

        let attrValue = attr.value;
        if (opts.removeEmptyAttributes && attrValue === '' && REMOVE_EMPTY_ATTR.has(attrName)) {
          continue;
        }

        const attrNamespaceURI = attr.namespaceURI;
        // Use localName for namespaced attributes since we add the prefix manually
        const attrLocalName = attr.localName ?? attrName;
        if (attrNamespaceURI == null) {
          output.currentLineWidth += attrName.length + 1;
          if (
            opts.approximateLineWidth &&
            opts.approximateLineWidth > 0 &&
            output.currentLineWidth > opts.approximateLineWidth
          ) {
            out.html += '\n' + attrName;
            output.currentLineWidth = 0;
          } else {
            out.html += ' ' + attrName;
          }
        } else if (attrNamespaceURI === 'http://www.w3.org/XML/1998/namespace') {
          out.html += ' xml:' + attrLocalName;
          output.currentLineWidth += attrLocalName.length + 5;
        } else if (attrNamespaceURI === 'http://www.w3.org/2000/xmlns/') {
          if (attrLocalName !== 'xmlns') {
            out.html += ' xmlns:' + attrLocalName;
            output.currentLineWidth += attrLocalName.length + 7;
          } else {
            out.html += ' ' + attrLocalName;
            output.currentLineWidth += attrLocalName.length + 1;
          }
        } else if (attrNamespaceURI === XLINK_NS) {
          out.html += ' xlink:' + attrLocalName;
          output.currentLineWidth += attrLocalName.length + 7;
        } else {
          // browsers write the qualified name here, not the namespace URI
          out.html += ' ' + attrName;
          output.currentLineWidth += attrName.length + 1;
        }

        if (opts.prettyHtml && attrName === 'class') {
          attrValue = attr.value = attrValue
            .split(' ')
            .filter((t: string) => t !== '')
            .sort()
            .join(' ')
            .trim();
        }

        if (attrValue === '') {
          // shadowrootdelegatesfocus should always be rendered as a boolean attribute (no value)
          if (attrName === 'shadowrootdelegatesfocus') {
            continue;
          }
          if (opts.removeBooleanAttributeQuotes && BOOLEAN_ATTR.has(attrName)) {
            continue;
          }
          if (opts.removeEmptyAttributes && attrName.startsWith('data-')) {
            continue;
          }
        }

        if (opts.removeAttributeQuotes && CAN_REMOVE_ATTR_QUOTES.test(attrValue)) {
          out.html += '=' + escapeString(attrValue, true);
          output.currentLineWidth += attrValue.length + 1;
        } else {
          out.html += '="' + escapeString(attrValue, true) + '"';
          output.currentLineWidth += attrValue.length + 3;
        }
      }

      if ((node as Element).hasAttribute('style')) {
        const cssText = (node as HTMLElement).style.cssText;

        if (
          opts.approximateLineWidth &&
          opts.approximateLineWidth > 0 &&
          output.currentLineWidth + cssText.length + 10 > opts.approximateLineWidth
        ) {
          out.html += `\nstyle="${escapeString(cssText, true)}">`;
          output.currentLineWidth = 0;
        } else {
          out.html += ` style="${escapeString(cssText, true)}">`;
          output.currentLineWidth += cssText.length + 10;
        }
      } else {
        out.html += '>';
        output.currentLineWidth += 1;
      }
    }

    if (EMPTY_ELEMENTS.has(tagName) === false) {
      const shadowRoot = (node as HTMLElement).shadowRoot;
      if (shadowRoot != null && opts.serializeShadowRoot !== false) {
        output.indent = output.indent + (opts.indentSpaces ?? 0);

        serializeToBuffer(shadowRoot, opts, output, out);
        output.indent = output.indent - (opts.indentSpaces ?? 0);

        const childNodes = getChildNodes(node);
        if (
          opts.newLines &&
          (childNodes.length === 0 ||
            (childNodes.length === 1 &&
              childNodes[0].nodeType === NODE_TYPES.TEXT_NODE &&
              typeof childNodes[0].nodeValue === 'string' &&
              trimHtmlWhitespace(childNodes[0].nodeValue) === '') ||
            hasOnlyRemovedComments(childNodes, opts))
        ) {
          out.html += '\n';
          output.currentLineWidth = 0;

          for (let i = 0; i < output.indent; i++) {
            out.html += ' ';
          }
          output.currentLineWidth += output.indent;
        }
      }

      if (opts.excludeTagContent == null || opts.excludeTagContent.includes(tagName) === false) {
        const tag = tagName === shadowRootTag ? 'template' : tagName;
        const childNodes =
          tagName === 'template'
            ? ((node as any as HTMLTemplateElement).content.childNodes as any)
            : getChildNodes(node);
        const childNodeLength = childNodes.length;

        if (childNodeLength > 0) {
          if (
            childNodeLength === 1 &&
            childNodes[0].nodeType === NODE_TYPES.TEXT_NODE &&
            (typeof childNodes[0].nodeValue !== 'string' ||
              trimHtmlWhitespace(childNodes[0].nodeValue) === '')
          ) {
            // skip over empty text nodes
          } else if (hasOnlyRemovedComments(childNodes, opts)) {
            // skip over comments that are removed from the output
          } else {
            const isWithinWhitespaceSensitiveNode =
              opts.newLines || (opts.indentSpaces ?? 0) > 0
                ? isWithinWhitespaceSensitive(node)
                : false;

            if (
              !isWithinWhitespaceSensitiveNode &&
              (opts.indentSpaces ?? 0) > 0 &&
              ignoreTag === false
            ) {
              output.indent = output.indent + (opts.indentSpaces ?? 0);
            }

            // escape closing tags over all children at once so one split across nodes is still caught;
            // a fresh buffer avoids copying the html written so far
            const isRawText = NON_ESCAPABLE_CONTENT.has(node.nodeName);
            const isTextOnly = TEXT_ONLY_CONTENT.has(node.nodeName);
            const htmlBefore = out.html;
            if (isRawText || isTextOnly) {
              out.html = '';
            }

            for (let i = 0; i < childNodeLength; i++) {
              /**
               * In cases where a user would pass in a declarative shadow dom of a
               * Stencil component, we want to skip over the template tag as we
               * will be serializing the shadow root of the component again.
               *
               * We know it is a hydrated Stencil component by checking if the `HYDRATE_ID`
               * is set on the node. Other templates are light DOM content, kept as is.
               */
              const isStencilDeclarativeShadowDOM =
                childNodes[i].nodeName.toLowerCase() === 'template' &&
                (childNodes[i] as HTMLTemplateElement).hasAttribute('shadowrootmode') &&
                (node as HTMLElement).attributes.getNamedItem(HYDRATE_ID);
              if (isStencilDeclarativeShadowDOM) {
                continue;
              }

              serializeToBuffer(childNodes[i], opts, output, out);
            }

            if (isRawText) {
              out.html = htmlBefore + escapeRawText(out.html, node.nodeName);
            } else if (isTextOnly) {
              // text children are already entity-escaped, but element attributes and comments are not
              out.html = htmlBefore + replaceClosingTag(out.html, node.nodeName, '&lt;/');
            }

            if (ignoreTag === false) {
              if (opts.newLines && !isWithinWhitespaceSensitiveNode) {
                out.html += '\n';
                output.currentLineWidth = 0;
              }

              if ((opts.indentSpaces ?? 0) > 0 && !isWithinWhitespaceSensitiveNode) {
                output.indent = output.indent - (opts.indentSpaces ?? 0);
                for (let i = 0; i < output.indent; i++) {
                  out.html += ' ';
                }
                output.currentLineWidth += output.indent;
              }
            }
          }
        }

        if (ignoreTag === false) {
          out.html += '</' + tag + '>';
          output.currentLineWidth += tag.length + 3;
        }
      }
    }

    if ((opts.approximateLineWidth ?? 0) > 0 && STRUCTURE_ELEMENTS.has(tagName)) {
      out.html += '\n';
      output.currentLineWidth = 0;
    }

    if (tagName === 'body') {
      output.isWithinBody = false;
    }
  } else if (node.nodeType === NODE_TYPES.TEXT_NODE) {
    let textContent = node.nodeValue;

    if (typeof textContent === 'string') {
      const trimmedTextContent = trimHtmlWhitespace(textContent);
      if (trimmedTextContent === '') {
        // this text node is whitespace only
        if (isWithinWhitespaceSensitive(node)) {
          // whitespace matters within this element
          // just add the exact text we were given
          out.html += textContent;
          output.currentLineWidth += textContent.length;
        } else if ((opts.approximateLineWidth ?? 0) > 0 && !output.isWithinBody) {
          // do nothing if we're not in the <body> and we're tracking line width
        } else if (!opts.prettyHtml) {
          // this text node is only whitespace, and it's not
          // within a whitespace sensitive element like <pre> or <code>
          // so replace the entire white space with a single new line
          output.currentLineWidth += 1;

          if (
            opts.approximateLineWidth &&
            opts.approximateLineWidth > 0 &&
            output.currentLineWidth > opts.approximateLineWidth
          ) {
            // good enough for a new line
            // for perf these are all just estimates
            // we don't care to ensure exact line lengths
            out.html += '\n';
            output.currentLineWidth = 0;
          } else {
            // let's keep it all on the same line yet
            out.html += ' ';
          }
        }
      } else {
        // this text node has text content
        const isWithinWhitespaceSensitiveNode =
          opts.newLines || (opts.indentSpaces ?? 0) > 0 || opts.prettyHtml
            ? isWithinWhitespaceSensitive(node)
            : false;
        if (opts.newLines && !isWithinWhitespaceSensitiveNode) {
          out.html += '\n';
          output.currentLineWidth = 0;
        }

        if ((opts.indentSpaces ?? 0) > 0 && !isWithinWhitespaceSensitiveNode) {
          for (let i = 0; i < output.indent; i++) {
            out.html += ' ';
          }
          output.currentLineWidth += output.indent;
        }

        let textContentLength = textContent.length;
        if (textContentLength > 0) {
          // this text node has text content

          const parentTagName =
            node.parentNode != null && node.parentNode.nodeType === NODE_TYPES.ELEMENT_NODE
              ? node.parentNode.nodeName
              : null;
          if (typeof parentTagName === 'string' && NON_ESCAPABLE_CONTENT.has(parentTagName)) {
            // raw text can't be entity-escaped; the parent element runs escapeRawText over all its children
            if (isWithinWhitespaceSensitive(node)) {
              out.html += textContent;
            } else {
              out.html += trimmedTextContent;
              textContentLength = trimmedTextContent.length;
            }
            output.currentLineWidth += textContentLength;
          } else {
            // this text node is going into a normal element and html can be escaped
            if (opts.prettyHtml && !isWithinWhitespaceSensitiveNode) {
              // pretty print the text node
              out.html += escapeString(
                trimHtmlWhitespace(textContent.replace(HTML_WHITESPACE_RUN_REGEX, ' ')),
                false,
              );
              output.currentLineWidth += textContentLength;
            } else {
              // not pretty printing the text node
              if (isWithinWhitespaceSensitive(node)) {
                output.currentLineWidth += textContentLength;
              } else {
                // this element is not a whitespace sensitive one, like <pre> or <code> so
                // any whitespace at the start and end can be cleaned up to just be one space
                if (isHtmlWhitespace(textContent.charCodeAt(0))) {
                  textContent = ' ' + trimHtmlWhitespace(textContent, true, false);
                }

                textContentLength = textContent.length;
                if (textContentLength > 1) {
                  if (isHtmlWhitespace(textContent.charCodeAt(textContentLength - 1))) {
                    if (
                      opts.approximateLineWidth &&
                      opts.approximateLineWidth > 0 &&
                      output.currentLineWidth + textContentLength > opts.approximateLineWidth
                    ) {
                      textContent = trimHtmlWhitespace(textContent, false, true) + '\n';
                      output.currentLineWidth = 0;
                    } else {
                      textContent = trimHtmlWhitespace(textContent, false, true) + ' ';
                    }
                  }
                }
                output.currentLineWidth += textContentLength;
              }

              out.html += escapeString(textContent, false);
            }
          }
        }
      }
    }
  } else if (node.nodeType === NODE_TYPES.COMMENT_NODE) {
    const nodeValue = node.nodeValue;

    /**
     * remove comments from stringified output if user set the `removeHtmlComments` e.g.
     * in the `renderToString` function and we are no dealing with a hydrate annotation
     */
    if (isRemovedComment(node, opts)) {
      return;
    }

    const isWithinWhitespaceSensitiveNode =
      opts.newLines || (opts.indentSpaces ?? 0) > 0 ? isWithinWhitespaceSensitive(node) : false;
    if (opts.newLines && !isWithinWhitespaceSensitiveNode) {
      out.html += '\n';
      output.currentLineWidth = 0;
    }

    if ((opts.indentSpaces ?? 0) > 0 && !isWithinWhitespaceSensitiveNode) {
      for (let i = 0; i < output.indent; i++) {
        out.html += ' ';
      }
      output.currentLineWidth += output.indent;
    }

    out.html += '<!--' + nodeValue + '-->';
    if (nodeValue) {
      output.currentLineWidth += nodeValue.length + 7;
    }
  } else if (node.nodeType === NODE_TYPES.DOCUMENT_TYPE_NODE) {
    out.html += '<!doctype html>';
  }
}

const AMP_REGEX = /&/g;
const NBSP_REGEX = /\u00a0/g;
const DOUBLE_QUOTE_REGEX = /"/g;
const LT_REGEX = /</g;
const GT_REGEX = />/g;
const HTML_WHITESPACE_RUN_REGEX = /[ \t\n\f\r]{2,}/g;
const CAN_REMOVE_ATTR_QUOTES = /^[^ \t\n\f\r"'`=<>/\\-]+$/;

function getTagName(element: Element) {
  if (element.namespaceURI === 'http://www.w3.org/1999/xhtml') {
    return element.nodeName.toLowerCase();
  } else {
    return element.nodeName;
  }
}

const ATTR_NEEDS_ESCAPE = /[&\u00a0"]/;
const TEXT_NEEDS_ESCAPE = /[&\u00a0<>]/;

/**
 * Determine whether a character code is HTML whitespace: a space, tab, line feed, form feed or carriage return.
 * Unlike `\s` and `String.prototype.trim`, this leaves a no-break space (U+00A0) and the other Unicode
 * spaces alone, because they do not collapse when HTML is rendered.
 *
 * @param code a UTF-16 character code
 * @returns whether or not the code is HTML whitespace
 */
function isHtmlWhitespace(code: number) {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0c || code === 0x0d;
}

/**
 * Remove HTML whitespace from the start and/or the end of a string, see {@link isHtmlWhitespace}.
 *
 * @param str the string to trim
 * @param start whether or not to trim the start of the string
 * @param end whether or not to trim the end of the string
 * @returns the trimmed string
 */
function trimHtmlWhitespace(str: string, start = true, end = true) {
  let from = 0;
  let to = str.length;
  while (start && from < to && isHtmlWhitespace(str.charCodeAt(from))) {
    from++;
  }
  while (end && to > from && isHtmlWhitespace(str.charCodeAt(to - 1))) {
    to--;
  }
  return str.slice(from, to);
}

function escapeString(str: string, attrMode: boolean) {
  if (!(attrMode ? ATTR_NEEDS_ESCAPE : TEXT_NEEDS_ESCAPE).test(str)) {
    return str;
  }
  str = str.replace(AMP_REGEX, '&amp;').replace(NBSP_REGEX, '&nbsp;');

  if (attrMode) {
    return str.replace(DOUBLE_QUOTE_REGEX, '&quot;');
  }

  return str.replace(LT_REGEX, '&lt;').replace(GT_REGEX, '&gt;');
}

const SCRIPT_OPEN_REGEX = /<(?=script[\t\n\f\r />])/gi;

/**
 * Keep raw text from ending its element early when the output is parsed again.
 * Text set through the DOM can hold a closing tag for its element, and so can parsed script text with a `<!--` in it.
 *
 * @param str the serialized content of the raw text element
 * @param parentTagName the upper-case tag name of the raw text element
 * @returns the text with no closing tag for its parent left in it, and in script text no `<script` start tag
 * after an unclosed `<!--`
 */
function escapeRawText(str: string, parentTagName: string) {
  if (parentTagName === 'SCRIPT') {
    // after an unclosed `<!--`, a `<script` makes the parser skip the real closing tag;
    // `\u003C` is `<` in JS strings, regex literals and JSON
    const lastCommentClose = str.lastIndexOf('-->');
    const tailStart = lastCommentClose > -1 ? lastCommentClose + 3 : 0;
    const commentOpen = str.indexOf('<!--', tailStart);
    if (commentOpen > -1) {
      const afterCommentOpen = commentOpen + 4;
      str =
        str.slice(0, afterCommentOpen) +
        str.slice(afterCommentOpen).replace(SCRIPT_OPEN_REGEX, '\\u003C');
    }
  }
  // `<\/` is the same text in JS strings, JSON and CSS strings; other raw text elements take an entity
  const replacement = parentTagName === 'SCRIPT' || parentTagName === 'STYLE' ? '<\\/' : '&lt;/';
  return replaceClosingTag(str, parentTagName, replacement);
}

/**
 * Replace the `</` of every closing tag for the given element, in any letter case.
 *
 * @param str the serialized content of the element
 * @param tagName the upper-case tag name of the element
 * @param replacement the text written in place of `</`
 * @returns the content with no closing tag for its element left in it
 */
function replaceClosingTag(str: string, tagName: string, replacement: string) {
  if (!str.toLowerCase().includes('</' + tagName.toLowerCase())) {
    return str;
  }
  return str.replace(new RegExp('</(?=' + tagName + ')', 'gi'), replacement);
}

/**
 * Determine whether a given node is within a whitespace-sensitive node by
 * walking the parent chain until either a whitespace-sensitive node is found or
 * there are no more parents to examine.
 *
 * @param node a node to check
 * @returns whether or not this is within a whitespace-sensitive node
 */
function isWithinWhitespaceSensitive(node: Node | MockNode) {
  let _node: Node | MockNode | null = node;
  while (_node?.nodeName) {
    if (WHITESPACE_SENSITIVE.has(_node.nodeName)) {
      return true;
    }
    _node = _node.parentNode;
  }
  return false;
}

/**
 * Determine whether a comment node is left out of the serialized output, which
 * happens when `removeHtmlComments` is set and the comment is not a hydrate
 * annotation.
 *
 * @param node a node to check
 * @param opts serialization options
 * @returns whether or not the node is a comment that will not be serialized
 */
function isRemovedComment(node: Node | MockNode, opts: SerializeNodeToHtmlOptions) {
  if (node.nodeType !== NODE_TYPES.COMMENT_NODE || !opts.removeHtmlComments) {
    return false;
  }
  const nodeValue = node.nodeValue;
  const isHydrateAnnotation =
    nodeValue?.startsWith(CONTENT_REF_ID + '.') ||
    nodeValue?.startsWith(ORG_LOCATION_ID + '.') ||
    nodeValue?.startsWith(SLOT_NODE_ID + '.') ||
    nodeValue?.startsWith(TEXT_NODE_ID + '.') ||
    nodeValue?.startsWith(HOST_END_ID + '.');
  return !isHydrateAnnotation;
}

/**
 * Determine whether a list of child nodes contains at least one comment that is
 * removed from the output and otherwise only whitespace text, so that serializing
 * it produces no content.
 *
 * @param childNodes the child nodes to check
 * @param opts serialization options
 * @returns whether or not the child nodes serialize to nothing
 */
function hasOnlyRemovedComments(childNodes: NodeList, opts: SerializeNodeToHtmlOptions) {
  let hasRemovedComment = false;
  for (let i = 0; i < childNodes.length; i++) {
    const childNode = childNodes[i];
    if (isRemovedComment(childNode, opts)) {
      hasRemovedComment = true;
    } else if (
      childNode.nodeType !== NODE_TYPES.TEXT_NODE ||
      (typeof childNode.nodeValue === 'string' && trimHtmlWhitespace(childNode.nodeValue) !== '')
    ) {
      return false;
    }
  }
  return hasRemovedComment;
}

/**
 * Normalizes the `childNodes` of a node due to if `experimentalSlotFixes` is enabled, `
 * childNodes` will only return 'slotted' / lightDOM nodes
 *
 * @param node to return `childNodes` from
 * @returns a node list of child nodes
 */
function getChildNodes(node: Node | MockNode) {
  return ((node as any).__childNodes || node.childNodes) as NodeList;
}

export const NON_ESCAPABLE_CONTENT = new Set(['STYLE', 'SCRIPT', 'IFRAME', 'NOSCRIPT']);

/**
 * Elements whose content ends at the first matching closing tag, but whose text mock-doc still entity-escapes.
 */
const TEXT_ONLY_CONTENT = /*@__PURE__*/ new Set([
  'TEXTAREA',
  'TITLE',
  'XMP',
  'NOEMBED',
  'NOFRAMES',
]);

/**
 * A list of whitespace sensitive tag names, such as `code`, `pre`, etc.
 */
const WHITESPACE_SENSITIVE = new Set(['CODE', 'OUTPUT', 'PRE', 'SCRIPT', 'TEMPLATE', 'TEXTAREA']);

export const EMPTY_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const REMOVE_EMPTY_ATTR = new Set(['class', 'dir', 'id', 'lang', 'name', 'title']);

const BOOLEAN_ATTR = new Set([
  'allowfullscreen',
  'async',
  'autofocus',
  'autoplay',
  'checked',
  'controls',
  'default',
  'defer',
  'disabled',
  'formnovalidate',
  'hidden',
  'inert',
  'ismap',
  'itemscope',
  'loop',
  'multiple',
  'muted',
  'nomodule',
  'novalidate',
  'open',
  'readonly',
  'required',
  'reversed',
  'selected',
  'shadowrootclonable',
  'shadowrootcustomelementregistry',
  'shadowrootdelegatesfocus',
  'shadowrootserializable',
]);

const STRUCTURE_ELEMENTS = new Set([
  'html',
  'body',
  'head',
  'iframe',
  'meta',
  'link',
  'base',
  'title',
  'script',
  'style',
]);

interface SerializeBuffer {
  html: string;
}

interface SerializeOutput {
  currentLineWidth: number;
  indent: number;
  isWithinBody: boolean;
  text: string[];
}

/**
 * Partially duplicate of https://github.com/stenciljs/core/blob/6017dad2cb6fe366242e2e0594f82c8e3a3b5d15/src/declarations/stencil-public-compiler.ts#L895
 * Types can't be imported in this documented as Eslint will not embed the types
 * in the d.ts file.
 */
export interface SerializeNodeToHtmlOptions {
  approximateLineWidth?: number;
  excludeTagContent?: string[];
  excludeTags?: string[];
  indentSpaces?: number;
  newLines?: boolean;
  outerHtml?: boolean;
  prettyHtml?: boolean;
  removeAttributeQuotes?: boolean;
  removeBooleanAttributeQuotes?: boolean;
  removeEmptyAttributes?: boolean;
  removeHtmlComments?: boolean;
  serializeShadowRoot?:
    | 'declarative-shadow-dom'
    | 'scoped'
    | {
        'declarative-shadow-dom'?: string[];
        scoped?: string[];
        default: 'declarative-shadow-dom' | 'scoped';
      }
    | boolean;
  fullDocument?: boolean;
}
