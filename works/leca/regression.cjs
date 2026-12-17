// Replay the v2 crossing against v2 basin dimensions, without changing the project files.
const fs=require('fs'),assert=require('assert/strict');
const original=fs.readFileSync(__dirname+'/model.js','utf8');
const replay=original.replace('825,195,835,199.5','821,187,851,200');
const test=fs.readFileSync(__dirname+'/check.cjs','utf8').split('for(const [k,arr]')[0].replace("fs.readFileSync(__dirname+'/model.js','utf8')","source");
const failures=new Function('require','source','__dirname',test+';return failures')(require,replay,__dirname);
assert(failures.footbath?.length||failures['wet feet']?.length,'Did not reject old crossing');
console.log('Rejected v2 basin crossing',Object.keys(failures))
