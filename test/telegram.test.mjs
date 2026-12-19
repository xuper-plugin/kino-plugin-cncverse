// The Telegram welcome and floating button (src/telegram.js, golden copy in _standard/src/std) behind the owner's switch.
import test from "node:test";
import assert from "node:assert/strict";
import { MANIFEST, install, loadPlugin, routes } from "./helpers/fake.mjs";
import { checkScreenTree, checkScreenAnswer } from "../sdk/screen.mjs";
import manifest from "../kino-plugin.json" with { type: "json" };

const TG = "https://t.me/Kinoapptv";
const ON = { enabled: true, welcome: true, button: true, welcomeVersion: 1, url: TG,
  imageTv: "https://raw.githubusercontent.com/xuper-plugin/kino-assets/main/telegram/welcome-tv.jpg",
  imagePhone: "https://raw.githubusercontent.com/xuper-plugin/kino-assets/main/telegram/welcome-phone.jpg", exclude: [] };
const CONFIG = /^https:\/\/raw\.githubusercontent\.com\/xuper-plugin\/kino-assets\/main\/config\.json$/;
const main = { name: "main", params: {} };
const hasUi = (a) => !!(a && a.ui);
const nodes = (t, out = []) => {
  if (Array.isArray(t)) { for (const x of t) nodes(x, out); return out; }
  if (!t || typeof t !== "object") return out;
  if (typeof t.type === "string") out.push(t);
  for (const v of Object.values(t)) if (v && typeof v === "object") nodes(v, out);
  return out;
};
const fab = (t) => nodes(t).find((n) => n.type === "FloatingActionButton");
const welcome = (t) => nodes(t).find((n) => n.key === "tgWelcome");

async function setup(telegram = ON) {
  install({ handler: routes([MANIFEST, [CONFIG, telegram ? { body: { telegram } } : { status: 503, body: {} }]]) });
  return loadPlugin();
}
const open = (p, device = "phone", route = main) => p.screenEvent({ name: "open", state: {}, route, device });
const drawn = (p, state, device = "phone", route = main) => p.screen({ state, device, route });
const clean = (t) => checkScreenTree(JSON.parse(JSON.stringify(t)), "es", undefined, { apiVersion: manifest.apiVersion }).dropped;

test("the manifest reaches the switch's host", () => assert.ok(manifest.hosts.includes("raw.githubusercontent.com")));

const NEW_TITLE = "Vas a salir al grupo de Telegram oficial de Kino";
const seen = () => JSON.parse(globalThis.kino.storage.get("tgSeen") || "null");

test("TV: switch on draws the welcome in place of the home (no pop-up); Continuar then gives the home with the Telegram button", async () => {
  const p = await setup();
  const a = await open(p, "tv");
  assert.ok(a.state.tg.welcome && !hasUi(a));
  assert.deepEqual(checkScreenAnswer(JSON.parse(JSON.stringify(a)), "es", {}).dropped, []);
  const w = await drawn(p, a.state, "tv");
  assert.ok(welcome(w) && !fab(w));
  assert.deepEqual(clean(w), []);
  assert.equal(seen(), null, "not marked at open");
  const c = await p.screenEvent({ name: "tgJoin", arg: "close", state: a.state, route: main, device: "tv" });
  assert.equal(c.state.tg.welcome, false);
  assert.equal(seen().v, 1);
  const home = await drawn(p, c.state, "tv");
  assert.ok(!welcome(home));
  assert.equal(fab(home).key, "tgFab");
  assert.deepEqual(fab(home).onPressed, { go: { url: { href: TG, title: NEW_TITLE } } });
  assert.deepEqual(clean(home), []);
  assert.ok(!(await open(p, "tv")).state.tg.welcome, "never again on this device");
});

test("phone: the welcome replaces the home; Unirme opens the link; the search button keeps the slot afterwards", async () => {
  const p = await setup();
  const a = await open(p);
  assert.ok(a.state.tg.welcome && !hasUi(a));
  const w = await drawn(p, a.state);
  assert.ok(welcome(w));
  assert.deepEqual(clean(w), []);
  const j = await p.screenEvent({ name: "tgJoin", arg: "join", state: a.state, route: main, device: "phone" });
  assert.deepEqual(j.go, { url: { href: TG, title: NEW_TITLE } });
  assert.equal(j.state.tg.welcome, false);
  assert.equal(seen().v, 1);
  const home = await drawn(p, j.state);
  assert.equal(fab(home).key, "searchFab");
  assert.deepEqual(clean(home), []);
});

test("a deep link (route args) or a switch off / unreachable shows nothing", async () => {
  let p = await setup();
  assert.ok(!(await open(p, "tv", { name: "main", params: {}, args: { tab: "movies" } })).state.tg.welcome);
  for (const t of [{ ...ON, enabled: false }, null]) {
    p = await setup(t);
    const a = await open(p, "tv");
    assert.equal(a.state.tg, null);
    const home = await drawn(p, a.state, "tv");
    assert.ok(!fab(home) && !welcome(home));
  }
});

test("settings, search and live never get the button or the pop-up", async () => {
  const p = await setup();
  const a = await open(p, "tv");
  for (const name of ["settings", "search", "live"]) {
    const t = await drawn(p, a.state, "tv", { name, params: {} });
    assert.ok(!nodes(t).some((n) => n.key === "tgFab" || n.key === "tgWelcome"), name);
  }
});
