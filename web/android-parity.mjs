// Exercise the actual web binary with the same landmark sequences that run
// through the Android JNI entry point in OfflineTest. Test input only.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import "./dist/wasm_exec.js";

const cases = JSON.parse(readFileSync(new URL("../android/app/src/androidTest/assets/web-scores.json", import.meta.url)));
const go = new Go();
const {instance} = await WebAssembly.instantiate(readFileSync(new URL("./dist/engine.wasm", import.meta.url)),go.importObject);
go.run(instance);
assert.deepEqual(cases.map(({input})=>input.exercise).sort(),JSON.parse(gerakRules).map(r=>r.ID).sort());
for (const {input,count,score,grade,unit} of cases) {
  const result = JSON.parse(gerakAnalyze(JSON.stringify(input)));
  assert.ok(count > 0);
  assert.deepEqual([result.Reps.length,result.Score,result.Grade,result.Unit],[count,score,grade,unit],input.exercise);
}
console.log("Android and web scoring fixtures checked on web:",cases.length);
