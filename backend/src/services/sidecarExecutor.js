import { spawn } from 'child_process';
import fs from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import AppError from '../utils/appError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = join(__dirname, '../../../');

const MAX_OUTPUT_BYTES = 5 * 1024 * 1024;
const resolvedCache = new Map();

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const SCRAPE_TIMEOUT_MS = positiveInt(process.env.SCRAPE_TIMEOUT_MS, 300000);
const INTELLIGENCE_TIMEOUT_MS = positiveInt(
  process.env.INTELLIGENCE_TIMEOUT_MS,
  60000,
);

// Resolve a Rust sidecar binary once: CALIBER_SIDECAR_DIR, then the
// workspace release build, then the debug build. Missing binaries mean
// "use the legacy implementation" during the staged Rust migration.
function resolveSidecar(name) {
  if (resolvedCache.has(name)) {
    return resolvedCache.get(name);
  }

  const candidates = [];
  if (process.env.CALIBER_SIDECAR_DIR) {
    candidates.push(join(process.env.CALIBER_SIDECAR_DIR, name));
  }
  candidates.push(join(repoRoot, 'crates/target/release', name));
  candidates.push(join(repoRoot, 'crates/target/debug', name));

  const found = candidates.find(candidate => {
    try {
      return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
    } catch {
      return false;
    }
  });

  const resolved = found || null;
  resolvedCache.set(name, resolved);
  return resolved;
}

function runSidecarBinary(binaryPath, payload, timeoutMs) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(binaryPath, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      console.error(`Sidecar timed out after ${timeoutMs}ms: ${binaryPath}`);
      reject(new AppError('Sidecar subprocess timed out', 504));
    }, timeoutMs);

    const fail = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    };

    child.stdout.on('data', data => {
      stdout += data.toString();
      if (stdout.length > MAX_OUTPUT_BYTES) {
        child.kill('SIGKILL');
        fail(new AppError('Sidecar output too large', 502));
      }
    });

    child.stderr.on('data', data => {
      stderr += data.toString();
      if (stderr.length > MAX_OUTPUT_BYTES) {
        stderr = stderr.slice(-MAX_OUTPUT_BYTES);
      }
    });

    child.on('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        console.error(
          `Sidecar failed (${binaryPath}, exit ${code}): ${stderr.slice(0, 4000) || 'no stderr'}`,
        );
        let kind = null;
        try {
          kind = JSON.parse(stdout.trim())?.kind || null;
        } catch {
          kind = null;
        }
        return reject(
          new AppError(
            kind === 'validation' ? 'Invalid request' : 'Sidecar subprocess failed',
            kind === 'validation' ? 400 : 502,
          ),
        );
      }
      try {
        resolvePromise(JSON.parse(stdout.trim()));
      } catch (err) {
        console.error(`Sidecar returned invalid JSON (${binaryPath}): ${err.message}`);
        reject(new AppError('Sidecar returned invalid output', 502));
      }
    });

    child.on('error', err => {
      console.error(`Failed to start sidecar (${binaryPath}): ${err.message}`);
      fail(new AppError('Sidecar runtime unavailable', 502));
    });

    child.stdin.end(JSON.stringify(payload));
  });
}

async function runPreferred(name, payload, timeoutMs) {
  const binaryPath = resolveSidecar(name);
  if (!binaryPath) {
    return null;
  }
  return runSidecarBinary(binaryPath, payload, timeoutMs);
}

class SidecarExecutor {
  // Returns normalized camelCase jobs, or null to use the JS fallback.
  async normalizeJobs(jobs, source, nowIso) {
    if (process.env.CALIBER_NORMALIZE === 'js') return null;
    try {
      const result = await runPreferred(
        'caliber-normalize',
        { source, now: nowIso, jobs },
        INTELLIGENCE_TIMEOUT_MS,
      );
      return Array.isArray(result) && result.length === jobs.length ? result : null;
    } catch (error) {
      console.error('Rust normalize failed, falling back to JS:', error.message);
      return null;
    }
  }

  // Recommendation engine (Rust sidecar required; the Python engine was
  // retired after golden parity. Build with: cargo build --release).
  async recommend(payload) {
    const result = await runPreferred(
      'caliber-engine',
      payload,
      INTELLIGENCE_TIMEOUT_MS,
    );
    if (!result || !Array.isArray(result.recommendations)) {
      throw new AppError(
        'Recommendation engine unavailable. Build the Rust sidecars first: cargo build --release (see README).',
        502,
      );
    }
    return result;
  }

  // Returns parsed resume text output, or null for the Python path.
  async analyzeResumeText(text) {
    if (process.env.CALIBER_RESUME_ENGINE === 'python') return null;
    try {
      return await runPreferred(
        'caliber-resume',
        { text },
        INTELLIGENCE_TIMEOUT_MS,
      );
    } catch (error) {
      console.error('Rust resume failed, falling back to Python:', error.message);
      return null;
    }
  }

  // LinkedIn scrape via Rust when built; null means use linkedin.py.
  async scrapeLinkedIn(keyword, location, maxPages) {
    if (process.env.CALIBER_SCRAPE_LINKEDIN === 'python') return null;
    const binaryPath = resolveSidecar('caliber-scrape-linkedin');
    if (!binaryPath) return null;
    return runSidecarBinary(
      binaryPath,
      { keyword, location, max_pages: maxPages },
      SCRAPE_TIMEOUT_MS,
    );
  }
}

export default new SidecarExecutor();
