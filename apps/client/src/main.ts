import { LOCATION_NAMES, POTION_KINDS, type Vector } from '@damn/shared';
import { Application, type Texture } from 'pixi.js';
// Lets Pixi work under our Content-Security-Policy, which forbids making code from text.
import 'pixi.js/unsafe-eval';
import { createAccountWindow } from './accountWindow.js';
import { createAdminWindow } from './adminWindow.js';
import { loadAtlas } from './atlas.js';
import { createBossBar } from './bossBar.js';
import { createCampScene } from './campScene.js';
import { createCharacterSelect } from './characters.js';
import { createCharacterWindow } from './characterWindow.js';
import { createAudio } from './audio/audio.js';
import { createWorldSounds } from './audio/worldSounds.js';
import { createCoins } from './coins.js';
import { connect } from './connection.js';
import { createDeathScreen } from './deathScreen.js';
import { createDescent } from './descent.js';
import { createExploration } from './exploration.js';
import { createDresser } from './dyes.js';
import { createHints } from './hints.js';
import { createInventory } from './inventory.js';
import {
  listenToAction,
  listenToHeld,
  listenToMovement,
  listenToRotation,
  listenToTab,
} from './keyboard.js';
import { createLogin, request } from './login.js';
import { createLoginScene } from './loginScene.js';
import { createMapPicture } from './mapPicture.js';
import { createMapWindow } from './mapWindow.js';
import { createMinimap } from './minimap.js';
import { listenToAim } from './mouse.js';
import { createNemesisNotice } from './nemesis.js';
import { createOverflowNotice } from './overflowNotice.js';
import { createParty } from './party.js';
import { createPlace } from './place.js';
import { createQuests } from './quests.js';
import { createRanking } from './ranking.js';
import { createSecrets } from './secrets.js';
import { createSettings, turnRate, type Action } from './settings.js';
import { createSettingsWindow, nameOf } from './settingsWindow.js';
import { createShop } from './shop.js';
import { createTravel } from './travel.js';
import { createIconButton, el } from './ui/components.js';
import { createVitals } from './vitals.js';
import { createWorldScene } from './worldScene.js';

const ADMIN_KEY = 'F2';
const STALL_PROMPTS = { potions: 'Buy potions', dyes: 'Buy dyes' };

const status = document.querySelector<HTMLElement>('#status');
const menu = document.querySelector<HTMLElement>('#menu');
if (!status || !menu) throw new Error('Missing #status or #menu element');

try {
  const app = new Application();
  await app.init({ background: '#08070c', resizeTo: window, antialias: false, roundPixels: true });
  document.body.prepend(app.canvas);

  // Pixi draws nicknames with it, and would not wait for it like the page does.
  await document.fonts.load("12px 'Well Damn'");
  const atlas = await loadAtlas();
  const start = createLoginScene(atlas);
  const camp = createCampScene(atlas);
  const settings = createSettings(() => localStorage);
  const exploration = createExploration();
  const world = createWorldScene(atlas, exploration, createDresser(), () => audio.play('triple'));
  const audio = createAudio();
  audio.setMusic('town');
  const sounds = createWorldSounds(audio, world.toScreen);
  const vitals = createVitals(
    (potion) => connection.drink(potion),
    (potion) => nameOf(settings.get().keys[`${potion}Potion`]),
  );
  const inventory = createInventory(
    {
      move: (from, to) => connection.moveItem(from, to),
      drop: (position) => connection.dropItem(position),
      pickUp: (drop) => connection.pickUp(drop),
      swap: (drop, position) => connection.swapDrop(drop, position),
      drink: (position) => connection.drinkElixir(position),
      buy: (ware) => connection.buy(ware),
    },
    () => nameOf(settings.get().keys.item),
  );
  const bossBar = createBossBar();
  const picture = createMapPicture(exploration);
  const map = createMapWindow(picture, (player) => connection.follow(player));
  const minimap = createMinimap(picture, () => toggleWindow(map));
  const place = createPlace();
  const coins = createCoins(() => audio.play('coins'));
  const shop = createShop((classId) => atlas(`characters/${classId}/idle-down`)[0] as Texture, {
    buy: (ware) => connection.buy(ware),
    wear: (dye) => connection.wear(dye),
  });
  const character = createCharacterWindow();
  const travel = createTravel();
  const descent = createDescent();
  const secrets = createSecrets((name) => audio.play(name));
  const nemesis = createNemesisNotice((name) => audio.play(name));
  const overflow = createOverflowNotice();
  const party = createParty({
    invite: (player) => connection.invite(player),
    answer: (player, accepts) => connection.answer(player, accepts),
    leave: () => connection.leaveParty(),
  });
  const hints = createHints(
    () => localStorage,
    (action) => nameOf(settings.get().keys[action]),
  );
  const ranking = createRanking();
  const quests = createQuests((quest) => connection.claimQuest(quest));
  const death = createDeathScreen();
  const account = createAccountWindow();
  const admin = createAdminWindow((order, value) => connection.admin(order, value));
  // The chest opens in the same place.
  const toggleCharacter = () => {
    inventory.closeChest();
    character.toggle();
  };
  const openChest = () => {
    character.close();
    inventory.openChest();
  };
  const shortcuts: { action: Action | null; label: string; button: HTMLButtonElement }[] = (
    [
      ['teleport', 'town', 'Teleport to town', () => connection.teleport()],
      ['character', 'character', 'Character', toggleCharacter],
      ['party', 'party', 'Party', party.toggle],
      ['ranking', 'ranking', 'Ranking', ranking.toggle],
      [null, 'settings', 'Settings', () => settingsWindow.open()],
    ] as const
  ).map(([action, icon, label, onClick]) => ({
    action,
    label,
    button: createIconButton(`ui/shortcuts/${icon}`, label, onClick),
  }));
  const panel = el(
    'aside',
    'side-panel',
    minimap.root,
    place.root,
    bossBar.root,
    vitals.root,
    inventory.root,
    inventory.bag,
    el('nav', 'shortcuts', ...shortcuts.map(({ button }) => button)),
  );
  panel.hidden = true;
  // First what the windows may cover.
  const notices = el(
    'div',
    'notices',
    el('div', 'top', hints.root),
    secrets.root,
    nemesis.root,
    overflow.root,
  );
  document.body.append(vitals.edge, travel.root, notices, coins.root, descent.root);
  document.body.append(panel, inventory.chest, character.root, inventory.description);
  document.body.append(party.invitations, party.dialog, ranking.dialog, death.dialog);
  document.body.append(map.dialog, quests.dialog, quests.notice, shop.dialog);
  document.body.append(account.dialog);
  /** What the key for interacting does now, or without `run` only what to tell the player. */
  const interaction = () => {
    const passage = world.passage();
    if (passage) {
      const name = LOCATION_NAMES[passage.to];
      if (passage.isFull) return { label: `${name} is full`, run: null };
      return { label: descent.describe(passage) ?? name, run: connection.interact };
    }
    const touch = world.touch();
    if (touch) return { label: touch, run: connection.interact };
    if (world.atChest())
      return inventory.isChestOpen()
        ? { label: 'Close', run: inventory.closeChest }
        : { label: 'Open the chest', run: openChest };
    if (world.atReeve()) return { label: 'Daily missions', run: quests.open };
    const stall = world.stall();
    if (stall === 'potions' || stall === 'dyes')
      return { label: STALL_PROMPTS[stall], run: () => shop.open(stall) };
    if (world.atBoard()) return { label: 'Read the ranking', run: ranking.toggle };
    if (!inventory.bag.hidden) {
      const label = inventory.isFull() ? 'Your backpack is full' : 'Double-click loot to take it';
      return { label, run: null };
    }
    const hint = world.hint();
    if (hint) return { label: hint, run: null };
    return world.atClosedChest() ? { label: 'Opens when its guardian dies', run: null } : null;
  };
  const direction = listenToMovement(() => settings.get().keys);
  const turn = listenToRotation(() => settings.get().keys);
  const rotation = () => turn() * turnRate(settings.get().turning);
  const isItemHeld = listenToHeld('item', () => settings.get().keys);
  const aim = listenToAim(app.canvas);
  app.stage.addChild(start.root, camp.root, world.root);
  const resize = () => {
    start.resize(app.screen.width, app.screen.height);
    camp.resize(app.screen.width, app.screen.height);
    world.resize(app.screen.width, app.screen.height);
  };
  resize();
  app.renderer.on('resize', resize);
  app.ticker.add(({ lastTime }) => {
    if (start.root.visible) start.update(lastTime / 1000);
    if (camp.root.visible) camp.update(lastTime / 1000);
    const input = isWindowOpen()
      ? { direction: { x: 0, y: 0 }, rotation: 0, aim: { ...aim(), held: false }, item: false }
      : { direction: direction(), rotation: rotation(), aim: aim(), item: isItemHeld() };
    world.update(lastTime / 1000, input, actions);
    // Walking away from the chest closes it.
    if (inventory.isChestOpen() && !world.atChest()) inventory.closeChest();
    inventory.showBag(world.bag());
    const now = interaction();
    const key = nameOf(settings.get().keys.interact);
    travel.setPrompt(now?.run ? `${key}: ${now.label}` : (now?.label ?? ''));
    minimap.update(world.position(), world.angle());
    map.update(world.position(), world.angle());
    place.update(world.position());
  });

  const settingsWindow = createSettingsWindow(settings, () => audio.play('loot'));
  const isWindowOpen = () =>
    settingsWindow.isOpen() ||
    map.isOpen() ||
    party.isOpen() ||
    ranking.isOpen() ||
    quests.isOpen() ||
    shop.isOpen() ||
    admin.isOpen() ||
    death.isOpen();
  const characters = createCharacterSelect(camp, (chosen) => {
    character.play(chosen);
    hints.play(chosen);
    ranking.play(chosen.id);
    connection.join(chosen.id);
  });
  const login = createLogin(() => connection.reconnect());
  const connection = connect({
    onState(state) {
      // Nothing in the world is ours any more, so start over at the login form.
      if (state.kind === 'loggedOut' && world.root.visible) return location.reload();
      // Deleted in another tab, so go back to the list.
      if (state.kind === 'noCharacter') return location.reload();
      start.setOnline(state.kind === 'online' || state.kind === 'loggedOut');
      const resetting = state.kind === 'online' && login.isResetting();
      login.toggle(state.kind === 'loggedOut' || resetting);
      const choosing = state.kind === 'online' && !world.root.visible && !resetting;
      // In the world only problems are worth covering it.
      status.hidden =
        state.kind === 'loggedOut' || resetting || (state.kind === 'online' && !choosing);
      camp.root.visible = choosing;
      start.root.visible = !choosing && !world.root.visible;
      // The list is read again whenever the screen comes back, perhaps for another account.
      if (choosing && menu.hidden) characters.refresh();
      menu.hidden = !choosing;
      status.textContent =
        state.kind === 'online'
          ? `Online: ${state.count}`
          : state.kind === 'outdated'
            ? 'A new version is available. Refresh the page.'
            : state.kind === 'replaced'
              ? 'You are playing in another window. Refresh the page to play here.'
              : state.kind === 'connecting' && state.restarting
                ? 'The server is restarting. You will be back in a moment.'
                : 'Connecting to the server…';
    },
    onWorld(message) {
      exploration.receive(message);
      world.receive(message);
      sounds.receive(message);
      vitals.receive(message);
      bossBar.receive(message);
      inventory.receive(message);
      character.receive(message);
      place.receive(message);
      coins.receive(message);
      panel.hidden = false;
      travel.receive(message);
      descent.receive(message);
      secrets.receive(message);
      nemesis.receive(message);
      overflow.receive(message);
      picture.receive(message);
      map.receive(message);
      party.receive(message);
      quests.receive(message);
      shop.receive(message);
      death.receive(message);
      hints.receive(message);
      admin.receive(message);
      start.root.visible = camp.root.visible = false;
      menu.hidden = status.hidden = true;
    },
  });
  settings.subscribe(({ music, effects, projectiles, rim }) => {
    audio.setVolume('music', music);
    audio.setVolume('effects', effects);
    connection.showProjectiles(projectiles);
    world.showRim(rim);
  });
  const actions = {
    step: connection.step,
    useItem(target: Vector) {
      connection.useItem(target);
      hints.finish('item');
    },
    shoot(angle: number) {
      hints.finish('shoot');
      connection.shoot(angle);
      sounds.shoot();
    },
  };
  settings.subscribe(({ keys }) => {
    for (const { action, label, button } of shortcuts)
      button.title = `${label} (${action ? nameOf(keys[action]) : 'Escape'})`;
    minimap.root.title = `Map (${nameOf(keys.map)}). The wheel zooms.`;
  });
  const keys = () => settings.get().keys;
  listenToAction('interact', keys, () => {
    if (!isWindowOpen()) interaction()?.run?.();
  });
  for (const potion of POTION_KINDS)
    listenToAction(`${potion}Potion`, keys, () => {
      if (!isWindowOpen()) connection.drink(potion);
    });
  listenToAction('resetView', keys, () => {
    if (!isWindowOpen()) world.resetView();
  });
  listenToAction('teleport', keys, () => {
    if (!isWindowOpen()) connection.teleport();
  });
  // Elsewhere these keys type names and passwords.
  const inWorld = () => world.root.visible;
  listenToAction('character', keys, () => {
    if (inWorld() && !isWindowOpen()) toggleCharacter();
  });
  /** Closes this window, or opens it when no other one is in the way. */
  const toggleWindow = (window: { isOpen: () => boolean; toggle: () => void }) => {
    if (inWorld() && (window.isOpen() || !isWindowOpen())) window.toggle();
  };
  listenToAction('party', keys, () => toggleWindow(party));
  listenToAction('ranking', keys, () => toggleWindow(ranking));
  listenToAction('map', keys, () => toggleWindow(map));
  // Not in the settings, because hardly anyone is an admin.
  window.addEventListener('keydown', ({ code, repeat }) => {
    if (code === ADMIN_KEY && !repeat && admin.isAllowed()) toggleWindow(admin);
  });
  listenToTab(() => inWorld() && !isWindowOpen(), inventory.turnPage);
  menu.querySelector('#menu-ranking')?.addEventListener('click', ranking.toggle);
  // Beside the game, which would otherwise have to load again.
  menu.querySelector('#menu-plan')?.addEventListener('click', () => window.open('plan', '_blank'));
  menu.querySelector('#menu-settings')?.addEventListener('click', settingsWindow.open);
  menu.querySelector('#menu-account')?.addEventListener('click', account.open);
  // The server then closes the connection, which brings the login form back.
  menu.querySelector('#logout')?.addEventListener('click', () => void request('logout'));
} catch (error) {
  console.error(error);
  status.textContent = 'The game could not start. Check that your browser supports WebGL.';
}
