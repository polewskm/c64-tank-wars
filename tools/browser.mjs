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
// { evaluate, close }: evaluate(expression) runs JavaScript in the page, awaits its promise and returns its value.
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
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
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
    const { targetId } = await send('Target.createTarget', { url });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const evaluate = async (expression) => {
      const answer = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (answer.exceptionDetails) {
        const { exception, text } = answer.exceptionDetails;
        throw new Error(exception?.description ?? text);
      }
      return answer.result.value;
    };
    return { evaluate, close: () => send('Target.closeTarget', { targetId }) };
  };

  const close = async () => {
    socket.close();
    child.kill();
    await ended;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { open, close };
}
