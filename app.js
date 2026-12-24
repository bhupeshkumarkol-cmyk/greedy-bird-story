// Lightweight pure JavaScript ZIP builder (No external dependency required)
class MiniZip {
  constructor() {
    this.files = [];
  }

  addFile(filename, textContent) {
    const encoder = new TextEncoder();
    const data = encoder.encode(textContent);
    this.files.push({ filename, data });
  }

  // Calculate IEEE 802.3 CRC32
  static crc32(data) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < data.length; i++) {
      let byte = data[i];
      crc ^= byte;
      for (let j = 0; j < 8; j++) {
        if (crc & 1) {
          crc = (crc >>> 1) ^ 0xEDB88320;
        } else {
          crc = crc >>> 1;
        }
      }
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  generateBlob() {
    const localHeaders = [];
    const centralDirectories = [];
    let offset = 0;

    const encoder = new TextEncoder();

    this.files.forEach(file => {
      const fileNameBytes = encoder.encode(file.filename);
      const fileData = file.data;
      const crc = MiniZip.crc32(fileData);
      const size = fileData.length;

      // Local Header
      const lh = new Uint8Array(30 + fileNameBytes.length);
      const lhView = new DataView(lh.buffer);
      
      lhView.setUint32(0, 0x04034b50, true); // Local header signature
      lhView.setUint16(4, 20, true);         // Version needed
      lhView.setUint16(6, 0, true);          // General flag
      lhView.setUint16(8, 0, true);          // Compression method (0 = Store)
      lhView.setUint16(10, 0, true);         // Mod time
      lhView.setUint16(12, 0, true);         // Mod date
      lhView.setUint32(14, crc, true);       // CRC32
      lhView.setUint32(18, size, true);      // Compressed size
      lhView.setUint32(22, size, true);      // Uncompressed size
      lhView.setUint16(26, fileNameBytes.length, true);
      lhView.setUint16(28, 0, true);         // Extra field length
      lh.set(fileNameBytes, 30);

      localHeaders.push(lh);
      localHeaders.push(fileData);

      // Central Directory Header
      const cd = new Uint8Array(46 + fileNameBytes.length);
      const cdView = new DataView(cd.buffer);

      cdView.setUint32(0, 0x02014b50, true); // Central dir signature
      cdView.setUint16(4, 20, true);         // Version made by
      cdView.setUint16(6, 20, true);         // Version needed
      cdView.setUint16(8, 0, true);          // General flag
      cdView.setUint16(10, 0, true);         // Compression method
      cdView.setUint16(12, 0, true);         // Mod time
      cdView.setUint16(14, 0, true);         // Mod date
      cdView.setUint32(16, crc, true);       // CRC32
      cdView.setUint32(20, size, true);      // Compressed size
      cdView.setUint32(24, size, true);      // Uncompressed size
      cdView.setUint16(28, fileNameBytes.length, true);
      cdView.setUint16(30, 0, true);         // Extra field length
      cdView.setUint16(32, 0, true);         // File comment length
      cdView.setUint16(34, 0, true);         // Disk start
      cdView.setUint16(36, 0, true);         // Internal attributes
      cdView.setUint32(38, 0, true);         // External attributes
      cdView.setUint32(42, offset, true);       // Offset of local header
      cd.set(fileNameBytes, 46);

      centralDirectories.push(cd);

      offset += lh.length + size;
    });

    const centralDirOffset = offset;
    let centralDirSize = 0;
    centralDirectories.forEach(cd => centralDirSize += cd.length);

    // End of Central Directory Record (EOCD)
    const eocd = new Uint8Array(22);
    const eocdView = new DataView(eocd.buffer);

    eocdView.setUint32(0, 0x06054b50, true); // EOCD signature
    eocdView.setUint16(4, 0, true);          // Disk number
    eocdView.setUint16(6, 0, true);          // Disk start
    eocdView.setUint16(8, this.files.length, true); // Records on disk
    eocdView.setUint16(10, this.files.length, true); // Total records
    eocdView.setUint32(12, centralDirSize, true);     // Size of central dir
    eocdView.setUint32(16, centralDirOffset, true);   // Offset of central dir
    eocdView.setUint16(20, 0, true);         // Comment length

    const blobParts = [...localHeaders, ...centralDirectories, eocd];
    return new Blob(blobParts, { type: 'application/zip' });
  }
}

// Project files source dictionary
const projectFiles = {
  'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Apex Studio — Netlify Hosted Site</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header>
    <h1>Welcome to Apex Studio</h1>
    <p>Hosted smoothly on Netlify platform</p>
  </header>
  <script src="app.js"></script>
</body>
</html>`,

  'style.css': `body {
  font-family: system-ui, sans-serif;
  background-color: #0b1020;
  color: #f1f5f9;
  text-align: center;
  padding: 50px 20px;
}
h1 { color: #6366f1; }`,

  'netlify.toml': `[build]
  publish = "."

[[headers]]
  for = "/*"
  [headers.values]
    X-Frame-Options = "DENY"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200`,

  '_redirects': `/*   /index.html   200`,

  'README.md': `# Apex Studio Netlify Starter

This website is ready to deploy on Netlify.

## How to Deploy on Netlify

1. Log in to [Netlify App](https://app.netlify.com).
2. Click **Add new site** -> **Deploy manually**.
3. Drag & drop this project folder or upload the contents.
4. Your website is live with automatic SSL & custom domain support!`
};

// UI Handling: Tab preview
const codeDisplay = document.getElementById('codeDisplay');
const tabs = document.querySelectorAll('.tab-btn');

function showFileContent(fileName) {
  if (projectFiles[fileName]) {
    codeDisplay.textContent = projectFiles[fileName];
  }
}

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const fileKey = tab.dataset.tab === 'html' ? 'index.html' :
                    tab.dataset.tab === 'css' ? 'style.css' :
                    tab.dataset.tab === 'toml' ? 'netlify.toml' : 'README.md';
    showFileContent(fileKey);
  });
});

// Initial tab content
showFileContent('index.html');

// Download ZIP functionality
function downloadProjectZip() {
  const zip = new MiniZip();
  zip.addFile('index.html', projectFiles['index.html']);
  zip.addFile('style.css', projectFiles['style.css']);
  zip.addFile('netlify.toml', projectFiles['netlify.toml']);
  zip.addFile('_redirects', projectFiles['_redirects']);
  zip.addFile('README.md', projectFiles['README.md']);

  const blob = zip.generateBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'netlify-website-bundle.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

document.getElementById('downloadZipBtn').addEventListener('click', downloadProjectZip);
document.getElementById('quickDownloadBtn').addEventListener('click', downloadProjectZip);
