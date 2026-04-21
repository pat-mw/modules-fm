// @ts-check
import react from './react.js';

/**
 * Shared flat-config for Next.js apps.
 *
 * NOTE: `eslint-config-next` does not yet ship a first-class flat config.
 * We re-use the React base here; when `eslint-config-next` lands a
 * flat-config export, compose it in (see
 * https://github.com/vercel/next.js/discussions/49337).
 */
export default [
  ...react,
  {
    rules: {
      // Next uses <a> wrappers around <Link>; turn off the anchor rule
      // that would fire for those.
      'jsx-a11y/anchor-is-valid': 'off',
    },
  },
];
