import './ui/tokens.css';
import './ui/base.css';

import { mount } from 'svelte';

import App from './App.svelte';
import { unlockSoundOnGesture } from './board/sound';
import { demoTransport } from './demo/start';
import { startEngine } from './engine/analysis.svelte';
import { startOld } from './engine/old.svelte';
import { auth, loggedIn, onSessionChange, startSession } from './lichess/auth.svelte';
import { startEvents, stopEvents } from './lichess/events.svelte';
import { useTransport, type Transport } from './lichess/http.svelte';
import { demoRequested } from './lichess/mode';
import { sessionChanged, startLobby } from './play/lobby.svelte';
import { setGuarding, startSharing } from './play/share.svelte';
import { startImport } from './review/auto.svelte';
import { useDatabase } from './store/db';
import { initPrefs } from './store/prefs.svelte';
import { initRouter } from './ui/router.svelte';

initPrefs();
// Before the router: a return from Lichess is taken out of the address first.
startSession();
// The stream of events follows the login. The demo never asks Lichess for
// data: its requests are answered by the sample, and its archive is another one.
startLobby();
const demo = demoRequested(location.search);
const network: Transport = (url, init) => fetch(url, init);
startSharing();
const followSession = (): void => {
  const on = loggedIn() && !demo;
  // The demo, with an account saved in this browser: a game of that account
  // closes the demo too, so its games are watched. Nothing else is asked.
  const watching = loggedIn() && demo;
  setGuarding(watching);
  if (on) {
    useTransport(null);
    useDatabase(auth.me?.id ?? 'account');
    startEvents();
  } else {
    // Without `?demo` the login itself still has to reach Lichess.
    useTransport(demoTransport(demo ? undefined : network, watching ? network : undefined));
    useDatabase('demo');
    if (watching) startEvents();
    else stopEvents();
  }
  sessionChanged(on, watching);
};
onSessionChange(followSession);
followSession();
// My games are brought here by themselves, whatever section is open.
startImport();
// A finished game is analysed here, by the engine, when no game is going on.
startEngine();
// And, while the app is still, the last games nobody has analysed.
startOld();
initRouter();
unlockSoundOnGesture();

mount(App, { target: document.getElementById('app')! });
