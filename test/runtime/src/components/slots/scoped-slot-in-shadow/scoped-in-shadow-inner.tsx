import { Component } from '@stencil/core';

@Component({
  tag: 'scoped-in-shadow-inner',
  encapsulation: { type: 'scoped' },
})
export class ScopedInShadowInner {
  render() {
    return (
      <div>
        <div class='start'>
          <slot name='start' />
        </div>
        <div class='default'>
          <slot>inner fallback</slot>
        </div>
      </div>
    );
  }
}
