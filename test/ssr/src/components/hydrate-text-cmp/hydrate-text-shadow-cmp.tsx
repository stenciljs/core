import { Component, h, Prop } from '@stencil/core';

@Component({
  tag: 'hydrate-text-shadow-cmp',
  encapsulation: { type: 'shadow' },
})
export class HydrateTextShadowCmp {
  @Prop() label = '';

  render() {
    return <label class='text'>{this.label}</label>;
  }
}
