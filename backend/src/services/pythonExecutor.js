import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import AppError from '../utils/appError.js';
import sidecarExecutor from './sidecarExecutor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const MAX_OUTPUT_BYTES = 5 * 1024 * 1024;

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const SCRAPE_TIMEOUT_MS = positiveInt(process.env.SCRAPE_TIMEOUT_MS, 300000);
const INTELLIGENCE_TIMEOUT_MS = positiveInt(
  process.env.INTELLIGENCE_TIMEOUT_MS,
  60000,
);

// Interpreter resolution happens once per requirements mode. The former
// per-call `spawnSync('uv', ['--version'])` cold-start tax is gone.
function resolvePythonCommandUncached(requirementsPath) {
  const preferredCommand = process.env.CALIBER_PYTHON_BIN;
  if (preferredCommand) {
    return { command: preferredCommand, args: [] };
  }

  const localVenvPython = join(__dirname, '../../../.venv/bin/python');
  if (fs.existsSync(localVenvPython)) {
    return { command: localVenvPython, args: [] };
  }

  const uvCheck = spawnSync('uv', ['--version'], { stdio: 'ignore' });
  if (uvCheck.status === 0) {
    const args = ['run'];
    if (requirementsPath) {
      args.push('--with-requirements', requirementsPath);
    }
    return { command: 'uv', args };
  }

  console.warn(
    '`uv` was not found. Falling back to `python3`; make sure Python dependencies are installed.',
  );
  return { command: 'python3', args: [] };
}

const runtimeCache = new Map();

function resolvePythonCommand(requirementsPath) {
  const cacheKey = requirementsPath || '';
  if (!runtimeCache.has(cacheKey)) {
    runtimeCache.set(cacheKey, resolvePythonCommandUncached(requirementsPath));
  }
  return runtimeCache.get(cacheKey);
}

function parseBridgeError(stdout) {
  try {
    const parsed = JSON.parse(String(stdout || '').trim());
    if (parsed && typeof parsed.error === 'string') {
      return parsed;
    }
  } catch {
    // Not a bridge error payload.
  }
  return null;
}

function runPython(
  scriptPath,
  { args = [], stdin = null, requirementsPath = null, cwd = undefined, timeoutMs } = {},
) {
  return new Promise((resolve, reject) => {
    const runtime = resolvePythonCommand(requirementsPath);
    const commandArgs = [...runtime.args, scriptPath, ...args];
    const python = spawn(runtime.command, commandArgs, { cwd });

    let stdout = '';
    let stderr = '';
    let stdoutBytes = 0;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      python.kill('SIGKILL');
      console.error(`Python subprocess timed out after ${timeoutMs}ms: ${scriptPath}`);
      reject(new AppError('Python subprocess timed out', 504));
    }, timeoutMs);

    const fail = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    };

    python.stdout.on('data', data => {
      stdoutBytes += data.length;
      if (stdoutBytes > MAX_OUTPUT_BYTES) {
        python.kill('SIGKILL');
        fail(new AppError('Python subprocess output too large', 502));
        return;
      }
      stdout += data.toString();
    });

    python.stderr.on('data', data => {
      stderr += data.toString();
      if (stderr.length > MAX_OUTPUT_BYTES) {
        stderr = stderr.slice(-MAX_OUTPUT_BYTES);
      }
    });

    python.on('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (code !== 0) {
        const bridgeError = parseBridgeError(stdout);
        if (bridgeError) {
          console.error(
            `Python bridge error (${scriptPath}): ${bridgeError.error}`,
          );
          if (stderr.trim()) console.error(`Python stderr: ${stderr.slice(0, 4000)}`);
          const isValidation = bridgeError.kind === 'validation';
          return reject(
            new AppError(
              isValidation ? 'Invalid intelligence request' : 'Intelligence engine failed',
              isValidation ? 400 : 502,
            ),
          );
        }
        console.error(
          `Python script failed (${scriptPath}, exit ${code}): ${stderr.slice(0, 4000) || 'no stderr'}`,
        );
        return reject(new AppError('Python subprocess failed', 502));
      }

      try {
        resolve(JSON.parse(stdout.trim()));
      } catch (err) {
        console.error(
          `Failed to parse Python JSON output (${scriptPath}): ${err.message}`,
        );
        reject(new AppError('Python subprocess returned invalid output', 502));
      }
    });

    python.on('error', err => {
      console.error(`Failed to start Python (${runtime.command}): ${err.message}`);
      fail(new AppError('Python runtime unavailable', 502));
    });

    if (stdin !== null) {
      python.stdin.write(
        typeof stdin === 'string' ? stdin : JSON.stringify(stdin),
      );
    }
    python.stdin.end();
  });
}

class PythonExecutor {
  constructor() {
    this.scriptsDir = join(__dirname, '../../../'); // Root project folder
  }

  /**
   * Run LinkedIn scraper
   */
  async scrapeLinkedIn(keyword, location, maxPages = 1) {
    const jobs = await sidecarExecutor.scrapeLinkedIn(
      keyword,
      location,
      Math.trunc(maxPages) || 1,
    );
    if (!jobs) {
      throw new AppError(
        'LinkedIn scraper unavailable. Build the Rust sidecars first: cargo build --release (see README).',
        502,
      );
    }
    return jobs;
  }

  /**
   * Run Naukri scraper
   */
  async scrapeNaukri(keyword, location, maxPages = 1) {
    const scriptPath = join(this.scriptsDir, 'naukri.py');
    return runPython(scriptPath, {
      args: [keyword, location, String(Math.trunc(maxPages) || 1)],
      cwd: this.scriptsDir,
      timeoutMs: SCRAPE_TIMEOUT_MS,
    });
  }

  async runIntelligence(action, payload) {
    const scriptPath = join(this.scriptsDir, 'caliber_intelligence/bridge.py');
    const requirementsPath = join(
      this.scriptsDir,
      'caliber_intelligence/requirements.txt',
    );

    return runPython(scriptPath, {
      args: [action],
      stdin: payload,
      requirementsPath,
      cwd: this.scriptsDir,
      timeoutMs: INTELLIGENCE_TIMEOUT_MS,
    });
  }
}

export default new PythonExecutor();
