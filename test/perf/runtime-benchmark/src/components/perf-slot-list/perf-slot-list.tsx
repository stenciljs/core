import { Component, Prop } from '@stencil/core';

/** A non-shadow component whose content is relocated into `<slot>`s, for the slot benchmarks. */
@Component({
  tag: 'perf-slot-list',
  encapsulation: { type: 'scoped' },
})
export class PerfSlotList {
  @Prop() showSlot = true;

  render() {
    return (
      <div class='list'>
        <header>
          <slot name='header' />
        </header>
        <section class='items'>{this.showSlot && <slot />}</section>
        <footer>
          <slot name='footer'>no footer</slot>
        </footer>
      </div>
    );
  }
}
