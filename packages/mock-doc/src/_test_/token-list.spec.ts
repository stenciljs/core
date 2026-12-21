import { describe, it, expect, beforeEach } from '@stencil/vitest';

import { MockDocument } from '../document';
import { MockElement } from '../node';
import { MockTokenList } from '../token-list';

describe('token-list', () => {
  let tokenList: MockTokenList;
  beforeEach(() => {
    const doc = new MockDocument();
    const el = new MockElement(doc, 'div');
    tokenList = new MockTokenList(el as any, 'class');
  });

  it('add and remove tokens', () => {
    tokenList.add('one');
    tokenList.add('two', 'three');
    // @ts-ignore
    tokenList.add(null);
    // @ts-ignore
    tokenList.add(undefined);
    tokenList.add(1 as any, 2 as any);
    expect(tokenList.toString()).toEqual('one two three null undefined 1 2');

    expect(tokenList.contains('one')).toBe(true);
    expect(tokenList.contains('two')).toBe(true);
    expect(tokenList.contains('three')).toBe(true);
    expect(tokenList.contains('null')).toBe(true);
    // @ts-ignore
    expect(tokenList.contains(null)).toBe(true);
    expect(tokenList.contains('undefined')).toBe(true);
    expect(tokenList.contains('1')).toBe(true);
    expect(tokenList.contains(2 as any)).toBe(true);

    tokenList.remove('one');
    tokenList.remove('two', 'three');
    // @ts-ignore
    tokenList.remove(null);
    // @ts-ignore
    tokenList.remove(undefined);
    tokenList.remove(1 as any, 2 as any);

    expect(tokenList.toString()).toEqual('');
  });

  it('toggle adds or removes a token and returns whether it is present', () => {
    expect(tokenList.toggle('one')).toBe(true);
    expect(tokenList.contains('one')).toBe(true);
    expect(tokenList.toggle('one')).toBe(false);
    expect(tokenList.contains('one')).toBe(false);
  });

  it('toggle with force only adds when true and only removes when false', () => {
    expect(tokenList.toggle('one', false)).toBe(false);
    expect(tokenList.contains('one')).toBe(false);

    expect(tokenList.toggle('one', true)).toBe(true);
    expect(tokenList.toggle('one', true)).toBe(true);
    expect(tokenList.contains('one')).toBe(true);

    expect(tokenList.toggle('one', false)).toBe(false);
    expect(tokenList.toggle('one', false)).toBe(false);
    expect(tokenList.contains('one')).toBe(false);
  });

  it('should throw if empty', () => {
    expect(() => {
      tokenList.add('');
    }).toThrow();
    expect(() => {
      tokenList.remove('');
    }).toThrow();
  });

  it('should throw if has spaces', () => {
    expect(() => {
      tokenList.add('');
    }).toThrow();
    expect(() => {
      tokenList.remove(' ');
    }).toThrow();
  });

  describe('attribute separated by ASCII whitespace', () => {
    let el: MockElement;
    let classList: MockTokenList;

    beforeEach(() => {
      const doc = new MockDocument();
      el = new MockElement(doc, 'div');
      classList = new MockTokenList(el as any, 'class');
    });

    it.each([
      ['a space', ' '],
      ['a tab', '\t'],
      ['a new line', '\n'],
      ['a form feed', '\f'],
      ['a carriage return', '\r'],
      ['mixed whitespace', ' \n\t  '],
    ])('splits tokens separated by %s', (_, separator) => {
      el.setAttribute('class', ['a', 'b', 'c'].join(separator));

      expect(classList.length).toBe(3);
      expect(classList.item(0)).toBe('a');
      expect(classList.item(1)).toBe('b');
      expect(classList.contains('c')).toBe(true);
    });

    it('ignores leading and trailing whitespace', () => {
      el.setAttribute('class', '\n  a  b\t\n');

      expect(classList.length).toBe(2);
      expect(classList.item(0)).toBe('a');
      expect(classList.item(1)).toBe('b');
    });

    it.each([
      ['a non-breaking space', '\u00a0'],
      ['a vertical tab', '\u000b'],
      ['an em space', '\u2003'],
    ])('does not treat %s as a separator', (_, character) => {
      el.setAttribute('class', `a${character}b`);

      expect(classList.length).toBe(1);
      expect(classList.contains('a')).toBe(false);
      expect(classList.contains(`a${character}b`)).toBe(true);
    });

    it.each([
      ['a non-breaking space', '\u00a0'],
      ['a vertical tab', '\u000b'],
      ['an em space', '\u2003'],
    ])('keeps %s at the start and end of a token', (_, character) => {
      el.setAttribute('class', `${character}a${character}`);

      expect(classList.length).toBe(1);
      expect(classList.contains('a')).toBe(false);
      expect(classList.contains(`${character}a${character}`)).toBe(true);
    });

    it('adds a token that is already there only once', () => {
      el.setAttribute('class', 'a\n  b');

      classList.add('a', 'c');

      expect(el.getAttribute('class')).toBe('a b c');
    });

    it('removes a token', () => {
      el.setAttribute('class', 'a\n  b\tc');

      classList.remove('b');

      expect(el.getAttribute('class')).toBe('a c');
    });

    it('toggles a token', () => {
      el.setAttribute('class', 'a\nb');

      expect(classList.toggle('b')).toBe(false);
      expect(classList.toggle('c')).toBe(true);

      expect(el.getAttribute('class')).toBe('a c');
    });

    it('works for the part attribute', () => {
      const part = new MockTokenList(el as any, 'part');
      el.setAttribute('part', 'a\nb');

      expect(part.length).toBe(2);
      expect(part.contains('b')).toBe(true);
    });
  });
});
