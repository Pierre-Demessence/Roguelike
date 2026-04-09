import { render } from 'preact';
import { GameEngine } from '@/core/engine';
import { App } from '@/ui/App';
import './style.css';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const engine = new GameEngine(canvas);

const uiRoot = document.getElementById('ui-root')!;
render(<App actions={engine.getActions()} />, uiRoot);
