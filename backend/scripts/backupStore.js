#!/usr/bin/env node

const backup = require("../src/services/storeBackup.cjs");

if (require.main === module) {
  backup.main();
}

module.exports = backup;
