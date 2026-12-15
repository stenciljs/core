import { Component, Element } from '@stencil/core';

/** Renders what it reads from its ancestors, so a render that loses them shows. */
@Component({
  tag: 'stream-context-cmp',
  encapsulation: { type: 'scoped' },
})
export class StreamContextCmp {
  @Element() el!: HTMLElement;

  render() {
    const theme = this.el.closest('[data-theme]')?.getAttribute('data-theme') ?? 'none';
    return (
      <p>
        theme: {theme}, lang: {document.documentElement.lang || 'none'}
      </p>
    );
  }
}
