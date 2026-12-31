#!/usr/bin/env node
'use strict'
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
const result = spawnSync(python, [path.join(__dirname, 'build.py'), ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, NODE: process.execPath, PYTHONUTF8: '1' },
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
