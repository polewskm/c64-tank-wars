// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// A headless browser for tools that try the built site, driven over the DevTools protocol with Node's built-in
// modules only (ADR-1001). tools/site-try.mjs plays the web version with it.
//
// The browser is the program the TANKWARS_CHROME environment variable names, or the first of BROWSER_PATHS that
// exists: any Chrome, Chromium or Edge.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BROWSER_PATHS = [
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/opt/pw-browsers/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];

// How long evaluate waits for the page's answer.
export const EVALUATE_SECONDS = 30;

// The browser's path, or null when there is none.
export function findBrowser(env = process.env, exists = existsSync) {
  if (env.TANKWARS_CHROME) {
    if (!exists(env.TANKWARS_CHROME)) {
      throw new Error(`TANKWARS_CHROME names ${env.TANKWARS_CHROME}, which doesn't exist.`);
    }
    return env.TANKWARS_CHROME;
  }
  return BROWSER_PATHS.find((path) => exists(path)) ?? null;
}

// Starts the browser at path, headless, with a profile of its own. open(url) opens a page and returns
// { evaluate, console, reload, close }: evaluate(expression) runs JavaScript in the page, awaits its promise and
// returns its value, or throws when the page doesn't answer in EVALUATE_SECONDS. console is an array of every line
// the page and the frames in it have logged, oldest first, which goes on growing across a reload; a dialog the page
// opens is accepted and adds a line 'dialog: <its text>'. reload() reloads the page.
// close() ends the browser and removes the profile.
export async function openBrowser(path) {
  const profile = mkdtempSync(join(tmpdir(), 'tankwars-browser-'));
  const child = spawn(
    path,
    ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
      'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const ended = new Promise((resolve) => child.on('exit', resolve));
  const address = await new Promise((resolve, reject) => {
    let text = '';
    child.stderr.on('data', (chunk) => {
      text += chunk;
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(text);
      if (match) {
        resolve(match[1]);
      }
    });
    child.on('error', reject);
    child.on('exit', () => reject(new Error(`${path} ended before it listened: ${text.trim()}`)));
  });

  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => reject(new Error(`no connection to ${address}`)), { once: true });
  });
  let lastId = 0;
  const waiting = new Map();
  const consoles = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.consoleAPICalled') {
      const line = message.params.args.map((arg) => String(arg.value ?? arg.description ?? '')).join(' ');
      consoles.get(message.sessionId)?.push(line);
      return;
    }
    if (message.method === 'Page.javascriptDialogOpening') {
      consoles.get(message.sessionId)?.push(`dialog: ${message.params.message}`);
      send('Page.handleJavaScriptDialog', { accept: true }, message.sessionId).catch(() => {});
      return;
    }
    const waiter = waiting.get(message.id);
    if (waiter) {
      waiting.delete(message.id);
      if (message.error) {
        waiter.reject(new Error(message.error.message));
      } else {
        waiter.resolve(message.result);
      }
    }
  });
  const send = (method, params, sessionId) => new Promise((resolve, reject) => {
    lastId += 1;
    waiting.set(lastId, { resolve, reject });
    socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
  });

  const open = async (url) => {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const lines = [];
    consoles.set(sessionId, lines);
    await send('Runtime.enable', {}, sessionId);
    await send('Page.enable', {}, sessionId);
    await send('Page.navigate', { url }, sessionId);
    const evaluate = async (expression) => {
      let timer;
      const late = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`the page didn't answer in ${EVALUATE_SECONDS} s`)),
          EVALUATE_SECONDS * 1000);
      });
      const asked = send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      const answer = await Promise.race([asked, late]).finally(() => clearTimeout(timer));
      if (answer.exceptionDetails) {
        const { exception, text } = answer.exceptionDetails;
        throw new Error(exception?.description ?? text);
      }
      return answer.result.value;
    };
    const close = () => {
      consoles.delete(sessionId);
      return send('Target.closeTarget', { targetId });
    };
    return { evaluate, console: lines, reload: () => send('Page.reload', {}, sessionId), close };
  };

  const close = async () => {
    socket.close();
    child.kill();
    await ended;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { open, close };
}
