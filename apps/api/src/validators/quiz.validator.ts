import { z } from 'zod';

export const createQuizSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  durationMinutes: z.number().int().min(1).default(30),
  sebRequired: z.boolean().default(false),
});

export const createQuestionSchema = z.object({
  type: z.enum(['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER']),
  prompt: z.string().min(1, 'Question prompt is required'),
  options: z.array(z.string()).optional(),
  answer: z.union([
    z.string(),
    z.array(z.string()),
    z.boolean(),
  ]),
  points: z.number().int().min(1).default(1),
  order: z.number().int().min(0).optional(),
});

export const submitAnswerSchema = z.object({
  questionId: z.string(),
  answer: z.any(),
});

export const submitAttemptSchema = z.object({
  answers: z.array(submitAnswerSchema),
});

export type CreateQuizInput = z.infer<typeof createQuizSchema>;
export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type SubmitAttemptInput = z.infer<typeof submitAttemptSchema>;
