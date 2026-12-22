// Run node works/core-v2/build.mjs after editing modules. Only updates V2.
// Inline the worker for local opening. Embed Three.js and OrbitControls for standalone local previews.
import {readFileSync,writeFileSync} from 'node:fs';
import {foldModel,sampleFold} from './explore.mjs';
import {analyse} from './study.mjs';
const samples=[null,...[1,2].map(count=>Array.from({length:33},(_,i)=>{
 const model=foldModel(i-16,count);
 return sampleFold(model,analyse(model,1.5,'X'));
}))];
const page=new URL('../structural-core-generation-v2.html',import.meta.url);
const read=name=>readFileSync(new URL(name+'.mjs',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
const wrap=(name,fn)=>'const '+fn+'=(()=>{\n'+read(name)+'\nreturn '+fn+';})();\n';
const worker=wrap('mesh','mesh')+wrap('shell','solve')+read('study')+read('fields')+read('lab')+read('worker');
const view=read('view').replace("new URL('./worker.mjs',import.meta.url)",'workerURL');
const bundle=`// BEGIN GENERATED CORE V2
        const studyView=(()=>{
            const workerURL=URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:'text/javascript'}));
            if(typeof window!=="undefined")window.oneWallWorkerURL=workerURL;
            ${read('study').split('// Integrate')[0]}
            ${read('fields')}
            ${read('drawings')}
            ${read('lab').replace(/function evaluateLab[^]*?function rankLab/,'function rankLab')}
            ${read('lab-ui')}
            ${read('explore')}
            ${view}
            studyView.explore=enter=>startExplore(${JSON.stringify(samples)},enter);
            return studyView;
        })();
        // END GENERATED CORE V2`;
const html=readFileSync(page,'utf8');
const pattern=/\/\/ BEGIN GENERATED CORE V2[^]*?\/\/ END GENERATED CORE V2|import \{ studyView \} from '.\/core-v2\/view.mjs';/;
if(!pattern.test(html))throw Error('Missing bundle marker');
const board=name=>readFileSync(new URL('board.'+name,import.meta.url),'utf8');
const boardBlock=`<!-- BEGIN BOARD -->
<template id="boardMarkup">${board('html')}</template>
<script>
if(!new URLSearchParams(location.search).has('lab')){
${board('js').replace('// VIEWER INSERT',()=>readFileSync(new URL('viewer.js',import.meta.url),'utf8'))}
}
</script>
<!-- END BOARD -->`;
const dependencies=['three-r160.min.js','orbit-controls-r160.js'].map(name=>
 '<script>\n'+readFileSync(new URL('../'+name,import.meta.url),'utf8')+'\n</script>').join('\n')
const inline=html.replace(/<!-- VIEWER LIBS -->[^]*?<!-- END VIEWER LIBS -->|<script defer src="\.\/three-r160.min.js"><\/script>\s*<script defer src="\.\/orbit-controls-r160.js"><\/script>/,()=>'<!-- VIEWER LIBS -->\n'+dependencies+'\n<!-- END VIEWER LIBS -->')
const out=inline.replace(pattern,()=>bundle).replace(/<!-- BEGIN BOARD -->[^]*?<!-- END BOARD -->/,()=>boardBlock);
if(process.argv.includes('--check')){
 if(html!==out)throw Error('Rebuild V2');
}else if(out!==html)writeFileSync(page,out);
