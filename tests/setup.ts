import fc from 'fast-check';

// Default for core logic (testing steering); raise per test for the sanitizer and contrast.
fc.configureGlobal({ numRuns: 200 });
