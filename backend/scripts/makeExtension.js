#!/usr/bin/env node
// backend/scripts/makeExtension.js
// Interactive CLI scaffolding tool for Storra client extensions.
// Generates isolated backend hooks, frontend UI slot plugins, and registers them automatically.

const fs = require("fs");
const path = require("path");
const readline = require("readline");

// Determine project root directory (works from repo root or backend/)
const cwd = process.cwd();
const rootDir = fs.existsSync(path.join(cwd, "backend"))
  ? cwd
  : path.resolve(cwd, "..");

const backendDir = path.join(rootDir, "backend");
const frontendDir = path.join(rootDir, "frontend");

const toKebabCase = (str) =>
  str
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const toPascalCase = (str) =>
  str
    .split(/[-_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join("");

const toTitleCase = (str) =>
  str
    .split(/[-_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");

async function prompt(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  console.log("\n========================================================");
  console.log("   🚀 STORRA EXTENSION GENERATOR (Option 4 CLI)");
  console.log("   Zero-blast-radius client feature scaffolding");
  console.log("========================================================\n");

  let rawName = process.argv[2];
  if (!rawName) {
    rawName = await prompt("Enter extension slug name (e.g. b2b-gst-invoice): ");
  }

  if (!rawName) {
    console.error("❌ Error: Extension name is required.");
    process.exit(1);
  }

  const slug = toKebabCase(rawName);
  const pascalName = `${toPascalCase(slug)}Extension`;
  const displayName = toTitleCase(slug);

  const rawDescription = process.argv[3] || await prompt(`Enter short description [${displayName} bespoke client extension]: `);
  const description = rawDescription || `${displayName} bespoke client extension`;

  const backendExtDir = path.join(backendDir, "src", "extensions", slug);
  const frontendExtDir = path.join(frontendDir, "src", "extensions", slug);

  if (fs.existsSync(backendExtDir)) {
    console.error(`\n❌ Error: Extension directory already exists: ${backendExtDir}`);
    process.exit(1);
  }

  console.log(`\n📦 Scaffolding new client extension: [${slug}]`);
  console.log(`   - Backend target:  src/extensions/${slug}`);
  console.log(`   - Frontend target: src/extensions/${slug}\n`);

  // 1. Create Backend Extension Directory & Files
  fs.mkdirSync(backendExtDir, { recursive: true });

  // backend/src/extensions/<slug>/types.ts
  const backendTypesContent = `// backend/src/extensions/${slug}/types.ts
// Custom types and metadata schema for ${displayName}

export interface ${toPascalCase(slug)}Metadata {
  enabled: boolean;
  notes?: string;
  customData?: Record<string, any>;
}

export interface ${toPascalCase(slug)}Config {
  apiKey?: string;
  webhookUrl?: string;
}
`;
  fs.writeFileSync(path.join(backendExtDir, "types.ts"), backendTypesContent, "utf8");

  // backend/src/extensions/<slug>/index.ts
  const backendIndexContent = `// backend/src/extensions/${slug}/index.ts
// ${displayName}
// Self-contained extension module. Executes ONLY when '${slug}' is listed in ENABLED_EXTENSIONS.

import { StorraExtension } from "../../core/types";
import { hooks } from "../../core/hooks";
import logger from "../../utils/logger";
import { ${toPascalCase(slug)}Metadata } from "./types";

export const ${pascalName}: StorraExtension = {
  id: "${slug}",
  name: "${displayName}",
  version: "1.0.0",
  description: "${description}",

  init: async () => {
    logger.info(\`[${displayName}] Initializing extension...\`);

    // Hook: order:confirmed (Safe background execution with 8-second circuit breaker)
    hooks.on("order:confirmed", "${slug}", async ({ orderId, paymentMethod }) => {
      logger.info(\`[${displayName}] order:confirmed triggered for order #\${orderId} (\${paymentMethod})\`);
      // Add custom client integration logic here (ERP sync, WhatsApp message, third-party webhook)
      // Any error thrown here is caught and logged — the customer's checkout is never broken.
    });

    // Hook: checkout:validate (Server-side validation before order placement)
    hooks.on("checkout:validate", "${slug}", async ({ customMetadata }) => {
      const data = customMetadata?.["${slug}"] as ${toPascalCase(slug)}Metadata | undefined;
      if (data) {
        logger.info(\`[${displayName}] Validated client metadata on checkout\`);
      }
    });
  },
};

export default ${pascalName};
`;
  fs.writeFileSync(path.join(backendExtDir, "index.ts"), backendIndexContent, "utf8");

  // backend/src/extensions/<slug>/README.md (with 4-Gate Checklist)
  const readmeContent = `# ${displayName} (\`${slug}\`)

${description}

---

## 🚦 The 4-Gate Hosting & Blast-Radius Triage

Before deploying this extension for a client, check off the 4 triage gates:

- [ ] **Gate 1: Does it need a background cron / job running > 30 seconds?**
  * *If YES*: Shared web hosting will kill this process. Deploy this client on VPS or Docker.
  * *If NO*: Safe for shared hosting.
- [ ] **Gate 2: Does it parse files > 10MB (e.g. bulk catalog XML, high-res video)?**
  * *If YES*: Shared hosting RAM limit (512MB-1GB) will trigger Out-Of-Memory. Use a VPS.
  * *If NO*: Safe for shared hosting.
- [ ] **Gate 3: Does it require custom OS binaries (Puppeteer, FFmpeg, Redis, custom CLI)?**
  * *If YES*: cPanel shared hosting cannot execute non-standard binaries. Use a VPS.
  * *If NO*: Safe for shared hosting.
- [ ] **Gate 4: Does it alter the checkout data model?**
  * *Never modify Prisma/Mongoose \`Order\` schema directly!*
  * Store all custom client fields inside \`order.customMetadata["${slug}"]\` to maintain single-codebase compatibility.

---

## 🔌 How to Activate for a Client

In the target client's \`.env\` or cPanel environment configuration:

\`\`\`env
# Comma-separated list of active extensions for this specific client
ENABLED_EXTENSIONS="sample-custom-alerts,${slug}"
\`\`\`

If \`${slug}\` is NOT included in \`ENABLED_EXTENSIONS\`, this module is completely dormant with **zero execution overhead and zero blast radius**.
`;
  fs.writeFileSync(path.join(backendExtDir, "README.md"), readmeContent, "utf8");

  // 2. Create Frontend Extension Directory & Files
  fs.mkdirSync(frontendExtDir, { recursive: true });

  // frontend/src/extensions/<slug>/index.tsx
  const frontendIndexContent = `// frontend/src/extensions/${slug}/index.tsx
// Pluggable UI slot components for ${displayName}

import React, { useState } from "react";
import { ExtensionFrontendDefinition } from "../registry";
import { Sparkles, FileText } from "lucide-react";

/**
 * Custom Checkout Field Component for ${displayName}
 * Automatically injected into <Slot name="checkout:custom-fields" /> on CheckoutPage
 */
export const ${toPascalCase(slug)}CheckoutWidget: React.FC = () => {
  const [val, setVal] = useState("");

  return (
    <div className="my-4 p-4 rounded-2xl border border-indigo-100 bg-indigo-50/30 text-xs">
      <div className="flex items-center gap-2 mb-2 font-bold text-indigo-900">
        <Sparkles className="w-4 h-4 text-indigo-600" />
        <span>${displayName} Custom Information</span>
      </div>
      <input
        type="text"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder="Enter custom detail (e.g. GSTIN, PO number, or note)..."
        className="w-full px-3 py-2 text-xs rounded-xl border border-indigo-200 bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
      />
    </div>
  );
};

export const ${pascalName}Frontend: ExtensionFrontendDefinition = {
  id: "${slug}",
  name: "${displayName}",
  getSlots: () => ({
    "checkout:custom-fields": <${toPascalCase(slug)}CheckoutWidget />,
  }),
};

export default ${pascalName}Frontend;
`;
  fs.writeFileSync(path.join(frontendExtDir, "index.tsx"), frontendIndexContent, "utf8");

  // 3. Auto-Register in backend/src/core/extensionLoader.ts
  const loaderPath = path.join(backendDir, "src", "core", "extensionLoader.ts");
  if (fs.existsSync(loaderPath)) {
    let loaderContent = fs.readFileSync(loaderPath, "utf8");
    const importStatement = `import { ${pascalName} } from "../extensions/${slug}";\n`;

    if (!loaderContent.includes(importStatement)) {
      // Add import right after last import
      const lastImportIdx = loaderContent.lastIndexOf("import ");
      const nextLineIdx = loaderContent.indexOf("\n", lastImportIdx) + 1;
      loaderContent = loaderContent.slice(0, nextLineIdx) + importStatement + loaderContent.slice(nextLineIdx);

      // Add to AVAILABLE_EXTENSIONS map
      const targetMap = "const AVAILABLE_EXTENSIONS: Record<string, StorraExtension> = {";
      if (loaderContent.includes(targetMap)) {
        loaderContent = loaderContent.replace(
          targetMap,
          `${targetMap}\n  "${slug}": ${pascalName},`
        );
      }
      fs.writeFileSync(loaderPath, loaderContent, "utf8");
      console.log(`   ✅ Registered in backend/src/core/extensionLoader.ts`);
    }
  }

  // 4. Auto-Register in frontend/src/extensions/registry.tsx
  const registryPath = path.join(frontendDir, "src", "extensions", "registry.tsx");
  if (fs.existsSync(registryPath)) {
    let regContent = fs.readFileSync(registryPath, "utf8");
    const regImport = `import { ${pascalName}Frontend } from "./${slug}";\n`;

    if (!regContent.includes(regImport)) {
      const lastImportIdx = regContent.lastIndexOf("import ");
      const nextLineIdx = regContent.indexOf("\n", lastImportIdx) + 1;
      regContent = regContent.slice(0, nextLineIdx) + regImport + regContent.slice(nextLineIdx);

      // Append registration call at the bottom
      regContent += `\nregisterFrontendExtension(${pascalName}Frontend);\n`;
      fs.writeFileSync(registryPath, regContent, "utf8");
      console.log(`   ✅ Registered in frontend/src/extensions/registry.tsx`);
    }
  }

  console.log("\n🎉 Extension scaffolded successfully!");
  console.log("--------------------------------------------------------");
  console.log(`📁 Files Created:`);
  console.log(`   - backend/src/extensions/${slug}/index.ts`);
  console.log(`   - backend/src/extensions/${slug}/types.ts`);
  console.log(`   - backend/src/extensions/${slug}/README.md`);
  console.log(`   - frontend/src/extensions/${slug}/index.tsx`);
  console.log(`\n💡 To activate for a client store, add to .env:`);
  console.log(`   ENABLED_EXTENSIONS="${slug}"`);
  console.log(`   VITE_ENABLED_EXTENSIONS="${slug}"`);
  console.log("========================================================\n");
}

main().catch((err) => {
  console.error("Scaffolding failed:", err);
  process.exit(1);
});
