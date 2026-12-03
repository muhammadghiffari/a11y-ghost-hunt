import '../ui/styles/tokens.css';
import '../ui/styles/fonts.css';
import '../ui/styles/base.css';
import '../ui/styles/components.css';
import '../ui/styles/motion.css';
import './landing.css';
import { createRoot } from 'react-dom/client';
import { LandingApp } from './components/LandingApp';

// index.html holds a static version of the header, hero and footer inside #root, so the page
// explains itself and links to the demo before (and without) this script. React replaces it with
// the same markup plus the rest of the page.
const container = document.getElementById('root');
if (container) {
  createRoot(container).render(<LandingApp />);
}
