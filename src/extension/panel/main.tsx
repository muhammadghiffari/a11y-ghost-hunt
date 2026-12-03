import { createRoot } from 'react-dom/client';

// The smallest panel the build needs (spec 07 task 1.2); task 1.5 renders PanelApp here.
const container = document.getElementById('root');
if (container) {
  createRoot(container).render(<h1>A11y Ghost Hunt</h1>);
}
