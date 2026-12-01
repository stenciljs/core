import { Component } from '@stencil/core';

@Component({ tag: 'render-reject-cmp', encapsulation: { type: 'shadow' } })
export class RenderRejectCmp {
  async render() {
    throw new Error('async render failed');
  }
}
