import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/fonts.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/motion.css';
import './styles/art.css';
import './styles/stage.css';
import './styles/ledger.css';
import { App } from './components/App';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(<App />);
}
