import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let hasLoggedPythonFallback = false;

function resolvePythonCommand(requirementsPath) {
  const preferredCommand = process.env.CALIBER_PYTHON_BIN;
  if (preferredCommand) {
    return {
      command: preferredCommand,
      args: [],
    };
  }

  const localVenvPython = join(__dirname, '../../../.venv/bin/python');
  if (fs.existsSync(localVenvPython)) {
    return {
      command: localVenvPython,
      args: [],
    };
  }

  const uvCheck = spawnSync('uv', ['--version'], { stdio: 'ignore' });
  if (uvCheck.status === 0) {
    const args = ['run'];
    if (requirementsPath) {
      args.push('--with-requirements', requirementsPath);
    }
    return { command: 'uv', args };
  }

  if (!hasLoggedPythonFallback) {
    console.warn(
      '⚠️ `uv` was not found. Falling back to `python3`; make sure Python dependencies are installed.',
    );
    hasLoggedPythonFallback = true;
  }

  return {
    command: 'python3',
    args: [],
  };
}

function runPython(
  scriptPath,
  { args = [], stdin = null, requirementsPath = null, cwd = undefined } = {},
) {
  return new Promise((resolve, reject) => {
    const runtime = resolvePythonCommand(requirementsPath);
    const commandArgs = [...runtime.args, scriptPath, ...args];
    const python = spawn(runtime.command, commandArgs, { cwd });

    let stdout = '';
    let stderr = '';

    python.stdout.on('data', data => {
      stdout += data.toString();
    });

    python.stderr.on('data', data => {
      stderr += data.toString();
      console.error(`🐍 Python stderr: ${data}`);
    });

    python.on('close', code => {
      if (code !== 0) {
        return reject(
          new Error(
            `Python script failed with exit code ${code}\n${
              stderr || 'No stderr'
            }`,
          ),
        );
      }

      try {
        const parsed = JSON.parse(stdout.trim());
        resolve(parsed);
      } catch (err) {
        reject(
          new Error(
            `Failed to parse Python JSON output:\n${err.message}\nOUTPUT:\n${stdout}`,
          ),
        );
      }
    });

    python.on('error', err => {
      reject(
        new Error(
          `Failed to start Python process using ${runtime.command}: ${err.message}`,
        ),
      );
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
    const scriptPath = join(this.scriptsDir, 'linkedin.py');
    console.log(`🚀 Running LinkedIn scraper using uv…`);

    return runPython(scriptPath, {
      args: [keyword, location, maxPages.toString()],
      cwd: this.scriptsDir,
    });
  }

  /**
   * Run Naukri scraper
   */
  async scrapeNaukri(keyword, location) {
    const scriptPath = join(this.scriptsDir, 'naukri.py');
    console.log(`🚀 Running Naukri scraper using uv…`);

    return runPython(scriptPath, {
      args: [keyword, location],
      cwd: this.scriptsDir,
    });
  }

  async runIntelligence(action, payload) {
    const scriptPath = join(this.scriptsDir, 'caliber_intelligence/bridge.py');
    const requirementsPath = join(
      this.scriptsDir,
      'caliber_intelligence/requirements.txt',
    );

    console.log(`🧠 Running intelligence action: ${action}`);

    return runPython(scriptPath, {
      args: [action],
      stdin: payload,
      requirementsPath,
      cwd: this.scriptsDir,
    });
  }
}

export default new PythonExecutor();
