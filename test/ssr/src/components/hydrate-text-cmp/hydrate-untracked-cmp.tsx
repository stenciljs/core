import { Build, Component, h } from '@stencil/core';

@Component({ tag: 'hydrate-untracked-cmp', encapsulation: { type: 'shadow' } })
export class HydrateUntrackedCmp {
  render() {
    return (
      <div
        class='box'
        ref={(el) => {
          if (Build.isServer && el) el.innerHTML = '<i>untracked</i>';
        }}
      >
        {Build.isBrowser && <span>client</span>}
      </div>
    );
  }
}
