import './ui/tokens.css';
import './ui/base.css';

import { mount } from 'svelte';

import App from './App.svelte';
import { unlockSoundOnGesture } from './board/sound';
import { startSession } from './lichess/auth.svelte';
import { initPrefs } from './store/prefs.svelte';
import { initRouter } from './ui/router.svelte';

initPrefs();
// Before the router: a return from Lichess is taken out of the address first.
startSession();
initRouter();
unlockSoundOnGesture();

mount(App, { target: document.getElementById('app')! });
