// Type-checked under `moduleResolution: nodenext` (tsconfig.json): the published `.d.mts`
// entries must resolve their own relative imports, or every type silently becomes `any`.
import type { EventEmitter } from '@stencil/core';
import type { JSX } from '@stencil/core/jsx-runtime';

// @ts-expect-error a number is not an EventEmitter
export const emitter: EventEmitter<string> = 123;

// @ts-expect-error `JSX.Element` is a VNode, not a string
export const element: JSX.Element = 'not a vnode';
