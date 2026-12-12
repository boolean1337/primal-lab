const fs=require('fs'),esbuild=require('esbuild')
const files={'three':'node_modules/three/build/three.module.js','rapier':'node_modules/@dimforge/rapier3d-compat/rapier.es.js','loader':'node_modules/three/examples/jsm/loaders/GLTFLoader.js','../utils/BufferGeometryUtils.js':'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js'}
;const previous=fs.readFileSync('index.html','utf8')
;(async()=>{
const js=(await esbuild.build({entryPoints:['src/lab.js'],write:false,bundle:true,minify:true,legalComments:'inline',plugins:[{name:'read',setup(b){
 b.onResolve({filter:/.*/},a=>({path:files[a.path]||a.path,namespace:'local'}))
 b.onLoad({filter:/.*/,namespace:'local'},a=>({contents:fs.readFileSync(a.path,'utf8'),loader:'js'}))
}}]})).outputFiles[0].text
let html=fs.readFileSync('src/lab.html','utf8').replace('/*ENGINE*/',()=>js.replace(/<\/script/gi,'<\\/script')).replace('/*LICENSE*/',()=>fs.readFileSync('node_modules/three/LICENSE','utf8')+'\nRapier 3D v0.17.3 by Dimforge, Apache License 2.0\n'+fs.readFileSync('src/apache.txt','utf8'))
for(let a of ['ape','grinner'])html=html.replace('/*'+a+'*/',()=>previous.split('<script id="'+a+'" type="application/octet-stream">')[1].split('</script>')[0])
fs.writeFileSync('index.html',html)
})()
