import { shout } from '@shared/shout';
import { Component, Prop } from '@stencil/core';

import { formatGreeting, type Greeting } from '../../../../shared/format';

@Component({
  tag: 'shared-cmp',
  styleUrls: ['shared-cmp.css', '../../../../shared/shared.css'],
  encapsulation: { type: 'shadow' },
})
export class SharedCmp {
  @Prop() greeting: Greeting = { name: 'World' };

  render() {
    return <p>{shout(formatGreeting(this.greeting))}</p>;
  }
}
