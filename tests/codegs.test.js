const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");

test("Google Docs-antwoord, cachetreffers, wijziging, limiet en cachefouten", () => {
  const docs = [
    {id:"a", title:"Zuur", text:"citroen", updated:1000, photo:"foto-1"},
    {id:"b", title:"Appel", text:"", updated:2000},
    {id:"c", trashed:true}
  ];
  let opened = [], values = {}, fault = "";
  const files = docs.map(d => ({
    getId:() => d.id, getName:() => d.title, getLastUpdated:() => new Date(d.updated),
    getDescription:() => d.photo ? "receptenbot-foto:" + d.photo : "", isTrashed:() => d.trashed
  }));
  const sandbox = {
    MimeType:{GOOGLE_DOCS:"docs"},
    DriveApp:{getFolderById:() => ({getFilesByType() {
      let i = 0;
      return {hasNext:() => i < files.length, next:() => files[i++]};
    }})},
    DocumentApp:{openById(id) {
      opened.push(id);
      return {getBody:() => ({getText:() => docs.find(d => d.id === id).text})};
    }},
    Utilities:{newBlob:text => ({getBytes:() => Buffer.from(text)})},
    CacheService:{getScriptCache:() => ({
      getAll(keys) {
        if (fault === "read") throw Error();
        return Object.fromEntries(keys.map(k => [k, values[k]]));
      },
      putAll(fresh, ttl) {
        if (fault === "write" || ttl !== 21600) throw Error();
        Object.assign(values, fresh);
      }
    })},
    ContentService:{MimeType:{JAVASCRIPT:"js"}, createTextOutput:s => ({setMimeType:() => s})}
  };
  vm.runInNewContext(fs.readFileSync("apps-script/Code.gs", "utf8"), sandbox);
  function check(ids) {
    opened = [];
    const recipes = docs.filter(d => !d.trashed).map(d => ({
      id:d.id, title:d.title, text:d.text, updated:new Date(d.updated).toISOString(),
      image:d.photo ? "https://lh3.googleusercontent.com/d/" + d.photo : ""
    })).sort((a,b) => a.title.localeCompare(b.title));
    assert.equal(sandbox.doGet({parameter:{callback:"cb"}}), "cb(" + JSON.stringify({recipes}) + ");");
    assert.deepEqual(opened, ids);
  }
  check(["a", "b"]); check([]);
  docs[0].updated++; docs[0].text = "nieuw";
  check(["a"]); check([]);
  fault = "read"; check(["a", "b"]);
  fault = "write"; values = {}; check(["a", "b"]);
  fault = ""; docs[1].text = "é".repeat(47000); docs[1].updated++;
  check(["a", "b"]); check(["b"]);
});
