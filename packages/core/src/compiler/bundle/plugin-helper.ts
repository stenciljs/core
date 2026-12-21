import type * as d from '@stencil/core';
import type { Plugin } from 'rolldown';

import { buildError, relative } from '../../utils';
import type { BundlePlatform } from './bundle-interface';

const builtIns = new Set([
  'child_process',
  'cluster',
  'dgram',
  'dns',
  'module',
  'net',
  'readline',
  'repl',
  'tls',
  'assert',
  'console',
  'constants',
  'domain',
  'events',
  'path',
  'punycode',
  'querystring',
  '_stream_duplex',
  '_stream_passthrough',
  '_stream_readable',
  '_stream_writable',
  '_stream_transform',
  'string_decoder',
  'sys',
  'tty',
  'crypto',
  'fs',
  'Buffer',
  'buffer',
  'global',
  'http',
  'https',
  'os',
  'process',
  'stream',
  'timers',
  'url',
  'util',
  'vm',
  'zlib',
]);

// Pre-build regex filter from builtIns set for Rolldown hook filtering, with or without `node:`
const BUILT_INS_FILTER = new RegExp(`^(node:)?(${[...builtIns].join('|')})/?$`);

export const pluginHelper = (
  config: d.ValidatedConfig,
  builtCtx: d.BuildCtx,
  platform: BundlePlatform,
): Plugin => {
  return {
    name: 'pluginHelper',
    // Use Rolldown's hook filter to only process Node built-in imports
    // This plugin only warns about missing polyfills, so filter aggressively
    resolveId: {
      filter: { id: BUILT_INS_FILTER },
      handler(importee: string, importer: string | undefined): null {
        // Strip trailing slash if present
        if (importee.endsWith('/')) {
          importee = importee.slice(0, -1);
        }
        const builtIn = importee.replace(/^node:/, '');

        // rolldown's runtime imports `node:module` for its `require` helper on the node platform
        if (builtIns.has(builtIn) && !importer?.startsWith('\0rolldown/')) {
          // A configured nodeResolve.alias substitutes the built-in at rolldown's core resolver,
          // which only runs after every plugin's resolveId (including this one) has declined -
          // so honor it here rather than erroring on an import the user has already handled.
          const alias = config.nodeResolve?.alias;
          const aliasValue = alias?.[importee] ?? alias?.[`${importee}$`];
          if (aliasValue) {
            return null;
          }

          let fromMsg = '';
          if (importer) {
            fromMsg = ` from ${relative(config.rootDir, importer)}`;
          }
          const diagnostic = buildError(builtCtx.diagnostics);
          diagnostic.header = `Node Polyfills Required`;
          diagnostic.messageText = `For the import "${importee}" to be bundled${fromMsg}, ensure the "@rolldown/plugin-node-polyfills" plugin is installed and added to the stencil config plugins (${platform}). Please see the bundling docs for more information.
        Further information: https://stenciljs.com/docs/module-bundling`;
        }
        return null;
      },
    },
  };
};
