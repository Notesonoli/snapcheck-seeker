const fs = require('fs');
const path = require('path');

const nodeModulesDir = path.join(__dirname, '..', 'node_modules');

function patchGradleFiles(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (entry.name.startsWith('@')) {
      patchGradleFiles(full);
      continue;
    }
    const gradleFile = path.join(full, 'android', 'build.gradle');
    if (fs.existsSync(gradleFile)) {
      const content = fs.readFileSync(gradleFile, 'utf8');
      if (content.includes("proguard-android.txt")) {
        const updated = content.replace(/proguard-android\.txt/g, 'proguard-android-optimize.txt');
        fs.writeFileSync(gradleFile, updated, 'utf8');
        console.log(`[patch-android-proguard] Patched ${path.relative(nodeModulesDir, gradleFile)}`);
      }
    }
  }
}

patchGradleFiles(nodeModulesDir);
