export {
  mockCompilerSystem,
  mockComponentMeta,
  mockConfig,
  mockDocument,
  mockLoadConfigInit,
  mockLogger,
  mockModule,
  mockValidatedConfig,
  mockWindow,
} from './mocks';
export { newSpecPage } from './spec-page';
export { setupConsoleMocker, shuffleArray } from './testing-utils';
export { createTestingSystem } from './testing-sys';
export {
  registerInstance,
  getHostRef,
  registerHost,
  setErrorHandler,
  writeTask,
  readTask,
  Build,
  Env,
  setMode,
  getMode,
} from './platform';
export {
  h,
  Host,
  createEvent,
  getElement,
  Fragment,
  getAssetPath,
  setAssetPath,
  forceUpdate,
  Mixin,
  ReactiveControllerHost,
  getRenderingRef,
  getTagTransformer,
  setTagTransformer,
  transformTag,
} from '../runtime';
export type { NewSpecPageOptions, SpecPage } from '@stencil/core';
