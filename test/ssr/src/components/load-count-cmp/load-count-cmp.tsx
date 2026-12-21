import { Component } from '@stencil/core';

@Component({ tag: 'load-count-cmp', encapsulation: { type: 'shadow' } })
export class LoadCountCmp {
  private loads = 0;

  componentWillLoad() {
    this.loads++;
  }

  render() {
    return <i>loads: {this.loads}</i>;
  }
}
