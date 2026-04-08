import { GameEngine } from './engine';
import './style.css';

const canvas = document.getElementById('game') as HTMLCanvasElement;
new GameEngine(canvas);
