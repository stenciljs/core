export class MockCSSStyleDeclaration {
  private _styles = new Map<string, string>();

  setProperty(prop: string, value: string, priority?: string) {
    prop = jsCaseToCssCase(prop);

    if (value == null || value === '') {
      this._styles.delete(prop);
    } else if (priority == null || priority === '') {
      this._styles.set(prop, String(value));
    } else if (String(priority).toLowerCase() === 'important') {
      this._styles.set(prop, `${String(value).replace(importantRegex, '')} !important`);
    }
    // like browsers, any other priority leaves the declaration untouched
  }

  getPropertyValue(prop: string) {
    prop = jsCaseToCssCase(prop);
    return String(this._styles.get(prop) || '').replace(importantRegex, '');
  }

  getPropertyPriority(prop: string) {
    prop = jsCaseToCssCase(prop);
    return importantRegex.test(this._styles.get(prop) || '') ? 'important' : '';
  }

  removeProperty(prop: string) {
    prop = jsCaseToCssCase(prop);
    this._styles.delete(prop);
  }

  get length() {
    return this._styles.size;
  }

  get cssText() {
    const cssText: string[] = [];

    this._styles.forEach((value, prop) => {
      cssText.push(`${prop}: ${value};`);
    });

    return cssText.join(' ').trim();
  }

  set cssText(cssText: string) {
    if (cssText == null || cssText === '') {
      this._styles.clear();
      return;
    }

    splitDeclarations(cssText).forEach((rule) => {
      rule = rule.trim();
      if (rule.length > 0) {
        const splt = rule.split(':');
        if (splt.length > 1) {
          const prop = splt[0].trim();
          const value = splt.slice(1).join(':').trim();
          if (prop !== '' && value !== '') {
            this._styles.set(jsCaseToCssCase(prop), value);
          }
        }
      }
    });
  }
}

// declarations keep their `!important` in the stored value, so `cssText` serializes it
const importantRegex = /\s*!\s*important\s*$/i;

/**
 * Splits a CSS declaration list at its top-level semicolons. A semicolon inside
 * parentheses (e.g. the `;base64,` in `url(data:image/png;base64,...)`) or inside
 * a quoted string does not end a declaration.
 *
 * @param cssText the declaration list, such as the value of a `style` attribute
 * @returns the individual declarations, without their separating semicolons
 */
function splitDeclarations(cssText: string): string[] {
  const declarations: string[] = [];
  let current = '';
  let depth = 0;
  let quote = '';

  for (let i = 0; i < cssText.length; i++) {
    const char = cssText[i];

    if (char === '\\' && i + 1 < cssText.length) {
      // keep an escaped character (and the backslash) as-is
      current += char + cssText[++i];
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = '';
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '(') {
      depth++;
    } else if (char === ')') {
      if (depth > 0) {
        depth--;
      }
    } else if (char === ';' && depth === 0) {
      declarations.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  declarations.push(current);
  return declarations;
}

export function createCSSStyleDeclaration() {
  return new Proxy(new MockCSSStyleDeclaration(), cssProxyHandler);
}

const cssProxyHandler: ProxyHandler<MockCSSStyleDeclaration> = {
  get(cssStyle, prop: string) {
    if (prop in cssStyle) {
      return (cssStyle as any)[prop];
    }
    prop = cssCaseToJsCase(prop);
    return cssStyle.getPropertyValue(prop);
  },

  set(cssStyle, prop: string, value) {
    if (prop in cssStyle) {
      (cssStyle as any)[prop] = value;
    } else {
      cssStyle.setProperty(prop, value);
    }
    return true;
  },
};

function cssCaseToJsCase(str: string) {
  // font-size to fontSize
  if (str.length > 1 && str.includes('-') === true) {
    str = str
      .toLowerCase()
      .split('-')
      .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
      .join('');
    str = str.slice(0, 1).toLowerCase() + str.slice(1);
  }
  return str;
}

function jsCaseToCssCase(str: string) {
  // fontSize to font-size
  if (str.length > 1 && str.includes('-') === false && /[A-Z]/.test(str) === true) {
    str = str
      .replace(/([A-Z])/g, (g) => ' ' + g[0])
      .trim()
      .replace(/ /g, '-')
      .toLowerCase();
  }

  return str;
}
