import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const root='/home/sandhilt/workspace/calindra-strike-zombie/client/';
const req=createRequire(root+'package.json');
const { build }=await import(pathToFileURL(req.resolve('vite')).href);
await build({ configFile:false, root:'/tmp/claude-1000/s/935046228352/scratchpad/plantas/game', logLevel:'warn', publicDir:false,
  resolve:{ alias:[{find:/^three$/,replacement:'/tmp/claude-1000/s/935046228352/scratchpad/plantas/game/shim.js'},{find:/^three\/addons\/(.*)$/,replacement:root+'node_modules/three/examples/jsm/$1'},{find:'@calindra-strike/shared',replacement:'/home/sandhilt/workspace/calindra-strike-zombie/shared/src/index.ts'}] },
  build:{ outDir:'/tmp/claude-1000/s/935046228352/scratchpad/plantas/game/out', emptyOutDir:false, minify:true, lib:{ entry:'/tmp/claude-1000/s/935046228352/scratchpad/plantas/game/entry.js', name:'GamePeople', formats:['iife'], fileName:()=>'people.js' } } });
