// Offline geometry input for compile.py. Reuse the viewer's pinned Three.js.
import fs from 'node:fs';
import * as THREE from '../vendor/three-0.160.0/build/three.module.min.js';
import * as D from './data.js';
const base=new URL('../vendor/three-0.160.0/',import.meta.url);
const utils=fs.readFileSync(new URL('examples/jsm/utils/BufferGeometryUtils.js',base),'utf8')
  .replace("from 'three'", "from '"+new URL('build/three.module.min.js',base).href+"'");
const {mergeGeometries}=await import('data:text/javascript;base64,'+Buffer.from(utils).toString('base64'));
const src=fs.readFileSync(new URL('build.html',import.meta.url),'utf8');
const wallCuts={};
const {pieces,axes}=new Function('wallCuts','THREE','mergeGeometries','D',
  src.slice(src.indexOf('const { P,'),src.indexOf('/* ---- view,'))+'return {pieces,axes}')(wallCuts,THREE,mergeGeometries,D);
const array=g=>Array.from(g.attributes.position.array);
console.log(JSON.stringify({axes,wallCuts,facets:D.FACETS,valleys:D.VALLEYS,wedge:D.WEDGE,tracks:D.TRACKS,pieces:pieces.map(p=>[p.kind,p.code,array(p.geo),array(p.lines)])}));
