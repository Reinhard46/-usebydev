import { parseFragment, serialize, type DefaultTreeAdapterTypes } from "parse5";
import { parse } from "postcss";
import { parseWebsiteFiles } from "../../projects/website-code-data";

const elements = new Set(("header nav main footer section article aside div span h1 h2 h3 h4 h5 h6 p a " +
  "strong b i em u s small br hr mark blockquote q cite address time code pre kbd sub sup abbr " +
  "ul ol li dl dt dd figure figcaption table thead tbody tfoot tr th td caption details summary " +
  "svg g path circle rect line polyline polygon ellipse title desc").split(" "));
const attributes = new Set(("id class lang dir title role aria-label aria-hidden aria-labelledby aria-describedby " +
  "open datetime colspan rowspan scope start value width height viewBox fill fill-rule clip-rule " +
  "stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity transform d x y x1 y1 x2 y2 cx cy r rx ry points").split(" "));

function clean(parent: DefaultTreeAdapterTypes.ParentNode, editing: boolean) {
  parent.childNodes = parent.childNodes.filter(node => {
    if (!("tagName" in node)) return node.nodeName === "#text";
    if (!elements.has(node.tagName)) return false;
    node.attrs = node.attrs.filter(({ name, value, namespace }) => {
      if (namespace || /url\s*\(|\\|[\u0000-\u001f]/i.test(value)) return false;
      if (name === "href") return node.tagName === "a" && /^(?:#[\w-]*|mailto:[\w.+-]+@[\w.-]+|tel:\+?[\d -]+)$/.test(value);
      if (name === "data-ub-local") return editing && /^\d{1,5}$/.test(value);
      return attributes.has(name);
    });
    clean(node,editing);
    return true;
  });
}

// The model supplies content, never executable code, remote resources or a document head.
// Repair only unambiguous same-page destinations in generated markup.
// Never invent an external destination or replace a user's existing ID.
function repairAnchors(fragment: DefaultTreeAdapterTypes.DocumentFragment) {
  const links: { name: string; value: string }[] = [];
  const exact = new Set<string>();
  const ids = new Map<string, string[]>();
  const headings = new Map<string, DefaultTreeAdapterTypes.Element[]>();
  const slug = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const content = (node: DefaultTreeAdapterTypes.ParentNode): string => node.childNodes.map(child =>
    "value" in child ? child.value : "tagName" in child ? content(child) : "").join("");
  function walk(parent: DefaultTreeAdapterTypes.ParentNode) {
    for (const node of parent.childNodes) {
      if (!("tagName" in node)) continue;
      const id = node.attrs.find(a => a.name === "id")?.value;
      if (id) {
        exact.add(id);
        ids.set(slug(id), [...(ids.get(slug(id)) ?? []), id]);
      } else if (/^h[1-6]$/.test(node.tagName)) {
        const name = slug(content(node));
        if (name) headings.set(name, [...(headings.get(name) ?? []), node]);
      }
      if (node.tagName === "a") {
        const link = node.attrs.find(a => a.name === "href");
        if (link && /^#[a-zA-Z][a-zA-Z0-9_-]{0,99}$/.test(link.value)) links.push(link);
      }
      walk(node);
    }
  }
  walk(fragment);
  for (const link of links) {
    const target = link.value.slice(1);
    if (exact.has(target)) continue;
    const key = slug(target);
    const matches = ids.get(key);
    const candidates = headings.get(key);
    if (matches?.length === 1 && /^[a-zA-Z][a-zA-Z0-9_-]{0,99}$/.test(matches[0])) {
      link.value = "#" + matches[0];
    } else if (!matches && candidates?.length === 1) {
      candidates[0].attrs.push({ name: "id", value: target });
      ids.set(key, [target]);
      exact.add(target);
    }
  }
}

export function websiteFiles(title: string, html: string, css: string, editing = false) {
  if (!html.trim() || !css.trim() || html.length > (editing ? 32000 : 26000) || css.length > 18000) return;
  try {
    const fragment = parseFragment(html);
    const before = editing ? serialize(fragment) : undefined;
    clean(fragment,editing);
    const sanitized = serialize(fragment);
    // A stripped replacement could erase existing artwork while claiming success.
    if (editing && sanitized !== before) return;
    repairAnchors(fragment);
    const body = serialize(fragment);
    if (!body.replace(/<[^>]+>/g, "").trim() || !/<(?:h1|main|section)\b/i.test(body)) return;
    const rules = parse(css, { from: undefined });
    rules.walkComments(comment => { comment.remove(); });
    rules.walkAtRules(rule => {
      if (!/^(media|supports|keyframes|container|layer)$/i.test(rule.name)) throw new Error();
    });
    const styles = rules.toString();
    if (!rules.nodes.length || /[\\<]|\/\*|(?:url|image|image-set|src|expression)\s*\(|(?:https?|data|javascript):/i.test(styles)) return;
    const safeTitle = title.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const document = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
      + safeTitle + '</title><link rel="stylesheet" href="styles.css"></head><body>' + body + '</body></html>';
    if (document.length > 32000) return;
    return parseWebsiteFiles([{ path: "index.html", text: document }, { path: "styles.css", text: styles }]);
  } catch {
    return;
  }
}
