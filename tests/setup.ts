import fc from 'fast-check';
import { numRuns } from './numRuns';

// Default for core logic (testing steering); raise per test for the sanitizer and contrast.
// FC_NUM_RUNS replaces this and every raised count (tests/numRuns.ts).
fc.configureGlobal({ numRuns: numRuns(200) });
