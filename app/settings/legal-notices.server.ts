import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function installedNotices(directory: string) {
  try {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
      entry.isFile() && /^(licen[cs]e|ofl|notice)(\.(txt|md))?$/i.test(entry.name)
        ? [{ file: entry.name, text: readFileSync(join(directory, entry.name), "utf8") }]
        : []);
  } catch {
    return [];
  }
}

// The 2.0.4 package puts attribution in dist/qrcode.js and links to the MIT terms.
const qrNotice = "MIT License\n\nCopyright (c) 2009 Kazuhiko Arase\nThe word 'QR Code' is registered trademark of DENSO WAVE INCORPORATED\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n";

export function packageNotices(name: string, version: string, license: string) {
  const notices = installedNotices(join(process.cwd(), "node_modules", name));
  if (!notices.length && name === "qrcode-generator" && version === "2.0.4" && license === "MIT") {
    notices.push({ file: "MIT notice", text: qrNotice });
  }
  return notices;
}
