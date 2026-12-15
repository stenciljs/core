import { Component, Method, Prop, h } from '@stencil/core';

@Component({
  tag: 'attribute-json-get-set',
})
export class AttributeJsonGetSet {
  private setterCalls: unknown[] = [];

  private _items: string[] = ['default'];
  @Prop({ serialize: 'json' })
  get items() {
    return this._items;
  }
  set items(v: string[]) {
    this.setterCalls.push(v);
    this._items = v;
  }

  @Method()
  async getSetterCalls() {
    return this.setterCalls;
  }

  render() {
    return <p>{this.items.join(',')}</p>;
  }
}
