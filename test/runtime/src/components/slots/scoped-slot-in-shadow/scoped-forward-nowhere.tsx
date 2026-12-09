import { Component } from '@stencil/core';

@Component({
  tag: 'scoped-forward-nowhere',
  encapsulation: { type: 'scoped' },
})
export class ScopedForwardNowhere {
  render() {
    return (
      <scoped-in-shadow-inner>
        <slot name='forwarded' slot='nowhere'>
          forwarded fallback
        </slot>
      </scoped-in-shadow-inner>
    );
  }
}
