import { Component, FunctionalComponent, h, Prop } from '@stencil/core';

const MapChildren: FunctionalComponent = (_props, children, utils) => (
  <div class="mapped">{utils.map(children, (child) => child)}</div>
);

@Component({
  tag: 'non-vnode-children',
})
export class NonVNodeChildren {
  @Prop() value: any;

  render() {
    return (
      <section>
        <p class="direct">{this.value}</p>
        <MapChildren>{this.value}</MapChildren>
      </section>
    );
  }
}
