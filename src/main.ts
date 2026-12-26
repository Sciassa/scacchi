import './ui/tokens.css';
import './ui/base.css';

import { mount } from 'svelte';

import App from './App.svelte';
import { unlockSoundOnGesture } from './board/sound';
import { loggedIn, onSessionChange, startSession } from './lichess/auth.svelte';
import { startEvents, stopEvents } from './lichess/events.svelte';
import { demoRequested } from './lichess/mode';
import { sessionChanged, startLobby } from './play/lobby.svelte';
import { initPrefs } from './store/prefs.svelte';
import { initRouter } from './ui/router.svelte';

initPrefs();
// Before the router: a return from Lichess is taken out of the address first.
startSession();
// The stream of events follows the login. The demo never talks to Lichess.
startLobby();
const followSession = (): void => {
  const on = loggedIn() && !demoRequested(location.search);
  if (on) startEvents();
  else stopEvents();
  sessionChanged(on);
};
onSessionChange(followSession);
followSession();
initRouter();
unlockSoundOnGesture();

mount(App, { target: document.getElementById('app')! });
