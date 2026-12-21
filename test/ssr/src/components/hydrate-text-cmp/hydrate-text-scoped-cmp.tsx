import { Component, h, Prop } from '@stencil/core';

@Component({
  tag: 'hydrate-text-scoped-cmp',
  encapsulation: { type: 'scoped' },
})
export class HydrateTextScopedCmp {
  @Prop() label = '';

  render() {
    return <label class='text'>{this.label}</label>;
  }
}
