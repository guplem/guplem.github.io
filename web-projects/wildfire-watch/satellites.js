// Every satellite source the live map knows, in one list.

import { FIRMS_SOURCES } from "./firms.js";
import { SENTINEL3_SOURCES, MTG_SOURCE } from "./eumetsat.js";

const ALL = [...FIRMS_SOURCES, ...SENTINEL3_SOURCES, MTG_SOURCE];

export const sourceByKey = (key) => ALL.find((s) => s.key === key);
