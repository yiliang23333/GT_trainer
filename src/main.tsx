import React from 'react';
import ReactDOM from 'react-dom/client';
import './i18n';
import { App } from './ui/App';
import './ui/styles.css';
import './ui/practice.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
ReactDOM.createRoot(root).render(<React.StrictMode><App /></React.StrictMode>);
