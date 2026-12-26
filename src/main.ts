import './ui/tokens.css';
import './ui/base.css';

import { mount } from 'svelte';

import App from './App.svelte';
import { unlockSoundOnGesture } from './board/sound';
import { initPrefs } from './store/prefs.svelte';
import { initRouter } from './ui/router.svelte';

initPrefs();
initRouter();
unlockSoundOnGesture();

mount(App, { target: document.getElementById('app')! });
