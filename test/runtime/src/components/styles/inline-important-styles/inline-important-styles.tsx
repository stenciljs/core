import { Component, State } from '@stencil/core';

@Component({
  tag: 'inline-important-styles',
  encapsulation: { type: 'shadow' },
  styles: `
    p {
      color: rgb(0, 128, 0) !important;
      padding-left: 1px !important;
      margin-left: 1px !important;
    }
  `,
})
export class InlineImportantStyles {
  @State() important = false;

  render() {
    return [
      <button onClick={() => (this.important = !this.important)}>Toggle</button>,
      <p
        style={
          this.important
            ? {
                color: 'rgb(255, 0, 0) !important',
                paddingLeft: '8px !important',
                'margin-left': '8px !important',
              }
            : {}
        }
      >
        Inline !important styles
      </p>,
    ];
  }
}
