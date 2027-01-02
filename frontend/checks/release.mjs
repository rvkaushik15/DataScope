import assert from "node:assert/strict";
import {readdirSync,readFileSync,lstatSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";

const root="dist";
const files=readdirSync(root,{recursive:true}).filter(name=>!lstatSync(join(root,name)).isDirectory());
const html=readFileSync(join(root,"index.html"),"utf8");
assert.ok(html.includes("connect-src 'self'") && html.includes("worker-src 'self'"));
assert.match(html,/src="\/DataScope\/assets\/index-/);
const names=files.map(f=>f.replaceAll("\\","/"));
for(const pattern of [/^assets\/worker-.*\.js$/, /^assets\/server_metrics-.*\.csv$/, /^assets\/winequality-red-.*\.csv$/, /^licenses\.txt$/]) {
  assert.ok(names.some(n=>pattern.test(n)),pattern.toString());
}
let total=0;
for(const file of names) {
  const location=join(root,file);
  assert.ok(lstatSync(location).isFile());
  assert.match(file,/^(index\.html|licenses\.txt|favicon\.svg|assets\/((server_metrics|winequality-red)-[\w-]+\.csv|[\w-]+\.(js|css|woff2)))$/);
  const bytes=readFileSync(location);
  total+=bytes.byteLength;
  if(file.endsWith(".js")) assert.doesNotMatch(bytes.toString(),/127\.0\.0\.1:8000|DJANGO_SECRET_KEY|BEGIN PRIVATE KEY|sourceMappingURL=/);
  if(file.endsWith(".csv")) {
    const source=file.includes("server_metrics")?"server_metrics.csv":"winequality-red.csv";
    assert.ok(bytes.equals(readFileSync("../datasets/"+source)));
  }
  if(process.argv.includes("--live")) {
    const response=await fetch("https://rvkaushik15.github.io/DataScope/"+file,{redirect:"error"});
    assert.ok(response.ok,file);
    const hash=buf=>createHash("sha256").update(buf).digest("hex");
    assert.equal(hash(Buffer.from(await response.arrayBuffer())),hash(bytes),file);
  }
}
assert.ok(total<2*1024*1024);
console.log(process.argv.includes("--live")?"Verified public HTTPS hashes":"Verified browser-only package",names.length,"files",total,"bytes");
