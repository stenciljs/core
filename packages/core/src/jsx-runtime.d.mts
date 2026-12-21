import type { VNode, JSXBase, JSX as LocalJSX } from './declarations/stencil-public-runtime.js';

export { Fragment } from './declarations/stencil-public-runtime.js';
export function jsx(type: any, props: any, key?: string): VNode;
export function jsxs(type: any, props: any, key?: string): VNode;
export function jsxDEV(type: any, props: any, key?: string): VNode;

export namespace JSX {
  type BaseElements = LocalJSX.IntrinsicElements & JSXBase.IntrinsicElements;

  export type IntrinsicElements = {
    [K in keyof BaseElements]: BaseElements[K] & { children?: any };
  } & {
    [tagName: string]: any;
  };

  export type Element = VNode;

  // Functional components receive children as their 2nd argument, never via props
  export interface IntrinsicAttributes {
    key?: string | number;
    children?: any;
  }
}
