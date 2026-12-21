import { Component, State } from '@stencil/core';

@Component({ tag: 'rerender-parent-cmp', encapsulation: { type: 'shadow' } })
export class RerenderParentCmp {
  @State() renders = 0;

  componentWillLoad() {
    // lands between the first render() and its afterRender
    queueMicrotask(() => this.renders++);
  }

  render() {
    return <load-count-cmp />;
  }
}
