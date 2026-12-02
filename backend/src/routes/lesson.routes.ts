import { Router, Response } from 'express';
import { TeacherExplanationRequestSchema } from '@coach/shared';
import { CurriculumRepository } from '../db/repositories/curriculum.repository';
import { TeacherAgent } from '../agents/teacher.agent';
import { YouTubeService } from '../services/youtube.service';
import { AuthenticatedRequest, authMiddleware } from '../middleware/auth.middleware';

const router = Router();

// Search curated YouTube tutorial videos for a concept (no API key needed)
router.get('/youtube/search', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const query = String(req.query.q || '').trim();
    if (!query) {
      return res.status(400).json({ error: 'Query parameter q is required' });
    }
    const videos = await YouTubeService.searchVideos(query, 3);
    return res.json({ videos });
  } catch (error) {
    next(error);
  }
});

// Get lesson details & learner progress
router.get('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const lesson = await CurriculumRepository.getLessonById(req.params.id);
    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });
    const progress = await CurriculumRepository.getLessonProgress(req.user?.id || 'learner-dev', req.params.id);
    return res.json({ lesson, progress });
  } catch (error) {
    next(error);
  }
});

// Teach concept with Teacher Agent
router.post('/:id/teach', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const userId = req.user?.id || 'learner-dev';
    const { goalId, conceptName, style, timeSpentSeconds } = req.body;

    if (!goalId || !conceptName) {
      return res.status(400).json({ error: 'goalId and conceptName are required' });
    }

    const explanation = await TeacherAgent.teachConcept({
      goalId,
      lessonId: req.params.id,
      conceptName,
      style,
      userId,
      timeSpentSeconds
    });

    return res.json(explanation);
  } catch (error) {
    next(error);
  }
});

// Generate interactive AI video lecture storyboard
router.post('/:id/video-storyboard', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const userId = req.user?.id || 'learner-dev';
    const { conceptName } = req.body;
    if (!conceptName) {
      return res.status(400).json({ error: 'conceptName is required' });
    }

    const storyboard = await TeacherAgent.generateVideoStoryboard({
      lessonId: req.params.id,
      conceptName,
      userId
    });

    return res.json(storyboard);
  } catch (error) {
    next(error);
  }
});

// Record lesson progress
router.post('/:id/progress', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const userId = req.user?.id || 'learner-dev';
    const { status, timeSpentSeconds } = req.body;

    const result = await CurriculumRepository.updateLessonProgress(
      userId,
      req.params.id,
      status || 'in_progress',
      timeSpentSeconds || 60
    );

    return res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
