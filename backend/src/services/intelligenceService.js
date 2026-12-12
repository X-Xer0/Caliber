import pythonExecutor from './pythonExecutor.js';
import sidecarExecutor from './sidecarExecutor.js';

class IntelligenceService {
  async analyzeResume({ userId = 'local', filePath }) {
    return pythonExecutor.runIntelligence('analyze_resume', {
      user_id: userId,
      file_path: filePath,
    });
  }

  async recommend({ userProfile, jobs, topK = 20 }) {
    const payload = {
      user_profile: userProfile,
      jobs,
      top_k: topK,
      // Frozen clock for the Rust engine; the Python bridge ignores it.
      now: new Date().toISOString(),
    };

    return sidecarExecutor.recommend(payload);
  }
}

export default new IntelligenceService();
