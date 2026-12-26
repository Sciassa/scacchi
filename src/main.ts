import './ui/tokens.css';
import './ui/base.css';

import { mount } from 'svelte';

import App from './App.svelte';
import { unlockSoundOnGesture } from './board/sound';
import { loggedIn, onSessionChange, startSession } from './lichess/auth.svelte';
import { startEvents, stopEvents } from './lichess/events.svelte';
import { demoRequested } from './lichess/mode';
import { initPrefs } from './store/prefs.svelte';
import { initRouter } from './ui/router.svelte';

initPrefs();
// Before the router: a return from Lichess is taken out of the address first.
startSession();
// The stream of events follows the login. The demo never talks to Lichess.
const followSession = (): void => (loggedIn() && !demoRequested(location.search) ? startEvents() : stopEvents());
onSessionChange(followSession);
followSession();
initRouter();
unlockSoundOnGesture();

mount(App, { target: document.getElementById('app')! });
