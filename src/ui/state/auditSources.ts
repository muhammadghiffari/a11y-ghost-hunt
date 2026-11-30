// The only module that imports axe-core. It is bundled into the tool and never into the landing
// page (tech.md): keep imports of this file out of anything the landing page loads.
import axeSource from 'axe-core/axe.min.js?raw';
import runnerSource from '../../runner/runner.js?raw';

export const AXE_SOURCE: string = axeSource;
export const RUNNER_SOURCE: string = runnerSource;
