import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// ==================== JITSI MEETING ====================

// POST /api/integrations/jitsi/create - Create Jitsi meeting
router.post(
  '/jitsi/create',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;
      const { title, moduleId } = req.body;

      if (!['SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'].includes(role)) {
        throw new AppError(403, 'Access denied');
      }

      // Generate unique room name
      const roomName = `lms-${uuidv4().substring(0, 8)}`;
      const jitsiDomain = process.env.JITSI_DOMAIN || 'meet.jit.si';
      const meetingUrl = `https://${jitsiDomain}/${roomName}`;

      // Create content entry if moduleId provided
      let content = null;
      if (moduleId) {
        content = await prisma.content.create({
          data: {
            moduleId,
            type: 'MEETING',
            title: title || 'Live Meeting',
            url: meetingUrl,
          },
        });

        await logAudit('JITSI_MEETING_CREATED', userId, {
          contentId: content.id,
          moduleId,
          meetingUrl,
        });
      }

      res.status(201).json({
        meetingUrl,
        roomName,
        content,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==================== xAPI (Learning Record Store) ====================

// POST /api/integrations/xapi/statement - Send xAPI statement
router.post(
  '/xapi/statement',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const lrsUrl = process.env.LRS_URL;
      const lrsUser = process.env.LRS_USER;
      const lrsPass = process.env.LRS_PASS;

      if (!lrsUrl || !lrsUser || !lrsPass) {
        return res.json({
          status: 'disabled',
          message: 'xAPI LRS not configured. Set LRS_URL, LRS_USER, LRS_PASS in env.',
        });
      }

      const { statement } = req.body;

      if (!statement) {
        throw new AppError(400, 'Statement is required');
      }

      // Send to LRS
      const auth = Buffer.from(`${lrsUser}:${lrsPass}`).toString('base64');

      const response = await fetch(`${lrsUrl}/statements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Basic ${auth}`,
          'X-Experience-API-Version': '1.0.3',
        },
        body: JSON.stringify(statement),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new AppError(response.status, `LRS error: ${error}`);
      }

      const result = await response.json();

      res.json({ status: 'sent', statementId: result[0] || result.id });
    } catch (error) {
      next(error);
    }
  }
);

// Helper: Create xAPI statement from quiz attempt
router.post(
  '/xapi/quiz-completed',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { attemptId } = req.body;
      const { userId } = req.user!;

      const attempt = await prisma.attempt.findUnique({
        where: { id: attemptId },
        include: {
          user: { select: { email: true, name: true } },
          quiz: {
            include: {
              questions: { select: { points: true } },
              module: { include: { course: true } },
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

      const maxScore = attempt.quiz.questions.reduce((s, q) => s + q.points, 0);

      // Build xAPI statement
      const statement = {
        actor: {
          mbox: `mailto:${attempt.user.email}`,
          name: attempt.user.name,
        },
        verb: {
          id: 'http://adlnet.gov/expapi/verbs/completed',
          display: { 'en-US': 'completed' },
        },
        object: {
          id: `${process.env.WEB_URL || 'http://localhost:3000'}/quiz/${attempt.quizId}`,
          definition: {
            type: 'http://adlnet.gov/expapi/activities/assessment',
            name: { 'en-US': attempt.quiz.title },
          },
        },
        result: {
          score: {
            scaled: maxScore > 0 ? (attempt.scoreTotal || 0) / maxScore : 0,
            raw: attempt.scoreTotal || 0,
            max: maxScore,
          },
          completion: true,
          duration: attempt.durationSeconds
            ? `PT${attempt.durationSeconds}S`
            : undefined,
        },
        context: {
          contextActivities: {
            parent: [{
              id: `${process.env.WEB_URL || 'http://localhost:3000'}/course/${attempt.quiz.module.course.id}`,
              definition: {
                type: 'http://adlnet.gov/expapi/activities/course',
                name: { 'en-US': attempt.quiz.module.course.title },
              },
            }],
          },
        },
        timestamp: attempt.submittedAt?.toISOString(),
      };

      res.json({ statement });
    } catch (error) {
      next(error);
    }
  }
);

// ==================== QTI Export ====================

// GET /api/integrations/qti/export/:quizId - Export quiz as QTI
router.get(
  '/qti/export/:quizId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { quizId } = req.params;
      const { userId, role } = req.user!;

      const quiz = await prisma.quiz.findUnique({
        where: { id: quizId },
        include: {
          questions: { orderBy: { order: 'asc' } },
          module: { include: { course: { select: { ownerId: true } } } },
        },
      });

      if (!quiz) throw new AppError(404, 'Quiz not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      if (!isAdmin && quiz.module.course.ownerId !== userId) {
        throw new AppError(403, 'Access denied');
      }

      // Generate simple QTI 2.1 XML (MCQ only for now)
      const qtiItems = quiz.questions
        .filter(q => ['SINGLE_CHOICE', 'MULTI_CHOICE'].includes(q.type))
        .map((q, idx) => {
          const options = q.optionsJson ? JSON.parse(q.optionsJson) : [];
          const answer = JSON.parse(q.answerJson);

          return `
    <assessmentItem identifier="q${idx + 1}" title="Question ${idx + 1}" adaptive="false" timeDependent="false">
      <itemBody>
        <choiceInteraction responseIdentifier="RESPONSE" shuffle="false" maxChoices="${q.type === 'MULTI_CHOICE' ? options.length : 1}">
          <prompt>${escapeXml(q.prompt)}</prompt>
          ${options.map((opt: string, i: number) => `
          <simpleChoice identifier="choice_${i}">${escapeXml(opt)}</simpleChoice>`).join('')}
        </choiceInteraction>
      </itemBody>
      <responseDeclaration identifier="RESPONSE" cardinality="${q.type === 'MULTI_CHOICE' ? 'multiple' : 'single'}" baseType="identifier">
        <correctResponse>
          ${Array.isArray(answer)
              ? answer.map((a: number) => `<value>choice_${a}</value>`).join('\n          ')
              : `<value>choice_${answer}</value>`
            }
        </correctResponse>
      </responseDeclaration>
    </assessmentItem>`;
        });

      const qtiXml = `<?xml version="1.0" encoding="UTF-8"?>
<assessmentTest xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1"
                identifier="${quiz.id}"
                title="${escapeXml(quiz.title)}">
  <testPart identifier="part1" navigationMode="linear" submissionMode="individual">
    <assessmentSection identifier="section1" title="Questions" visible="true">
      ${qtiItems.join('\n')}
    </assessmentSection>
  </testPart>
</assessmentTest>`;

      res.setHeader('Content-Type', 'application/xml');
      res.setHeader('Content-Disposition', `attachment; filename="quiz-${quizId}.qti.xml"`);
      res.send(qtiXml);
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/integrations/qti/import - Import QTI
router.post(
  '/qti/import',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;
      const { xml, moduleId, quizTitle } = req.body;

      if (!['SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'].includes(role)) {
        throw new AppError(403, 'Access denied');
      }

      if (!xml) {
        throw new AppError(400, 'QTI XML is required');
      }

      if (!moduleId) {
        throw new AppError(400, 'Module ID is required');
      }

      // Verify module exists and user has access
      const module = await prisma.module.findUnique({
        where: { id: moduleId },
        include: { course: { select: { ownerId: true } } },
      });

      if (!module) {
        throw new AppError(404, 'Module not found');
      }

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      if (!isAdmin && module.course.ownerId !== userId) {
        throw new AppError(403, 'Not authorized for this module');
      }

      // Parse QTI
      const { QTIParser } = await import('../lib/qti-parser');
      const parser = new QTIParser();
      const qtiData = parser.parseQTI(xml);

      // Create quiz with questions
      const quiz = await prisma.quiz.create({
        data: {
          moduleId,
          title: quizTitle || qtiData.title || 'Imported Quiz',
          questions: {
            create: qtiData.questions.map((q: any, index: number) => ({
              type: q.type,
              prompt: q.prompt,
              points: q.points || 1,
              order: index,
              optionsJson: q.options ? JSON.stringify(q.options) : null,
              answerJson: JSON.stringify(q.answer),
              pairsJson: q.pairs ? JSON.stringify(q.pairs) : null,
              itemsJson: q.items ? JSON.stringify(q.items) : null,
              correctOrderJson: q.correctOrder ? JSON.stringify(q.correctOrder) : null,
            })),
          },
        },
        include: {
          questions: true,
        },
      });

      await logAudit('QTI_IMPORTED', userId, {
        quizId: quiz.id,
        questionCount: qtiData.questions.length,
      });

      res.status(201).json({
        status: 'success',
        quiz,
        importedQuestions: qtiData.questions.length,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==================== BigBlueButton (Skeleton) ====================

// POST /api/integrations/bbb/create - Create BBB meeting (skeleton)
router.post(
  '/bbb/create',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    const bbbUrl = process.env.BBB_URL;
    const bbbSecret = process.env.BBB_SECRET;

    if (!bbbUrl || !bbbSecret) {
      return res.json({
        status: 'disabled',
        message: 'BigBlueButton not configured. Set BBB_URL and BBB_SECRET in env.',
        documentation: 'https://docs.bigbluebutton.org/development/api/',
      });
    }

    // TODO: Implement BBB API integration
    res.status(501).json({
      status: 'skeleton',
      message: 'BBB integration skeleton. Full implementation requires BBB server setup.',
      requiredEnv: ['BBB_URL', 'BBB_SECRET'],
    });
  }
);

// ==================== H5P (Skeleton) ====================

// POST /api/integrations/h5p/upload - Upload H5P content (skeleton)
router.post(
  '/h5p/upload',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    res.status(501).json({
      status: 'skeleton',
      message: 'H5P integration is planned. H5P content requires a dedicated H5P server or plugin.',
      documentation: 'https://h5p.org/documentation/for-developers',
      alternatives: [
        'Use embedded H5P from h5p.com',
        'Self-host H5P standalone player',
        'Use Lumi (https://lumi.education/)',
      ],
    });
  }
);

// GET /api/integrations/status - Get integration status
router.get(
  '/status',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    res.json({
      integrations: {
        jitsi: {
          status: 'enabled',
          domain: process.env.JITSI_DOMAIN || 'meet.jit.si',
        },
        scorm: {
          status: 'enabled',
        },
        webhook: {
          status: process.env.WEBHOOK_ENABLED === 'true' ? 'enabled' : 'disabled',
        },
        xapi: {
          status: process.env.LRS_URL ? 'enabled' : 'disabled',
        },
        qti: {
          status: 'partial',
          export: 'enabled',
          import: 'planned',
        },
        bbb: {
          status: process.env.BBB_URL ? 'configured' : 'disabled',
        },
        h5p: {
          status: 'planned',
        },
      },
    });
  }
);

// Helper function
function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export default router;
