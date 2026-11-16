import labelInName from './label-in-name.js';
import altFilenameDuplicate from './alt-filename-duplicate.js';
import genericName from './generic-name.js';
import nameProhibited from './name-prohibited.js';
import interactiveNotFocusable from './interactive-not-focusable.js';

/** @type {import('./types.js').Rule[]} */
export const rules = [labelInName, altFilenameDuplicate, genericName, nameProhibited, interactiveNotFocusable];
