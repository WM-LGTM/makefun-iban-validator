import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';

// Fastest Bulk IBAN Checksum Validator (make.fun, free entry, ends 2026-12-21 12:00 Beijing)
// Reads candidate IBANs (one per line) from stdin and writes "<CC> VALID|INVALID" per line.
// If stdin is empty and /input/*.in files exist, processes those into /output/*.out instead.

function processBuffer(buf) {
  const out = [];
  const codes = new Uint8Array(64); // cleaned chars of current line (only first 64 kept)
  let len = 0;        // cleaned length of current line
  let bad = false;    // pattern violation in current line
  let lineHasChars = false; // any raw char seen on this line (incl. spaces)

  const flush = () => {
    // Country code: first two cleaned chars if both are ASCII letters, else XX.
    let cc = 'XX';
    if (len >= 2 && codes[0] >= 65 && codes[0] <= 90 && codes[1] >= 65 && codes[1] <= 90) {
      cc = String.fromCharCode(codes[0], codes[1]);
    }
    let valid = false;
    if (!bad && len >= 15 && len <= 34) {
      // mod-97 over rearranged IBAN: chars[4..] then chars[0..3]
      let rem = 0;
      for (let k = 0; k < len; k++) {
        const c = codes[k < len - 4 ? k + 4 : k - (len - 4)];
        if (c >= 48 && c <= 57) rem = (rem * 10 + (c - 48)) % 97;
        else rem = (rem * 100 + (c - 55)) % 97; // A=10 .. Z=35
      }
      valid = rem === 1;
    }
    out.push(cc + (valid ? ' VALID' : ' INVALID'));
    len = 0;
    bad = false;
    lineHasChars = false;
  };

  for (let i = 0; i < buf.length; i++) {
    let c = buf[i];
    if (c === 10) { flush(); continue; }          // \n ends a line
    if (c === 13 || c === 32 || c === 9) { lineHasChars = true; continue; } // strip \r, space, tab
    lineHasChars = true;
    if (c >= 97 && c <= 122) c -= 32;              // uppercase
    const isLetter = c >= 65 && c <= 90;
    const isDigit = c >= 48 && c <= 57;
    if (!isLetter && !isDigit) bad = true;
    else if (len < 2 && !isLetter) bad = true;     // positions 0-1 must be letters
    else if (len >= 2 && len < 4 && !isDigit) bad = true; // positions 2-3 must be digits
    if (len < codes.length) codes[len] = c;
    len++;
  }
  // Final line without trailing newline. A trailing newline already flushed,
  // so only flush if something was seen since the last newline.
  if (lineHasChars) flush();
  return out.length ? out.join('\n') + '\n' : '';
}

const input = readFileSync(0);
if (input.length > 0) {
  process.stdout.write(processBuffer(input));
} else {
  // Fallback: /input/<id>.in -> /output/<id>.out
  try {
    const files = readdirSync('/input').filter((f) => f.endsWith('.in'));
    if (files.length) {
      mkdirSync('/output', { recursive: true });
      for (const f of files) {
        writeFileSync('/output/' + f.slice(0, -3) + '.out', processBuffer(readFileSync('/input/' + f)));
      }
    }
  } catch { /* no /input: nothing to do */ }
}
