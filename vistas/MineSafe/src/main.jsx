import React from 'react';
import { createRoot } from 'react-dom/client';
import { DCHost } from './dc.jsx';
import Logic from './logic.js';
import View from './view.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<DCHost logic={Logic} view={View} />);
