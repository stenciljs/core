import { Component, Prop } from '@stencil/core';

@Component({ tag: 'render-ok-cmp', encapsulation: { type: 'shadow' } })
export class RenderOkCmp {
  @Prop() label = '';

  render() {
    return <b>{this.label}</b>;
  }
}
