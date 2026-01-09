import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { QuestionType } from '@prisma/client';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { submitAttemptSchema } from '../validators/quiz.validator';
import { emailService } from '../services/email.service';
import { pushService } from '../services/push-notification.service';
import { webhookService } from '../services/webhook.service';
import { mattermostService } from '../services/mattermost.service';

const router = Router();

// POST /api/attempts/start/:quizId - Start a quiz attempt
router.post(
  '/start/:quizId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { quizId } = req.params;
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // GUEST and ASSISTANT users cannot start quiz attempts
      // GUEST: read-only access
      // ASSISTANT: manages content, doesn't take quizzes
      if (userRole === 'GUEST') {
        throw new AppError(403, 'Guest users cannot take quizzes. Please upgrade your account.');
      }
      if (userRole === 'ASSISTANT') {
        throw new AppError(403, 'Assistants manage quizzes but cannot take them.');
      }

      // Helper to extract safe answer data
      const getPublicQuestionData = (q: any, options: any) => {
        let answer: any = {};
        try {
          // For random questions q might satisfy different interface, so handle safely
          const ans = q.answer || (q.answerJson ? JSON.parse(q.answerJson) : {});

          if (q.type === 'MATCHING') {
            answer.matchOptions = ans.matchOptions || ans.rightOptions;
          } else if (q.type === 'HOTSPOT') {
            answer.imageUrl = ans.imageUrl;
            answer.hotspots = ans.hotspots;
          } else if (q.type === 'CODE_EXECUTION') {
            answer.language = ans.language;
            answer.initialCode = ans.initialCode;
          } else if (q.type === 'CALCULATION') {
            answer.unit = ans.unit;
          }
        } catch (e) {
          // ignore parse error
        }

        return {
          id: q.id,
          originalId: q.originalId || q.id,
          type: q.type,
          prompt: q.prompt,
          options,
          points: q.points,
          answer, // Send safe subset
        };
      };

      const quiz = await prisma.quiz.findUnique({
        where: { id: quizId },
        include: {
          module: {
            include: {
              course: {
                include: {
                  enrollments: true,
                },
              },
            },
          },
          questions: {
            orderBy: { order: 'asc' },
          },
          questionBank: {
            include: {
              questions: true,
            },
          },
        },
      });

      if (!quiz) {
        throw new AppError(404, 'Quiz not found');
      }

      // Check enrollment
      const isEnrolled = quiz.module.course.enrollments.some(e => e.userId === userId);
      if (!isEnrolled) {
        throw new AppError(403, 'Not enrolled in this course');
      }

      // SEB validation - check User-Agent for SEB signature
      if (quiz.sebRequired) {
        const userAgent = req.headers['user-agent'] || '';
        const isSEB = userAgent.includes('SEB') || userAgent.includes('Safe Exam Browser');

        // Also accept custom header from web frontend for testing
        const sebHeader = req.headers['x-safe-exam-browser'];

        if (!isSEB && sebHeader !== '1') {
          throw new AppError(403, 'Safe Exam Browser required. Please use the SEB config to access this quiz.');
        }
      }

      // Check for existing incomplete attempt
      const existingAttempt = await prisma.attempt.findFirst({
        where: {
          quizId,
          userId,
          submittedAt: null,
        },
        include: {
          attemptQuestions: {
            orderBy: { order: 'asc' },
          },
        },
      });

      if (existingAttempt) {
        // Return existing attempt with questions
        let questions;

        if (existingAttempt.attemptQuestions.length > 0) {
          // Random quiz - use materialized questions
          questions = existingAttempt.attemptQuestions.map(aq => {
            const snapshot = JSON.parse(aq.questionSnapshotJson);
            // Construct a mock question object to reuse helper
            const mockQ = {
              id: aq.id, // Use attemptQuestion id
              originalId: aq.bankQuestionId,
              type: snapshot.type,
              prompt: snapshot.prompt,
              points: snapshot.points,
              answer: snapshot.answer, // Snapshot has full answer
            };
            return getPublicQuestionData(mockQ, snapshot.options);
          });
        } else {
          // Fixed quiz
          questions = quiz.questions.map(q => {
            const options = q.optionsJson ? JSON.parse(q.optionsJson) : null;
            return getPublicQuestionData(q, options);
          });
        }

        return res.json({
          attempt: existingAttempt,
          quiz: {
            id: quiz.id,
            title: quiz.title,
            durationMinutes: quiz.durationMinutes,
            examModeEnabled: quiz.examModeEnabled,
            allowedDomains: quiz.allowedDomainsJson ? JSON.parse(quiz.allowedDomainsJson) : null,
            // Proctoring settings
            proctoringEnabled: quiz.proctoringEnabled,
            webcamRequired: quiz.webcamRequired,
            screenShareRequired: quiz.screenShareRequired,
            identityVerification: quiz.identityVerification,
            recordingRequired: quiz.recordingRequired,
            faceDetectionRequired: quiz.faceDetectionRequired,
          },
          questions,
        });
      }

      // Create new attempt
      const attempt = await prisma.attempt.create({
        data: {
          quizId,
          userId,
        },
      });

      let questions;

      // Check if using question bank for random questions
      if (quiz.useQuestionBank && quiz.questionBankId && quiz.randomQuestionCount) {
        // Get random questions from bank
        let bankQuestions = quiz.questionBank?.questions || [];

        // Apply filters if any
        if (quiz.randomFiltersJson) {
          const filters = JSON.parse(quiz.randomFiltersJson);
          if (filters.types?.length > 0) {
            bankQuestions = bankQuestions.filter(q => filters.types.includes(q.type));
          }
          if (filters.difficulties?.length > 0) {
            bankQuestions = bankQuestions.filter(q => filters.difficulties.includes(q.difficulty));
          }
          if (filters.categoryId) {
            bankQuestions = bankQuestions.filter(q => q.categoryId === filters.categoryId);
          }
        }

        // Shuffle and select
        const shuffled = [...bankQuestions].sort(() => Math.random() - 0.5);
        const selected = shuffled.slice(0, quiz.randomQuestionCount);

        // Materialize questions into attempt
        const attemptQuestions = await Promise.all(
          selected.map(async (q, idx) => {
            let options = q.optionsJson ? JSON.parse(q.optionsJson) : null;

            // Shuffle options if enabled
            if (quiz.shuffleOptions && Array.isArray(options) && q.type !== 'MATCHING') {
              const shuffledOptions = [...options].sort(() => Math.random() - 0.5);
              // Update answer indices for shuffled options
              const answer = JSON.parse(q.answerJson);
              if (typeof answer === 'number') {
                const originalOption = options[answer];
                const newIndex = shuffledOptions.indexOf(originalOption);
                options = shuffledOptions;
                q.answerJson = JSON.stringify(newIndex);
              }
            }

            const snapshot = {
              type: q.type,
              prompt: q.prompt,
              options,
              answer: JSON.parse(q.answerJson),
              points: q.points,
            };

            return prisma.attemptQuestion.create({
              data: {
                attemptId: attempt.id,
                bankQuestionId: q.id,
                questionSnapshotJson: JSON.stringify(snapshot),
                order: idx,
              },
            });
          })
        );

        questions = attemptQuestions.map(aq => {
          const snapshot = JSON.parse(aq.questionSnapshotJson);
          const mockQ = {
            id: aq.id,
            originalId: aq.bankQuestionId,
            type: snapshot.type,
            prompt: snapshot.prompt,
            points: snapshot.points,
            answer: snapshot.answer,
          };
          return getPublicQuestionData(mockQ, snapshot.options);
        });
      } else {
        // Fixed quiz questions
        let quizQuestions = [...quiz.questions];

        // Shuffle questions if enabled
        if (quiz.shuffleQuestions) {
          quizQuestions = quizQuestions.sort(() => Math.random() - 0.5);
        }




        questions = quizQuestions.map(q => {
          let options = q.optionsJson ? JSON.parse(q.optionsJson) : null;

          // Shuffle options if enabled (for display only, answer checking handles this)
          if (quiz.shuffleOptions && Array.isArray(options) && q.type !== 'MATCHING') {
            options = [...options].sort(() => Math.random() - 0.5);
          }

          return getPublicQuestionData(q, options);
        });
      }

      await logAudit('QUIZ_ATTEMPT_STARTED', userId, { quizId, attemptId: attempt.id });

      res.status(201).json({
        attempt,
        quiz: {
          id: quiz.id,
          title: quiz.title,
          durationMinutes: quiz.durationMinutes,
          examModeEnabled: quiz.examModeEnabled,
          allowedDomains: quiz.allowedDomainsJson ? JSON.parse(quiz.allowedDomainsJson) : null,
          // Proctoring settings
          proctoringEnabled: quiz.proctoringEnabled,
          webcamRequired: quiz.webcamRequired,
          screenShareRequired: quiz.screenShareRequired,
          identityVerification: quiz.identityVerification,
          recordingRequired: quiz.recordingRequired,
          faceDetectionRequired: quiz.faceDetectionRequired,
        },
        questions,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/attempts/:id/submit - Submit quiz attempt
router.post(
  '/:id/submit',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const data = submitAttemptSchema.parse(req.body);
      const userId = req.user!.userId;
      const userRole = req.user!.role;

      // GUEST and ASSISTANT users cannot submit quiz attempts
      if (userRole === 'GUEST') {
        throw new AppError(403, 'Guest users cannot submit quizzes. Please upgrade your account.');
      }
      if (userRole === 'ASSISTANT') {
        throw new AppError(403, 'Assistants manage quizzes but cannot submit them.');
      }

      const attempt = await prisma.attempt.findUnique({
        where: { id },
        include: {
          user: { select: { name: true, email: true } },
          quiz: {
            include: {
              questions: true,
              module: { include: { course: { select: { title: true } } } },
            },
          },
        },
      });

      if (!attempt) {
        throw new AppError(404, 'Attempt not found');
      }

      if (attempt.userId !== userId) {
        throw new AppError(403, 'Not your attempt');
      }

      if (attempt.submittedAt) {
        throw new AppError(400, 'Attempt already submitted');
      }

      // Calculate duration
      const durationSeconds = Math.floor((Date.now() - attempt.startedAt.getTime()) / 1000);

      // Grade answers
      let totalScore = 0;
      const answerRecords: {
        attemptId: string;
        questionId: string;
        answerJson: string | null;
        scoreAwarded: number;
      }[] = [];

      for (const question of attempt.quiz.questions) {
        const submittedAnswer = data.answers.find(a => a.questionId === question.id);
        const correctAnswer = JSON.parse(question.answerJson);
        let scoreAwarded = 0;

        if (submittedAnswer && submittedAnswer.answer !== null) {
          const userAnswer = submittedAnswer.answer;

          switch (question.type) {
            case 'SINGLE_CHOICE':
            case 'FILL_BLANK':
              if (String(userAnswer).toLowerCase().trim() === String(correctAnswer).toLowerCase().trim()) {
                scoreAwarded = question.points;
              }
              break;

            case 'MULTI_CHOICE':
              if (Array.isArray(userAnswer) && Array.isArray(correctAnswer)) {
                const sortedUser = [...userAnswer].sort();
                const sortedCorrect = [...correctAnswer].sort();
                if (JSON.stringify(sortedUser) === JSON.stringify(sortedCorrect)) {
                  scoreAwarded = question.points;
                }
              }
              break;

            case 'TRUE_FALSE':
              if (userAnswer === correctAnswer) {
                scoreAwarded = question.points;
              }
              break;

            case 'SHORT_ANSWER':
              // Short answer requires manual grading, give 0 for now
              scoreAwarded = 0;
              break;

            case 'MATCHING':
              // correctAnswer format: { "A": "1", "B": "2", "C": "3" }
              // userAnswer format: { "A": "1", "B": "2", "C": "3" }
              if (typeof userAnswer === 'object' && typeof correctAnswer === 'object') {
                const correctPairs = Object.keys(correctAnswer).length;
                let matchedPairs = 0;
                for (const key of Object.keys(correctAnswer)) {
                  if (userAnswer[key] === correctAnswer[key]) {
                    matchedPairs++;
                  }
                }
                // Partial scoring: proportional to correct matches
                scoreAwarded = Math.round((matchedPairs / correctPairs) * question.points * 100) / 100;
              }
              break;

            case 'ORDERING':
              // correctAnswer format: ["A", "B", "C", "D"] (correct order)
              // userAnswer format: ["A", "B", "C", "D"] (user's order)
              if (Array.isArray(userAnswer) && Array.isArray(correctAnswer)) {
                if (JSON.stringify(userAnswer) === JSON.stringify(correctAnswer)) {
                  scoreAwarded = question.points;
                } else {
                  // Partial scoring based on correct positions
                  let correctPositions = 0;
                  for (let i = 0; i < correctAnswer.length; i++) {
                    if (userAnswer[i] === correctAnswer[i]) {
                      correctPositions++;
                    }
                  }
                  scoreAwarded = Math.round((correctPositions / correctAnswer.length) * question.points * 100) / 100;
                }
              }
              break;

            case 'LONG_ANSWER':
              // Long answer requires manual grading, give 0 for now
              // Admin/Instructor can manually grade later via PATCH endpoint
              scoreAwarded = 0;
              break;

            case QuestionType.FILE_UPLOAD:
              // File upload requires manual grading
              // Check if files were uploaded (stored in answerJson)
              if (userAnswer && typeof userAnswer === 'object' && Array.isArray(userAnswer.files) && userAnswer.files.length > 0) {
                // Files uploaded, awaiting instructor review
                scoreAwarded = 0; // Will be graded manually
              } else {
                // No files uploaded
                scoreAwarded = 0;
              }
              break;

            case QuestionType.CALCULATION:
              // Calculation question - auto grade
              try {
                const { gradeCalculationQuestion } = await import('../validators/calculation-question');
                const questionData = JSON.parse(question.answerJson);
                const studentAnswer = userAnswer as any;

                const result = gradeCalculationQuestion(
                  questionData,
                  studentAnswer,
                  question.points
                );

                scoreAwarded = result.score;
              } catch (error) {
                console.error('Calculation grading error:', error);
                scoreAwarded = 0;
              }
              break;

            case QuestionType.HOTSPOT:
              // Hotspot question - auto grade
              try {
                const { gradeHotspotQuestion } = await import('../validators/hotspot-question');
                const questionData = JSON.parse(question.answerJson);
                const studentAnswer = userAnswer as any;

                const result = gradeHotspotQuestion(
                  questionData,
                  studentAnswer,
                  question.points
                );

                scoreAwarded = result.score;
              } catch (error) {
                console.error('Hotspot grading error:', error);
                scoreAwarded = 0;
              }
              break;
          }
        }

        totalScore += scoreAwarded;

        answerRecords.push({
          attemptId: id,
          questionId: question.id,
          answerJson: submittedAnswer ? JSON.stringify(submittedAnswer.answer) : null,
          scoreAwarded,
        });
      }

      // Save answers and update attempt
      await prisma.$transaction([
        prisma.attemptAnswer.createMany({
          data: answerRecords,
        }),
        prisma.attempt.update({
          where: { id },
          data: {
            submittedAt: new Date(),
            durationSeconds,
            scoreTotal: totalScore,
          },
        }),
      ]);

      const maxScore = attempt.quiz.questions.reduce((sum, q) => sum + q.points, 0);

      await logAudit('QUIZ_ATTEMPT_SUBMITTED', userId, {
        attemptId: id,
        quizId: attempt.quizId,
        score: totalScore,
        maxScore,
      });

      const percentage = maxScore > 0 ? ((totalScore / maxScore) * 100).toFixed(1) : '0';

      // Send quiz result email notification (non-blocking)
      emailService.sendQuizSubmissionNotification(
        attempt.user.email,
        attempt.user.name,
        attempt.quiz.title,
        attempt.quiz.module.course.title,
        totalScore,
        maxScore,
        percentage
      ).catch(err => console.error('[Email] Quiz result notification failed:', err));

      // Send push notification (non-blocking)
      pushService.sendToUser(
        userId,
        pushService.templates.quizResult(attempt.quiz.title, totalScore, maxScore, attempt.quizId, id)
      ).catch(err => console.error('[Push] Quiz result notification failed:', err));

      // Send webhook notification (non-blocking)
      webhookService.sendQuizSubmissionNotification(
        attempt.user.name,
        attempt.quiz.title,
        attempt.quiz.module.course.title,
        totalScore,
        maxScore
      ).catch(err => console.error('[Webhook] Quiz result notification failed:', err));

      // Send Mattermost notification (non-blocking)
      mattermostService.getCourseChannelId(attempt.quiz.module.course.title).then(channelId => {
        if (channelId) {
          mattermostService.sendQuizCompletedNotification(
            channelId,
            attempt.user.name,
            attempt.quiz.title,
            totalScore,
            maxScore
          ).catch(err => console.error('[Mattermost] Quiz completed notification failed:', err));
        }
      });

      res.json({
        result: {
          attemptId: id,
          scoreTotal: totalScore,
          maxScore,
          percentage,
          durationSeconds,
          submittedAt: new Date(),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/attempts/my-history - Get user's quiz history with detailed scores
router.get(
  '/my-history',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;

      const attempts = await prisma.attempt.findMany({
        where: {
          userId,
          submittedAt: { not: null } // Only completed attempts
        },
        include: {
          quiz: {
            select: {
              id: true,
              title: true,
              module: {
                select: {
                  course: {
                    select: { id: true, title: true }
                  }
                }
              },
              questions: {
                select: { points: true }
              }
            }
          },
        },
        orderBy: { submittedAt: 'desc' },
      });

      res.json({
        attempts: attempts.map(a => {
          const totalPoints = a.quiz.questions.reduce((sum, q) => sum + q.points, 0);
          return {
            id: a.id,
            score: a.scoreTotal || 0,
            totalPoints,
            startedAt: a.startedAt,
            submittedAt: a.submittedAt,
            status: a.submittedAt ? 'completed' : 'in_progress',
            quiz: {
              id: a.quiz.id,
              title: a.quiz.title,
              course: {
                id: a.quiz.module.course.id,
                title: a.quiz.module.course.title,
              }
            }
          };
        }),
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/attempts/:id - Get attempt details
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { userId, role } = req.user!;

      const attempt = await prisma.attempt.findUnique({
        where: { id },
        include: {
          quiz: {
            include: {
              questions: true,
              module: { include: { course: true } },
            },
          },
          answers: true,
          user: { select: { id: true, name: true, email: true } },
        },
      });

      if (!attempt) {
        throw new AppError(404, 'Attempt not found');
      }

      // Check access
      const isOwner = attempt.userId === userId;
      const isInstructor = role === 'INSTRUCTOR' && attempt.quiz.module.course.ownerId === userId;
      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);

      if (!isOwner && !isInstructor && !isAdmin) {
        throw new AppError(403, 'Access denied');
      }

      // For submitted attempts, include question details with answers
      let detailedAnswers = null;
      if (attempt.submittedAt) {
        detailedAnswers = attempt.quiz.questions.map(q => {
          const answer = attempt.answers.find(a => a.questionId === q.id);
          return {
            questionId: q.id,
            type: q.type,
            prompt: q.prompt,
            options: q.optionsJson ? JSON.parse(q.optionsJson) : null,
            correctAnswer: JSON.parse(q.answerJson),
            userAnswer: answer?.answerJson ? JSON.parse(answer.answerJson) : null,
            points: q.points,
            scoreAwarded: answer?.scoreAwarded ?? 0,
          };
        });
      }

      const maxScore = attempt.quiz.questions.reduce((sum, q) => sum + q.points, 0);

      res.json({
        attempt: {
          id: attempt.id,
          user: attempt.user,
          startedAt: attempt.startedAt,
          submittedAt: attempt.submittedAt,
          durationSeconds: attempt.durationSeconds,
          scoreTotal: attempt.scoreTotal,
          maxScore,
          percentage: maxScore > 0 ? ((attempt.scoreTotal || 0) / maxScore * 100).toFixed(1) : 0,
        },
        quiz: {
          id: attempt.quiz.id,
          title: attempt.quiz.title,
        },
        answers: detailedAnswers,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/attempts/my - Get user's attempts
router.get(
  '/',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;

      const attempts = await prisma.attempt.findMany({
        where: { userId },
        include: {
          quiz: {
            include: {
              module: {
                include: {
                  course: { select: { id: true, title: true } },
                },
              },
              questions: { select: { points: true } },
            },
          },
        },
        orderBy: { startedAt: 'desc' },
      });

      res.json({
        attempts: attempts.map(a => ({
          id: a.id,
          quizId: a.quizId,
          quizTitle: a.quiz.title,
          courseTitle: a.quiz.module.course.title,
          startedAt: a.startedAt,
          submittedAt: a.submittedAt,
          scoreTotal: a.scoreTotal,
          maxScore: a.quiz.questions.reduce((sum, q) => sum + q.points, 0),
          percentage: a.submittedAt
            ? ((a.scoreTotal || 0) / a.quiz.questions.reduce((sum, q) => sum + q.points, 0) * 100).toFixed(1)
            : null,
        })),
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/attempts/:attemptId/answers/:answerId/grade - Manual grading for text-based answers
router.patch(
  '/:attemptId/answers/:answerId/grade',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { attemptId, answerId } = req.params;
      const { scoreAwarded } = req.body;
      const { userId, role } = req.user!;

      if (typeof scoreAwarded !== 'number' || scoreAwarded < 0) {
        throw new AppError(400, 'Valid scoreAwarded is required');
      }

      const answer = await prisma.attemptAnswer.findUnique({
        where: { id: answerId },
        include: {
          attempt: {
            include: {
              quiz: {
                include: {
                  module: { include: { course: true } },
                },
              },
            },
          },
          question: true,
        },
      });

      if (!answer || answer.attemptId !== attemptId) {
        throw new AppError(404, 'Answer not found');
      }

      // Check access: only instructor of the course or admin
      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isInstructor = role === 'INSTRUCTOR' && answer.attempt.quiz.module.course.ownerId === userId;

      if (!isAdmin && !isInstructor) {
        throw new AppError(403, 'Only instructors or admins can grade answers');
      }

      // Validate score doesn't exceed question points
      if (scoreAwarded > answer.question.points) {
        throw new AppError(400, `Score cannot exceed ${answer.question.points} points`);
      }

      const oldScore = answer.scoreAwarded || 0;
      const scoreDifference = scoreAwarded - oldScore;

      // Update answer score and recalculate total
      await prisma.$transaction([
        prisma.attemptAnswer.update({
          where: { id: answerId },
          data: { scoreAwarded },
        }),
        prisma.attempt.update({
          where: { id: attemptId },
          data: {
            scoreTotal: { increment: scoreDifference },
          },
        }),
      ]);

      await logAudit('ANSWER_GRADED', userId, {
        attemptId,
        answerId,
        oldScore,
        newScore: scoreAwarded,
      });

      res.json({ message: 'Answer graded', scoreAwarded });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
