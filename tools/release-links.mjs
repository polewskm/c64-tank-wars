// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Pins each relative Markdown link in a release's notes to the release's tag, <web>/blob/<tag>/<path>, so the links
// work on the release page: GitHub doesn't resolve a relative link there. Images get <web>/raw/<tag>/<path>.
//
// Usage: node tools/release-links.mjs <owner/repo> <tag>

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const DEFINITION = /^( {0,3}\[(?:[^\]\\]|\\.)+\]:[ \t]*)(<[^>\r\n]*>|\S+)/;
const INLINE = /(`+).*?\1|(!?)(\[(?:[^[\]\\`]|\\.|`[^`\r\n]*`)*\]\([ \t]*)(<[^>\r\n]*>|[^\s()<>]+)(?=[\s)])/g;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;

// A link's destination pinned to the tag, or the destination as it is when it isn't a path inside the repository.
function pin(destination, web, tag, image) {
  const angled = destination.startsWith('<') && destination.endsWith('>');
  let path = angled ? destination.slice(1, -1) : destination;
  if (path === '' || SCHEME.test(path) || /^[/#?]/.test(path)) {
    return destination;
  }
  path = path.replace(/^(?:\.\/)+/, '');
  if (path === '' || path === '..' || path.startsWith('../')) {
    return destination;
  }
  const pinned = `${web}/${image ? 'raw' : 'blob'}/${tag}/${path}`;
  return angled ? `<${pinned}>` : pinned;
}

// The Markdown with each relative link and image pinned to the tag; code spans and fenced code blocks stay as they are.
export function pinLinks(markdown, web, tag) {
  let fence = null;
  return markdown
    .split(/(?<=\n)/)
    .map((line) => {
      if (fence) {
        const close = new RegExp(`^ {0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}\\s*$`);
        if (close.test(line)) {
          fence = null;
        }
        return line;
      }
      const open = FENCE.exec(line);
      if (open) {
        fence = open[1];
        return line;
      }
      const definition = DEFINITION.exec(line);
      if (definition) {
        return definition[1] + pin(definition[2], web, tag, false) + line.slice(definition[0].length);
      }
      return line.replace(INLINE, (match, code, bang, text, destination) =>
        code ? match : bang + text + pin(destination, web, tag, bang === '!'),
      );
    })
    .join('');
}
