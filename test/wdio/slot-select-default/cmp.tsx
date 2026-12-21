import { Component, h } from '@stencil/core';

@Component({
  tag: 'slot-select-default',
  shadow: false,
  scoped: true,
})
export class SlotSelectDefault {
  render() {
    return (
      <select>
        <slot></slot>
      </select>
    );
  }
}
