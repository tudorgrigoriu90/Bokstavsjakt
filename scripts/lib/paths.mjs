// BJ-395: repository paths in check output and comparisons always use forward slashes, also on
// Windows, where node:path joins with backslashes.

/** @param {string} p a path as node:path produced it @returns {string} the same path with "/" */
export const toPosix = (p) => p.split('\\').join('/');
