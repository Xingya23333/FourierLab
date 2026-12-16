const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,'src',name),'utf8').replace(/^\uFEFF/,'');
const result = read('index.html').replace(/<!-- include ([\w.-]+) -->/g, (_,name) => {
  const source = read(name);
  if (name.endsWith('.js')) return '<script>\n' + source.replace(/<\/script/gi,'<\\/script') + '\n</script>';
  if (name.endsWith('.css')) return '<style>\n' + source + '\n</style>';
  return source;
});
const output = path.join(__dirname,'index.html');
fs.writeFileSync(output,result,'utf8');
console.log(output, Buffer.byteLength(result), 'bytes');
