import { Component, h } from '@stencil/core';

@Component({
  tag: 'slot-select-default-root',
})
export class SlotSelectDefaultRoot {
  render() {
    return (
      <div>
        <slot-select-default id="default-select">
          <option value="a">a</option>
          <option value="b">b</option>
          <option value="c">c</option>
        </slot-select-default>
        <slot-select-default id="explicit-select">
          <option value="a">a</option>
          <option value="b" selected>
            b
          </option>
          <option value="c">c</option>
        </slot-select-default>
      </div>
    );
  }
}
