#!/usr/bin/env node
// Assemble the original classic-script scope in its explicit execution order.
// Run `node build.cjs` to write game.js or `node build.cjs --check` to verify it.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
function fail(message) { throw new Error(message); }
function load(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function indexSections(file) {
  const source = load(file);
  const markers = [...source.matchAll(/^\/\/ @section ([a-z0-9-]+)\r?\n/gm)];
  if (!markers.length) {
    if (!source.trim()) fail(`empty source: ${file}`);
    return new Map([['*', source]]);
  }
  if (markers[0].index !== 0) fail(`content before first section: ${file}`);
  const sections = new Map();
  markers.forEach((marker, i) => {
    const name = marker[1];
    if (sections.has(name)) fail(`duplicate ${file}#${name}`);
    const content = source.slice(marker.index + marker[0].length, markers[i + 1]?.index ?? source.length);
    if (!content.trim()) fail(`empty ${file}#${name}`);
    sections.set(name, content);
  });
  return sections;
}
function listSources(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry => {
    const rel = `${dir}/${entry.name}`;
    return entry.isDirectory() ? listSources(rel) : entry.isFile() && rel.endsWith('.js') ? [rel] : [];
  });
}
try {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== '--check')) fail('use node build.cjs [--check]');
  const order = JSON.parse(load('js/order.json'));
  if (!Array.isArray(order) || !order.length) fail('js/order.json must contain a nonempty array');
  const files = new Map(listSources('js').map(file => [file, indexSections(file)]));
  const gates=[[7,0],[12,0],[12,-14]]; // two run directions, village gate to rescue approach
  const [[startX,startY],[turnX,turnY],[endX,endY]]=gates;
  if(startY!==0||turnY!==startY||endX!==turnX||turnX<=startX||endY>=turnY)fail('road must run east, then north');
  const routeMarker='/* @road */[7,12,-14]';
  const joined=order.map(item => {
    if (typeof item !== 'string' || !/^js\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.js(?:#[a-z0-9-]+)?$/.test(item)) fail(`invalid entry: ${item}`);
    const [file, name = '*'] = item.split('#');
    const sections = files.get(file);
    if (!sections?.has(name)) fail(`missing or repeated section: ${item}`);
    const result = sections.get(name);
    sections.delete(name);
    return result;
  }).join('');
  if(joined.split(routeMarker).length!==2)fail('expected one road marker');
  const output=joined.replace(routeMarker,JSON.stringify([startX,turnX,endY]));
  for (const [file, sections] of files) if (sections.size) fail(`unused sections in ${file}: ${[...sections.keys()].join(', ')}`);
  if (args.length) {
    if (load('game.js') !== output) fail('game.js is out of date; run node build.cjs');
    console.log('game.js matches source');
  } else {
    fs.writeFileSync(path.join(root, 'game.js'), output);
  }
} catch (error) {
  console.error(`build: ${error.message}`);
  process.exitCode = 1;
}
