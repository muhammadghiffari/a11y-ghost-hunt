// First, so zod never tries eval in this page (zodConfig.ts).
import './zodConfig';
import { createRoot } from 'react-dom/client';
// The shared styles, in the web app's order (src/ui/main.tsx), then the panel's own layout.
import '../../ui/styles/tokens.css';
import '../../ui/styles/fonts.css';
import '../../ui/styles/base.css';
import '../../ui/styles/layout.css';
import '../../ui/styles/components.css';
import '../../ui/styles/motion.css';
import '../../ui/styles/ledger.css';
import './panel.css';
import { PanelApp } from './components/PanelApp';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(<PanelApp />);
}
