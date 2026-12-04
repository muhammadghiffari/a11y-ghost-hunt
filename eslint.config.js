import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'dist-cli/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'reports/**',
      // The extension build (npm run build:ext): the bundled panel, service worker and content script.
      'dist-ext/**',
      '.ghost-hunt/**',
      'scripts/**',
      // The runner is plain JS injected into the audited page (spec 01); it gets its own config later.
      'src/runner/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  jsxA11y.flatConfigs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-syntax': [
        'error',
        { selector: 'ExportDefaultDeclaration', message: 'No default exports (tech steering).' },
      ],
    },
  },
  {
    // Nothing under src/ may turn a string into markup (sandbox review, F1 and F4). A rule that
    // sets no-restricted-syntax replaces the one above, so the default-export ban is repeated.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'ExportDefaultDeclaration', message: 'No default exports (tech steering).' },
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'dangerouslySetInnerHTML is banned under src/. Render text as a React child.',
        },
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.property.name='innerHTML']",
          message: 'Assigning innerHTML is banned under src/. Build nodes with the DOM API.',
        },
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.computed=true][left.property.value='innerHTML']",
          message: 'Assigning innerHTML is banned under src/. Build nodes with the DOM API.',
        },
      ],
    },
  },
  {
    // Tool configs must default-export by contract.
    files: ['vite.config.ts', 'playwright.config.ts', 'eslint.config.js'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['eslint.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
);
