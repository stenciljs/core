import { Component, h } from '@stencil/core';

@Component({
  tag: 'scoped-slot-select',
  scoped: true,
})
export class ScopedSlotSelect {
  render() {
    return (
      <select>
        <slot></slot>
      </select>
    );
  }
}
