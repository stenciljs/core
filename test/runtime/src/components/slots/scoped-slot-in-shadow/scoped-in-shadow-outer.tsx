import { Component } from '@stencil/core';

@Component({
  tag: 'scoped-in-shadow-outer',
  encapsulation: { type: 'shadow' },
})
export class ScopedInShadowOuter {
  render() {
    return [
      <scoped-in-shadow-inner>
        <slot name='start' slot='start' />
        <em>own child</em>
      </scoped-in-shadow-inner>,
      <div class='own'>
        <slot />
      </div>,
    ];
  }
}
