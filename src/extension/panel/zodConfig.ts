import { z } from 'zod';

// zod 4 checks whether eval is allowed with `new Function('')` when it builds an object schema.
// Extension pages forbid eval, so in the side panel the check fired a securitypolicyviolation
// (measured: two "script-src eval" in spike S1 once the panel built its message and report
// schemas); in the Content script's isolated world eval is blocked too. `jitless` skips the
// check, and parsing gives the same results without the compiled fast path. The panel's
// main.tsx and content/main.ts import this module first, before any module that builds a schema.
z.config({ jitless: true });
