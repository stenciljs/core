import { Component, Element, Host, Listen } from '@stencil/core';

@Component({
  tag: 'dsd-listen-cmp',
  styleUrl: 'dsd-listen-cmp.css',
  encapsulation: { type: 'shadow' },
})
export class MyWhateverComponent {
  @Element() hostElement: HTMLSlotElement;
  private slotRef!: HTMLSlotElement;

  componentDidLoad() {
    this.slotRef.dispatchEvent(new CustomEvent('slot-ready', { bubbles: true, composed: true }));
  }

  @Listen('keydown', { capture: true }) // Crashes, incorrect binding in hydrate index.js
  handleKeyPress(e: CustomEvent): void {
    e.stopPropagation();
    console.log(this.slotRef);
  }

  render() {
    return (
      <Host>
        <slot ref={(el) => (this.slotRef = el as HTMLSlotElement)}></slot>
      </Host>
    );
  }
}
