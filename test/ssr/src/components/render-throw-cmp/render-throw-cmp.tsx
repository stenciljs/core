import { Component, Prop } from '@stencil/core';

@Component({ tag: 'render-throw-cmp', encapsulation: { type: 'shadow' } })
export class RenderThrowCmp {
  @Prop() item?: { name: string };

  render() {
    return <span>{this.item!.name}</span>;
  }
}
