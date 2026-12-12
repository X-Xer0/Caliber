import pythonExecutor from './pythonExecutor.js';

class IntelligenceService {
  async analyzeResume({ userId = 'local', filePath }) {
    return pythonExecutor.runIntelligence('analyze_resume', {
      user_id: userId,
      file_path: filePath,
    });
  }

  async recommend({ userProfile, jobs, topK = 20 }) {
    return pythonExecutor.runIntelligence('recommend', {
      user_profile: userProfile,
      jobs,
      top_k: topK,
    });
  }
}

export default new IntelligenceService();
