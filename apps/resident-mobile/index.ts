import { registerRootComponent } from 'expo';

import App from './App';
import { setupPwa } from './src/lib/pwa';

setupPwa();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App).
// It also ensures the environment is set up appropriately whether the app is
// loaded in Expo Go or in a native build.
registerRootComponent(App);
