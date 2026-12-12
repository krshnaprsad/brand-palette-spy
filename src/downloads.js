/* Finds the files a page already offers for download. It reads one page's HTML that you give it and nothing else: links marked as a download, and links that point straight at a file. Works in Node and in the browser. */
(function (root) {
  // endings that mean "a file you save", not a page you read
  var FILE = /^(ai|ait|eps|indd|idml|psd|psb|cdr|xcf|afdesign|afphoto|fig|sketch|blend|obj|stl|glb|gltf|fbx|3mf|step|stp|gcode|nc|dxf|dwg|pdf|svg|zip|rar|7z|tar|gz|tgz|ttf|otf|woff2?|eot|png|jpe?g|webp|avif|gif|tiff?|bmp|heic|mp4|mov|webm|avi|mp3|wav|aiff?|ogg|m4a|docx?|xlsx?|pptx?|csv|tsv|json|txt|md|rtf|ics|vcf)$/i;
  var PAGE = /^(html?|php|aspx?|jsp|cfm)$/i;
  var SKIP = /^(#|javascript:|mailto:|tel:|sms:|data:|blob:|about:)/i;

  function decode(s) {
    return String(s == null ? "" : s)
      .replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(+d); })
      .replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, "&");
  }
  // an attribute value, quoted or bare; "" when the attribute is not there
  function attr(tag, name) {
    var m = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i").exec(tag);
    return m ? decode(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]) : "";
  }
  // true for a bare attribute too, like <a href="x" download>
  function flag(tag, name) { return new RegExp("\\b" + name + "(\\s*=|\\s|>|$)", "i").test(tag); }
  function plain(s) { return decode(String(s).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim(); }
  function extOf(u) { var m = /\.([a-z0-9]{1,8})$/i.exec(String(u).split(/[?#]/)[0]); return m ? m[1].toLowerCase() : ""; }
  function absolute(u, base) { try { return base ? new URL(u, base).href : new URL(u).href; } catch (e) { return ""; } }
  function hostOf(u) { try { return new URL(u).host; } catch (e) { return ""; } }
  function fileName(u, fallback) {
    var p = String(u).split(/[?#]/)[0].replace(/\/+$/, ""), last = p.split("/").pop();
    try { last = decodeURIComponent(last); } catch (e) {}
    return last && /[a-z0-9]/i.test(last) ? last : fallback;
  }
  function baseOf(html, given) {
    if (given) { var g = absolute(given); if (g) return g; }
    var m = /<base\b[^>]*>/i.exec(html); if (!m) return "";
    var href = attr(m[0], "href"); if (!href) return "";
    return absolute(href);
  }
  // html: the page source. page: its address, so relative links can be opened. Returns {page, host, links}.
  function find(html, page) {
    var src = String(html || "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
      .replace(/<template\b[\s\S]*?<\/template>/gi, " ");
    var base = baseOf(src, page), pageHost = hostOf(base), links = [], seen = {}, order = 0, m;
    var re = /<a\b([^>]*)>([\s\S]{0,600}?)<\/a>/gi;
    while ((m = re.exec(src))) {
      var tag = m[1], href = attr(tag, "href");
      if (!href || SKIP.test(href)) continue;
      var marked = flag(tag, "download"), markedName = attr(tag, "download");
      if (!/\./.test(markedName)) markedName = "";                       // download="true" and the like are not file names
      var abs = absolute(href, base);
      if (abs && !/^https?:/i.test(abs)) continue;
      if (!abs && /^[a-z][a-z0-9+.-]*:/i.test(href)) continue;           // a scheme we cannot open
      var ext = extOf(abs || href) || (markedName ? extOf(markedName) : "");
      if (!marked && !FILE.test(ext)) continue;                          // a page, an endpoint or a bare link is not a file
      if (!marked && PAGE.test(ext)) continue;
      var label = plain(m[2]);
      var item = {
        url: abs || href, href: href, ext: ext, kind: marked ? "download" : "file",
        name: markedName || fileName(abs || href, label || "file"),
        label: label, host: hostOf(abs), external: !!(abs && pageHost && hostOf(abs) !== pageHost),
        needsBase: !abs, order: order++
      };
      var key = item.url.toLowerCase(), old = seen[key];
      if (old) { if (marked && old.kind !== "download") { old.kind = "download"; old.name = item.name; } continue; }
      seen[key] = item; links.push(item);
      if (links.length >= 200) break;
    }
    // links the page marks as a download first, then the rest in the order they appear
    links.sort(function (a, b) { return (a.kind === "download" ? 0 : 1) - (b.kind === "download" ? 0 : 1) || a.order - b.order; });
    return { page: base, host: pageHost, links: links };
  }

  // the formats in a list of links, most common first: [{ext: "pdf", count: 3}, ...]
  function formats(links) {
    var map = {}, out = [];
    (links || []).forEach(function (l) { var k = l.ext || "file"; map[k] = (map[k] || 0) + 1; });
    Object.keys(map).forEach(function (k) { out.push({ ext: k, count: map[k] }); });
    out.sort(function (a, b) { return b.count - a.count || (a.ext < b.ext ? -1 : 1); });
    return out;
  }
  // the links of one format, or all of them
  function only(links, ext) {
    return !ext || ext === "all" ? (links || []).slice() : (links || []).filter(function (l) { return (l.ext || "file") === ext; });
  }

  var api = { find: find, formats: formats, only: only, extOf: extOf, fileName: fileName };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SpyDownloads = api;
})(typeof window !== "undefined" ? window : this);
