// node tests/downloads.test.js
const assert = require("assert"), fs = require("fs"), path = require("path"), D = require("../src/downloads.js");
const page = fs.readFileSync(path.join(__dirname, "fixtures", "zero3-page.html"), "utf8");

// a page of my own site: the base tag fixes relative links, and only real files come back
const r = D.find(page);
assert.strictEqual(r.page, "https://www.zero3creatives.net/");
assert.strictEqual(r.host, "www.zero3creatives.net");
assert.deepStrictEqual(r.links.map(l => l.name), [
  "Zero3-Brand-Guidelines.pdf", "zero3-box.dxf", "Zero3-CV.pdf",        // marked as downloads, in page order
  "logo-pack.zip", "zero3-logo.ai", "dieline.svg", "Inter-Regular.woff2", "press-kit.zip"
]);
assert.deepStrictEqual(r.links.map(l => l.kind), ["download", "download", "download", "file", "file", "file", "file", "file"]);
assert.strictEqual(r.links[1].ext, "dxf");                              // the download attribute renames the file
assert.strictEqual(r.links[2].url, "https://www.zero3creatives.net/s/Zero3-CV.pdf");
assert.strictEqual(r.links[3].url, "https://static1.squarespace.com/static/abc/t/logo-pack.zip");
assert.strictEqual(r.links[3].host, "static1.squarespace.com"); assert.strictEqual(r.links[3].external, true);
assert.strictEqual(r.links[0].external, false);
assert.strictEqual(r.links[5].url, "https://www.zero3creatives.net/assets/dieline.svg");   // ../ against the base
assert.ok(!r.links.some(l => /template-only|id=7|\/portfolio|mailto/i.test(l.url)));       // pages, endpoints, script templates, mail links stay out
assert.strictEqual(r.links.filter(l => /brand-guidelines\.pdf/i.test(l.url)).length, 1);   // the same file twice is one row

// no address at all: relative links are listed but cannot be opened until the page address is given
const nb = D.find('<a href="/s/x.pdf">x</a><a href="https://cdn.test/y.zip">y</a>');
assert.strictEqual(nb.links[0].needsBase, true); assert.strictEqual(nb.links[0].url, "/s/x.pdf");
assert.strictEqual(nb.links[1].needsBase, false); assert.strictEqual(nb.links[1].host, "cdn.test");
assert.strictEqual(nb.links[1].external, false);                        // nothing to compare it with, so not called external

// a link marked as a download counts even when the address has no file ending
const m = D.find('<a href="/get/brief.html" download="brief.html">Brief</a>', "https://a.test/p");
assert.strictEqual(m.links.length, 1); assert.strictEqual(m.links[0].ext, "html");
assert.strictEqual(m.links[0].url, "https://a.test/get/brief.html");

// the same file first as a plain link, then marked: one row, kept as a download
const up = D.find('<a href="/s/a.pdf">read</a><a href="/s/a.pdf" download="a.pdf">get</a>', "https://a.test/");
assert.strictEqual(up.links.length, 1); assert.strictEqual(up.links[0].kind, "download"); assert.strictEqual(up.links[0].name, "a.pdf");

// the format list, most common first
assert.deepStrictEqual(D.formats(r.links), [
  { ext: "pdf", count: 2 }, { ext: "zip", count: 2 }, { ext: "ai", count: 1 },
  { ext: "dxf", count: 1 }, { ext: "svg", count: 1 }, { ext: "woff2", count: 1 }
]);
assert.strictEqual(D.only(r.links, "pdf").length, 2);
assert.strictEqual(D.only(r.links, "zip").length, 2);
assert.strictEqual(D.only(r.links, "all").length, 8);
assert.strictEqual(D.only(r.links, "").length, 8);
assert.strictEqual(D.only(r.links, "ai")[0].name, "zero3-logo.ai");

// an empty or broken page is an empty list, not an error
assert.deepStrictEqual(D.find("").links, []);
assert.deepStrictEqual(D.find("<p>no links here</p>", "https://a.test/").links, []);

console.log("downloads ok");
