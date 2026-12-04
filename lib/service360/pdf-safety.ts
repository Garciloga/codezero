// Conservative PDF screening: reject files that declare active content. This is not an antivirus;
// it blocks the PDF features commonly used to run code or smuggle other files.
const ACTIVE_NAMES = ["/javascript", "/js", "/launch", "/embeddedfile", "/embeddedfiles", "/richmedia", "/xfa", "/submitform", "/importdata", "/gotoe"];

function decodeNames(text: string) {
  // PDF names may hide characters as #xx (e.g. /J#61vaScript).
  return text.replace(/#([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

export function pdfHasActiveContent(binary: Uint8Array): boolean {
  const text = decodeNames(Buffer.from(binary).toString("latin1")).toLowerCase();
  return ACTIVE_NAMES.some((name) => {
    let index = text.indexOf(name);
    while (index >= 0) {
      const next = text.charCodeAt(index + name.length);
      // A PDF name ends at whitespace or a delimiter; "/JSON" must not match "/JS".
      if (Number.isNaN(next) || !/[a-z0-9_.-]/.test(String.fromCharCode(next))) return true;
      index = text.indexOf(name, index + 1);
    }
    return false;
  });
}
