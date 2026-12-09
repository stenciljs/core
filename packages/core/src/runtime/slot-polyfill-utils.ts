import { BUILD } from 'virtual:app-data';
import type * as d from '@stencil/core';

import { internalCall } from './dom-extras';
import { NODE_TYPE } from './runtime-constants';

/**
 * Get's the child nodes of a component that are actually slotted.
 * It does this by using root nodes of a component; for each slotted node there is a
 * corresponding slot location node which points to the slotted node (via `['s-nr']`).
 *
 * This is only required until all patches are unified / switched on all the time (then we can rely on `childNodes`)
 * either under 'lightDomPatches' or on by default
 * @param childNodes all 'internal' child nodes of the component
 * @returns An array of slotted reference nodes.
 */
export const getSlottedChildNodes = (childNodes: NodeListOf<ChildNode>): d.PatchedSlotNode[] => {
  const result: d.PatchedSlotNode[] = [];
  for (let i = 0; i < childNodes.length; i++) {
    const slottedNode = ((childNodes[i] as d.RenderNode)['s-nr'] as d.PatchedSlotNode) || undefined;
    if (slottedNode && slottedNode.isConnected) {
      result.push(slottedNode);
    }
  }
  return result;
};

/**
 * Recursively searches a series of child nodes for slot node/s, optionally with a provided slot name.
 * @param childNodes the nodes to search for a slot with a specific name. Should be an element's root nodes.
 * @param hostName the host name of the slot to match on.
 * @param slotName the name of the slot to match on.
 * @returns a reference to the slot node that matches the provided name, `null` otherwise
 */
export function getHostSlotNodes(
  childNodes: NodeListOf<ChildNode>,
  hostName?: string,
  slotName?: string,
) {
  const slotNodes: d.RenderNode[] = [];
  collectHostSlotNodes(childNodes, hostName, slotName, slotNodes);
  return slotNodes;
}

/**
 * Pre-order walk for {@link getHostSlotNodes}, appending to `out`.
 * @param childNodes the nodes to search
 * @param hostName the host name of the slot to match on
 * @param slotName the name of the slot to match on; stops at the first match when given
 * @param out the matching slot nodes, in document order
 * @returns true once a named slot has been found
 */
function collectHostSlotNodes(
  childNodes: NodeListOf<ChildNode>,
  hostName: string | undefined,
  slotName: string | undefined,
  out: d.RenderNode[],
): boolean {
  for (let i = 0; i < childNodes.length; i++) {
    const childNode = childNodes[i] as d.RenderNode;
    if (
      childNode['s-sr'] &&
      (!hostName || childNode['s-hn'] === hostName) &&
      (slotName === undefined || getSlotName(childNode) === slotName)
    ) {
      out.push(childNode);
      if (slotName !== undefined) return true;
    }
    if (
      collectHostSlotNodes(internalCall(childNode, 'childNodes'), hostName, slotName, out) &&
      slotName !== undefined
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Check whether a node is located in a given named slot.
 *
 * @param nodeToRelocate the node of interest
 * @param slotName the slot name to check
 * @returns whether the node is located in the slot or not
 */
export const isNodeLocatedInSlot = (nodeToRelocate: d.RenderNode, slotName: string): boolean => {
  if (nodeToRelocate.nodeType === NODE_TYPE.ElementNode) {
    if (nodeToRelocate.getAttribute('slot') === null && slotName === '') {
      // if the node doesn't have a slot attribute, and the slot we're checking
      // is not a named slot, then we assume the node should be within the slot
      return true;
    }
    if (nodeToRelocate.getAttribute('slot') === slotName) {
      return true;
    }
    return false;
  }
  return slotName === '';
};

/**
 * Creates an empty text node to act as a forwarding address to a slotted node:
 * 1) When non-shadow components re-render, they need a place to temporarily put 'lightDOM' elements.
 * 2) Patched dom methods and accessors use this node to calculate what 'lightDOM' nodes are in the host.
 *
 * @param newChild a node that's going to be added to the component
 * @param slotNode the slot node that the node will be added to
 * @param prepend move the slotted location node to the beginning of the host
 * @param position an ordered position to add the ref node which mirrors the lightDom nodes' order. Used during SSR hydration
 *  (the order of the slot location nodes determines the order of the slotted nodes in our patched accessors)
 */
export const addSlotRelocateNode = (
  newChild: d.PatchedSlotNode,
  slotNode: d.RenderNode,
  prepend?: boolean,
  position?: number,
) => {
  if (newChild['s-ol'] && newChild['s-ol'].isConnected) {
    // newChild already has a slot location node
    return;
  }

  const slottedNodeLocation = document.createTextNode('') as any;
  slottedNodeLocation['s-nr'] = newChild;

  // if there's no content reference node, or parentNode we can't do anything
  if (!slotNode['s-cr'] || !slotNode['s-cr'].parentNode) return;

  const parent = slotNode['s-cr'].parentNode as any;
  const appendMethod = prepend
    ? internalCall(parent, 'prepend')
    : internalCall(parent, 'appendChild');

  if (BUILD.hydrateClientSide && typeof position !== 'undefined') {
    slottedNodeLocation['s-oo'] = position;
    const childNodes = internalCall(parent, 'childNodes') as NodeListOf<d.RenderNode>;
    const slotRelocateNodes: d.RenderNode[] = [slottedNodeLocation];
    childNodes.forEach((n) => {
      if (n['s-nr']) slotRelocateNodes.push(n);
    });

    slotRelocateNodes.sort((a, b) => {
      if (!a['s-oo'] || a['s-oo'] < (b['s-oo'] || 0)) return -1;
      else if (!b['s-oo'] || b['s-oo'] < a['s-oo']) return 1;
      return 0;
    });
    slotRelocateNodes.forEach((n) => appendMethod.call(parent, n));
  } else {
    appendMethod.call(parent, slottedNodeLocation);
  }

  newChild['s-ol'] = slottedNodeLocation;
  newChild['s-sh'] = slotNode['s-hn'];
};

export const getSlotName = (node: d.PatchedSlotNode) =>
  typeof node['s-sn'] === 'string'
    ? node['s-sn']
    : (node.nodeType === 1 && (node as Element).getAttribute('slot')) || undefined;

/**
 * Add `assignedElements`, `assignedNodes` and `name` to an `<slot_s>` element.
 * Content is now physically inside the slot, so these are trivial.
 *
 * @param node - slot node to patch
 */
export function patchSlotNode(node: d.RenderNode) {
  if (!node['s-sr']) return;

  // `<slot_s>` isn't an `HTMLSlotElement`: reflect `name` as a real slot does
  Object.defineProperty(node, 'name', {
    get() {
      return this.getAttribute('name') ?? '';
    },
    set(value: string) {
      this.setAttribute('name', value);
    },
    configurable: true,
  });

  (node as any).assignedNodes = function (opts?: { flatten: boolean }) {
    if (opts?.flatten) {
      if (BUILD.isDev) {
        console.error(
          'Flattening is not supported for Stencil non-shadow slots. You can use `.childNodes` for nested slot fallback content.',
        );
      } else {
        console.error('Flattening not supported for Stencil non-shadow slots');
      }
    }
    return Array.from(this.childNodes);
  }.bind(node);

  (node as any).assignedElements = function (opts?: { flatten: boolean }) {
    if (opts?.flatten) {
      if (BUILD.isDev) {
        console.error(
          'Flattening is not supported for Stencil non-shadow slots. You can use `.childNodes` for nested slot fallback content.',
        );
      } else {
        console.error('Flattening not supported for Stencil non-shadow slots');
      }
    }
    return Array.from(this.children);
  }.bind(node);
}

/**
 * Dispatches a `slotchange` event on an `<slot_s>` element.
 *
 * @param elm the slot node to dispatch the event from
 */
export function dispatchSlotChangeEvent(elm: d.RenderNode) {
  elm.dispatchEvent(
    new CustomEvent('slotchange', { bubbles: false, cancelable: false, composed: false }),
  );
}

/**
 * Find the slot node that a slotted node belongs to
 *
 * @param slottedNode - the slotted node to find the slot for
 * @param parentHost - the parent host element of the slotted node
 * @returns the slot node and slot name
 */
export function findSlotFromSlottedNode(slottedNode: d.PatchedSlotNode, parentHost?: HTMLElement) {
  parentHost = parentHost || slottedNode['s-ol']?.parentElement;

  if (!parentHost) return { slotNode: null, slotName: '' };

  const slotName = (slottedNode['s-sn'] = getSlotName(slottedNode) || '');
  let hostSlots = slotNodeCache.get(parentHost);
  const cached = hostSlots?.get(slotName);
  if (cached && isHostSlot(cached, parentHost, slotName)) {
    return { slotNode: cached, slotName };
  }

  const childNodes = internalCall(parentHost, 'childNodes');
  const slotNode = getHostSlotNodes(childNodes, parentHost.tagName, slotName)[0];
  if (slotNode) {
    if (!hostSlots) slotNodeCache.set(parentHost, (hostSlots = new Map()));
    hostSlots.set(slotName, slotNode);
  }
  return { slotNode, slotName };
}

/**
 * The slot node last found per host and slot name. Each slotted child of a host looks up its
 * slot, and a full search walks the host's whole internal tree, so a host with many slotted
 * children would otherwise cost O(children × tree).
 */
const slotNodeCache = new WeakMap<HTMLElement, Map<string, d.RenderNode>>();

/**
 * Whether a cached slot node is still the host's slot of that name.
 * @param slotNode the cached slot node
 * @param host the host element
 * @param slotName the slot name
 * @returns true if `slotNode` is still a slot of `host` named `slotName`, inside its internal tree
 */
const isHostSlot = (slotNode: d.RenderNode, host: HTMLElement, slotName: string) => {
  if (
    !slotNode['s-sr'] ||
    slotNode['s-hn'] !== host.tagName ||
    getSlotName(slotNode) !== slotName
  ) {
    return false;
  }
  for (
    let n = internalCall(slotNode, 'parentNode');
    n;
    n = internalCall(n as d.RenderNode, 'parentNode')
  ) {
    if (n === host) return true;
  }
  return false;
};
