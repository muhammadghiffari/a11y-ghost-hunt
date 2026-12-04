import { RELEASES_URL } from './links';

/**
 * The browser extension's state. This one constant decides every sentence the landing page says
 * about the extension: while it is 'planned', nothing is described as available and the
 * download button links to the Releases page as "Alpha release coming". Flipping it to 'alpha'
 * is the only copy change needed at release (the copy for both states is below and tested).
 */
export type ExtensionStatus = 'planned' | 'alpha';

export const extensionStatus: ExtensionStatus = 'planned';

export interface ExtensionCopy {
  /** The short label above the section title (the reference's eyebrow). */
  eyebrow: string;
  /** One line next to the hero actions and above the install steps. */
  status: string;
  /** The hero's extension link (to the install section). */
  heroAction: string;
  /** Whether the hero's first, orange action is the extension or the demo. */
  heroPrimary: 'extension' | 'demo';
  /** Section "Haunt any page": what the extension does, in plain words. */
  haunt: readonly string[];
  /** The three steps of using it, in order. */
  steps: readonly string[];
  /** Lead-in to the four install steps. */
  installLead: string;
  /** Lead-in to the permission list. */
  permissionsLead: string;
  /** The privacy statement. */
  privacy: string;
  download: { label: string; href: string; note: string };
  /** After the extension, the web app as the demo that needs no install (R11.1). */
  demo: { lead: string; label: string };
}

const DEMO_LINK_LABEL = 'Open the demo, no install needed';

export const EXTENSION_COPY: Readonly<Record<ExtensionStatus, ExtensionCopy>> = {
  planned: {
    eyebrow: 'Browser extension, planned',
    status: 'The extension is planned. Its alpha release is coming; the demo works today.',
    heroAction: 'Extension: alpha release coming',
    heroPrimary: 'demo',
    haunt: [
      'The extension is planned for Chromium browsers. It will audit the page you have open, in your browser, with the same engine as the demo and the CLI.',
      'Each problem axe-core finds will become a ghost on the element it haunts, with the same Ledger and the same safe, undoable fixes.',
    ],
    steps: [
      'Open the side panel on any page.',
      'See each ghost on the element it haunts, with what is wrong and how to fix it.',
      'Apply the safe fixes, then re-audit to check what changed.',
    ],
    installLead: 'When the alpha is released, installing it will take four steps:',
    permissionsLead: 'It will ask for three permissions, and no others:',
    privacy:
      'The extension is designed to make no network requests and to never read cookies. Like the demo, it will keep the page in your browser.',
    download: {
      label: 'Alpha release coming',
      href: RELEASES_URL,
      note: 'The link opens the Releases page on GitHub, where the alpha will appear.',
    },
    demo: {
      lead: 'You can try the same engine today without installing anything: the web demo runs it in this tab, on three haunted demo pages or on HTML you paste.',
      label: DEMO_LINK_LABEL,
    },
  },
  alpha: {
    eyebrow: 'Browser extension, alpha',
    status: 'The extension is in alpha. Expect rough edges, and report them on GitHub.',
    heroAction: 'Get the extension',
    heroPrimary: 'extension',
    haunt: [
      'The extension, for Chromium browsers, audits the page you have open, in your browser, with the same engine as the demo and the CLI.',
      'Each problem axe-core finds becomes a ghost on the element it haunts, with the same Ledger and the same safe, undoable fixes.',
    ],
    steps: [
      'Open the side panel on any page.',
      'See each ghost on the element it haunts, with what is wrong and how to fix it.',
      'Apply the safe fixes, then re-audit to check what changed.',
    ],
    installLead: 'Installing the alpha takes four steps:',
    permissionsLead: 'It asks for three permissions, and no others:',
    privacy:
      'The extension makes no network requests and never reads cookies. Like the demo, it keeps the page in your browser.',
    download: {
      label: 'Download the alpha',
      href: `${RELEASES_URL}/latest`,
      note: 'The link opens the latest release on GitHub. Download the .zip file from it.',
    },
    demo: {
      lead: 'To try it before you install it, the web demo runs the same engine in this tab, on three haunted demo pages or on HTML you paste.',
      label: DEMO_LINK_LABEL,
    },
  },
};

/** The four steps of loading an unpacked extension in a Chromium browser. */
export const INSTALL_STEPS: readonly { title: string; text: string; code?: string }[] = [
  { title: 'Download and unzip', text: 'Download the .zip file from the release and unzip it.' },
  {
    title: 'Open the extensions page',
    text: 'Open the extensions page:',
    code: 'chrome://extensions',
  },
  {
    title: 'Turn on Developer mode',
    text: 'Turn on Developer mode, in the top-right corner of that page.',
  },
  { title: 'Load the folder', text: 'Choose Load unpacked, then pick the unzipped folder.' },
];

/** The permissions the extension asks for, and why each one is needed. */
export const PERMISSIONS: readonly { name: string; why: string }[] = [
  { name: 'activeTab', why: 'Read the tab you are on, only after you open the extension on it.' },
  { name: 'scripting', why: 'Run the audit inside that tab.' },
  { name: 'sidePanel', why: 'Show the Ledger beside the page.' },
];
